import path from "node:path";

/**
 * Converts a slide set ID, folder name, or deck ID into a clean lowercase kebab-case URL slug.
 */
export function slugifyUrlSegment(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

/**
 * Extracts a numeric lesson number from a deck ID or manifest if present (e.g. Lesson_13_... -> 13).
 */
export function extractLessonNumber(deckId, manifest = null) {
  if (manifest && Number.isInteger(manifest.lessonNumber) && manifest.lessonNumber > 0) {
    return manifest.lessonNumber;
  }
  const match = String(deckId || "").match(/(?:^|[_-])lesson[_-]?0*(\d+)(?:[_-]|$)/i);
  if (match) {
    const num = Number.parseInt(match[1], 10);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return null;
}

/**
 * Builds the canonical shareable `.html` sub-URL path for a slide deck.
 * Example:
 *   unitId: "genetics_aaq", id: "Lesson_13_NEA_Task_2_Genetic_Counselling_and_Mental_Health"
 *   -> "/slides/genetics-aaq/lesson-13-nea-task-2-genetic-counselling-and-mental-health.html"
 */
export function buildDeckSharePath({ id, unitId = null, slideSet = null, folderName = null }) {
  const unitSlug = slugifyUrlSegment(unitId || slideSet || "general") || "general";
  const deckSlug = slugifyUrlSegment(folderName || id) || "deck";
  return `/slides/${unitSlug}/${deckSlug}.html`;
}

/**
 * Builds a concise unit + lesson-number alias when applicable (e.g. `/slides/genetics-aaq/lesson-13.html`).
 */
export function buildShortLessonSharePath({ id, unitId = null, slideSet = null, manifest = null }) {
  const unitSlug = slugifyUrlSegment(unitId || slideSet || "");
  const lessonNum = extractLessonNumber(id, manifest);
  if (!unitSlug || !lessonNum) return null;
  return `/slides/${unitSlug}/lesson-${String(lessonNum).padStart(2, "0")}.html`;
}

/**
 * Attaches canonical `shareUrl` and optional `shortShareUrl` metadata to a deck entry or manifest.
 */
export function computeDeckShareMetadata(manifest, { unitId = null, deckDir = null, isPrimaryForLessonNum = true } = {}) {
  const resolvedUnit = unitId || manifest?.slideSet || null;
  const folderName = deckDir ? path.basename(deckDir) : manifest?.id;
  const shareUrl = buildDeckSharePath({
    id: manifest?.id,
    unitId: resolvedUnit,
    slideSet: manifest?.slideSet,
    folderName
  });

  const isAltOrBackup = /(?:^|[_-])(alt|alternative|backup)(?:[_-]|$)/i.test(String(folderName || manifest?.id || ""));
  const shortShareUrl =
    isPrimaryForLessonNum && !isAltOrBackup
      ? buildShortLessonSharePath({
          id: manifest?.id,
          unitId: resolvedUnit,
          slideSet: manifest?.slideSet,
          manifest
        })
      : null;

  return { shareUrl, ...(shortShareUrl ? { shortShareUrl } : {}) };
}

/**
 * Resolves an incoming `/slides/.../*.html` URL pathname to a deck entry from `scanAllDecks`.
 * Supports:
 *   1. Canonical `/slides/<unit-slug>/<deck-slug>.html`
 *   2. Direct ID `/slides/<unit-slug>/<deckId>.html`
 *   3. Short lesson alias `/slides/<unit-slug>/lesson-13.html` or `lesson-03.html`
 *   4. Flat deck shorthand `/slides/<deck-slug>.html` or `/slides/<deckId>.html`
 */
export function resolveDeckBySharePath(convertedMap, rawPathname) {
  const cleanPath = decodeURIComponent(String(rawPathname || "").split("?")[0]).replace(/\/+$/, "");
  const match = cleanPath.match(/^\/slides\/(.+)\.html$/i);
  if (!match) return null;

  const segments = match[1].split("/").filter(Boolean);
  if (segments.length === 0 || segments.length > 2) return null;

  const entries = Array.from(convertedMap.values());

  if (segments.length === 2) {
    const [reqUnitRaw, reqDeckRaw] = segments;
    const reqUnitSlug = slugifyUrlSegment(reqUnitRaw);
    const reqDeckSlug = slugifyUrlSegment(reqDeckRaw);

    // 1. Exact canonical match (folderName or deckId within unit)
    for (const entry of entries) {
      const entryUnit = slugifyUrlSegment(entry.unitId || entry.manifest?.slideSet || "general");
      if (entryUnit !== reqUnitSlug) continue;
      const folderSlug = slugifyUrlSegment(entry.deckDir ? path.basename(entry.deckDir) : entry.manifest?.id);
      const idSlug = slugifyUrlSegment(entry.manifest?.id);
      if (reqDeckSlug === folderSlug || reqDeckSlug === idSlug || reqDeckRaw === entry.manifest?.id) {
        return entry;
      }
    }

    // 2. Unit + lesson-N shorthand (e.g. /slides/genetics-aaq/lesson-13.html or lesson-3.html)
    const lessonMatch = reqDeckSlug.match(/^lesson-0*(\d+)$/);
    if (lessonMatch) {
      const wantedNum = Number.parseInt(lessonMatch[1], 10);
      const candidates = entries.filter((entry) => {
        const entryUnit = slugifyUrlSegment(entry.unitId || entry.manifest?.slideSet || "general");
        if (entryUnit !== reqUnitSlug) return false;
        const num = extractLessonNumber(entry.manifest?.id, entry.manifest);
        return num === wantedNum;
      });
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const aAlt = /(?:^|[_-])(alt|alternative|backup)(?:[_-]|$)/i.test(a.manifest?.id || "") ? 1 : 0;
          const bAlt = /(?:^|[_-])(alt|alternative|backup)(?:[_-]|$)/i.test(b.manifest?.id || "") ? 1 : 0;
          if (aAlt !== bAlt) return aAlt - bAlt;
          return String(a.manifest?.id || "").localeCompare(String(b.manifest?.id || ""));
        });
        return candidates[0];
      }
    }

    // 3. Fallback: match deckSlug regardless of unit slug drift (e.g. renamed slideSet)
    for (const entry of entries) {
      const folderSlug = slugifyUrlSegment(entry.deckDir ? path.basename(entry.deckDir) : entry.manifest?.id);
      const idSlug = slugifyUrlSegment(entry.manifest?.id);
      if (reqDeckSlug === folderSlug || reqDeckSlug === idSlug || reqDeckRaw === entry.manifest?.id) {
        return entry;
      }
    }

    return null;
  }

  // Flat shorthand: /slides/<deck-slug>.html
  const [reqDeckRaw] = segments;
  const reqDeckSlug = slugifyUrlSegment(reqDeckRaw);
  for (const entry of entries) {
    const folderSlug = slugifyUrlSegment(entry.deckDir ? path.basename(entry.deckDir) : entry.manifest?.id);
    const idSlug = slugifyUrlSegment(entry.manifest?.id);
    if (reqDeckSlug === folderSlug || reqDeckSlug === idSlug || reqDeckRaw === entry.manifest?.id) {
      return entry;
    }
  }
  return null;
}

function escapeHtmlAttr(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeInlineJson(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

/**
 * Renders the full Vibe Deck Agent `index.html` pre-configured for a specific slide deck's `.html` sub-URL.
 * Injects per-deck `<title>`, OpenGraph/Twitter preview metadata, canonical link, and `window.__VIBE_DECK_INITIAL__`.
 */
export function renderDeckShareHtml(indexHtmlTemplate, deckEntry, { origin = "" } = {}) {
  const manifest = deckEntry?.manifest || {};
  const unitId = deckEntry?.unitId || manifest.slideSet || null;
  const { shareUrl, shortShareUrl } = computeDeckShareMetadata(manifest, {
    unitId,
    deckDir: deckEntry?.deckDir
  });

  const title = manifest.title || manifest.id || "Interactive Slide Deck";
  const pageTitle = `${title} · Vibe Deck Agent`;
  const description =
    manifest.focus ||
    manifest.subtitle ||
    manifest.courseName ||
    `Interactive classroom presentation (${manifest.totalSlides || manifest.slides?.length || 0} slides) on Vibe Deck Agent.`;
  const firstSlideUrl = manifest.slides?.[0]?.imageUrl || "";
  const absoluteShareUrl = origin ? `${origin}${shareUrl}` : shareUrl;
  const absoluteImageUrl = firstSlideUrl
    ? (firstSlideUrl.startsWith("http") ? firstSlideUrl : (origin ? `${origin}${firstSlideUrl}` : firstSlideUrl))
    : "";

  const bootstrapPayload = {
    deckId: manifest.id,
    slideSet: unitId || manifest.slideSet || null,
    shareUrl,
    ...(shortShareUrl ? { shortShareUrl } : {}),
    title
  };

  const headInject = [
    `<link rel="canonical" href="${escapeHtmlAttr(absoluteShareUrl)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeHtmlAttr(title)}">`,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}">`,
    `<meta property="og:url" content="${escapeHtmlAttr(absoluteShareUrl)}">`,
    ...(absoluteImageUrl ? [`<meta property="og:image" content="${escapeHtmlAttr(absoluteImageUrl)}">`] : []),
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}">`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}">`,
    `<script>window.__VIBE_DECK_INITIAL__ = ${escapeInlineJson(bootstrapPayload)};</script>`
  ].join("\n  ");

  let html = String(indexHtmlTemplate || "");
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(pageTitle)}</title>`);
  }
  if (/<meta\s+name="description"[\s\S]*?>/i.test(html)) {
    html = html.replace(
      /<meta\s+name="description"[\s\S]*?>/i,
      `<meta name="description" content="${escapeHtmlAttr(description)}">`
    );
  }
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `  ${headInject}\n</head>`);
  } else {
    html = `${headInject}\n${html}`;
  }
  return html;
}

/**
 * Renders a clean, searchable directory page at `/slides/index.html` listing every deck's `.html` sub-URL.
 */
export function renderDeckDirectoryHtml(slideSets = [], { origin = "" } = {}) {
  const readySets = slideSets
    .map((s) => ({
      ...s,
      decks: (s.decks || []).filter((d) => d.isExtracted !== false)
    }))
    .filter((s) => s.decks.length > 0);
  const totalDecks = readySets.reduce((sum, s) => sum + s.decks.length, 0);
  const sectionsHtml = readySets
    .map((set) => {
      const cardsHtml = set.decks
        .map((deck) => {
          const shareUrl = deck.shareUrl || buildDeckSharePath({ id: deck.id, unitId: set.id, slideSet: set.id });
          const fullUrl = origin ? `${origin}${shareUrl}` : shareUrl;
          const slidesCount = deck.totalSlides || 0;
          const searchBlob = `${set.title} ${set.category || ""} ${deck.title || ""} ${deck.id || ""} ${shareUrl}`.toLowerCase();
          return `
            <article class="deck-card" data-search="${escapeHtmlAttr(searchBlob)}">
              <div class="deck-card-main">
                <a class="deck-link" href="${escapeHtmlAttr(shareUrl)}">${escapeHtmlAttr(deck.title || deck.id)}</a>
                <div class="deck-url-row">
                  <code class="deck-url">${escapeHtmlAttr(shareUrl)}</code>
                  <span class="deck-slides">${slidesCount} slides</span>
                </div>
              </div>
              <div class="deck-actions">
                <a class="btn btn-open" href="${escapeHtmlAttr(shareUrl)}">Open</a>
                <button type="button" class="btn btn-copy" data-copy-url="${escapeHtmlAttr(fullUrl)}">Copy Link</button>
              </div>
            </article>
          `;
        })
        .join("");

      return `
        <section class="unit-section" data-unit="${escapeHtmlAttr(set.id)}">
          <div class="unit-header">
            <h2><span aria-hidden="true">${escapeHtmlAttr(set.icon || "📚")}</span> ${escapeHtmlAttr(set.title || set.id)}</h2>
            <span class="unit-badge">${set.decks.length} deck${set.decks.length === 1 ? "" : "s"}</span>
          </div>
          <div class="deck-grid">${cardsHtml}</div>
        </section>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Shareable Slide Deck Links · Vibe Deck Agent</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect rx='14' width='64' height='64' fill='%234f46e5'/%3E%3Ctext x='32' y='45' text-anchor='middle' font-size='42' fill='white'%3E%E2%9C%A6%3C/text%3E%3C/svg%3E">
  <style>
    :root { --navy: #0f2942; --indigo: #4f46e5; --emerald: #059669; --slate: #475569; --border: rgba(15,41,66,0.12); }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: var(--navy);
      background: linear-gradient(135deg, #fdf3ed 0%, #f4f8fc 50%, #dff0fc 100%);
      min-height: 100vh;
      padding: 28px 24px 64px;
    }
    .wrap { max-width: 1120px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; }
    .hero {
      background: rgba(255,255,255,0.92);
      border: 1.5px solid var(--border);
      border-radius: 18px;
      padding: 22px 26px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      box-shadow: 0 10px 28px rgba(15,41,66,0.07);
    }
    .hero h1 { font-size: 1.7rem; font-weight: 800; letter-spacing: -0.02em; }
    .hero p { color: var(--slate); margin-top: 4px; font-size: 0.96rem; }
    .search-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      max-width: 440px;
    }
    .search-input {
      width: 100%;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1.5px solid rgba(15,41,66,0.2);
      font-size: 0.96rem;
      outline: none;
    }
    .search-input:focus { border-color: var(--indigo); box-shadow: 0 0 0 3px rgba(79,70,229,0.14); }
    .unit-section {
      background: rgba(255,255,255,0.9);
      border: 1.5px solid var(--border);
      border-radius: 16px;
      padding: 18px 22px;
      box-shadow: 0 6px 20px rgba(15,41,66,0.05);
    }
    .unit-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; gap: 10px; }
    .unit-header h2 { font-size: 1.18rem; font-weight: 800; }
    .unit-badge { background: #eef2ff; color: var(--indigo); font-weight: 700; font-size: 0.82rem; padding: 3px 10px; border-radius: 999px; }
    .deck-grid { display: flex; flex-direction: column; gap: 8px; }
    .deck-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 11px 14px;
      border-radius: 12px;
      border: 1px solid rgba(15,41,66,0.1);
      background: #fff;
    }
    .deck-card.hidden { display: none; }
    .unit-section.hidden { display: none; }
    .deck-card-main { min-width: 0; flex: 1; }
    .deck-link { font-weight: 700; font-size: 1rem; color: var(--navy); text-decoration: none; }
    .deck-link:hover { color: var(--indigo); text-decoration: underline; }
    .deck-url-row { display: flex; align-items: center; gap: 10px; margin-top: 3px; flex-wrap: wrap; }
    .deck-url { font-size: 0.82rem; color: var(--slate); background: #f1f5f9; padding: 2px 7px; border-radius: 6px; word-break: break-all; }
    .deck-slides { font-size: 0.78rem; font-weight: 700; color: var(--emerald); }
    .deck-actions { display: flex; gap: 8px; flex-shrink: 0; }
    .btn {
      font-family: inherit;
      font-size: 0.85rem;
      font-weight: 700;
      padding: 7px 13px;
      border-radius: 9px;
      border: 1.5px solid rgba(15,41,66,0.16);
      background: #fff;
      color: var(--navy);
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn-open { background: var(--indigo); border-color: var(--indigo); color: #fff; }
    .btn-copy.copied { background: var(--emerald); border-color: var(--emerald); color: #fff; }
    @media (max-width: 720px) {
      .deck-card { flex-direction: column; align-items: flex-start; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div>
        <h1>✦ Shareable Slide Deck Links</h1>
        <p>${totalDecks} interactive decks — every deck has a direct <code>.html</code> sub-address, automatically created for new decks too.</p>
      </div>
      <div class="search-bar">
        <input id="deckFilter" class="search-input" type="search" placeholder="Filter by subject, lesson, or URL…" aria-label="Filter slide decks">
        <a class="btn" href="/">Player Home</a>
      </div>
    </header>
    ${sectionsHtml}
  </div>
  <script>
    const input = document.getElementById("deckFilter");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      document.querySelectorAll(".unit-section").forEach((sec) => {
        let visible = 0;
        sec.querySelectorAll(".deck-card").forEach((card) => {
          const hit = !q || (card.dataset.search || "").includes(q);
          card.classList.toggle("hidden", !hit);
          if (hit) visible++;
        });
        sec.classList.toggle("hidden", visible === 0);
      });
    });
    document.querySelectorAll("[data-copy-url]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const raw = btn.dataset.copyUrl;
        const full = raw.startsWith("http") ? raw : (window.location.origin + raw);
        try {
          await navigator.clipboard.writeText(full);
          const prev = btn.textContent;
          btn.textContent = "Copied!";
          btn.classList.add("copied");
          setTimeout(() => { btn.textContent = prev; btn.classList.remove("copied"); }, 1800);
        } catch {
          window.prompt("Copy slide deck link:", full);
        }
      });
    });
  </script>
</body>
</html>`;
}
