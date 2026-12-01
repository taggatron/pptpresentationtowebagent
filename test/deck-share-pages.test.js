import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createApp, scanAllDecks } from "../src/server.js";
import {
  buildDeckSharePath,
  buildShortLessonSharePath,
  computeDeckShareMetadata,
  resolveDeckBySharePath
} from "../src/deck-share-pages.js";

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("buildDeckSharePath builds clean canonical and short .html URLs for Lesson 13 Genetics", () => {
  const canonical = buildDeckSharePath({
    id: "Lesson_13_NEA_Task_2_Genetic_Counselling_and_Mental_Health",
    unitId: "genetics_aaq"
  });
  const shortUrl = buildShortLessonSharePath({
    id: "Lesson_13_NEA_Task_2_Genetic_Counselling_and_Mental_Health",
    unitId: "genetics_aaq"
  });
  assert.equal(
    canonical,
    "/slides/genetics-aaq/lesson-13-nea-task-2-genetic-counselling-and-mental-health.html"
  );
  assert.equal(shortUrl, "/slides/genetics-aaq/lesson-13.html");
});

test("every existing slide deck resolves uniquely to its own .html sub-URL", async () => {
  const decksDir = path.resolve("public/decks");
  const convertedMap = await scanAllDecks(decksDir);
  assert.ok(convertedMap.size > 50, `Expected >50 decks, found ${convertedMap.size}`);

  const seenUrls = new Set();
  for (const [, entry] of convertedMap.entries()) {
    const shareUrl = entry.manifest.shareUrl;
    assert.ok(shareUrl && shareUrl.startsWith("/slides/") && shareUrl.endsWith(".html"), `Invalid shareUrl for ${entry.manifest.id}: ${shareUrl}`);
    assert.ok(!seenUrls.has(shareUrl), `Duplicate shareUrl: ${shareUrl}`);
    seenUrls.add(shareUrl);

    const resolved = resolveDeckBySharePath(convertedMap, shareUrl);
    assert.ok(resolved, `Failed to resolve ${shareUrl}`);
    assert.equal(resolved.manifestPath, entry.manifestPath);
  }
});

test("Express serves Lesson 13 canonical + short .html URLs and /slides/index.html directory", async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const canonicalPath = "/slides/genetics-aaq/lesson-13-nea-task-2-genetic-counselling-and-mental-health.html";
    const res1 = await fetch(`${baseUrl}${canonicalPath}`);
    assert.equal(res1.status, 200);
    assert.match(res1.headers.get("content-type") || "", /text\/html/i);
    const html1 = await res1.text();
    assert.match(html1, /window\.__VIBE_DECK_INITIAL__\s*=/);
    assert.match(html1, /Lesson_13_NEA_Task_2_Genetic_Counselling_and_Mental_Health/);
    assert.match(html1, /property="og:image"/);

    // Short lesson alias works too
    const resShort = await fetch(`${baseUrl}/slides/genetics-aaq/lesson-13.html`);
    assert.equal(resShort.status, 200);
    const htmlShort = await resShort.text();
    assert.match(htmlShort, /Lesson_13_NEA_Task_2_Genetic_Counselling_and_Mental_Health/);

    // Directory page lists Lesson 13 shareable link
    const resDir = await fetch(`${baseUrl}/slides/index.html`);
    assert.equal(resDir.status, 200);
    const dirHtml = await resDir.text();
    assert.match(dirHtml, /lesson-13-nea-task-2-genetic-counselling-and-mental-health\.html/);

    // API deck payload exposes shareUrl
    const apiRes = await fetch(`${baseUrl}/api/decks/Lesson_13_NEA_Task_2_Genetic_Counselling_and_Mental_Health`);
    assert.equal(apiRes.status, 200);
    const apiData = await apiRes.json();
    assert.equal(apiData.shareUrl, canonicalPath);
  });
});

test("newly built slide decks automatically get live .html sub-URLs without manual registration", async () => {
  const tmpDecksDir = await fs.mkdtemp(path.join(os.tmpdir(), "vibe-deck-share-test-"));
  try {
    const newDeckDir = path.join(tmpDecksDir, "biology_new_unit", "Lesson_01_Future_Genomics");
    await fs.mkdir(path.join(newDeckDir, "slides"), { recursive: true });
    const manifest = {
      id: "Lesson_01_Future_Genomics",
      title: "1. Future Genomics",
      slideSet: "biology_new_unit",
      totalSlides: 1,
      slides: [
        {
          number: 1,
          title: "Intro",
          imageFileName: "slide_01.png",
          imageUrl: "/decks/biology_new_unit/Lesson_01_Future_Genomics/slides/slide_01.png"
        }
      ],
      ...computeDeckShareMetadata(
        { id: "Lesson_01_Future_Genomics", slideSet: "biology_new_unit" },
        { unitId: "biology_new_unit", deckDir: newDeckDir }
      )
    };
    await fs.writeFile(path.join(newDeckDir, "manifest.json"), JSON.stringify(manifest, null, 2));

    const app = createApp({ decksDir: tmpDecksDir });
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/slides/biology-new-unit/lesson-01-future-genomics.html`);
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.match(html, /Lesson_01_Future_Genomics/);
      assert.match(html, /1\. Future Genomics/);

      const shortRes = await fetch(`${baseUrl}/slides/biology-new-unit/lesson-01.html`);
      assert.equal(shortRes.status, 200);

      const dirRes = await fetch(`${baseUrl}/slides/index.html`);
      assert.equal(dirRes.status, 200);
      const dirHtml = await dirRes.text();
      assert.match(dirHtml, /\/slides\/biology-new-unit\/lesson-01-future-genomics\.html/);
    });
  } finally {
    await fs.rm(tmpDecksDir, { recursive: true, force: true });
  }
});
