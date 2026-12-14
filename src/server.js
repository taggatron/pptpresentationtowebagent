import express from "express";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractPptxDeck } from "./pptx-extractor.js";
import {
  computeDeckShareMetadata,
  resolveDeckBySharePath,
  renderDeckShareHtml,
  renderDeckDirectoryHtml
} from "./deck-share-pages.js";
import {
  ingestPowerPointDeck,
  isPowerPointAvailable
} from "./powerpoint-slide-agent.js";
import { generateSlideInteractivity } from "./gemini-segmenter.js";
import { editSlideComponentViaGemini } from "./gemini-editor.js";
import { generateGeminiSlideImage } from "./gemini-image-gen.js";
import {
  validateGeneratedSlideImage,
  validateVisualQaChecklist
} from "./image-build-qa.js";
import { triggerNotebookLMRevision } from "./notebooklm-revisor.js";
import {
  hasProtectedVideoMedia,
  isSixBoxStarterQuestionSlide,
  isVideoMedia,
  normalizeMediaBuilds,
  removeGeneratedImageBuildsPreservingVideo,
  syncQaApprovedGeminiSequence
} from "./slide-animation-planner.js";
import {
  AGENT_PATHWAYS,
  AGENT_PATHWAY_OPTIONS,
  DEFAULT_AGENT_PATHWAY,
  normalizeAgentPathway
} from "./agent-config.js";
import {
  startTrackingSession,
  recordSlideDwell,
  finishTrackingSession,
  getDeckAnalytics,
  getAllSessions,
  archiveAndResetDeckAnalytics,
  deleteLatestSession,
  getAllDecksAverageAnalytics,
  exportAnalyticsData,
  exportAnalyticsCsv,
  getLessonAnalytics
} from "./analytics-db.js";
import {
  isWithinLessonTime,
  getCurrentLessonSlot,
  getNextScheduledLesson,
  getWeekTimetable,
  LESSON_SCHEDULE
} from "./lesson-schedule.js";
import {
  analyzeDeckLessonPhases,
  LESSON_PHASE_BENCHMARKS,
  LESSON_PHASES
} from "./lesson-phase-classifier.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const DECKS_DIR = path.join(PUBLIC_DIR, "decks");
const GDRIVE_MEDIA_MAP_PATH = path.join(ROOT_DIR, "data", "gdrive-media-map.json");

let cachedGDriveMap = null;
let cachedGDriveMapMtime = 0;

async function loadGDriveMediaMap() {
  try {
    const stat = await fs.stat(GDRIVE_MEDIA_MAP_PATH);
    if (cachedGDriveMap && stat.mtimeMs === cachedGDriveMapMtime) {
      return cachedGDriveMap;
    }
    const raw = await fs.readFile(GDRIVE_MEDIA_MAP_PATH, "utf8");
    cachedGDriveMap = JSON.parse(raw);
    cachedGDriveMapMtime = stat.mtimeMs;
    return cachedGDriveMap;
  } catch {
    return { files: {} };
  }
}

function inferMimeTypeFromPath(filePathOrName) {
  const ext = path.extname(String(filePathOrName || "")).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".webm") return "video/webm";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}

async function streamGoogleDriveFile(fileId, req, res, fallbackName = "", { send404OnMiss = true } = {}) {
  if (!fileId || !/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
    if (send404OnMiss) {
      res.status(400).json({ error: "Invalid Google Drive file ID." });
    }
    return false;
  }
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY || process.env.GEMINI_API_KEY || "";
  const urlsToTry = [
    ...(apiKey
      ? [`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&key=${encodeURIComponent(apiKey)}`]
      : []),
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}`
  ];

  const headers = {};
  if (req.headers.range) {
    headers.Range = req.headers.range;
  }

  for (const targetUrl of urlsToTry) {
    try {
      const upstream = await fetch(targetUrl, {
        headers,
        redirect: "follow"
      });
      const contentType = upstream.headers.get("content-type") || "";
      if (upstream.ok && !contentType.includes("text/html")) {
        const resolvedMime =
          contentType && contentType !== "application/octet-stream"
            ? contentType
            : inferMimeTypeFromPath(fallbackName);
        res.status(upstream.status);
        res.setHeader("Content-Type", resolvedMime);
        res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
        const contentLength = upstream.headers.get("content-length");
        if (contentLength) res.setHeader("Content-Length", contentLength);
        const contentRange = upstream.headers.get("content-range");
        if (contentRange) res.setHeader("Content-Range", contentRange);
        const acceptRanges = upstream.headers.get("accept-ranges");
        if (acceptRanges) res.setHeader("Accept-Ranges", acceptRanges);

        const arrayBuf = await upstream.arrayBuffer();
        res.end(Buffer.from(arrayBuf));
        return true;
      }
    } catch {
      // Try next URL candidate
    }
  }

  if (send404OnMiss) {
    res.status(404).json({ error: "Google Drive media asset could not be fetched." });
  }
  return false;
}

const GITHUB_RAW_BASE_URL =
  process.env.DECK_MEDIA_CDN_BASE_URL ||
  "https://raw.githubusercontent.com/taggatron/pptpresentationtowebagent/main/public/decks";

async function streamRemoteDeckAsset(cleanRelPath, req, res) {
  if (!cleanRelPath || cleanRelPath.includes("..")) {
    return false;
  }
  const encodedSegments = cleanRelPath
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const targetUrl = `${GITHUB_RAW_BASE_URL}/${encodedSegments}`;

  const headers = {};
  if (req.headers.range) {
    headers.Range = req.headers.range;
  }

  try {
    const upstream = await fetch(targetUrl, { headers, redirect: "follow" });
    if (!upstream.ok) return false;
    const resolvedMime = inferMimeTypeFromPath(cleanRelPath);
    res.status(upstream.status);
    res.setHeader("Content-Type", resolvedMime);
    res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) res.setHeader("Content-Length", contentLength);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.setHeader("Content-Range", contentRange);
    const arrayBuf = await upstream.arrayBuffer();
    res.end(Buffer.from(arrayBuf));
    return true;
  } catch {
    return false;
  }
}

function assertSafeDeckId(deckId) {
  if (
    !deckId ||
    typeof deckId !== "string" ||
    deckId.includes("..") ||
    deckId.includes("\\") ||
    !/^[\w.\- ’'()/]+$/u.test(deckId)
  ) {
    const error = new Error("Invalid deck id.");
    error.statusCode = 400;
    throw error;
  }
  return deckId;
}

export const DECK_ALIASES = {
  Classic_Lesson_05_Carbon_Cycle: "Classic_Lesson_05_Carbon_and_Water_Cycle",
  Lesson_01_Ecosystems: "Classic_Lesson_01_Ecosystems",
  Lesson_02_Abundance_and_Distribution: "Classic_Lesson_02_Abundance_and_Distribution",
  Lesson_03_Competition: "Classic_Lesson_03_Competition",
  Lesson_04_Nitrogen_Cycle: "Classic_Lesson_04_Nitrogen_Cycle",
  Lesson_05_Carbon_and_Water_Cycle: "Classic_Lesson_05_Carbon_and_Water_Cycle",
  Lesson_06_Atmosphere_Evolution: "Classic_Lesson_06_Atmosphere_Evolution",
  Lesson_07_Crude_Oil_and_Hydrocarbons: "Classic_Lesson_07_Crude_Oil_and_Hydrocarbons",
  Lesson_08_Greenhouse_Gases_and_Climate_Change: "Classic_Lesson_08_Greenhouse_Gases_and_Climate_Change",
  Lesson_09_Atmospheric_Pollutants: "Classic_Lesson_09_Atmospheric_Pollutants",
  Lesson_10_Lifecycle_Assessment_and_Potable_Water: "Classic_Lesson_10_Lifecycle_Assessment_and_Potable_Water",
  Lesson_11_Recycling_and_Circular_Economy: "Classic_Lesson_11_Recycling_and_Circular_Economy",
  Lesson_12_Ecology_and_Atmosphere_Unit_Review: "Classic_Lesson_12_Ecology_and_Atmosphere_Unit_Review"
};

export async function findDeckLocation(decksDir, deckId) {
  const resolvedDeckId = DECK_ALIASES[deckId] || deckId;
  const safeDeckId = assertSafeDeckId(resolvedDeckId);
  const directPath = path.join(decksDir, safeDeckId, "manifest.json");
  try {
    const stat = await fs.stat(directPath);
    if (stat.isFile()) {
      const relToDecks = path.relative(decksDir, path.dirname(directPath)).split(path.sep);
      return {
        manifestPath: directPath,
        deckDir: path.dirname(directPath),
        unitId: relToDecks.length > 1 ? relToDecks[0] : null
      };
    }
  } catch {}

  try {
    const entries = await fs.readdir(decksDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const candidatePath = path.join(decksDir, entry.name, safeDeckId, "manifest.json");
      try {
        const stat = await fs.stat(candidatePath);
        if (stat.isFile()) {
          return {
            manifestPath: candidatePath,
            deckDir: path.dirname(candidatePath),
            unitId: entry.name
          };
        }
      } catch {}
    }
  } catch {}

  return null;
}

export async function scanAllDecks(decksDir) {
  const convertedMap = new Map();
  try {
    const entries = await fs.readdir(decksDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const directManifest = path.join(decksDir, entry.name, "manifest.json");
      let isDirectDeck = false;
      try {
        const raw = await fs.readFile(directManifest, "utf8");
        const parsed = JSON.parse(raw);
        const deckDir = path.join(decksDir, entry.name);
        const shareMeta = computeDeckShareMetadata(parsed, { unitId: parsed.slideSet || null, deckDir });
        convertedMap.set(entry.name, {
          manifest: { ...parsed, ...shareMeta },
          manifestPath: directManifest,
          unitId: null,
          deckDir
        });
        isDirectDeck = true;
      } catch {}

      if (!isDirectDeck) {
        try {
          const subEntries = await fs.readdir(path.join(decksDir, entry.name), { withFileTypes: true });
          for (const subEntry of subEntries) {
            if (!subEntry.isDirectory() || subEntry.name.startsWith(".")) continue;
            const subManifest = path.join(decksDir, entry.name, subEntry.name, "manifest.json");
            try {
              const raw = await fs.readFile(subManifest, "utf8");
              const parsed = JSON.parse(raw);
              const deckDir = path.join(decksDir, entry.name, subEntry.name);
              const shareMeta = computeDeckShareMetadata(parsed, { unitId: entry.name, deckDir });
              convertedMap.set(subEntry.name, {
                manifest: { ...parsed, ...shareMeta },
                manifestPath: subManifest,
                unitId: entry.name,
                deckDir
              });
            } catch {}
          }
        } catch {}
      }
    }
  } catch (err) {
    console.warn("[Server] Error scanning decksDir:", err.message);
  }
  return convertedMap;
}

function clampPercent(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

function roundPercent(value) {
  return Math.round(value * 10) / 10;
}

export function normalizeEditTarget(editTarget, componentId = "slide") {
  if (!editTarget || typeof editTarget !== "object") {
    return {
      type: componentId && componentId !== "slide" ? "component" : "slide",
      id: String(componentId || "slide").slice(0, 120),
      label: componentId && componentId !== "slide" ? String(componentId) : "Whole slide",
      bounds: { x: 0, y: 0, w: 100, h: 100 },
      point: { x: 50, y: 50 }
    };
  }

  const requestedType = String(editTarget.type || "");
  const type = ["slide", "component", "region"].includes(requestedType)
    ? requestedType
    : "region";
  if (type === "slide") {
    return {
      type: "slide",
      id: "slide",
      label: String(editTarget.label || "Whole slide").slice(0, 240),
      bounds: { x: 0, y: 0, w: 100, h: 100 },
      point: { x: 50, y: 50 }
    };
  }

  const rawBounds = editTarget.bounds || {};
  const xValue = Number(rawBounds.x);
  const yValue = Number(rawBounds.y);
  const wValue = Number(rawBounds.w);
  const hValue = Number(rawBounds.h);
  const x = roundPercent(clampPercent(Number.isFinite(xValue) ? xValue : 0, 0, 99));
  const y = roundPercent(clampPercent(Number.isFinite(yValue) ? yValue : 0, 0, 99));
  const w = roundPercent(
    clampPercent(Number.isFinite(wValue) ? wValue : 100 - x, 1, 100 - x)
  );
  const h = roundPercent(
    clampPercent(Number.isFinite(hValue) ? hValue : 100 - y, 1, 100 - y)
  );
  const pointX = Number(editTarget.point?.x);
  const pointY = Number(editTarget.point?.y);

  return {
    type,
    id: String(editTarget.id || componentId || type).slice(0, 120),
    label: String(
      editTarget.label ||
        (type === "slide" ? "Whole slide" : type === "component" ? "Selected component" : "Custom region")
    ).slice(0, 240),
    bounds: { x, y, w, h },
    point: {
      x: roundPercent(
        clampPercent(Number.isFinite(pointX) ? pointX : x + w / 2, x, x + w)
      ),
      y: roundPercent(
        clampPercent(Number.isFinite(pointY) ? pointY : y + h / 2, y, y + h)
      )
    }
  };
}

export function buildTargetedRevisionPrompt(promptText, editTarget) {
  const instruction =
    String(promptText || "").trim() || "Improve the selected slide component.";
  const target = normalizeEditTarget(editTarget);

  if (target.type === "slide") {
    return [
      "Revise the supplied slide image.",
      `User edit instruction: ${instruction}`,
      "Preserve the slide dimensions and keep every element not named by the instruction unchanged.",
      "Return the complete slide canvas, not a crop or isolated target area."
    ].join("\n");
  }

  const { x, y, w, h } = target.bounds;
  const { x: pointX, y: pointY } = target.point;
  return [
    "Revise only the selected component in the supplied slide image.",
    `Selected target: ${target.label} (id: ${target.id}).`,
    `Target bounds as percentages of the full slide: left ${x.toFixed(1)}%, top ${y.toFixed(1)}%, width ${w.toFixed(1)}%, height ${h.toFixed(1)}%.`,
    `Pointer anchor: ${pointX.toFixed(1)}% from the left and ${pointY.toFixed(1)}% from the top.`,
    `User edit instruction: ${instruction}`,
    "Treat the target bounds as the only editable area. Keep every other element, position, type style, colour, background, and slide dimension unchanged.",
    "Return the complete slide canvas, not only the selected target area."
  ].join("\n");
}

function lessonSortValue(deck) {
  const match = deck.id?.match(/^(?:Classic_)?Lesson_(\d+)/i);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

const KNOWN_OUTPUT_DIR =
  process.env.NOTEBOOKLM_OUTPUT_DIR ||
  path.resolve(ROOT_DIR, "..", "NotebookLMagent", "output");

export const KNOWN_SLIDE_SETS = [
  {
    id: "cell_biology",
    title: "GCSE Biology · Cell Biology",
    category: "Biology",
    icon: "🧬",
    folder: "powerpoints_cellbio_sequence_v2",
    description: "Cell structure, microscopes, enzymes, respiration, and photosynthesis."
  },
  {
    id: "intro_aaq_human_bio",
    title: "Intro to Human Bio",
    category: "Human Biology",
    icon: "🔬",
    folder: "powerpoints_aaq_human_bio",
    description: "OCR Level 3 Cambridge Advanced National (AAQ) in Human Biology · Biomedical Techniques and Induction."
  },
  {
    id: "genetics_aaq",
    title: "AAQ Human Bio · Genetics",
    category: "Human Biology",
    icon: "🧬",
    folder: "powerpoints_aaq_genetics",
    description: "OCR Level 3 Cambridge Advanced National (AAQ) in Human Biology · Unit F172: Genetics & Complex Traits."
  },
  {
    id: "f173_aaq_human_bio",
    title: "AAQ Human Bio · F173 Biomedical Techniques",
    category: "Human Biology",
    icon: "🧪",
    folder: "powerpoints_f173_aaq_human_bio",
    description: "OCR Level 3 Cambridge Advanced National (AAQ) in Human Biology · Unit F173: Biomedical Techniques."
  },
  {
    id: "ecology_atmosphere_classic",
    title: "GCSE Science · Ecology & Atmosphere (Classic)",
    category: "Biology & Chemistry",
    icon: "🌍",
    folder: "powerpoints_ecology_atmosphere_sequence_classic",
    description: "Classic classroom sequence: 6-cell retrieval grids, interactive checks, and readable diagrams."
  },
  {
    id: "photography",
    title: "Adult Photography Masterclass",
    category: "Creative Arts",
    icon: "📷",
    description: "South Devon College 10-Week Adult Photography Course: Composition, Exposure Triangle, Portraiture, Macro, and Personal Project."
  },
  {
    id: "digital_literacy",
    title: "Digital Literacy Conference",
    category: "Keynotes",
    icon: "💻",
    description: "Re-thinking digital literacy in the age of algorithms."
  },
  {
    id: "staff_cpd",
    title: "Staff CPD · Andragogical Inclusion",
    category: "Professional Development",
    icon: "🤝",
    folder: "powerpoints_andragogical_inclusion",
    description: "Andragogical Inclusion: Bridging Lived Experience, Equity, and Academic Rigour in Adult Learning."
  },
  {
    id: "chemistry",
    title: "GCSE Chemistry · Fundamentals",
    category: "Chemistry",
    icon: "🧪",
    folder: "powerpoints_chemistry_sequence",
    description: "Periodic table, atomic structure, bonding, and separation techniques."
  },
  {
    id: "forces_energy",
    title: "GCSE Physics · Forces & Energy",
    category: "Physics",
    icon: "⚡",
    folder: "powerpoints_forces_energy_sequence",
    description: "Newton's laws, terminal velocity, and energy principles."
  },
  {
    id: "genetics_selection",
    title: "GCSE Biology · Genetics & Selection",
    category: "Biology",
    icon: "🧬",
    folder: "powerpoints_genetics_selection_sequence",
    description: "Cell cycle, mitosis, meiosis, and natural selection."
  },
  {
    id: "reaction_rates",
    title: "GCSE Chemistry · Reaction Rates",
    category: "Chemistry",
    icon: "⏱",
    folder: "powerpoints_reaction_rates_sequence",
    description: "Reaction rates, temperature, surface area, and catalysts."
  },
  {
    id: "waves_radioactivity",
    title: "GCSE Physics · Waves & Radioactivity",
    category: "Physics",
    icon: "🌊",
    folder: "powerpoints_waves_radioactivity_sequence",
    description: "Waves, reflection, refraction, and electromagnetic spectrum."
  },
  {
    id: "ai_agentic",
    title: "AI & Agentic Enterprise",
    category: "Technology",
    icon: "🤖",
    folder: "powerpoints_ai_agentic_business",
    description: "Agentic enterprise blueprint, ROI strategy, and autonomous AI."
  },
  {
    id: "tbi_neuro",
    title: "Neuroanatomy & Brain Injury",
    category: "Medicine",
    icon: "🧠",
    folder: "powerpoints_tbi",
    description: "Brain anatomy, spinal cord, nerve anatomy, and action potentials."
  },
  {
    id: "essential_skills",
    title: "Essential Skills Training",
    category: "Professional Development",
    icon: "🎯",
    folder: "essential_skills",
    description: "Core professional competencies, Starting Stronger, and instructional excellence."
  },
  {
    id: "physics_electricity_magnetism",
    title: "GCSE Physics · Electricity & Magnetism",
    category: "Physics",
    icon: "⚡",
    folder: "powerpoints_physics_electricity_magnetism",
    description: "Static electricity, DC circuits, Ohm's law, series vs parallel, electromagnets, and electric motors with interactive simulations."
  },
  {
    id: "electrical_installation_diploma_level_2",
    title: "Electrical Installation Diploma Level 2",
    category: "Electrical Engineering",
    icon: "⚡",
    folder: "powerpoints_electrical_installation_level_2",
    description: "City & Guilds 2365 / EAL Level 2 Diploma in Electrical Installations · Force, Energy, Work, Power & Electrical Principles."
  },
  {
    id: "physics_matter_pressure_heat",
    title: "GCSE Physics · Matter, Pressure & Heat",
    category: "Physics",
    icon: "🌡️",
    folder: "powerpoints_physics_matter_pressure_heat",
    description: "States of matter, fluid & gas pressure, density, Archimedes' principle, latent heat, and specific heat capacity."
  },
  {
    id: "chemistry_groups_metals",
    title: "GCSE Chemistry · Groups, Reactivity & Extraction",
    category: "Chemistry",
    icon: "⚗️",
    folder: "powerpoints_chemistry_groups_metals",
    description: "Alkali metals, halogens, halogen displacement, noble gases, reactivity of metals, metal displacement, metal extraction (blast furnace, bioleaching & phytomining), and electrolysis with half equations."
  },
  {
    id: "gcse_combined_science",
    title: "GCSE Combined Science · Quizzes & Challenges",
    category: "Combined Science",
    icon: "🏆",
    folder: "powerpoints_gcse_combined_science",
    description: "Cross-curricular GCSE Combined Science pub quizzes, physical modelling challenges, practicals, and end-of-term team lessons."
  },
  {
    id: "guest_lectures",
    title: "Guest Lectures",
    category: "Guest Lectures",
    icon: "🎓",
    folder: "guest_lectures",
    description: "Invited guest lectures, teacher education workshops, and interdisciplinary masterclasses."
  }
];

export function formatDisplayTitle(rawTitle, deckId = "") {
  let title = String(rawTitle || "").trim();
  if (/^\d+\.\s+/.test(title)) return title;

  let match = title.match(/^(?:Classic[\s_]+)?Lesson[\s_]*0?(\d+)[:\s_-]*(.*)/i);
  let num = null;
  let rest = "";

  if (match) {
    num = parseInt(match[1], 10);
    rest = match[2];
  } else if (deckId) {
    const idMatch = String(deckId).match(/^(?:Classic[\s_]+)?Lesson[\s_]*0?(\d+)[:\s_-]*(.*)/i);
    if (idMatch) {
      num = parseInt(idMatch[1], 10);
      rest = title && title !== deckId ? title : idMatch[2];
    }
  }

  if (num !== null) {
    const formattedRest = rest
      .replace(/^Classic[\s_]+/i, "")
      .replace(/_/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => {
        const lower = w.toLowerCase();
        if (["and", "on", "of"].includes(lower)) return lower;
        if (lower === "dna") return "DNA";
        if (lower === "rna") return "RNA";
        if (lower === "mrna") return "mRNA";
        if (lower === "pcr") return "PCR";
        if (lower === "eeg") return "EEG";
        if (lower === "gwas") return "GWAS";
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      })
      .join(" ");
    const finalRest = formattedRest ? formattedRest.charAt(0).toUpperCase() + formattedRest.slice(1) : "Lesson";
    return `${num}. ${finalRest}`;
  }

  if (/^Essential_Skills_Training_1/i.test(deckId) || /^Essential_Skills/i.test(title)) {
    return "Essential Skills Training 1: Starting Stronger";
  }

  title = title.replace(/^Classic[\s_]+/i, "").replace(/_/g, " ").trim();
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function inferSlideSetId(deckId, manifest = null) {
  if (manifest?.slideSet) return manifest.slideSet;
  if (/^Classic_/i.test(deckId) || /classic/i.test(deckId)) return "ecology_atmosphere_classic";
  if (deckId === "digital_literacy_conference_deck") return "digital_literacy";
  if (/(?:andragog|staff_cpd|inclusion_clinic|inclusion_small_group)/i.test(deckId)) return "staff_cpd";
  if (/(?:Essential_Skills|Starting_Strong)/i.test(deckId)) return "essential_skills";
  if (/(?:^|_)f173(?:_|$)|f173_aaq_human_bio|Does_Santa_Have_Diabetes/i.test(deckId)) {
    return "f173_aaq_human_bio";
  }
  if (
    /(?:genetics_aaq|Phenotypic_variation|telomeres|Central_Dogma|transcriptional_regulation|Gene_mutations|mutations|single_gene_disorders|Chromosomal_abnormalities|Polygenic_and_complex_traits|Huntington|NEA|Gene_Therapy|Gene_Therapies|Genetic_Engineering|ANT130|CRISPR|Genetic_Counselling|Pedigree|Genetic_Testing|Privacy_Confidentiality|Management_Options|Perinatal|NIPT|IVF)/i.test(
      deckId
    )
  ) {
    return "genetics_aaq";
  }
  if (
    /(?:Cell_cycle|Stem_cells|Differentiation|Mitosis|Reproduction|meiosis|Genetic_diagrams|inheritance|Selective_breeding|genetic_modification)/i.test(
      deckId
    )
  ) {
    return "genetics_selection";
  }
  if (
    /(?:CELL|MICROSCOPES|MAGNIFICATION|DNA|ENZYMES|Aerobic|ANAEROBIC|FERMENTATION|PHOTOSYNTHESIS)/i.test(
      deckId
    )
  ) {
    return "cell_biology";
  }
  if (
    /(?:Ecosystem|Ecosystems|Abundance|Distribution|Competition|Nitrogen|Carbon_and_Water|Atmosphere|Crude_Oil|Greenhouse|Pollutants|Lifecycle|Recycling|Ecology|Atmospheric|Arena_of_Life|Circular_Economy)/i.test(
      deckId
    )
  ) {
    return "ecology_atmosphere_classic";
  }
  if (
    /(?:Composition|Exposure|Portraiture|Macro|Landscape|Architecture|Shadows|Silhouettes|Personal_Project|Photography)/i.test(
      deckId
    )
  ) {
    return "photography";
  }
  if (
    /(?:Alkali_Metals|Halogens|Halogen_Displacement|Noble_Gases|Reactivity_of_Metals|Reactivity_Series|Displacement_of_Metals|Metal_Extraction|Blast_Furnace|Bioleaching|Phytomining|Half_Equations)/i.test(
      deckId
    )
  ) {
    return "chemistry_groups_metals";
  }
  if (
    /(?:PERIODIC|HISTORY.*ATOM|ELECTRON|IONIC|COVALENT|GIANT|METALLIC|POLYMERS|CHROMATOGRAPHY|SEPARATION|ELECTROLYSIS)/i.test(
      deckId
    )
  ) {
    return "chemistry";
  }
  if (/(?:Forces|TERMINAL|NEWTON)/i.test(deckId)) {
    return "forces_energy";
  }
  if (/(?:Reaction_rates|Rate_experiments|Calculating_rates)/i.test(deckId)) {
    return "reaction_rates";
  }
  if (/(?:Wave|Waves|Reflection|Refraction|Electromagnetic)/i.test(deckId)) {
    return "waves_radioactivity";
  }
  if (/(?:Agentic_|Governing_|AI_Landscape|Chatbots)/i.test(deckId)) {
    return "ai_agentic";
  }
  if (
    /(?:Anatomy.*Brain|Modelling.*Brain|Spinal|Nerve|Action_Potentials)/i.test(
      deckId
    )
  ) {
    return "tbi_neuro";
  }
  if (/(?:AAQ|Human_Bio|Human_Biology|Biomedical|Introductory_Unit_Synthesis)/i.test(deckId)) {
    return "intro_aaq_human_bio";
  }
  if (/(?:Electrical|Installation|Unit_202|2365|Force_Energy_Work_Power)/i.test(deckId)) {
    return "electrical_installation_diploma_level_2";
  }
  if (/(?:States_of_Matter|Pressure|Archimedes|Density|Latent_Heat|Specific_Heat|Matter_Pressure|Thermal_Physics)/i.test(deckId)) {
    return "physics_matter_pressure_heat";
  }
  if (/(?:Big_Fat_Science_Quiz|Combined_Science_Quiz|gcse_combined_science)/i.test(deckId)) {
    return "gcse_combined_science";
  }
  if (/(?:Guest_Lecture|Neuroscience_of_Behaviour|ITE_Level_5)/i.test(deckId)) {
    return "guest_lectures";
  }
  return "other";
}

async function tryAutoExtractDeck(deckId, decksDir) {
  const safeDeckId = assertSafeDeckId(deckId);
  try {
    const outputDir = KNOWN_OUTPUT_DIR;
    const stat = await fs.stat(outputDir).catch(() => null);
    if (!stat || !stat.isDirectory()) return null;

    const unitId = inferSlideSetId(safeDeckId);
    const targetBaseDir = path.join(decksDir, unitId);
    await fs.mkdir(targetBaseDir, { recursive: true });

    if (safeDeckId.startsWith("Classic_")) {
      const rawFileName = `${safeDeckId.replace(/^Classic_/i, "")}.pptx`;
      const classicPptx = path.join(outputDir, "powerpoints_ecology_atmosphere_sequence_classic", rawFileName);
      const fileStat = await fs.stat(classicPptx).catch(() => null);
      if (fileStat && fileStat.isFile()) {
        console.log(`[Server] Auto-extracting classic deck ${safeDeckId} from ${classicPptx}...`);
        const manifest = await extractPptxDeck(classicPptx, targetBaseDir, safeDeckId, {
          slideSet: "ecology_atmosphere_classic",
          title: formatDisplayTitle(safeDeckId, safeDeckId)
        });
        return manifest;
      }
      const fallbackPptx = path.join(outputDir, "powerpoints_ecology_atmosphere_sequence", rawFileName);
      const fallbackStat = await fs.stat(fallbackPptx).catch(() => null);
      if (fallbackStat && fallbackStat.isFile()) {
        console.log(`[Server] Auto-extracting classic deck ${safeDeckId} from fallback ${fallbackPptx}...`);
        const manifest = await extractPptxDeck(fallbackPptx, targetBaseDir, safeDeckId, {
          slideSet: "ecology_atmosphere_classic",
          title: formatDisplayTitle(safeDeckId, safeDeckId)
        });
        return manifest;
      }
    }

    const dirs = await fs.readdir(outputDir);
    for (const dirName of dirs) {
      if (dirName.includes("powerpoints_ecology_atmosphere_sequence") && !dirName.includes("classic")) continue;
      const subDirPath = path.join(outputDir, dirName);
      const subStat = await fs.stat(subDirPath).catch(() => null);
      if (!subStat || !subStat.isDirectory()) continue;

      const candidatePptx = path.join(subDirPath, `${safeDeckId}.pptx`);
      const fileStat = await fs.stat(candidatePptx).catch(() => null);
      if (fileStat && fileStat.isFile()) {
        console.log(`[Server] Auto-extracting deck ${safeDeckId} from ${candidatePptx}...`);
        const manifest = await extractPptxDeck(candidatePptx, targetBaseDir, safeDeckId, {
          slideSet: unitId,
          title: formatDisplayTitle(safeDeckId, safeDeckId)
        });
        return manifest;
      }
    }
  } catch (err) {
    console.warn(`[Server] tryAutoExtractDeck failed for ${deckId}:`, err.message);
  }
  return null;
}

async function saveManifestFile(manifestPath, manifest) {
  const temporaryPath = `${manifestPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(manifest, null, 2)}\n`);
    await fs.rename(temporaryPath, manifestPath);
    return true;
  } catch (error) {
    await fs.unlink(temporaryPath).catch(() => {});
    if (error.code === "EROFS" || error.code === "EACCES") {
      console.warn(`[Server] Read-only filesystem (${error.code}), skipped disk write for ${manifestPath}`);
      return false;
    } else {
      throw error;
    }
  }
}

function replaceSlideContents(target, source) {
  Object.keys(target).forEach((key) => delete target[key]);
  Object.assign(target, source);
}

export function resolvePublicAssetPath(publicDir, assetUrlOrPath) {
  const requested = String(assetUrlOrPath || "").trim();
  if (!requested) {
    const error = new Error("A generated image URL or path is required.");
    error.statusCode = 400;
    throw error;
  }

  const publicRoot = path.resolve(publicDir);
  let resolvedPath;
  if (path.isAbsolute(requested) && !requested.startsWith("/decks/")) {
    resolvedPath = path.resolve(requested);
  } else {
    const pathname = decodeURIComponent(requested.split(/[?#]/, 1)[0]).replace(/^\/+/, "");
    resolvedPath = path.resolve(publicRoot, pathname);

    if (!fsSync.existsSync(resolvedPath) && pathname.startsWith("decks/")) {
      const parts = pathname.split("/");
      if (parts.length >= 3) {
        for (const setCfg of KNOWN_SLIDE_SETS) {
          const candidate = path.resolve(publicRoot, "decks", setCfg.id, ...parts.slice(1));
          if (fsSync.existsSync(candidate)) {
            resolvedPath = candidate;
            break;
          }
        }
      }
    }
  }

  if (resolvedPath !== publicRoot && !resolvedPath.startsWith(`${publicRoot}${path.sep}`)) {
    const error = new Error("Generated image must be stored inside the public workspace.");
    error.statusCode = 400;
    throw error;
  }
  return resolvedPath;
}

function publicAssetUrl(publicDir, assetUrlOrPath) {
  const resolvedPath = resolvePublicAssetPath(publicDir, assetUrlOrPath);
  const relative = path.relative(path.resolve(publicDir), resolvedPath).split(path.sep).join("/");
  return `/${relative}`;
}

async function readManifest(decksDir, deckId) {
  const safeDeckId = assertSafeDeckId(deckId);
  const location = await findDeckLocation(decksDir, safeDeckId);
  if (!location) {
    const manifestPath = path.join(decksDir, safeDeckId, "manifest.json");
    const raw = await fs.readFile(manifestPath, "utf-8");
    return { manifestPath, manifest: JSON.parse(raw), deckDir: path.dirname(manifestPath), unitId: null };
  }
  const raw = await fs.readFile(location.manifestPath, "utf-8");
  return {
    manifestPath: location.manifestPath,
    manifest: JSON.parse(raw),
    deckDir: location.deckDir,
    unitId: location.unitId
  };
}

async function runRevision({
  decksDir,
  deckId,
  slideNum,
  promptText,
  componentId,
  editTarget,
  pathway,
  buildId = null,
  isAnimationStep = true,
  dispatch = true
}) {
  const selectedPathway = normalizeAgentPathway(pathway);
  const sNum = Number.parseInt(slideNum, 10);
  const { manifestPath, manifest } = await readManifest(decksDir, deckId);
  const slide = manifest.slides.find((candidate) => candidate.number === sNum);

  if (!slide) {
    const error = new Error(`Slide ${slideNum} not found.`);
    error.statusCode = 404;
    throw error;
  }

  const normalizedEditTarget = normalizeEditTarget(editTarget, componentId);
  const targetedPrompt = buildTargetedRevisionPrompt(
    promptText,
    normalizedEditTarget
  );

  let result;
  if (selectedPathway === AGENT_PATHWAYS.GEMINI_IMAGE_CHAT) {
    const deckDir = path.dirname(manifestPath);
    const imagePath = path.join(deckDir, "slides", slide.imageFileName);
    result = await generateGeminiSlideImage(
      manifest.id,
      sNum,
      imagePath,
      targetedPrompt,
      { dispatch, decksDir, deckDir, unitId: manifest.slideSet }
    );
  } else if (selectedPathway === AGENT_PATHWAYS.NOTEBOOKLM_SLIDE_REVISION) {
    result = await triggerNotebookLMRevision(manifest.id, sNum, targetedPrompt);
  } else {
    result = await editSlideComponentViaGemini(
      manifest.id,
      sNum,
      normalizedEditTarget.id,
      targetedPrompt
    );
  }

  if (result.imageUrl || result.videoUrl) {
    if (isAnimationStep) {
      const builds = normalizeMediaBuilds(slide);
      const plannedCell = Array.isArray(slide.geminiImageCells)
        ? slide.geminiImageCells.find((cell) => cell.id === buildId)
        : null;

      if (result.imageUrl && hasProtectedVideoMedia(slide)) {
        // A still-image request must never replace or reorder an existing
        // Gemini video sequence. Keep the captured image outside playback.
        slide.generatedMedia = [
          ...(Array.isArray(slide.generatedMedia) ? slide.generatedMedia : []),
          {
            id: buildId || `image_build_${Date.now()}`,
            mediaType: "image",
            imageUrl: result.imageUrl,
            source: "gemini-image-chat",
            generationStatus: "generated-pending-qa",
            qaStatus: "pending",
            generatedAt: new Date().toISOString(),
            excludedFromPlayback: "protected-video"
          }
        ];
      } else if (plannedCell && result.imageUrl) {
        plannedCell.status = "generated-pending-qa";
        plannedCell.qaStatus = "pending";
        plannedCell.outputImageUrl = result.imageUrl;
        plannedCell.generatedAt = new Date().toISOString();
        plannedCell.qa = {
          status: "pending",
          generatedAt: plannedCell.generatedAt,
          reason: "Generated image is withheld from playback until technical and visual QA approval."
        };
        replaceSlideContents(slide, syncQaApprovedGeminiSequence(slide));
      } else {
        const nextVersion = builds.length + 1;
        const kind = result.videoUrl ? "video" : "image";
        const stepLabel = `Build ${nextVersion}: ${normalizedEditTarget.label || "Custom Edit"}`;
        const generatedEntry = {
          id: buildId || `${kind}_build_${Date.now()}`,
          version: nextVersion,
          kind,
          mediaType: kind,
          label: stepLabel,
          imageUrl: result.imageUrl || slide.imageUrl,
          ...(result.videoUrl
            ? {
                videoUrl: result.videoUrl,
                posterUrl: result.posterUrl || slide.imageUrl,
                protected: true,
                source: "gemini-video"
              }
            : {
                source: "gemini-image-chat",
                generationStatus: "generated-pending-qa",
                qaStatus: "pending"
              })
        };
        if (kind === "video") {
          builds.push(generatedEntry);
          slide.progressiveBuilds = builds.map((build, index) => ({
            ...build,
            version: index + 1
          }));
          slide.hasProgressiveBuilds = true;
          slide.serialAnimation = {
            totalBuildSteps: slide.progressiveBuilds.length,
            autoAdvanceDelayMs: slide.serialAnimation?.autoAdvanceDelayMs || 3200,
            serialSteps: slide.progressiveBuilds.map((build, index) => ({
              step: index + 1,
              buildId: build.id,
              title: build.label,
              componentIds: [build.id],
              targetBounds: build.targetBounds || normalizedEditTarget.bounds,
              revealType: isVideoMedia(build) ? "play-video" : "crossfade"
            }))
          };
        } else {
          slide.geminiImageCells = [
            ...(Array.isArray(slide.geminiImageCells) ? slide.geminiImageCells : []),
            {
              id: generatedEntry.id,
              order: (slide.geminiImageCells?.length || 0) + 1,
              kind: "image",
              mediaType: "image",
              source: "gemini-image-chat",
              label: generatedEntry.label,
              fullCanvas: true,
              cumulative: true,
              prompt: promptText,
              status: "generated-pending-qa",
              qaStatus: "pending",
              outputImageUrl: result.imageUrl,
              sourceImageUrl: slide.imageUrl,
              generatedAt: new Date().toISOString(),
              qa: {
                status: "pending",
                reason: "Generated image is withheld from playback until technical and visual QA approval."
              }
            }
          ];
          replaceSlideContents(slide, syncQaApprovedGeminiSequence(slide));
        }
      }
    } else {
      if (result.imageUrl) slide.imageUrl = result.imageUrl;
    }
    await saveManifestFile(manifestPath, manifest);
  }

  return {
    ...result,
    isAnimationStep,
    editTarget: normalizedEditTarget,
    qaRequired: Boolean(result.imageUrl && isAnimationStep),
    slide
  };
}

export async function reviewGeneratedBuildAsset({
  decksDir = DECKS_DIR,
  publicDir = path.dirname(decksDir),
  deckId,
  slideNum,
  buildId,
  imageUrl = null,
  imagePath = null,
  approved,
  visualChecks = null,
  reviewer = "presentation-agent",
  notes = ""
}) {
  const sNum = Number.parseInt(slideNum, 10);
  const { manifestPath, manifest } = await readManifest(decksDir, deckId);
  const slide = manifest.slides.find((candidate) => candidate.number === sNum);
  if (!slide) {
    const error = new Error(`Slide ${slideNum} not found.`);
    error.statusCode = 404;
    throw error;
  }
  if (hasProtectedVideoMedia(slide)) {
    const error = new Error("Protected video slides cannot be replaced by a still-image QA approval.");
    error.statusCode = 409;
    throw error;
  }

  const cell = Array.isArray(slide.geminiImageCells)
    ? slide.geminiImageCells.find((candidate) => candidate.id === buildId)
    : null;
  if (!cell) {
    const error = new Error(`Gemini image cell ${buildId} not found.`);
    error.statusCode = 404;
    throw error;
  }

  const requestedAsset = imageUrl || imagePath || cell.outputImageUrl;
  if (!requestedAsset) {
    const error = new Error("Generate or attach an image before recording QA.");
    error.statusCode = 400;
    throw error;
  }
  const normalizedImageUrl = publicAssetUrl(publicDir, requestedAsset);
  const outputPath = resolvePublicAssetPath(publicDir, normalizedImageUrl);
  const sourcePath = resolvePublicAssetPath(
    publicDir,
    cell.sourceImageUrl || slide.imageUrl
  );
  const technicalQa = await validateGeneratedSlideImage({ outputPath, sourcePath });
  const duplicateCell = slide.geminiImageCells.find(
    (candidate) =>
      candidate.id !== cell.id &&
      (candidate.outputImageUrl === normalizedImageUrl ||
        (technicalQa.sha256 && candidate.qa?.technical?.sha256 === technicalQa.sha256))
  );
  technicalQa.checks.push({
    id: "unique-build-image",
    passed: !duplicateCell,
    detail: duplicateCell
      ? `Matches generated build ${duplicateCell.id}.`
      : "Generated build is distinct from the other cells in this sequence."
  });
  technicalQa.passed = technicalQa.checks.every((check) => check.passed);
  const visualQa = validateVisualQaChecklist(visualChecks);
  const reviewedAt = new Date().toISOString();

  if (approved === true && (!technicalQa.passed || !visualQa.passed)) {
    const error = new Error(
      "Generated image failed QA and was not added to the click sequence."
    );
    error.statusCode = 422;
    error.qa = { technical: technicalQa, visual: visualQa };
    throw error;
  }

  cell.outputImageUrl = normalizedImageUrl;
  cell.generatedAt = cell.generatedAt || reviewedAt;
  cell.qaStatus = approved === true ? "approved" : "rejected";
  cell.status = approved === true ? "approved" : "generated-rejected";
  cell.qa = {
    status: cell.qaStatus,
    reviewedAt,
    reviewer: String(reviewer || "presentation-agent").slice(0, 120),
    notes: String(notes || "").slice(0, 2_000),
    technical: technicalQa,
    visual: visualQa
  };

  const synchronized = syncQaApprovedGeminiSequence(slide);
  if (synchronized.animationPlan) {
    synchronized.animationPlan = {
      ...synchronized.animationPlan,
      approvedCellCount: synchronized.progressiveBuilds?.length || 0,
      qaRequired: true
    };
  }
  replaceSlideContents(slide, synchronized);
  await saveManifestFile(manifestPath, manifest);

  return {
    success: true,
    approved: approved === true,
    qa: cell.qa,
    build: slide.geminiImageCells.find((candidate) => candidate.id === buildId),
    slide
  };
}

export function createApp({
  publicDir = PUBLIC_DIR,
  decksDir = DECKS_DIR
} = {}) {
  const app = express();

  app.use(express.json({ limit: "2mb" }));

  // Prevent crawlers from indexing, caching, or following any API endpoints,
  // and block cross-origin / drive-by browser requests to state-changing routes.
  app.use("/api", (req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");

    if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
      const secFetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
      if (secFetchSite === "cross-site") {
        return res.status(403).json({
          error: "Cross-site API requests are not permitted."
        });
      }

      const origin = req.headers.origin;
      if (origin) {
        try {
          const originUrl = new URL(origin);
          const reqHost = String(req.headers.host || "").toLowerCase();
          const isLoopbackOrigin = ["localhost", "127.0.0.1", "[::1]"].includes(
            originUrl.hostname.toLowerCase()
          );
          const isLoopbackHost =
            reqHost.startsWith("localhost") ||
            reqHost.startsWith("127.0.0.1") ||
            reqHost.startsWith("[::1]");

          if (originUrl.host.toLowerCase() !== reqHost && !(isLoopbackOrigin && isLoopbackHost)) {
            return res.status(403).json({
              error: "Cross-origin API requests are not permitted."
            });
          }
        } catch {
          return res.status(403).json({
            error: "Invalid Origin header."
          });
        }
      }
    }

    next();
  });

  // Legacy URL fallback: if /decks/:deckId/... is requested without unit prefix or uses an alias,
  // rewrite to canonical /decks/:unitId/:deckId/...
  app.use("/decks", async (req, res, next) => {
    const parts = req.url.split("/").filter(Boolean);
    if (parts.length >= 1) {
      if (DECK_ALIASES[parts[0]]) {
        const targetId = DECK_ALIASES[parts[0]];
        const loc = await findDeckLocation(decksDir, targetId);
        const rest = parts.slice(1).join("/");
        req.url = loc && loc.unitId ? `/${loc.unitId}/${targetId}/${rest}` : `/${targetId}/${rest}`;
      } else if (parts.length >= 2 && DECK_ALIASES[parts[1]]) {
        parts[1] = DECK_ALIASES[parts[1]];
        req.url = `/${parts.join("/")}`;
      } else if (parts.length >= 2) {
        const potentialDeckId = parts[0];
        const isKnownUnit = KNOWN_SLIDE_SETS.some((s) => s.id === potentialDeckId);
        if (!isKnownUnit) {
          const loc = await findDeckLocation(decksDir, potentialDeckId);
          if (loc && loc.unitId) {
            req.url = `/${loc.unitId}${req.url}`;
          }
        }
      }
    }
    next();
  });

  // Helper to resolve origin for canonical/OG URLs in shareable `.html` deck pages
  function resolveRequestOrigin(req) {
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.get("host") || "").split(",")[0].trim();
    return host ? `${proto}://${host}` : "";
  }

  async function buildSlideSetsDirectoryData() {
    try {
      await fs.mkdir(decksDir, { recursive: true });
    } catch (err) {
      if (err.code !== "EROFS" && err.code !== "EEXIST") throw err;
    }

    const convertedMap = await scanAllDecks(decksDir);
    const slideSets = [];
    const usedDeckIds = new Set();

    for (const setCfg of KNOWN_SLIDE_SETS) {
      const setDecks = [];

      // 1. Existing converted decks in decksDir
      for (const [dId, { manifest, unitId, deckDir }] of convertedMap.entries()) {
        const assignedUnit = manifest.slideSet || unitId || inferSlideSetId(dId, manifest);
        if (assignedUnit === setCfg.id) {
          const shareMeta = computeDeckShareMetadata(manifest, {
            unitId: unitId || setCfg.id,
            deckDir
          });
          setDecks.push({
            id: manifest.id,
            title: formatDisplayTitle(manifest.title || manifest.id, manifest.id || dId),
            totalSlides: manifest.totalSlides || manifest.slides?.length || 0,
            isExtracted: true,
            ...shareMeta
          });
          usedDeckIds.add(dId);
          usedDeckIds.add(manifest.id);
        }
      }

      // 2. Source sequence directory in KNOWN_OUTPUT_DIR for any additional decks
      if (setCfg.folder) {
        try {
          const folderPath = path.join(KNOWN_OUTPUT_DIR, setCfg.folder);
          const folderStat = await fs.stat(folderPath).catch(() => null);
          if (folderStat && folderStat.isDirectory()) {
            const files = await fs.readdir(folderPath);
            for (const file of files) {
              if (!file.endsWith(".pptx")) continue;
              if (!file.startsWith("Lesson_") && !file.startsWith("Classic_")) continue;
              const baseId = path.basename(file, ".pptx");
              const dId = setCfg.id === "ecology_atmosphere_classic" && !baseId.startsWith("Classic_") ? `Classic_${baseId}` : baseId;

              const lessonMatch = baseId.match(/Lesson_0?(\d+)/i);
              const lessonNum = lessonMatch ? parseInt(lessonMatch[1], 10) : null;
              const hasExistingLesson = lessonNum !== null && setDecks.some((d) => {
                const m = d.id.match(/Lesson_0?(\d+)/i) || d.title.match(/^0?(\d+)\./);
                return m && parseInt(m[1], 10) === lessonNum;
              });

              if (!hasExistingLesson && !usedDeckIds.has(dId) && !setDecks.some((d) => d.id === dId)) {
                const shareMeta = computeDeckShareMetadata({ id: dId, slideSet: setCfg.id }, { unitId: setCfg.id });
                setDecks.push({
                  id: dId,
                  title: formatDisplayTitle(dId, dId),
                  totalSlides: 0,
                  isExtracted: false,
                  ...shareMeta
                });
                usedDeckIds.add(dId);
              }
            }
          }
        } catch {}
      }

      if (setDecks.length > 0) {
        setDecks.sort(
          (a, b) =>
            lessonSortValue(a) - lessonSortValue(b) ||
            a.title.localeCompare(b.title)
        );
        slideSets.push({
          id: setCfg.id,
          title: setCfg.title,
          category: setCfg.category,
          icon: setCfg.icon || "📊",
          description: setCfg.description || "",
          totalLessons: setDecks.length,
          decks: setDecks
        });
      }
    }

    // 3. Any newly created decks whose unitId isn't yet in KNOWN_SLIDE_SETS still appear automatically!
    const extraByUnit = new Map();
    for (const [dId, { manifest, unitId, deckDir }] of convertedMap.entries()) {
      if (usedDeckIds.has(dId) || usedDeckIds.has(manifest.id)) continue;
      const bucketId = manifest.slideSet || unitId || "general";
      if (!extraByUnit.has(bucketId)) extraByUnit.set(bucketId, []);
      const shareMeta = computeDeckShareMetadata(manifest, { unitId: bucketId, deckDir });
      extraByUnit.get(bucketId).push({
        id: manifest.id,
        title: formatDisplayTitle(manifest.title || manifest.id, manifest.id || dId),
        totalSlides: manifest.totalSlides || manifest.slides?.length || 0,
        isExtracted: true,
        ...shareMeta
      });
    }
    for (const [unitKey, decksList] of extraByUnit.entries()) {
      decksList.sort((a, b) => lessonSortValue(a) - lessonSortValue(b) || a.title.localeCompare(b.title));
      slideSets.push({
        id: unitKey,
        title: unitKey.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        category: "Other Decks",
        icon: "📑",
        description: "Additional interactive slide decks.",
        totalLessons: decksList.length,
        decks: decksList
      });
    }

    const defaultSlideSetId =
      slideSets.find((s) => s.id === "cell_biology")?.id ||
      slideSets[0]?.id ||
      null;
    const defaultDeckId =
      slideSets.find((s) => s.id === defaultSlideSetId)?.decks[0]?.id ||
      slideSets[0]?.decks[0]?.id ||
      null;

    return { slideSets, defaultSlideSetId, defaultDeckId, convertedMap };
  }

  // Shareable `.html` sub-URL directory (`/slides` & `/slides/index.html`)
  app.get(["/slides", "/slides/", "/slides/index.html"], async (req, res) => {
    try {
      const { slideSets } = await buildSlideSetsDirectoryData();
      const html = renderDeckDirectoryHtml(slideSets, { origin: resolveRequestOrigin(req) });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
      return res.send(html);
    } catch (error) {
      return res.status(500).send(`Failed to build slide deck directory: ${error.message}`);
    }
  });

  // Dedicated shareable `.html` sub-web address for every slide deck (existing & newly built)
  async function handleDeckShareHtmlRoute(req, res) {
    try {
      const convertedMap = await scanAllDecks(decksDir);
      const matched = resolveDeckBySharePath(convertedMap, req.path);
      if (!matched) {
        res.status(404).setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Slide Deck Not Found · Vibe Deck Agent</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:48px 24px;background:#f8fafc;color:#0f2942;text-align:center}a{color:#4f46e5;font-weight:700}</style></head><body><h1>Slide deck not found</h1><p>No presentation matched <code>${String(req.path).replace(/</g, "&lt;")}</code>.</p><p><a href="/slides/index.html">Browse all shareable slide deck links →</a></p></body></html>`);
      }

      const indexHtml = await fs.readFile(path.join(publicDir, "index.html"), "utf8");
      const html = renderDeckShareHtml(indexHtml, matched, { origin: resolveRequestOrigin(req) });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
      return res.send(html);
    } catch (error) {
      return res.status(500).send(`Failed to render slide deck page: ${error.message}`);
    }
  }

  app.get("/slides/:unit/:slug.html", handleDeckShareHtmlRoute);
  app.get("/slides/:slug.html", handleDeckShareHtmlRoute);

  app.use(express.static(publicDir));

  // Cloud / Vercel fallback: if a slide image or video under /decks/... is not on local disk
  // (e.g. excluded via .vercelignore), stream it on-demand from the remote deck asset origin
  // or Google Drive (data/gdrive-media-map.json).
  app.use("/decks", async (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const cleanRel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
    const preferGDriveFirst = process.env.GOOGLE_DRIVE_PUBLIC_SHARED === "true";

    if (!preferGDriveFirst) {
      const streamedFromRemote = await streamRemoteDeckAsset(cleanRel, req, res);
      if (streamedFromRemote) return;
    }

    const gdriveMap = await loadGDriveMediaMap();
    const filesMap = gdriveMap?.files || {};
    const candidateKeys = [
      `/decks/${cleanRel}`,
      `decks/${cleanRel}`,
      cleanRel
    ];
    for (const key of candidateKeys) {
      const entry = filesMap[key];
      const fileId = typeof entry === "string" ? entry : entry?.fileId;
      if (fileId) {
        const streamedFromDrive = await streamGoogleDriveFile(fileId, req, res, cleanRel, {
          send404OnMiss: false
        });
        if (streamedFromDrive) return;
      }
    }

    if (preferGDriveFirst) {
      const streamedFromRemote = await streamRemoteDeckAsset(cleanRel, req, res);
      if (streamedFromRemote) return;
    }
    return next();
  });

  app.get("/api/drive-media/:fileId", async (req, res) => {
    return streamGoogleDriveFile(req.params.fileId, req, res, req.query.name || "");
  });

  app.get("/api/agent-pathways", (req, res) => {
    res.json({
      defaultPathway: DEFAULT_AGENT_PATHWAY,
      pathways: AGENT_PATHWAY_OPTIONS
    });
  });

  app.get("/api/decks", async (req, res) => {
    try {
      try {
        await fs.mkdir(decksDir, { recursive: true });
      } catch (err) {
        if (err.code !== "EROFS" && err.code !== "EEXIST") throw err;
      }
      const convertedMap = await scanAllDecks(decksDir);
      const decks = Array.from(convertedMap.values()).map((v) => v.manifest);

      decks.sort(
        (a, b) =>
          lessonSortValue(a) - lessonSortValue(b) ||
          String(a.title).localeCompare(String(a.title))
      );
      const defaultDeckId =
        decks.find((d) => d.id === "Lesson_01_CELL_STRUCTURE")?.id ||
        decks[0]?.id ||
        null;
      res.json({ decks, defaultDeckId });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/slide-sets", async (req, res) => {
    try {
      const { slideSets, defaultSlideSetId, defaultDeckId } = await buildSlideSetsDirectoryData();
      res.json({ slideSets, defaultSlideSetId, defaultDeckId });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/decks/:deckId", async (req, res) => {
    try {
      const { manifest, unitId, deckDir } = await readManifest(decksDir, req.params.deckId);
      const shareMeta = computeDeckShareMetadata(manifest, {
        unitId: unitId || manifest.slideSet || null,
        deckDir
      });
      res.json({ ...manifest, ...shareMeta });
    } catch (error) {
      try {
        const autoExtracted = await tryAutoExtractDeck(req.params.deckId, decksDir);
        if (autoExtracted) {
          const shareMeta = computeDeckShareMetadata(autoExtracted, {
            unitId: autoExtracted.slideSet || null
          });
          return res.json({ ...autoExtracted, ...shareMeta });
        }
      } catch (extractErr) {
        console.warn(`[Server] Auto-extract failed for ${req.params.deckId}:`, extractErr);
      }
      res.status(error.statusCode || 404).json({ error: "Deck not found" });
    }
  });

  app.post("/api/decks/:deckId/reorder-slides", async (req, res) => {
    try {
      const { order, fromIndex, toIndex } = req.body;
      const { manifestPath, manifest } = await readManifest(decksDir, req.params.deckId);
      const originalSlides = manifest.slides || [];

      let reorderedSlides = [];

      if (Number.isInteger(fromIndex) && Number.isInteger(toIndex)) {
        if (fromIndex < 0 || fromIndex >= originalSlides.length || toIndex < 0 || toIndex >= originalSlides.length) {
          return res.status(400).json({ error: `Indices out of range: fromIndex=${fromIndex}, toIndex=${toIndex}` });
        }
        reorderedSlides = [...originalSlides];
        const [moved] = reorderedSlides.splice(fromIndex, 1);
        reorderedSlides.splice(toIndex, 0, moved);
      } else if (Array.isArray(order) && order.length > 0) {
        if (order.length !== originalSlides.length) {
          return res.status(400).json({
            error: `Order array length (${order.length}) must match slide count (${originalSlides.length}).`
          });
        }
        const slideMap = new Map();
        originalSlides.forEach((slide) => {
          slideMap.set(Number(slide.number), slide);
        });
        const seen = new Set();
        for (const num of order) {
          const parsedNum = Number(num);
          if (!slideMap.has(parsedNum)) {
            return res.status(400).json({ error: `Slide number ${num} does not exist in deck.` });
          }
          if (seen.has(parsedNum)) {
            return res.status(400).json({ error: `Duplicate slide number ${num} in order array.` });
          }
          seen.add(parsedNum);
          reorderedSlides.push(slideMap.get(parsedNum));
        }
      } else {
        return res.status(400).json({ error: "Either 'fromIndex' and 'toIndex' numbers or an 'order' array of slide numbers is required." });
      }

      reorderedSlides.forEach((slide, index) => {
        const oldNum = slide.number;
        const newNum = index + 1;
        slide.number = newNum;
        if (typeof slide.title === "string" && new RegExp(`^Slide\\s+${oldNum}$`, "i").test(slide.title.trim())) {
          slide.title = `Slide ${newNum}`;
        }
      });

      manifest.slides = reorderedSlides;
      manifest.totalSlides = reorderedSlides.length;

      await saveManifestFile(manifestPath, manifest);
      res.json({ success: true, manifest });
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ error: "Deck not found" });
      }
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideNum/toggle-hide", async (req, res) => {
    try {
      const { manifestPath, manifest } = await readManifest(decksDir, req.params.deckId);
      const slideNum = Number(req.params.slideNum);
      const slide = (manifest.slides || []).find((s) => Number(s.number) === slideNum);
      if (!slide) {
        return res.status(404).json({ error: `Slide number ${slideNum} not found in deck.` });
      }

      slide.hidden = !slide.hidden;
      await saveManifestFile(manifestPath, manifest);
      res.json({ success: true, manifest, slideNum: slide.number, hidden: slide.hidden });
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ error: "Deck not found" });
      }
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.delete("/api/decks/:deckId/slides/:slideNum", async (req, res) => {
    try {
      const { manifestPath, manifest } = await readManifest(decksDir, req.params.deckId);
      const slideNum = Number(req.params.slideNum);
      const slides = manifest.slides || [];
      const slideIndex = slides.findIndex((s) => Number(s.number) === slideNum);
      if (slideIndex === -1) {
        return res.status(404).json({ error: `Slide number ${slideNum} not found in deck.` });
      }

      if (slides.length <= 1) {
        return res.status(400).json({ error: "Cannot delete the only remaining slide in the deck." });
      }

      const [deletedSlide] = slides.splice(slideIndex, 1);

      slides.forEach((slide, index) => {
        const oldNum = slide.number;
        const newNum = index + 1;
        slide.number = newNum;
        if (typeof slide.title === "string" && new RegExp(`^Slide\\s+${oldNum}$`, "i").test(slide.title.trim())) {
          slide.title = `Slide ${newNum}`;
        }
      });

      manifest.slides = slides;
      manifest.totalSlides = slides.length;

      await saveManifestFile(manifestPath, manifest);
      res.json({ success: true, manifest, deletedSlideNum: slideNum, totalSlides: slides.length });
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ error: "Deck not found" });
      }
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideNum/revise", async (req, res) => {
    try {
      const result = await runRevision({
        decksDir,
        deckId: req.params.deckId,
        slideNum: req.params.slideNum,
        promptText: req.body.promptText,
        componentId: req.body.componentId,
        editTarget: req.body.editTarget,
        pathway: req.body.pathway,
        buildId: req.body.buildId,
        isAnimationStep: req.body.isAnimationStep !== false,
        dispatch: req.body.dispatch !== false
      });
      res.json(result);
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideNum/revert", async (req, res) => {
    try {
      const { manifestPath, manifest } = await readManifest(
        decksDir,
        req.params.deckId
      );
      const sNum = Number.parseInt(req.params.slideNum, 10);
      const slide = manifest.slides.find((candidate) => candidate.number === sNum);

      if (!slide) {
        return res.status(404).json({ error: `Slide ${req.params.slideNum} not found` });
      }

      const { versionId, imageUrl } = req.body;
      const targetVersion =
        slide.history?.find((v) => v.id === versionId || v.imageUrl === imageUrl) ||
        (versionId === "original" || versionId === "ver_orig"
          ? { imageUrl: slide.originalImageUrl || slide.imageUrl }
          : null);

      const restoredUrl = targetVersion?.imageUrl || imageUrl || slide.originalImageUrl || slide.imageUrl;
      if (restoredUrl) {
        slide.imageUrl = restoredUrl;
        await saveManifestFile(manifestPath, manifest);
      }

      res.json({ success: true, restoredUrl, slide });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideNum/clear-sequence", async (req, res) => {
    try {
      const { manifestPath, manifest } = await readManifest(decksDir, req.params.deckId);
      const sNum = Number.parseInt(req.params.slideNum, 10);
      const slide = manifest.slides.find((candidate) => candidate.number === sNum);

      if (!slide) {
        return res.status(404).json({ error: `Slide ${req.params.slideNum} not found` });
      }

      const clearedSlide = removeGeneratedImageBuildsPreservingVideo(slide);
      Object.keys(slide).forEach((key) => delete slide[key]);
      Object.assign(slide, clearedSlide);

      await saveManifestFile(manifestPath, manifest);

      res.json({ success: true, slide });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  // Backward-compatible Gemini image endpoint. The generic revision route above
  // is used by the current sidebar and defaults to this pathway.
  app.post(
    "/api/decks/:deckId/slides/:slideNum/generate-gemini-image",
    async (req, res) => {
      try {
        const result = await runRevision({
          decksDir,
          deckId: req.params.deckId,
          slideNum: req.params.slideNum,
          promptText: req.body.promptText,
          componentId: req.body.componentId,
          editTarget: req.body.editTarget,
          pathway: AGENT_PATHWAYS.GEMINI_IMAGE_CHAT,
          dispatch: req.body.dispatch !== false
        });
        res.json(result);
      } catch (error) {
        res.status(error.statusCode || 500).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/decks/:deckId/slides/:slideNum/builds/:buildId/generate",
    async (req, res) => {
      try {
        const { manifest } = await readManifest(decksDir, req.params.deckId);
        const sNum = Number.parseInt(req.params.slideNum, 10);
        const slide = manifest.slides.find((candidate) => candidate.number === sNum);
        const cell = slide?.geminiImageCells?.find(
          (candidate) => candidate.id === req.params.buildId
        );
        if (!slide) {
          return res.status(404).json({ error: `Slide ${req.params.slideNum} not found` });
        }
        if (!cell || !cell.prompt) {
          return res.status(404).json({ error: `Gemini image cell ${req.params.buildId} not found` });
        }

        const result = await runRevision({
          decksDir,
          deckId: manifest.id,
          slideNum: sNum,
          promptText: cell.prompt,
          componentId: cell.id,
          editTarget: {
            type: "slide",
            id: "slide",
            label: cell.label
          },
          pathway: AGENT_PATHWAYS.GEMINI_IMAGE_CHAT,
          buildId: cell.id,
          isAnimationStep: true,
          dispatch: req.body.dispatch !== false
        });
        res.json(result);
      } catch (error) {
        res.status(error.statusCode || 500).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/decks/:deckId/slides/:slideNum/builds/:buildId/qa",
    async (req, res) => {
      try {
        if (typeof req.body.approved !== "boolean") {
          return res.status(400).json({ error: "approved must be true or false." });
        }
        const result = await reviewGeneratedBuildAsset({
          decksDir,
          publicDir,
          deckId: req.params.deckId,
          slideNum: req.params.slideNum,
          buildId: req.params.buildId,
          imageUrl: req.body.imageUrl,
          imagePath: req.body.imagePath,
          approved: req.body.approved,
          visualChecks: req.body.visualChecks,
          reviewer: req.body.reviewer,
          notes: req.body.notes
        });
        res.json(result);
      } catch (error) {
        res.status(error.statusCode || 500).json({
          error: error.message,
          ...(error.qa ? { qa: error.qa } : {})
        });
      }
    }
  );

  app.post(
    "/api/decks/:deckId/slides/:slideNum/edit-component",
    async (req, res) => {
      try {
        const { manifestPath, manifest } = await readManifest(
          decksDir,
          req.params.deckId
        );
        const sNum = Number.parseInt(req.params.slideNum, 10);
        const slide = manifest.slides.find((candidate) => candidate.number === sNum);

        if (!slide) {
          return res.status(404).json({ error: `Slide ${req.params.slideNum} not found` });
        }

        if (Array.isArray(req.body.serialSteps) && slide.serialAnimation) {
          slide.serialAnimation.serialSteps = req.body.serialSteps;
          slide.serialAnimation.totalBuildSteps = req.body.serialSteps.length;
        }

        await saveManifestFile(manifestPath, manifest);

        const agentResult = await runRevision({
          decksDir,
          deckId: manifest.id,
          slideNum: sNum,
          promptText: req.body.editPrompt,
          componentId: req.body.componentId,
          editTarget: req.body.editTarget,
          pathway: req.body.pathway,
          dispatch: req.body.dispatch !== false
        });

        res.json({ success: true, slide, agentResult });
      } catch (error) {
        res.status(error.statusCode || 500).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/decks/:deckId/slides/:slideNum/revise-notebooklm",
    async (req, res) => {
      try {
        const result = await runRevision({
          decksDir,
          deckId: req.params.deckId,
          slideNum: req.params.slideNum,
          promptText: req.body.revisionPrompt,
          componentId: req.body.componentId,
          editTarget: req.body.editTarget,
          pathway: AGENT_PATHWAYS.NOTEBOOKLM_SLIDE_REVISION
        });
        res.json(result);
      } catch (error) {
        res.status(error.statusCode || 500).json({ error: error.message });
      }
    }
  );

  app.post("/api/decks/:deckId/slides/:slideNum/bounds", async (req, res) => {
    try {
      const { manifestPath, manifest } = await readManifest(
        decksDir,
        req.params.deckId
      );
      const sNum = Number.parseInt(req.params.slideNum, 10);
      const slide = manifest.slides.find((candidate) => candidate.number === sNum);

      if (!slide) {
        return res.status(404).json({ error: `Slide ${req.params.slideNum} not found` });
      }

      if (Array.isArray(req.body.interactiveCells)) {
        slide.interactiveCells = req.body.interactiveCells.map((cell) => ({
          ...cell,
          locked: true,
          provenance: cell.provenance || "user-adjusted"
        }));
        if (slide.interactiveCells.length > 0) {
          slide.isInteractive = true;
          if (!slide.interactiveType) {
            slide.interactiveType = "question_reveal";
          }
        } else {
          delete slide.interactiveCells;
          slide.isInteractive = false;
          slide.interactiveType = null;
          delete slide.serialAnimation;
        }
      } else if (req.body.cellId && req.body.bounds && slide.interactiveCells) {
        const cell = slide.interactiveCells.find(
          (candidate) => candidate.id === req.body.cellId
        );
        if (cell) {
          const previousBounds = cell.answerBounds;
          cell.answerBounds = { ...req.body.bounds };
          if (Array.isArray(cell.answerRegions) && previousBounds) {
            const sameBounds = (left, right) =>
              ["x", "y", "w", "h"].every(
                (key) => Number(left?.[key]) === Number(right?.[key])
              );
            cell.answerRegions = cell.answerRegions.map((region) =>
              sameBounds(region, previousBounds) ? { ...req.body.bounds } : region
            );
          }
          cell.locked = true;
          cell.provenance = "user-adjusted";
        }
      }

      await saveManifestFile(manifestPath, manifest);
      res.json({ success: true, slide });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.get("/api/decks/:deckId/notes", async (req, res) => {
    try {
      const { manifest } = await readManifest(decksDir, req.params.deckId);
      const notesBySlide = {};
      for (const slide of manifest.slides || []) {
        const text = typeof slide.speakerNotes === "string"
          ? slide.speakerNotes
          : typeof slide.notes === "string"
            ? slide.notes
            : "";
        notesBySlide[String(slide.number)] = {
          speakerNotes: text,
          notesUpdatedAt: slide.notesUpdatedAt || null
        };
      }
      res.json({
        success: true,
        deckId: manifest.id || req.params.deckId,
        notesBySlide
      });
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ error: "Deck not found" });
      }
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  const handleSaveSlideNotes = async (req, res) => {
    try {
      const { manifestPath, manifest } = await readManifest(decksDir, req.params.deckId);
      const sNum = Number.parseInt(req.params.slideNum, 10);
      if (!Number.isInteger(sNum) || sNum < 1) {
        return res.status(400).json({ error: `Invalid slide number: ${req.params.slideNum}` });
      }

      const slide = (manifest.slides || []).find((candidate) => Number(candidate.number) === sNum);
      if (!slide) {
        return res.status(404).json({ error: `Slide ${req.params.slideNum} not found` });
      }

      const rawNotes = req.body?.speakerNotes !== undefined ? req.body.speakerNotes : req.body?.notes;
      if (typeof rawNotes !== "string") {
        return res.status(400).json({ error: "speakerNotes (or notes) string is required." });
      }
      if (rawNotes.length > 50000) {
        return res.status(400).json({ error: "Presenter notes exceed the 50,000 character limit." });
      }

      const normalizedNotes = rawNotes.replace(/\r\n/g, "\n");
      const notesUpdatedAt = new Date().toISOString();
      slide.speakerNotes = normalizedNotes;
      slide.notes = normalizedNotes;
      slide.notesUpdatedAt = notesUpdatedAt;

      const persistedToDisk = await saveManifestFile(manifestPath, manifest);
      res.json({
        success: true,
        persistedToDisk,
        deckId: manifest.id || req.params.deckId,
        slideNum: slide.number,
        speakerNotes: normalizedNotes,
        notes: normalizedNotes,
        notesUpdatedAt
      });
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ error: "Deck not found" });
      }
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  };

  app.post("/api/decks/:deckId/slides/:slideNum/notes", handleSaveSlideNotes);
  app.put("/api/decks/:deckId/slides/:slideNum/notes", handleSaveSlideNotes);

  app.post("/api/convert", async (req, res) => {
    try {
      const { pptxPath } = req.body;
      const pathway = normalizeAgentPathway(req.body.pathway);
      if (!pptxPath) {
        return res.status(400).json({ error: "pptxPath is required" });
      }

      const stat = await fs.stat(pptxPath);
      if (stat.isDirectory()) {
        const files = await fs.readdir(pptxPath);
        const pptxFiles = files.filter((file) => file.endsWith(".pptx")).sort();
        const manifests = [];
        for (const file of pptxFiles) {
          const manifest = await extractPptxDeck(
            path.join(pptxPath, file),
            decksDir
          );
          const enrichedManifest = await generateSlideInteractivity(manifest.id, decksDir, { pathway });
          manifests.push(enrichedManifest || manifest);
        }
        return res.json({
          success: true,
          pathway,
          count: manifests.length,
          decks: manifests
        });
      }

      const manifest = await extractPptxDeck(pptxPath, decksDir);
      const enrichedManifest = await generateSlideInteractivity(manifest.id, decksDir, { pathway });
      res.json({ success: true, pathway, deck: enrichedManifest || manifest });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/powerpoint/status", async (req, res) => {
    try {
      const available = await isPowerPointAvailable();
      res.json({
        available,
        platform: process.platform,
        provider: "Microsoft PowerPoint Scripting & PDFKit Vector Engine"
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/powerpoint/ingest", async (req, res) => {
    try {
      const { pptxPath, deckId, scale, forcePowerPointRender, extractAnimations } = req.body;
      if (!pptxPath) {
        return res.status(400).json({ error: "pptxPath is required" });
      }

      const manifest = await ingestPowerPointDeck(pptxPath, decksDir, {
        deckId,
        scale: Number(scale) || 2.0,
        forcePowerPointRender: Boolean(forcePowerPointRender),
        extractAnimations: extractAnimations !== false
      });

      res.json({
        success: true,
        deck: manifest,
        message: `Successfully ingested ${manifest.totalSlides} slides with animation stages.`
      });
    } catch (error) {
      console.error("[Server] PowerPoint ingestion failed:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/agent/status", async (req, res) => {
    try {
      const convertedMap = await scanAllDecks(decksDir);
      let totalSlides = 0;
      let totalAnalyzed = 0;
      let totalPlannedCells = 0;
      let totalApprovedCells = 0;
      let totalApprovedSlides = 0;
      let totalVideoSlides = 0;
      let totalStarterSlides = 0;
      let totalQuestionSlides = 0;
      const decksSummary = [];

      for (const [deckId, { manifest, deckDir }] of Array.from(convertedMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
        const analysisDir = path.join(deckDir, "analysis");

        let analyzedSlideNums = new Set();
        try {
          const sidecarFiles = await fs.readdir(analysisDir);
          for (const file of sidecarFiles) {
            const m = file.match(/^slide_(\d+)\.json$/);
            if (m) analyzedSlideNums.add(Number(m[1]));
          }
        } catch {}

        const slides = [];
        for (const slide of manifest.slides || []) {
          totalSlides += 1;
          const isVideo = hasProtectedVideoMedia(slide);
          const isStarter = isSixBoxStarterQuestionSlide(slide);
          const isQuestion = Boolean(slide.interactiveCells && slide.interactiveCells.length > 0 && !isStarter);
          if (isVideo) totalVideoSlides += 1;
          if (isStarter) totalStarterSlides += 1;
          if (isQuestion) totalQuestionSlides += 1;

          const isAnalyzed = analyzedSlideNums.has(slide.number) || Boolean(slide.agentAnalysis?.slideDecomposition);
          if (isAnalyzed) totalAnalyzed += 1;

          const cells = Array.isArray(slide.geminiImageCells) ? slide.geminiImageCells : [];
          totalPlannedCells += cells.length;
          const approvedCellsCount = cells.filter((c) => c.qaStatus === "approved").length;
          totalApprovedCells += approvedCellsCount;

          const isFullyApproved = Boolean(slide.hasProgressiveBuilds && Array.isArray(slide.progressiveBuilds) && slide.progressiveBuilds.length > 0);
          if (isFullyApproved) totalApprovedSlides += 1;

          slides.push({
            number: slide.number,
            title: slide.title || slide.gridTitle || `Slide ${slide.number}`,
            imageUrl: slide.imageUrl,
            isVideo,
            isStarter,
            isQuestion,
            isAnalyzed,
            isFullyApproved,
            strategy: slide.animationPlan?.strategy || (isVideo ? "protected-video" : isStarter ? "starter-qa-grid" : "none"),
            cells: cells.map((c) => ({
              id: c.id,
              order: c.order,
              label: c.label,
              qaStatus: c.qaStatus || "not-started",
              outputImageUrl: c.outputImageUrl || null
            })),
            progressiveBuilds: Array.isArray(slide.progressiveBuilds) ? slide.progressiveBuilds : []
          });
        }

        decksSummary.push({
          id: manifest.id,
          title: manifest.title,
          slideCount: manifest.slides?.length || 0,
          analyzedCount: slides.filter((s) => s.isAnalyzed).length,
          approvedSlidesCount: slides.filter((s) => s.isFullyApproved).length,
          slides
        });
      }

      let runnerProgress = null;
      try {
        runnerProgress = JSON.parse(await fs.readFile("/private/tmp/pptpresentationtowebagent-gemini-progress.json", "utf8"));
      } catch {}

      res.json({
        success: true,
        stats: {
          totalDecks: decksSummary.length,
          totalSlides,
          totalAnalyzed,
          totalPlannedCells,
          totalApprovedCells,
          totalApprovedSlides,
          totalVideoSlides,
          totalStarterSlides,
          totalQuestionSlides,
          pendingCells: totalPlannedCells - totalApprovedCells
        },
        decks: decksSummary,
        runnerProgress
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/analytics/phase-definitions", (_req, res) => {
    res.json({
      success: true,
      benchmarks: LESSON_PHASE_BENCHMARKS,
      phases: LESSON_PHASES
    });
  });

  app.get("/api/analytics/timetable", (req, res) => {
    try {
      const weekId = req.query.weekId ? String(req.query.weekId) : "year11-week-4";
      const timetable = getWeekTimetable(weekId);
      res.json({
        success: true,
        ...timetable
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/analytics/lesson/:lessonId", (req, res) => {
    try {
      const lessonId = req.params.lessonId;
      const weekId = req.query.weekId ? String(req.query.weekId) : null;
      const lessonData = getLessonAnalytics(lessonId, weekId);
      res.json({
        success: true,
        data: lessonData
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  function isAllowedAnalyticsClient(req) {
    const isSimulatedExternal = req.headers["x-test-simulate-external"] === "1";

    // 1. Explicit Antigravity IDE agent or user-authorized automation
    if (
      req.headers["x-antigravity-agent"] === "1" ||
      req.headers["x-allowed-bot"] === "1" ||
      req.query?.allowAgent === "1" ||
      req.body?.allowAgent === true
    ) {
      return true;
    }

    // 2. Test environments (unless testing external bot simulation)
    if (
      !isSimulatedExternal && (
        process.env.NODE_ENV === "test" ||
        process.env.npm_lifecycle_event === "test" ||
        process.argv.some((arg) => arg.includes("test"))
      )
    ) {
      return true;
    }

    // 3. Local development / IDE environment (localhost, 127.0.0.1, ::1)
    if (!isSimulatedExternal) {
      const ip = req.ip || req.connection?.remoteAddress || "";
      const isLocalhost =
        ip === "127.0.0.1" ||
        ip === "::1" ||
        ip === "::ffff:127.0.0.1" ||
        req.hostname === "localhost" ||
        req.headers.host?.startsWith("localhost") ||
        req.headers.host?.startsWith("127.0.0.1");
      if (isLocalhost) {
        return true;
      }
    }

    // 4. Check User-Agent for known search engine crawlers, scrapers, and headless bots
    const ua = String(req.headers["user-agent"] || "").toLowerCase();
    const isBot = /bot|crawl|spider|slurp|facebookexternalhit|twitterbot|baiduspider|ahrefs|semrush|petalbot|dotbot|yandex|bytespider|bingbot|googlebot|headlesschrome|lighthouse|inspect|curl|wget|python-requests/i.test(ua);

    if (isBot) {
      return false;
    }

    return true;
  }

  function shouldEnforceSchedule(req) {
    if (req.body?.bypassSchedule || req.query?.bypassSchedule === "1" || req.headers["x-bypass-schedule"] === "1") {
      return false;
    }
    if (process.env.NODE_ENV === "test" || process.env.npm_lifecycle_event === "test") {
      return false;
    }
    if (process.argv.some((arg) => arg.includes("test"))) {
      return false;
    }
    return true;
  }

  app.post("/api/analytics/session/start", async (req, res) => {
    try {
      if (!isAllowedAnalyticsClient(req)) {
        return res.status(403).json({
          success: false,
          error: "Automated crawler / bot traffic is excluded from slideshow analytics."
        });
      }

      const { deckId, totalSlides, lessonId, lessonGroup, lessonPeriod, lessonTopic, weekId } = req.body || {};
      const safeDeckId = assertSafeDeckId(deckId);

      if (shouldEnforceSchedule(req) && !isWithinLessonTime()) {
        const nextLesson = getNextScheduledLesson();
        return res.status(403).json({
          success: false,
          outsideSchedule: true,
          error: "Outside scheduled lesson times. Analytics recording is automatically paused.",
          nextLesson
        });
      }

      const session = startTrackingSession({
        deckId: safeDeckId,
        totalSlides: totalSlides || 0,
        lessonId,
        lessonGroup,
        lessonPeriod,
        lessonTopic,
        weekId
      });
      res.json({ success: true, session });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/analytics/session/heartbeat", async (req, res) => {
    try {
      if (!isAllowedAnalyticsClient(req)) {
        return res.status(403).json({
          success: false,
          error: "Automated crawler / bot traffic is excluded from slideshow analytics."
        });
      }

      const { sessionId, deckId, slideIndex, slideNumber, dwellMs, phaseKey } = req.body || {};
      const safeDeckId = assertSafeDeckId(deckId);

      if (shouldEnforceSchedule(req) && !isWithinLessonTime()) {
        return res.status(403).json({
          success: false,
          outsideSchedule: true,
          error: "Lesson time has ended. Analytics recording has stopped."
        });
      }

      const record = recordSlideDwell(
        sessionId,
        safeDeckId,
        slideIndex ?? 0,
        slideNumber ?? 1,
        dwellMs ?? 0,
        phaseKey
      );
      res.json({ success: true, record });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/analytics/session/finish", async (req, res) => {
    try {
      if (!isAllowedAnalyticsClient(req)) {
        return res.status(403).json({
          success: false,
          error: "Automated crawler / bot traffic is excluded from slideshow analytics."
        });
      }

      const { sessionId, deckId } = req.body || {};
      const safeDeckId = assertSafeDeckId(deckId);
      const summary = finishTrackingSession(sessionId, safeDeckId);
      res.json({ success: true, summary });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.get("/api/analytics/deck/:deckId", async (req, res) => {
    try {
      const safeDeckId = assertSafeDeckId(req.params.deckId);
      let manifest = { id: safeDeckId, title: safeDeckId, slides: [] };
      try {
        const manifestResult = await readManifest(DECKS_DIR, safeDeckId);
        if (manifestResult && manifestResult.manifest) {
          manifest = manifestResult.manifest;
        }
      } catch (readErr) {
        console.warn(`[Server] Manifest for ${safeDeckId} not found, proceeding with defaults:`, readErr.message);
      }

      const phaseAnalysis = analyzeDeckLessonPhases(manifest);
      const analytics = getDeckAnalytics(safeDeckId) || {
        hasData: false,
        deckId: safeDeckId,
        slides: [],
        phaseBreakdown: [],
        totalSessions: 0,
        totalDurationMs: 0,
        latestSession: null,
        sessions: []
      };

      const slideMetricsMap = new Map();
      if (analytics && Array.isArray(analytics.slides)) {
        analytics.slides.forEach((s) => slideMetricsMap.set(s.slideNumber, s));
      }

      const enhancedSlides = (phaseAnalysis.slides || []).map((s) => {
        const metric = slideMetricsMap.get(s.slideNumber);
        return {
          ...s,
          totalDwellMs: metric ? metric.totalDwellMs : 0,
          formattedDwell: metric ? metric.formattedDwell : "0m 00s",
          visitCount: metric ? metric.visitCount : 0
        };
      });

      const totalTrackedMs = analytics.totalDurationMs || 0;
      const phasesWithActuals = (phaseAnalysis.phaseSummary || []).map((p) => {
        const matchingDbPhase = (analytics.phaseBreakdown || []).find((dbP) => dbP.phaseKey === p.phaseKey || dbP.key === p.phaseKey);
        const actualDwellMs = matchingDbPhase ? matchingDbPhase.totalDwellMs : 0;
        const actualPercentage = totalTrackedMs > 0
          ? Math.round((actualDwellMs / totalTrackedMs) * 1000) / 10
          : 0;

        return {
          ...p,
          actualDwellMs,
          actualDwellFormatted: matchingDbPhase ? matchingDbPhase.formattedDwell : "0m 00s",
          actualPercentage,
          targetPercentage: p.targetPercentage,
          deltaPercentage: Math.round((actualPercentage - p.targetPercentage) * 10) / 10
        };
      });

      res.json({
        success: true,
        deckId: safeDeckId,
        deckTitle: manifest.title || safeDeckId,
        totalSlides: manifest.slides ? manifest.slides.length : enhancedSlides.length,
        benchmarks: LESSON_PHASE_BENCHMARKS,
        phases: phasesWithActuals,
        slides: enhancedSlides,
        sessionCount: analytics.totalSessions || 0,
        totalDurationMs: analytics.totalDurationMs || 0,
        latestSession: analytics.latestSession || null,
        allSessions: analytics.sessions || []
      });
    } catch (error) {
      console.error("[Server] Error serving deck analytics:", error.message);
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.post("/api/analytics/deck/:deckId/reset", async (req, res) => {
    try {
      const safeDeckId = assertSafeDeckId(req.params.deckId);
      const result = archiveAndResetDeckAnalytics(safeDeckId);
      res.json({
        success: true,
        message: `Analytics archived and reset for deck ${safeDeckId}`,
        ...result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.delete("/api/analytics/deck/:deckId/latest", async (req, res) => {
    try {
      const safeDeckId = assertSafeDeckId(req.params.deckId);
      const result = deleteLatestSession(safeDeckId);
      res.json({
        success: result.success,
        message: result.message || `Deleted most recent session for ${safeDeckId}`,
        ...result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.get("/api/analytics/all-decks-average", async (_req, res) => {
    try {
      const averages = getAllDecksAverageAnalytics();
      res.json({
        success: true,
        benchmarks: LESSON_PHASE_BENCHMARKS,
        data: averages
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.get("/api/analytics/export", async (req, res) => {
    try {
      const deckId = req.query.deckId ? String(req.query.deckId) : null;
      const format = req.query.format ? String(req.query.format).toLowerCase() : "json";

      if (deckId && deckId !== "all") {
        assertSafeDeckId(deckId);
      }

      const timestamp = new Date().toISOString().slice(0, 10);

      if (format === "csv") {
        const csvContent = exportAnalyticsCsv(deckId);
        const filename = deckId && deckId !== "all"
          ? `slideshow_analytics_${deckId}_${timestamp}.csv`
          : `slideshow_analytics_all_decks_${timestamp}.csv`;
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.send(csvContent);
      }

      const exportData = exportAnalyticsData(deckId);
      const filename = deckId && deckId !== "all"
        ? `slideshow_analytics_${deckId}_${timestamp}.json`
        : `slideshow_analytics_all_decks_${timestamp}.json`;

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.json(exportData);
    } catch (error) {
      res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  app.get("/api/decks/:deckId/export-pdf", async (req, res) => {
    try {
      const deckId = String(req.params.deckId || "").trim();
      assertSafeDeckId(deckId);
      const location = await findDeckLocation(decksDir, deckId);
      if (!location) {
        return res.status(404).json({ error: `Deck '${deckId}' not found.` });
      }
      const mode = String(req.query.mode || "slides").toLowerCase();
      const pdfFileName = mode === "study-guide"
        ? "study_guide_mlp.pdf"
        : "deck_export.pdf";
      const pdfPath = path.join(location.deckDir, pdfFileName);
      const fallbackPath = path.join(location.deckDir, "deck_export.pdf");
      const targetPath = fsSync.existsSync(pdfPath)
        ? pdfPath
        : (fsSync.existsSync(fallbackPath) ? fallbackPath : null);

      if (!targetPath) {
        return res.status(404).json({ error: `PDF export not found for deck '${deckId}'.` });
      }

      const rawManifest = JSON.parse(await fs.readFile(location.manifestPath, "utf8"));
      const slug = String(rawManifest.title || deckId)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || deckId;
      const downloadName = mode === "study-guide"
        ? `${slug}_modified_large_print_study_guide.pdf`
        : `${slug}_slides.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
      const buf = await fs.readFile(targetPath);
      return res.send(buf);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message });
    }
  });

  return app;
}

export function startServer(port = Number(process.env.PORT) || 3000) {
  process.on("unhandledRejection", (reason) => {
    console.warn("[Presentation Web Agent] Suppressed unhandledRejection:", reason?.message || reason);
  });

  process.on("uncaughtException", (error) => {
    console.warn("[Presentation Web Agent] Suppressed uncaughtException:", error?.message || error);
  });

  const app = createApp();
  const host = process.env.HOST || "127.0.0.1";
  const server = app.listen(port, host, () => {
    console.log(`[Presentation Web Agent] Server listening at http://${host}:${port}`);
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.warn(
        `[Presentation Web Agent] Port ${port} is in use, trying port ${port + 1}...`
      );
      startServer(port + 1);
    } else {
      console.error("[Presentation Web Agent] Server error:", error);
    }
  });

  return server;
}

const defaultApp = createApp();
export default defaultApp;

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (process.env.NODE_ENV !== "test" && !process.env.VERCEL && isDirectRun) {
  startServer();
}
