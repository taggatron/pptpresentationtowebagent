import fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import path from "node:path";
import yauzl from "yauzl";
import { computeDeckShareMetadata } from "./deck-share-pages.js";

/**
 * Extracts whole-slide images and metadata from a PPTX deck.
 */
export async function extractPptxDeck(pptxPath, outputBaseDir, customDeckId = null, options = {}) {
  const fileName = customDeckId || path.basename(pptxPath, ".pptx");
  const deckId = fileName;
  const targetDir = path.join(outputBaseDir, deckId);
  const slidesDir = path.join(targetDir, "slides");

  await fs.mkdir(slidesDir, { recursive: true });

  const manifestPath = path.join(targetDir, "manifest.json");
  let previousManifest = null;
  try {
    previousManifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  } catch {
    // This is a new conversion.
  }

  const slideImageMap = new Map(); // slideNumber -> zipImagePath
  const entries = new Map();

  await new Promise((resolve, reject) => {
    yauzl.open(pptxPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);

      zipfile.readEntry();
      zipfile.on("entry", (entry) => {
        entries.set(entry.fileName, entry);
        zipfile.readEntry();
      });
      zipfile.on("end", () => resolve());
      zipfile.on("error", reject);
    });
  });

  // Find slide relationship mappings slide1.xml.rels -> image target
  const slideNumbers = [];
  for (const [entryName] of entries) {
    const match = entryName.match(/^ppt\/slides\/_rels\/slide(\d+)\.xml\.rels$/);
    if (match) {
      slideNumbers.push(parseInt(match[1], 10));
    }
  }
  slideNumbers.sort((a, b) => a - b);

  const slides = [];

  for (const slideNum of slideNumbers) {
    const relsEntryName = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    const relsEntry = entries.get(relsEntryName);
    
    let targetImage = null;
    let targetNotesEntry = null;
    if (relsEntry) {
      const relsXml = await extractZipEntryToString(pptxPath, relsEntry);
      const relationshipTags = relsXml.match(/<Relationship\b[^>]*>/g) || [];
      const imageRelationship = relationshipTags.find((tag) => {
        const type = tag.match(/\bType="([^"]+)"/)?.[1] || "";
        const target = tag.match(/\bTarget="([^"]+)"/)?.[1] || "";
        return (
          type.endsWith("/image") &&
          /^\.\.\/media\//.test(target) &&
          /\.(?:png|jpe?g|gif|bmp|tiff?|webp|emf|wmf)$/i.test(target)
        );
      });
      const imageTarget = imageRelationship?.match(/\bTarget="\.\.\/media\/([^"]+)"/)?.[1];
      if (imageTarget) {
        targetImage = `ppt/media/${imageTarget}`;
      }

      const notesRelationship = relationshipTags.find((tag) => {
        const type = tag.match(/\bType="([^"]+)"/)?.[1] || "";
        const target = tag.match(/\bTarget="([^"]+)"/)?.[1] || "";
        return type.endsWith("/notesSlide") && /^\.\.\/notesSlides\/.+\.xml$/i.test(target);
      });
      const notesTarget = notesRelationship?.match(/\bTarget="\.\.\/notesSlides\/([^"]+)"/)?.[1];
      if (notesTarget) {
        targetNotesEntry = `ppt/notesSlides/${notesTarget}`;
      }
    }

    let extractedSpeakerNotes = "";
    if (targetNotesEntry && entries.has(targetNotesEntry)) {
      try {
        const notesXml = await extractZipEntryToString(pptxPath, entries.get(targetNotesEntry));
        extractedSpeakerNotes = extractSpeakerNotesFromNotesXml(notesXml);
      } catch {
        extractedSpeakerNotes = "";
      }
    }

    if (targetImage && entries.has(targetImage)) {
      const ext = path.extname(targetImage) || ".png";
      const outSlideFileName = `slide_${String(slideNum).padStart(2, "0")}${ext}`;
      const outSlidePath = path.join(slidesDir, outSlideFileName);
      
      await extractZipEntryToFile(pptxPath, entries.get(targetImage), outSlidePath);

      const unitId = options.slideSet || (path.basename(outputBaseDir) !== "decks" ? path.basename(outputBaseDir) : null);
      const imageUrl = unitId
        ? `/decks/${unitId}/${deckId}/slides/${outSlideFileName}`
        : `/decks/${deckId}/slides/${outSlideFileName}`;

      const extractedSlide = {
        number: slideNum,
        title:
          slideNum === 2
            ? "Starter Activity: Knowledge Retrieval"
            : `Slide ${slideNum}`,
        imageFileName: outSlideFileName,
        imageUrl,
        sourceMediaPath: targetImage,
        isInteractive: false,
        interactiveType: null,
        ...(extractedSpeakerNotes
          ? { speakerNotes: extractedSpeakerNotes, notes: extractedSpeakerNotes }
          : {})
      };

      const previousSlide = previousManifest?.slides?.find(
        (candidate) =>
          candidate.imageFileName === outSlideFileName ||
          candidate.sourceMediaPath === targetImage ||
          candidate.number === slideNum
      );
      const preservedNotes =
        typeof previousSlide?.speakerNotes === "string" && previousSlide.speakerNotes.trim()
          ? previousSlide.speakerNotes
          : typeof previousSlide?.notes === "string" && previousSlide.notes.trim()
            ? previousSlide.notes
            : extractedSpeakerNotes;
      slides.push(
        previousSlide
          ? {
              ...previousSlide,
              ...extractedSlide,
              // Preserve authored titles; the extractor's generic title is
              // only useful when no analysis or manual title exists.
              title: previousSlide.title || extractedSlide.title,
              ...(preservedNotes
                ? { speakerNotes: preservedNotes, notes: preservedNotes }
                : {})
            }
          : extractedSlide
      );
    }
  }

  // If no embedded whole-slide images were found in the PPTX relationships,
  // invoke the native PowerPoint-to-slide agent to render high-resolution vector slides
  // and extract native animations.
  if (slides.length === 0) {
    console.log(`[PPTX Extractor] No embedded whole-slide images found in OpenXML rels for ${deckId}. Delegating to PowerPoint slide agent...`);
    const { ingestPowerPointDeck } = await import("./powerpoint-slide-agent.js");
    return await ingestPowerPointDeck(pptxPath, outputBaseDir);
  }

  const unitId = options.slideSet || (path.basename(outputBaseDir) !== "decks" ? path.basename(outputBaseDir) : null);
  const resolvedSlideSet = options.slideSet || unitId || previousManifest?.slideSet;
  const shareMeta = computeDeckShareMetadata(
    { id: deckId, slideSet: resolvedSlideSet, lessonNumber: previousManifest?.lessonNumber },
    { unitId: resolvedSlideSet, deckDir: targetDir }
  );
  const manifest = {
    ...(previousManifest || {}),
    id: deckId,
    title:
      options.title ||
      previousManifest?.title ||
      fileName.replace(/^Classic_/i, "").replace(/^Lesson_\d+_\d*_?/, "").replace(/_/g, " "),
    slideSet: resolvedSlideSet,
    ...shareMeta,
    filename: path.basename(pptxPath),
    totalSlides: slides.length,
    slides
  };

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));

  console.log(`[PPTX Extractor] Successfully extracted ${slides.length} slides for ${deckId} (shareUrl: ${manifest.shareUrl})`);
  return manifest;
}

function decodeXmlEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
}

export function extractSpeakerNotesFromNotesXml(notesXml) {
  if (!notesXml || typeof notesXml !== "string") return "";
  const shapes = notesXml.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) || [];
  const paragraphs = [];

  for (const shape of shapes) {
    // Skip slide-number placeholder shapes so page numbers aren't appended to notes
    if (/<p:ph\b[^>]*\btype="sldNum"/i.test(shape)) continue;
    const pBlocks = shape.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [];
    for (const pBlock of pBlocks) {
      const textParts = [];
      const tokenRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>|<a:br\b[^>]*\/>/g;
      let match;
      while ((match = tokenRegex.exec(pBlock)) !== null) {
        if (match[1] !== undefined) {
          textParts.push(decodeXmlEntities(match[1]));
        } else {
          textParts.push("\n");
        }
      }
      const line = textParts.join("").trimEnd();
      if (line.trim().length > 0) {
        paragraphs.push(line);
      }
    }
  }
  return paragraphs.join("\n").trim();
}

function extractZipEntryToString(zipPath, entry) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);
      zipfile.openReadStream(entry, (err, readStream) => {
        if (err) return reject(err);
        let data = "";
        readStream.on("data", (chunk) => { data += chunk.toString("utf8"); });
        readStream.on("end", () => resolve(data));
        readStream.on("error", reject);
      });
    });
  });
}

function extractZipEntryToFile(zipPath, entry, targetFilePath) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);
      zipfile.openReadStream(entry, (err, readStream) => {
        if (err) return reject(err);
        const writeStream = createWriteStream(targetFilePath);
        readStream.pipe(writeStream);
        writeStream.on("finish", resolve);
        writeStream.on("error", reject);
      });
    });
  });
}
