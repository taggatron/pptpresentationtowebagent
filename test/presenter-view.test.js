import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/server.js";
import { extractSpeakerNotesFromNotesXml } from "../src/pptx-extractor.js";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(TEST_DIR, "..");
const APP_PATH = path.join(ROOT_DIR, "public", "js", "app.js");
const HTML_PATH = path.join(ROOT_DIR, "public", "index.html");
const CSS_PATH = path.join(ROOT_DIR, "public", "css", "styles.css");

function createStatefulMockEnv({ isPresentation = false, isExtended = true } = {}) {
  const broadcastMessages = [];
  const storageItems = new Map();
  const elementsById = new Map();
  const fetchCalls = [];
  const scheduledTimers = [];

  function makeClassList(initial = []) {
    const classes = new Set(initial);
    return {
      classes,
      add(...cs) { cs.forEach((c) => classes.add(c)); },
      remove(...cs) { cs.forEach((c) => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
        return classes.has(c);
      },
      contains(c) { return classes.has(c); }
    };
  }

  function makeElement(id = "") {
    const attrs = {};
    const children = [];
    return {
      id,
      attrs,
      children,
      dataset: {},
      classList: makeClassList(id ? ["hidden"] : []),
      style: {
        setProperty(k, v) { this[k] = v; }
      },
      checked: false,
      disabled: false,
      value: "",
      textContent: "",
      innerHTML: "",
      src: "",
      alt: "",
      title: "",
      scrollLeft: 0,
      scrollTop: 0,
      contentWindow: { postMessage() {} },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k] || ""; },
      removeAttribute(k) { delete attrs[k]; },
      appendChild(child) { children.push(child); return child; },
      addEventListener() {},
      removeEventListener() {},
      focus() {},
      blur() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      pause() {},
      play() { return Promise.resolve(); },
      paused: true,
      currentTime: 0,
      duration: 0
    };
  }

  class MockBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.onmessage = null;
    }
    postMessage(data) {
      broadcastMessages.push(data);
    }
    close() {}
  }

  const documentMock = {
    readyState: "complete",
    title: "",
    documentElement: makeElement("documentElement"),
    body: {
      classList: makeClassList(["theme-light", "presenter-mode"]),
      style: {
        setProperty(k, v) { this[k] = v; }
      },
      scrollLeft: 0
    },
    addEventListener() {},
    getElementById(id) {
      if (!elementsById.has(id)) {
        elementsById.set(id, makeElement(id));
      }
      return elementsById.get(id);
    },
    querySelector() { return makeElement(); },
    querySelectorAll() { return []; },
    createElement(tag) { return makeElement(""); }
  };

  const windowMock = {
    location: {
      origin: "http://localhost:3000",
      pathname: "/",
      href: isPresentation ? "http://localhost:3000/?presentation=1" : "http://localhost:3000/",
      search: isPresentation ? "?presentation=1" : ""
    },
    BroadcastChannel: MockBroadcastChannel,
    localStorage: {
      getItem(k) { return storageItems.has(k) ? storageItems.get(k) : null; },
      setItem(k, v) { storageItems.set(k, String(v)); },
      removeItem(k) { storageItems.delete(k); }
    },
    addEventListener() {},
    postMessage() {},
    screen: {
      width: 1920,
      height: 1080,
      availWidth: 1920,
      availHeight: 1080,
      isExtended
    }
  };

  const fetchMock = async (url, options = {}) => {
    fetchCalls.push({ url, options });
    if (String(url).includes("/notes")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { success: true, persistedToDisk: true };
        }
      };
    }
    return {
      ok: false,
      status: 404,
      async json() {
        return { error: "mock skipped" };
      }
    };
  };

  return {
    windowMock,
    documentMock,
    MockBroadcastChannel,
    broadcastMessages,
    storageItems,
    elementsById,
    fetchCalls,
    fetchMock,
    scheduledTimers
  };
}

test("POST/PUT and GET /api/decks/:deckId/slides/:slideNum/notes persist speaker notes to manifest.json", async () => {
  const tmpDecksDir = await fs.mkdtemp(path.join(os.tmpdir(), "decks-notes-api-"));
  const deckId = "test_notes_deck";
  const deckPath = path.join(tmpDecksDir, deckId);
  await fs.mkdir(deckPath, { recursive: true });

  const initialManifest = {
    id: deckId,
    title: "Test Notes Deck",
    totalSlides: 2,
    slides: [
      { number: 1, title: "Intro Slide", imageUrl: "/slide_01.png" },
      { number: 2, title: "Starter Slide", imageUrl: "/slide_02.png", speakerNotes: "Initial note" }
    ]
  };
  const manifestPath = path.join(deckPath, "manifest.json");
  await fs.writeFile(manifestPath, JSON.stringify(initialManifest, null, 2), "utf-8");

  const app = createApp({ decksDir: tmpDecksDir });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    // 1. Save notes via POST
    const postRes = await fetch(`http://127.0.0.1:${port}/api/decks/${deckId}/slides/1/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        speakerNotes: "• Ask students why chlorine displaces bromine.\n• Pause 45 seconds before reveal."
      })
    });
    assert.equal(postRes.status, 200);
    const postBody = await postRes.json();
    assert.equal(postBody.success, true);
    assert.equal(postBody.persistedToDisk, true);
    assert.equal(postBody.slideNum, 1);
    assert.match(postBody.speakerNotes, /chlorine displaces bromine/);
    assert.ok(postBody.notesUpdatedAt);

    // 2. Verify persisted in manifest.json on disk
    const persisted = JSON.parse(await fs.readFile(manifestPath, "utf-8"));
    assert.equal(persisted.slides[0].speakerNotes, postBody.speakerNotes);
    assert.equal(persisted.slides[0].notes, postBody.speakerNotes);
    assert.equal(persisted.slides[0].notesUpdatedAt, postBody.notesUpdatedAt);

    // 3. Retrieve all notes via GET /api/decks/:deckId/notes
    const getRes = await fetch(`http://127.0.0.1:${port}/api/decks/${deckId}/notes`);
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.notesBySlide["1"].speakerNotes, postBody.speakerNotes);
    assert.equal(getBody.notesBySlide["2"].speakerNotes, "Initial note");

    // 4. Clear notes via PUT
    const putRes = await fetch(`http://127.0.0.1:${port}/api/decks/${deckId}/slides/2/notes`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: "" })
    });
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json();
    assert.equal(putBody.speakerNotes, "");

    // 5. Validation & 404 guards
    const badRes = await fetch(`http://127.0.0.1:${port}/api/decks/${deckId}/slides/1/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speakerNotes: 12345 })
    });
    assert.equal(badRes.status, 400);

    const missingSlideRes = await fetch(`http://127.0.0.1:${port}/api/decks/${deckId}/slides/99/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speakerNotes: "Hi" })
    });
    assert.equal(missingSlideRes.status, 404);
  } finally {
    server.close();
    await fs.rm(tmpDecksDir, { recursive: true, force: true }).catch(() => {});
  }
});

test("extractSpeakerNotesFromNotesXml extracts PPTX speaker notes and strips slide number placeholders", () => {
  const sampleXml = `
    <p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
             xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld>
        <p:spTree>
          <p:sp>
            <p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
            <p:txBody>
              <a:p><a:r><a:t>Key point 1: Explain electron shielding &amp; attraction.</a:t></a:r></a:p>
              <a:p><a:r><a:t>Ask: &quot;Which halogen gains an electron most easily?&quot;</a:t></a:r></a:p>
            </p:txBody>
          </p:sp>
          <p:sp>
            <p:nvSpPr><p:nvPr><p:ph type="sldNum" idx="10"/></p:nvPr></p:nvSpPr>
            <p:txBody>
              <a:p><a:fld type="slidenum"><a:t>3</a:t></a:fld></a:p>
            </p:txBody>
          </p:sp>
        </p:spTree>
      </p:cSld>
    </p:notes>
  `;
  const notes = extractSpeakerNotesFromNotesXml(sampleXml);
  assert.equal(
    notes,
    'Key point 1: Explain electron shielding & attraction.\nAsk: "Which halogen gains an electron most easily?"'
  );
});

test("Laptop dual-screen Presenter View enters, edits & persists notes, previews next builds/slides, and blanks audience screen", async () => {
  const source = await fs.readFile(APP_PATH, "utf-8");
  const env = createStatefulMockEnv({ isPresentation: false, isExtended: true });

  const context = vm.createContext({
    console,
    window: env.windowMock,
    document: env.documentMock,
    BroadcastChannel: env.MockBroadcastChannel,
    localStorage: env.windowMock.localStorage,
    URL: globalThis.URL,
    URLSearchParams: globalThis.URLSearchParams,
    Image: class MockImage { addEventListener() {} },
    fetch: env.fetchMock,
    setTimeout: (fn) => {
      const id = env.scheduledTimers.length + 1;
      env.scheduledTimers.push({ id, fn });
      return id;
    },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {}
  });

  vm.runInContext(
    `${source}\n;globalThis.__pvHooks = {
      initDualScreenPresenterView,
      initSlideshowSync,
      enterDualPresenterView,
      exitDualPresenterView,
      toggleDualPresenterView,
      setAudienceWindowConnected,
      setPresenterAutoOpenPreference,
      setPresenterNotesFontSize,
      handlePresenterNotesInput,
      flushPendingNotesSaves,
      hydrateDeckNotes,
      getNextPresenterPreview,
      toggleAudienceBlankMode,
      setAudienceBlankMode,
      handleSlideshowSyncMessage,
      setDeck: (d) => { currentDeck = d; },
      setSlide: (idx) => { currentSlideIndex = idx; },
      setBuildStep: (step) => { currentMediaBuildStep = step; },
      isPresenterViewActive: () => dualPresenterViewActive,
      getFontSize: () => presenterNotesFontSize,
      getAutoOpenPref: () => presenterAutoOpenOnDualScreen
    };`,
    context,
    { filename: APP_PATH }
  );

  const hooks = context.__pvHooks;
  hooks.initDualScreenPresenterView();
  hooks.initSlideshowSync();

  const deck = {
    id: "chem_l3",
    title: "3. Halogen Displacement Reactions",
    totalSlides: 4,
    slides: [
      {
        number: 1,
        title: "Title Slide",
        imageUrl: "/s1.png",
        speakerNotes: "Anchor around guiding question.",
        progressiveBuilds: [
          { id: "b1", version: 1, kind: "image", label: "Title Card", imageUrl: "/s1.png" },
          { id: "b2", version: 2, kind: "video", label: "Reaction Video", imageUrl: "/s1_v.png", videoUrl: "/v.mp4" }
        ]
      },
      { number: 2, title: "Hidden Teacher Prep", imageUrl: "/s2.png", hidden: true },
      { number: 3, title: "Starter Grid", imageUrl: "/s3.png", interactiveType: "question_reveal" },
      { number: 4, title: "Plenary", imageUrl: "/s4.png" }
    ]
  };

  hooks.setDeck(deck);
  hooks.setSlide(0);
  hooks.setBuildStep(1);

  // 1. Receiving PRESENTATION_READY marks 2nd screen connected and surfaces the dual-screen option banner
  hooks.handleSlideshowSyncMessage({
    data: { type: "PRESENTATION_READY", senderId: "ext_screen_1" }
  });
  const promptBar = env.documentMock.getElementById("dualScreenPromptBar");
  assert.equal(promptBar.classList.contains("hidden"), false, "Dual-screen prompt bar must appear when 2nd screen connects");

  // 2. Entering Presenter View activates body.dual-presenter-view and hides prompt banner
  assert.equal(hooks.enterDualPresenterView(), true);
  assert.equal(hooks.isPresenterViewActive(), true);
  assert.equal(env.documentMock.body.classList.contains("dual-presenter-view"), true);
  assert.equal(promptBar.classList.contains("hidden"), true);
  assert.equal(env.documentMock.getElementById("presenterNotesTextarea").value, "Anchor around guiding question.");

  // 3. Next Preview shows Build 2 (Video) first, then skips Hidden Slide 2 to preview Slide 3, then End on Slide 4
  const nextBuildPreview = hooks.getNextPresenterPreview();
  assert.equal(nextBuildPreview.kind, "build");
  assert.equal(nextBuildPreview.stepNumber, 2);
  assert.match(nextBuildPreview.badge, /Video/);

  hooks.setBuildStep(2);
  const nextSlidePreview = hooks.getNextPresenterPreview();
  assert.equal(nextSlidePreview.kind, "slide");
  assert.equal(nextSlidePreview.slideIndex, 2);
  assert.equal(nextSlidePreview.skippedHiddenCount, 1);

  hooks.setSlide(3);
  hooks.setBuildStep(0);
  const endPreview = hooks.getNextPresenterPreview();
  assert.equal(endPreview.kind, "end");

  // 4. Editing notes mirrors both textareas, saves immediately to localStorage, and posts to API on flush
  hooks.setSlide(0);
  hooks.handlePresenterNotesInput("Updated live teaching note for Slide 1");
  assert.equal(deck.slides[0].speakerNotes, "Updated live teaching note for Slide 1");
  assert.equal(env.documentMock.getElementById("normalNotesTextarea").value, "Updated live teaching note for Slide 1");
  const cachedJson = env.storageItems.get("vibe_deck_presenter_notes_chem_l3");
  assert.ok(cachedJson && cachedJson.includes("Updated live teaching note for Slide 1"));

  hooks.flushPendingNotesSaves();
  await new Promise((r) => setTimeout(r, 10));
  const notesFetch = env.fetchCalls.find((c) => c.url.includes("/api/decks/chem_l3/slides/1/notes"));
  assert.ok(notesFetch, "Flushing notes must POST to /api/decks/:deckId/slides/:slideNum/notes");

  // 5. Hydrating a fresh deck with older manifest restores newer localStorage notes
  const reloadedDeck = {
    id: "chem_l3",
    slides: [{ number: 1, title: "Title Slide", speakerNotes: "Old manifest text", notesUpdatedAt: "2020-01-01T00:00:00.000Z" }]
  };
  hooks.hydrateDeckNotes(reloadedDeck);
  assert.equal(reloadedDeck.slides[0].speakerNotes, "Updated live teaching note for Slide 1");

  // 6. Black Screen toggle broadcasts SCREEN_BLANK to audience window
  env.broadcastMessages.length = 0;
  hooks.toggleAudienceBlankMode("black");
  const blankOn = env.broadcastMessages.find((m) => m.type === "SCREEN_BLANK" && m.mode === "black");
  assert.ok(blankOn, "Controller must broadcast SCREEN_BLANK mode=black");
  hooks.toggleAudienceBlankMode("black");
  const blankOff = env.broadcastMessages.find((m) => m.type === "SCREEN_BLANK" && m.mode === "none");
  assert.ok(blankOff, "Toggling Black Screen again must restore mode=none");

  // 7. Font size and auto-open preferences clamp & persist
  hooks.setPresenterNotesFontSize(48);
  assert.equal(hooks.getFontSize(), 32);
  hooks.setPresenterNotesFontSize(6);
  assert.equal(hooks.getFontSize(), 13);
  hooks.setPresenterAutoOpenPreference(true);
  assert.equal(hooks.getAutoOpenPref(), true);
  assert.equal(env.storageItems.get("vibe_deck_auto_presenter_view"), "1");

  // 8. Exiting Presenter View returns to Standard View without closing external presentation
  assert.equal(hooks.exitDualPresenterView({ keepSlideshowRunning: true }), true);
  assert.equal(hooks.isPresenterViewActive(), false);
  assert.equal(env.documentMock.body.classList.contains("dual-presenter-view"), false);
});

test("Audience presentation window never enters Presenter View and obeys SCREEN_BLANK and BUILD_UPDATE", async () => {
  const source = await fs.readFile(APP_PATH, "utf-8");
  const env = createStatefulMockEnv({ isPresentation: true, isExtended: true });

  const context = vm.createContext({
    console,
    window: env.windowMock,
    document: env.documentMock,
    BroadcastChannel: env.MockBroadcastChannel,
    localStorage: env.windowMock.localStorage,
    URL: globalThis.URL,
    URLSearchParams: globalThis.URLSearchParams,
    Image: class MockImage { addEventListener() {} },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {}
  });

  vm.runInContext(
    `${source}\n;globalThis.__audienceHooks = {
      initSlideshowSync,
      enterDualPresenterView,
      handleSlideshowSyncMessage,
      setDeck: (d) => { currentDeck = d; },
      setSlide: (idx) => { currentSlideIndex = idx; },
      getBuildStep: () => currentMediaBuildStep
    };`,
    context,
    { filename: APP_PATH }
  );

  const hooks = context.__audienceHooks;
  hooks.initSlideshowSync();

  assert.equal(hooks.enterDualPresenterView(), false, "Audience display must refuse entering Presenter View");
  assert.equal(env.documentMock.body.classList.contains("dual-presenter-view"), false);

  const blankOverlay = env.documentMock.getElementById("audienceBlankOverlay");
  hooks.handleSlideshowSyncMessage({
    data: { type: "SCREEN_BLANK", senderId: "laptop_ctrl", mode: "black" }
  });
  assert.equal(blankOverlay.classList.contains("hidden"), false, "Audience blank overlay must show on SCREEN_BLANK black");
  assert.equal(blankOverlay.classList.contains("is-white"), false);

  hooks.handleSlideshowSyncMessage({
    data: { type: "SCREEN_BLANK", senderId: "laptop_ctrl", mode: "white" }
  });
  assert.equal(blankOverlay.classList.contains("is-white"), true, "Audience blank overlay must support white screen");

  hooks.handleSlideshowSyncMessage({
    data: { type: "SCREEN_BLANK", senderId: "laptop_ctrl", mode: "none" }
  });
  assert.equal(blankOverlay.classList.contains("hidden"), true, "Audience blank overlay must hide when mode=none");

  hooks.setDeck({
    id: "build_sync_deck",
    slides: [
      {
        number: 1,
        title: "Build Slide",
        imageUrl: "/s1.png",
        progressiveBuilds: [
          { id: "b1", version: 1, kind: "image", imageUrl: "/s1.png" },
          { id: "b2", version: 2, kind: "image", imageUrl: "/s2.png" }
        ]
      }
    ]
  });
  hooks.setSlide(0);
  hooks.handleSlideshowSyncMessage({
    data: { type: "BUILD_UPDATE", senderId: "laptop_ctrl", slideIndex: 0, mediaBuildStep: 2 }
  });
  assert.equal(hooks.getBuildStep(), 2, "Audience display must sync BUILD_UPDATE steps");
});

test("HTML and CSS wire Presenter View, notes drawer, and strict audience-screen isolation", async () => {
  const [html, css] = await Promise.all([
    fs.readFile(HTML_PATH, "utf-8"),
    fs.readFile(CSS_PATH, "utf-8")
  ]);

  const requiredIds = [
    "presenterTopBar",
    "dualScreenPromptBar",
    "enterPresenterViewFromBannerBtn",
    "presenterViewBtn",
    "settingsPresenterViewBtn",
    "presenterSidePane",
    "pvNextSlidePreviewBtn",
    "presenterNotesTextarea",
    "pvNotesSaveStatus",
    "pvNotesFontDecBtn",
    "pvNotesFontIncBtn",
    "pvTimerDisplay",
    "pvClockDisplay",
    "pvBlackScreenBtn",
    "presenterFilmstrip",
    "normalNotesToggleBtn",
    "normalNotesDrawer",
    "normalNotesTextarea",
    "audienceBlankOverlay"
  ];
  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `index.html must contain #${id}`);
  }

  assert.match(css, /body\.dual-presenter-view\s+\.main-content/);
  assert.match(css, /body\.slideshow-display\s+\.presenter-side-pane/);
  assert.match(css, /body\.slideshow-display\s+\.normal-notes-drawer/);
  assert.match(css, /\.audience-blank-overlay/);
});
