const DEFAULT_AGENT_PATHWAY = "gemini-image-chat";
const DEFAULT_TRIAL_DECK = "Lesson_01_CELL_STRUCTURE";

let currentDeck = null;
let currentSlideIndex = 0;
let currentMediaBuildStep = 0;
let answerStates = {};
let answerRevealOrder = {};
let activeInteractiveStateByUrl = {};
let autoPlayInterval = null;
let activeSidebarTab = "overview";
let autosaveTimer = null;
let presenterMode = true;
let touchStartX = null;
let editTargetsBySlide = {};
let geminiBuildRequestStates = {};
let geminiBuildRequestCounter = 0;
let deckSessionToken = 0;
let editPointerInteraction = null;
let slideAutoAdvanceTimer = null;
let slide1VideoAutoTransitionTimer = null;

const deckSelect = document.getElementById("deckSelect");
const slideSetBtn = document.getElementById("slideSetBtn");
const setsModal = document.getElementById("setsModal");
const closeSetsModalBtn = document.getElementById("closeSetsModalBtn");
const setsCardsContainer = document.getElementById("setsCardsContainer");
const srDeckTitle = document.getElementById("srDeckTitle");
const deckTitle = document.getElementById("deckTitle");
let availableSlideSets = [];
let currentSlideSetId = null;
const slideImage = document.getElementById("slideImage");
const slideVideo = document.getElementById("slideVideo");
const videoPlayFallback = document.getElementById("videoPlayFallback");
const stageVideoToggleBtn = document.getElementById("stageVideoToggleBtn");
const stageVideoToggleIcon = document.getElementById("stageVideoToggleIcon");
const stageVideoToggleText = document.getElementById("stageVideoToggleText");
const videoControlsGroup = document.getElementById("videoControlsGroup");
const videoPlayPauseBtn = document.getElementById("videoPlayPauseBtn");
const videoPlayPauseIcon = document.getElementById("videoPlayPauseIcon");
const videoPlayPauseText = document.getElementById("videoPlayPauseText");
const videoRestartBtn = document.getElementById("videoRestartBtn");
const videoTimeBadge = document.getElementById("videoTimeBadge");
const slideStage = document.getElementById("slideStage");
const slideWrapper = document.getElementById("slideWrapper");
const webEmbedLayer = document.getElementById("webEmbedLayer");
const webEmbedFrame = document.getElementById("webEmbedFrame");

if (webEmbedFrame) {
  webEmbedFrame.addEventListener("load", () => {
    const slide = currentDeck?.slides?.[currentSlideIndex];
    const embedUrl = slide?.webEmbed?.url;
    if (embedUrl) {
      if (embedUrl.includes("quadrat") || embedUrl.includes("sampling")) {
        setTimeout(() => {
          try {
            webEmbedFrame.contentWindow.postMessage({
              type: "cvl:open-investigation",
              action: "open-investigation",
              investigation: "quadrats",
              practical: "quadrats",
              focusMode: true
            }, "*");
          } catch (_) { }
        }, 150);
      }
      attachSameOriginDomSyncBridge(webEmbedFrame, embedUrl);
    }
    const cachedState = embedUrl ? getCachedInteractiveState(embedUrl) : null;
    if (embedUrl && cachedState) {
      setTimeout(() => {
        forwardInteractiveStateToFrame({
          interactiveUrl: canonicalInteractiveUrl(embedUrl),
          state: cachedState
        });
      }, 120);
    }
  });
}
const interactiveOverlay = document.getElementById("interactiveOverlay");
const editTargetOverlay = document.getElementById("editTargetOverlay");
const editTargetBox = document.getElementById("editTargetBox");
const editTargetBoxLabel = document.getElementById("editTargetBoxLabel");
const editTargetAnchor = document.querySelector(".edit-target-anchor");
const qaControls = document.getElementById("qaControls");
const buildControlsGroup = document.getElementById("buildControlsGroup");
const answerControlsGroup = document.getElementById("answerControlsGroup");
const answerActionsGroup = document.getElementById("answerActionsGroup");
const autoPlaySequenceGroup = document.getElementById("autoPlaySequenceGroup");
const qaControlsDivider = document.getElementById("qaControlsDivider");
const answerLiveRegion = document.getElementById("answerLiveRegion");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const currentSlideNum = document.getElementById("currentSlideNum");
const totalSlidesNum = document.getElementById("totalSlidesNum");
const progressBar = document.getElementById("progressBar");
const sidebar = document.getElementById("sidebar");
const toggleSidebarBtn = document.getElementById("toggleSidebarBtn");
const thumbnailsGrid = document.getElementById("thumbnailsGrid");
const slideCountBadge = document.getElementById("slideCountBadge");
const slideOrderStatusBadge = document.getElementById("slideOrderStatusBadge");
const slideHiddenBadge = document.getElementById("slideHiddenBadge");
const openSlideSorterBtn = document.getElementById("openSlideSorterBtn");
const settingsSlideSorterBtn = document.getElementById("settingsSlideSorterBtn");
const slideSorterModal = document.getElementById("slideSorterModal");
const slideSorterGrid = document.getElementById("slideSorterGrid");
const slideSorterCountBadge = document.getElementById("slideSorterCountBadge");
const slideSorterSaveBadge = document.getElementById("slideSorterSaveBadge");
let draggedSlideIndex = null;
let sorterDraggedSlideIndex = null;
let slideOrderSaveTimer = null;
let slideOrderPersistChain = Promise.resolve();
let slideSorterDensity = "standard";
const fullscreenBtn = document.getElementById("fullscreenBtn");
const startSlideshowBtn = document.getElementById("startSlideshowBtn");
const presentationDisplayBadge = document.getElementById("presentationDisplayBadge");
let presentationWindowRef = null;

// Dual-Screen PowerPoint-Style Presenter View & Persistent Notes State + DOM Refs
const PRESENTER_AUTO_OPEN_KEY = "vibe_deck_auto_presenter_view";
const PRESENTER_NOTES_FONT_KEY = "vibe_deck_pv_notes_font_size";
const PRESENTER_FILMSTRIP_KEY = "vibe_deck_pv_filmstrip_visible";
let dualPresenterViewActive = false;
let isAudienceWindowConnected = false;
let isExternalDisplayDetected = false;
let dualScreenBannerDismissed = false;
let audienceBlankMode = "none"; // "none" | "black" | "white"
let presenterFilmstripVisible = true;
let presenterAutoOpenOnDualScreen = false;
let presenterNotesFontSize = 18;
let presenterTimerElapsedMs = 0;
let presenterTimerRunning = false;
let presenterTimerStartedAt = null;
let presenterTimerInterval = null;
let presenterClockInterval = null;
let normalNotesDrawerOpen = false;
let isReadingPresenterNotes = false;
const presenterNotesSaveTimers = new Map();
const presenterNotesPendingPayloads = new Map();
const presenterNotesDirtyKeys = new Set();

const presenterTopBar = document.getElementById("presenterTopBar");
const pvConnectionPill = document.getElementById("pvConnectionPill");
const pvConnectionText = document.getElementById("pvConnectionText");
const pvLaunchAudienceBtn = document.getElementById("pvLaunchAudienceBtn");
const pvLaunchAudienceBtnText = document.getElementById("pvLaunchAudienceBtnText");
const pvDeckTitle = document.getElementById("pvDeckTitle");
const pvTimerDisplay = document.getElementById("pvTimerDisplay");
const pvTimerToggleBtn = document.getElementById("pvTimerToggleBtn");
const pvTimerResetBtn = document.getElementById("pvTimerResetBtn");
const pvClockDisplay = document.getElementById("pvClockDisplay");
const pvCognitivePill = document.getElementById("pvCognitivePill");
const pvCognitiveText = document.getElementById("pvCognitiveText");
const pvBlackScreenBtn = document.getElementById("pvBlackScreenBtn");
const pvFilmstripToggleBtn = document.getElementById("pvFilmstripToggleBtn");
const pvAutoOpenCheckbox = document.getElementById("pvAutoOpenCheckbox");
const pvExitPresenterViewBtn = document.getElementById("pvExitPresenterViewBtn");
const pvEndSlideshowBtn = document.getElementById("pvEndSlideshowBtn");
const dualScreenPromptBar = document.getElementById("dualScreenPromptBar");
const dualScreenPromptText = document.getElementById("dualScreenPromptText");
const dualScreenAutoCheckbox = document.getElementById("dualScreenAutoCheckbox");
const enterPresenterViewFromBannerBtn = document.getElementById("enterPresenterViewFromBannerBtn");
const dismissDualScreenBannerBtn = document.getElementById("dismissDualScreenBannerBtn");
const presenterViewBtn = document.getElementById("presenterViewBtn");
const presenterViewDualDot = document.getElementById("presenterViewDualDot");
const settingsPresenterViewBtn = document.getElementById("settingsPresenterViewBtn");
const pvBlankedNotice = document.getElementById("pvBlankedNotice");
const pvBlankedNoticeText = document.getElementById("pvBlankedNoticeText");
const presenterStageControls = document.getElementById("presenterStageControls");
const pvPrevSlideBtn = document.getElementById("pvPrevSlideBtn");
const pvNextSlideBtn = document.getElementById("pvNextSlideBtn");
const pvCurrentSlideNum = document.getElementById("pvCurrentSlideNum");
const pvTotalSlidesNum = document.getElementById("pvTotalSlidesNum");
const pvSlideHiddenTag = document.getElementById("pvSlideHiddenTag");
const pvCurrentSlideTitle = document.getElementById("pvCurrentSlideTitle");
const slideDrawCanvas = document.getElementById("slideDrawCanvas");
const pvDrawToggleBtn = document.getElementById("pvDrawToggleBtn");
const pvDrawInkDot = document.getElementById("pvDrawInkDot");
const pvDrawTools = document.getElementById("pvDrawTools");
const pvDrawEraserBtn = document.getElementById("pvDrawEraserBtn");
const pvDrawUndoBtn = document.getElementById("pvDrawUndoBtn");
const pvDrawClearBtn = document.getElementById("pvDrawClearBtn");
const presenterFilmstrip = document.getElementById("presenterFilmstrip");
const presenterSidePane = document.getElementById("presenterSidePane");
const pvNextSlideLabel = document.getElementById("pvNextSlideLabel");
const pvNextSlideMeta = document.getElementById("pvNextSlideMeta");
const pvNextSlidePreviewBtn = document.getElementById("pvNextSlidePreviewBtn");
const pvNextSlideImg = document.getElementById("pvNextSlideImg");
const pvNextSlideEndState = document.getElementById("pvNextSlideEndState");
const pvNextSlideBadge = document.getElementById("pvNextSlideBadge");
const pvNextSlideTitle = document.getElementById("pvNextSlideTitle");
const pvNotesSlideBadge = document.getElementById("pvNotesSlideBadge");
const pvNotesSaveStatus = document.getElementById("pvNotesSaveStatus");
const pvNotesFontDecBtn = document.getElementById("pvNotesFontDecBtn");
const pvNotesFontIncBtn = document.getElementById("pvNotesFontIncBtn");
const pvNotesFontSizeLabel = document.getElementById("pvNotesFontSizeLabel");
const pvReadNotesBtn = document.getElementById("pvReadNotesBtn");
const presenterNotesTextarea = document.getElementById("presenterNotesTextarea");
const pvNotesMeta = document.getElementById("pvNotesMeta");
const normalNotesDrawer = document.getElementById("normalNotesDrawer");
const normalNotesSlideBadge = document.getElementById("normalNotesSlideBadge");
const normalNotesSaveStatus = document.getElementById("normalNotesSaveStatus");
const normalNotesMeta = document.getElementById("normalNotesMeta");
const normalNotesOpenPresenterBtn = document.getElementById("normalNotesOpenPresenterBtn");
const normalNotesCloseBtn = document.getElementById("normalNotesCloseBtn");
const normalNotesTextarea = document.getElementById("normalNotesTextarea");
const normalNotesToggleBtn = document.getElementById("normalNotesToggleBtn");
const normalNotesIndicatorDot = document.getElementById("normalNotesIndicatorDot");
const audienceBlankOverlay = document.getElementById("audienceBlankOverlay");
const analyticsModalBtn = document.getElementById("analyticsModalBtn");
const analyticsModal = document.getElementById("analyticsModal");
const closeAnalyticsModalBtn = document.getElementById("closeAnalyticsModalBtn");
const analyticsStatusBadge = document.getElementById("analyticsStatusBadge");
const analyticsOverviewTitle = document.getElementById("analyticsOverviewTitle");
const analyticsScopeCaption = document.getElementById("analyticsScopeCaption");
const analyticsAllDecksNotice = document.getElementById("analyticsAllDecksNotice");
const analyticsTotalTime = document.getElementById("analyticsTotalTime");
const analyticsSessionCount = document.getElementById("analyticsSessionCount");
const analyticsSlidesTracked = document.getElementById("analyticsSlidesTracked");
const analyticsCurrentSlidePhase = document.getElementById("analyticsCurrentSlidePhase");
const analyticsAvgPace = document.getElementById("analyticsAvgPace");
const analyticsPaceGuide = document.getElementById("analyticsPaceGuide");
const actualStackRowLabel = document.getElementById("actualStackRowLabel");
const actualStackBar = document.getElementById("actualStackBar");
const targetStackBar = document.getElementById("targetStackBar");
const stageComparisonLegend = document.getElementById("stageComparisonLegend");
const donutChartSvg = document.getElementById("donutChartSvg");
const donutCenterMetric = document.getElementById("donutCenterMetric");
const donutCenterInfo = document.getElementById("donutCenterInfo");
const chartLegend = document.getElementById("chartLegend");
const analyticsSideCallout = document.getElementById("analyticsSideCallout");
const sideCalloutTitle = document.getElementById("sideCalloutTitle");
const sideCalloutBody = document.getElementById("sideCalloutBody");
const analyticsInsightsGrid = document.getElementById("analyticsInsightsGrid");
const phaseCardsList = document.getElementById("phaseCardsList");
const toggleSlideTableBtn = document.getElementById("toggleSlideTableBtn");
const slideTableExpandIcon = document.getElementById("slideTableExpandIcon");
const slideDwellTableWrap = document.getElementById("slideDwellTableWrap");
const slideDwellTable = document.getElementById("slideDwellTable");
const slideDwellTableBody = document.getElementById("slideDwellTableBody");
const analyticsSlideCountBadge = document.getElementById("analyticsSlideCountBadge");
const chartModeActualBtn = document.getElementById("chartModeActualBtn");
const chartModeTargetBtn = document.getElementById("chartModeTargetBtn");
const scopeDeckBtn = document.getElementById("scopeDeckBtn");
const scopeTimetableBtn = document.getElementById("scopeTimetableBtn");
const scopeAllDecksBtn = document.getElementById("scopeAllDecksBtn");
const analyticsTimetableSection = document.getElementById("analyticsTimetableSection");
const reopenTimetableNavBtn = document.getElementById("reopenTimetableNavBtn");
const closeTimetableComponentBtn = document.getElementById("closeTimetableComponentBtn");
const timetableWeekSelect = document.getElementById("timetableWeekSelect");
const prevTimetableWeekBtn = document.getElementById("prevTimetableWeekBtn");
const nextTimetableWeekBtn = document.getElementById("nextTimetableWeekBtn");
const planningTable = document.getElementById("planningTable");
const activeLessonFilterBar = document.getElementById("activeLessonFilterBar");
const activeFilterGroupBadge = document.getElementById("activeFilterGroupBadge");
const activeFilterTopicText = document.getElementById("activeFilterTopicText");
const activeFilterSlotTag = document.getElementById("activeFilterSlotTag");
const loadFilteredDeckBtn = document.getElementById("loadFilteredDeckBtn");
const clearLessonFilterBtn = document.getElementById("clearLessonFilterBtn");
const analyticsOptionsBtn = document.getElementById("analyticsOptionsBtn");
const analyticsOptionsMenu = document.getElementById("analyticsOptionsMenu");
const analyticsOptionsDropdownWrap = document.getElementById("analyticsOptionsDropdownWrap");
const analyticsExportBtn = document.getElementById("analyticsExportBtn");
const analyticsExportMenu = document.getElementById("analyticsExportMenu");
const analyticsExportDropdownWrap = document.getElementById("analyticsExportDropdownWrap");
const exportCurrentJsonBtn = document.getElementById("exportCurrentJsonBtn");
const exportAllJsonBtn = document.getElementById("exportAllJsonBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const analyticsDeleteLatestBtn = document.getElementById("analyticsDeleteLatestBtn");
const analyticsResetBtn = document.getElementById("analyticsResetBtn");
const analyticsModalNotice = document.getElementById("analyticsModalNotice");
const isPresentationWindow =
  typeof window !== "undefined" &&
    window?.location?.search &&
    typeof URLSearchParams !== "undefined"
    ? new URLSearchParams(window.location.search).get("presentation") === "1"
    : false;
let slideshowChannel = null;
const windowClientId = "win_" + Math.random().toString(36).slice(2) + "_" + Date.now();
const revealAllBtn = document.getElementById("revealAllBtn");
const hideAllBtn = document.getElementById("hideAllBtn");
const serialStepBadge = document.getElementById("serialStepBadge");
const prevBuildStepBtn = document.getElementById("prevBuildStepBtn");
const nextBuildStepBtn = document.getElementById("nextBuildStepBtn");
const answerStepBadge = document.getElementById("answerStepBadge");
const prevAnswerBtn = document.getElementById("prevAnswerBtn");
const nextAnswerBtn = document.getElementById("nextAnswerBtn");
const autoPlayBuildsBtn = document.getElementById("autoPlayBuildsBtn");
const editComponentBtn = document.getElementById("editComponentBtn");
const changeSlideHeading = document.getElementById("changeSlideHeading");
const editModeBadge = document.getElementById("editModeBadge");
const selectedTargetSummary = document.getElementById("selectedTargetSummary");
const selectedTargetName = document.getElementById("selectedTargetName");
const selectedTargetMeta = document.getElementById("selectedTargetMeta");
const targetRevealModeRow = document.getElementById("targetRevealModeRow");
const targetRevealModeSelect = document.getElementById("targetRevealModeSelect");
const targetToggleRevealBtn = document.getElementById("targetToggleRevealBtn");
const clearEditTargetBtn = document.getElementById("clearEditTargetBtn");
const tabOverviewBtn = document.getElementById("tabOverviewBtn");
const tabEditorBtn = document.getElementById("tabEditorBtn");
const componentEditorView = document.getElementById("componentEditorView");
const modeToggleBtn = document.getElementById("modeToggleBtn");
const modeText = document.getElementById("modeText");
const cognitiveBadge = document.getElementById("cognitiveBadge");
const cognitiveTimeText = document.getElementById("cognitiveTimeText");
const vciPill = document.getElementById("vciPill");
const cognitiveModal = document.getElementById("cognitiveModal");
const cognitiveModalBody = document.getElementById("cognitiveModalBody");
const closeModalBtn = document.getElementById("closeModalBtn");

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundPercent(value) {
  return Math.round(value * 10) / 10;
}

function editTargetKey(slide = currentDeck?.slides[currentSlideIndex]) {
  if (!currentDeck || !slide) return null;
  return `${currentDeck.id}:${slide.number}`;
}

function getSelectedEditTarget(slide = currentDeck?.slides[currentSlideIndex]) {
  const key = editTargetKey(slide);
  return key ? editTargetsBySlide[key] || null : null;
}

function normalizeClientBounds(bounds) {
  const x = clamp(Number(bounds?.x) || 0, 0, 96);
  const y = clamp(Number(bounds?.y) || 0, 0, 96);
  const w = clamp(Number(bounds?.w) || 4, 4, 100 - x);
  const h = clamp(Number(bounds?.h) || 4, 4, 100 - y);
  return {
    x: roundPercent(x),
    y: roundPercent(y),
    w: roundPercent(w),
    h: roundPercent(h)
  };
}

function targetPointFromBounds(bounds) {
  return {
    x: roundPercent(bounds.x + bounds.w / 2),
    y: roundPercent(bounds.y + bounds.h / 2)
  };
}

function defaultRegionBounds(point) {
  const w = 24;
  const h = 18;
  return normalizeClientBounds({
    x: point.x - w / 2,
    y: point.y - h / 2,
    w,
    h
  });
}

function formatTargetBounds(bounds) {
  return `Left ${bounds.x.toFixed(1)}% · Top ${bounds.y.toFixed(1)}% · ${bounds.w.toFixed(1)}% × ${bounds.h.toFixed(1)}%`;
}

function isUsableAnswerBounds(bounds) {
  return Boolean(
    bounds &&
    Number.isFinite(Number(bounds.x)) &&
    Number.isFinite(Number(bounds.y)) &&
    Number.isFinite(Number(bounds.w)) &&
    Number.isFinite(Number(bounds.h)) &&
    Number(bounds.w) > 0 &&
    Number(bounds.h) > 0
  );
}

function answerBoundsSignature(bounds) {
  if (!isUsableAnswerBounds(bounds)) return "";
  const normalized = normalizeClientBounds(bounds);
  return [normalized.x, normalized.y, normalized.w, normalized.h].join(":");
}

function getAnswerRegionSet(cell) {
  const declaredRegions = Array.isArray(cell?.answerRegions)
    ? cell.answerRegions.filter(isUsableAnswerBounds)
    : [];
  const primarySource = isUsableAnswerBounds(cell?.answerBounds)
    ? cell.answerBounds
    : isUsableAnswerBounds(cell?.bounds)
      ? cell.bounds
      : declaredRegions[0] || null;

  if (!primarySource) return { primary: null, secondary: [], all: [] };

  const primary = normalizeClientBounds(primarySource);
  const seen = new Set();
  const all = [primary, ...declaredRegions.map(normalizeClientBounds)].filter((bounds) => {
    const signature = answerBoundsSignature(bounds);
    if (!signature || seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });

  return { primary, secondary: all.slice(1), all };
}

function setPrimaryAnswerBounds(cell, nextBounds) {
  const previousPrimary = getAnswerRegionSet(cell).primary;
  const previousSignature = answerBoundsSignature(previousPrimary);
  const normalizedNext = normalizeClientBounds(nextBounds);

  cell.answerBounds = { ...normalizedNext };
  if (Array.isArray(cell.answerRegions) && previousSignature) {
    cell.answerRegions = cell.answerRegions.map((region) =>
      answerBoundsSignature(region) === previousSignature
        ? { ...region, ...normalizedNext }
        : region
    );
  }
}

function renderEditTargetSelection() {
  if (!editTargetOverlay || !editTargetBox) return;
  const editingActive =
    activeSidebarTab === "editor" && presenterMode && !sidebar?.classList.contains("collapsed");
  const target = getSelectedEditTarget();

  editTargetOverlay.classList.toggle("active", editingActive);
  editTargetOverlay.classList.toggle("has-target", Boolean(target));

  if (!editingActive || !target) {
    editTargetBox.classList.add("hidden");
    editTargetBox.setAttribute("aria-hidden", "true");
    return;
  }

  const bounds = target.bounds;
  editTargetBox.style.left = `${bounds.x}%`;
  editTargetBox.style.top = `${bounds.y}%`;
  editTargetBox.style.width = `${bounds.w}%`;
  editTargetBox.style.height = `${bounds.h}%`;
  editTargetBoxLabel.textContent = target.label;
  if (editTargetAnchor) {
    editTargetAnchor.style.left = `${clamp(
      ((target.point.x - bounds.x) / bounds.w) * 100,
      0,
      100
    )}%`;
    editTargetAnchor.style.top = `${clamp(
      ((target.point.y - bounds.y) / bounds.h) * 100,
      0,
      100
    )}%`;
  }
  editTargetBox.classList.remove("hidden");
  editTargetBox.setAttribute("aria-hidden", "false");
}

function renderSelectedTargetSummary() {
  if (!selectedTargetSummary) return;
  const slide = currentDeck?.slides[currentSlideIndex];
  const target = getSelectedEditTarget(slide);

  selectedTargetSummary.classList.toggle("has-selection", Boolean(target));
  clearEditTargetBtn?.classList.toggle("hidden", !target);
  if (editModeBadge) {
    editModeBadge.textContent = target ? "Target locked" : "Select on slide";
  }

  if (!target) {
    selectedTargetName.textContent = "Whole slide";
    selectedTargetMeta.textContent = "Click the slide to isolate a component.";
    targetRevealModeRow?.classList.add("hidden");
    return;
  }

  selectedTargetName.textContent = target.label;
  selectedTargetMeta.textContent = formatTargetBounds(target.bounds);
  targetRevealModeRow?.classList.remove("hidden");

  if (targetRevealModeSelect) {
    let currentMode = "none";
    let isComponent = false;
    let isRevealed = false;

    if (target.type === "component" && slide) {
      const cell = (slide.interactiveCells || []).find((c) => c.id === target.id);
      if (cell) {
        isComponent = true;
        currentMode = normalizeRevealMode(cell);
        isRevealed = isAnswerRevealed(slide, cell);
      } else {
        currentMode = "unmask";
      }
    } else if (target.type === "region") {
      currentMode = target.revealMode || "none";
    }

    targetRevealModeSelect.value = currentMode;

    if (targetToggleRevealBtn) {
      if (isComponent) {
        targetToggleRevealBtn.classList.remove("hidden");
        targetToggleRevealBtn.textContent = isRevealed ? "◉ Revealed" : "● Masked";
        targetToggleRevealBtn.classList.toggle("revealed", isRevealed);
        targetToggleRevealBtn.title = isRevealed ? "Click to mask" : "Click to reveal";
      } else {
        targetToggleRevealBtn.classList.add("hidden");
      }
    }
  }
}

function setSelectedEditTarget(target, { rerenderPanel = true, focusInput = false } = {}) {
  const key = editTargetKey();
  if (!key) return;

  if (target) {
    const bounds = normalizeClientBounds(target.bounds);
    const targetX = Number(target.point?.x);
    const targetY = Number(target.point?.y);
    editTargetsBySlide[key] = {
      type: target.type === "component" ? "component" : "region",
      id: String(target.id || `region_${currentDeck.slides[currentSlideIndex].number}`),
      label: String(target.label || "Custom region"),
      bounds,
      point: Number.isFinite(targetX) && Number.isFinite(targetY)
        ? {
          x: roundPercent(clamp(targetX, bounds.x, bounds.x + bounds.w)),
          y: roundPercent(clamp(targetY, bounds.y, bounds.y + bounds.h))
        }
        : targetPointFromBounds(bounds)
    };
  } else {
    delete editTargetsBySlide[key];
  }

  renderEditTargetSelection();
  renderSelectedTargetSummary();
  if (rerenderPanel) renderComponentEditorPanel();
}

function componentEditTarget(slide, cell, index) {
  const bounds = getAnswerRegionSet(cell).primary || normalizeClientBounds(cell.bounds);
  return {
    type: "component",
    id: cell.id,
    label: `Answer ${index + 1}: ${cell.question}`,
    bounds,
    point: targetPointFromBounds(bounds)
  };
}

function selectTargetAtPoint(point) {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  const cells = Array.isArray(slide.interactiveCells) ? slide.interactiveCells : [];
  const matchIndex = cells.findIndex((cell) => {
    const bounds = getAnswerRegionSet(cell).primary;
    if (!bounds) return false;
    return (
      point.x >= bounds.x &&
      point.x <= bounds.x + bounds.w &&
      point.y >= bounds.y &&
      point.y <= bounds.y + bounds.h
    );
  });

  if (matchIndex >= 0) {
    const cell = cells[matchIndex];
    setSelectedEditTarget(
      {
        ...componentEditTarget(slide, cell, matchIndex),
        point
      },
      { focusInput: true }
    );
    return;
  }

  setSelectedEditTarget(
    {
      type: "region",
      id: `region_${slide.number}`,
      label: `Custom region on slide ${slide.number}`,
      bounds: defaultRegionBounds(point),
      point
    },
    { focusInput: true }
  );
}

function pointFromPointerEvent(event) {
  const rect = editTargetOverlay.getBoundingClientRect();
  return {
    x: roundPercent(clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100)),
    y: roundPercent(clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100))
  };
}

function syncSelectedComponentBounds(target) {
  if (!currentDeck || target?.type !== "component") return;
  const slide = currentDeck.slides[currentSlideIndex];
  const cell = slide.interactiveCells?.find((candidate) => candidate.id === target.id);
  if (!cell) return;

  setPrimaryAnswerBounds(cell, target.bounds);
  triggerAutosaveBounds(slide);
  renderSlideStage(slide);
}

function answerKey(slide, cell) {
  return `${currentDeck.id}:${slide.number}:${cell.id}`;
}

function answerOrderKey(slide) {
  return `${currentDeck.id}:${slide.number}`;
}

function getInteractiveCells(slide) {
  const cells = Array.isArray(slide?.interactiveCells)
    ? slide.interactiveCells
    : Array.isArray(slide?.reveals)
      ? slide.reveals
      : [];
  cells.forEach((cell, index) => {
    if (cell && !cell.id) cell.id = `question_${index + 1}`;
  });
  return cells;
}

function isAnswerRevealed(slide, cell) {
  return answerStates[answerKey(slide, cell)] === true;
}

function setAnswerRevealed(slide, cell, revealed) {
  const key = answerKey(slide, cell);
  const orderKey = answerOrderKey(slide);
  const order = Array.isArray(answerRevealOrder[orderKey])
    ? answerRevealOrder[orderKey].filter((id) => id !== cell.id)
    : [];

  answerStates[key] = Boolean(revealed);
  if (revealed) order.push(cell.id);
  answerRevealOrder[orderKey] = order;
}

function getAnswerRevealOrder(slide) {
  const validIds = new Set(getInteractiveCells(slide).map((cell) => cell.id));
  const order = Array.isArray(answerRevealOrder[answerOrderKey(slide)])
    ? answerRevealOrder[answerOrderKey(slide)]
    : [];
  return order.filter((id) => validIds.has(id));
}

function getRevealedAnswerCount(slide) {
  return getInteractiveCells(slide).filter((cell) => isAnswerRevealed(slide, cell)).length;
}

function normalizeMediaStatus(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replaceAll("_", "-")
    .replaceAll(" ", "-");
}

function getGeminiCellForBuild(slide, step) {
  if (!step?.id || !Array.isArray(slide?.geminiImageCells)) return null;
  return slide.geminiImageCells.find((cell) => cell?.id === step.id) || null;
}

function approvedGeminiImageUrl(slide, step) {
  const cell = getGeminiCellForBuild(slide, step);
  const source = String(step?.source || cell?.source || "").toLowerCase();
  if (source !== DEFAULT_AGENT_PATHWAY) return null;

  const generationStatus = normalizeMediaStatus(
    step?.generationStatus || cell?.generationStatus || cell?.status
  );
  const qaStatus = normalizeMediaStatus(step?.qaStatus || cell?.qaStatus);
  const generationSignals = [
    step?.generationStatus,
    step?.status,
    cell?.generationStatus,
    cell?.status
  ]
    .map(normalizeMediaStatus)
    .filter(Boolean);
  const qaSignals = [step?.qaStatus, cell?.qaStatus]
    .map(normalizeMediaStatus)
    .filter(Boolean);
  const blockedGenerationStates = new Set([
    "planned",
    "failed",
    "error",
    "queued",
    "pending",
    "generating"
  ]);
  if (generationSignals.some((status) => blockedGenerationStates.has(status))) return null;
  if (qaSignals.some((status) => status !== "approved")) return null;
  if (generationStatus !== "ready" || qaStatus !== "approved") return null;

  const outputUrl =
    step?.outputImageUrl ||
    cell?.outputImageUrl ||
    step?.approvedImageUrl ||
    cell?.approvedImageUrl ||
    step?.imageUrl ||
    null;
  if (!outputUrl) return null;

  const normalizedOutputUrl = String(outputUrl).trim();
  const fallbackUrls = [
    step?.fallbackImageUrl,
    cell?.fallbackImageUrl,
    step?.sourceImageUrl,
    cell?.sourceImageUrl,
    slide?.originalImageUrl,
    slide?.imageUrl
  ]
    .filter(Boolean)
    .map((url) => String(url).trim());
  return fallbackUrls.includes(normalizedOutputUrl) ? null : normalizedOutputUrl;
}

function normalizeBuildSteps(slide) {
  const rawSteps = Array.isArray(slide?.progressiveBuilds) ? slide.progressiveBuilds : [];
  let steps = rawSteps.map((rawStep, index) => {
    const step = rawStep && typeof rawStep === "object" ? rawStep : {};
    const matchingGeminiCell = getGeminiCellForBuild(slide, step);
    const explicitKind = String(step.kind || step.mediaType || step.type || "").toLowerCase();
    const videoUrl = step.videoUrl || step.video?.url || step.videoFileName || null;
    const source = String(step.source || matchingGeminiCell?.source || "").toLowerCase();
    const approvedImageUrl = approvedGeminiImageUrl(slide, step);
    const imageUrl = source === DEFAULT_AGENT_PATHWAY
      ? approvedImageUrl
      : step.outputImageUrl || step.imageUrl || step.image?.url || step.imageFileName || null;
    const kind = explicitKind.includes("video") || String(step.mimeType || "").startsWith("video/") || Boolean(videoUrl)
      ? "video"
      : "image";

    return {
      ...step,
      id: String(step.id || step.stepId || `build_${step.version || index + 1}`),
      version: Number(step.version) || index + 1,
      kind,
      source: source || step.source,
      label: String(step.label || `Build ${index + 1}`),
      imageUrl: imageUrl || (
        kind === "image" && source !== DEFAULT_AGENT_PATHWAY ? slide?.imageUrl : null
      ),
      videoUrl,
      posterUrl: step.posterUrl || step.fallbackImageUrl || imageUrl || slide?.imageUrl || "",
      startTime: Number.isFinite(Number(step.startTime)) ? Number(step.startTime) : 0,
      endTime: Number.isFinite(Number(step.endTime)) ? Number(step.endTime) : null
    };
  });

  // Legacy manifests sometimes stored a slide-level video and expected it to
  // occupy the first progressive step.
  const legacySlideVideoUrl = slide?.videoUrl || slide?.videoFileName;
  if (legacySlideVideoUrl) {
    if (steps.length === 0) {
      steps = [
        {
          id: "build_video_1",
          version: 1,
          kind: "video",
          label: slide.videoLabel || "Video",
          videoUrl: legacySlideVideoUrl,
          imageUrl: null,
          posterUrl: slide.posterUrl || slide.imageUrl || "",
          startTime: Number.isFinite(Number(slide.startTime)) ? Number(slide.startTime) : 0,
          endTime: Number.isFinite(Number(slide.endTime)) ? Number(slide.endTime) : null
        }
      ];
    } else if (!steps.some((step) => Boolean(step.videoUrl))) {
      steps[0] = {
        ...steps[0],
        kind: "video",
        videoUrl: legacySlideVideoUrl,
        posterUrl: steps[0].posterUrl || slide.posterUrl || slide.imageUrl || ""
      };
    }
  }

  return steps.filter((step) =>
    step.kind === "video" ? Boolean(step.videoUrl) : Boolean(step.imageUrl)
  );
}

function isVideoMediaEntry(entry) {
  if (!entry || typeof entry !== "object") return false;
  const explicitKind = String(entry.kind || entry.mediaType || entry.type || "").toLowerCase();
  return (
    explicitKind.includes("video") ||
    String(entry.source || "").toLowerCase() === "gemini-video" ||
    String(entry.mimeType || "").toLowerCase().startsWith("video/") ||
    Boolean(entry.videoUrl || entry.videoFileName || entry.video?.url)
  );
}

function slideHasProtectedVideoMedia(slide) {
  if (!slide || typeof slide !== "object") return false;
  if (
    slide.protectedVideo === true ||
    slide.animationPlan?.mode === "protected-video" ||
    Number(slide.animationPlan?.protectedVideoCount) > 0
  ) {
    return true;
  }

  const mediaEntries = [
    slide,
    ...(Array.isArray(slide.progressiveBuilds) ? slide.progressiveBuilds : []),
    ...(Array.isArray(slide.mediaBuilds) ? slide.mediaBuilds : []),
    ...(Array.isArray(slide.generatedMedia) ? slide.generatedMedia : []),
    ...(Array.isArray(slide.media) ? slide.media : []),
    ...(Array.isArray(slide.history) ? slide.history : [])
  ];
  return mediaEntries.some(isVideoMediaEntry);
}

function getSidebarGeminiImageCells(slide) {
  if (slideHasProtectedVideoMedia(slide)) return [];
  const cells = Array.isArray(slide?.geminiImageCells) ? slide.geminiImageCells : [];
  return cells.filter(
    (cell) =>
      cell &&
      cell.source === DEFAULT_AGENT_PATHWAY &&
      Boolean(cell.id) &&
      Boolean(String(cell.prompt || "").trim())
  );
}

function geminiBuildRequestKey(deckId, slideNumber, buildId) {
  return `${deckId}:${slideNumber}:${buildId}`;
}

function hasLiveWebEmbed(slide) {
  return Boolean(slide?.interactiveType === "web_embed" && slide.webEmbed?.url);
}

function isApprovedGeminiImageStep(step) {
  return step?.kind === "image" && step.source === DEFAULT_AGENT_PATHWAY;
}

function getStageBuildSteps(slide) {
  const mediaSteps = normalizeBuildSteps(slide);
  const hasApprovedGeminiImages = mediaSteps.some(isApprovedGeminiImageStep);
  if (!hasLiveWebEmbed(slide) || !hasApprovedGeminiImages) return mediaSteps;

  return [
    ...mediaSteps,
    {
      id: `web_embed_${slide.number || "slide"}_live`,
      version: mediaSteps.length + 1,
      kind: "web-embed",
      label: slide.webEmbed.label || slide.webEmbed.title || "Live interactive",
      webEmbed: slide.webEmbed
    }
  ];
}

function shouldRenderDirectWebEmbed(slide) {
  return hasLiveWebEmbed(slide) && !normalizeBuildSteps(slide).some(isApprovedGeminiImageStep);
}

function isGeneratedQuestionAnswerSequence(slide) {
  if (
    slide?.interactiveType === "starter_qa_grid" ||
    getInteractiveCells(slide).length === 0
  ) {
    return false;
  }
  const usesQuestionAnswerStrategy =
    slide?.animationPlan?.strategy === "question-answer-reveal" ||
    slide?.geminiImageCells?.some(
      (cell) => cell?.strategy === "question-answer-reveal"
    );
  return Boolean(
    usesQuestionAnswerStrategy &&
    normalizeBuildSteps(slide).some(isApprovedGeminiImageStep)
  );
}

function questionAnswerBuildSteps(slide) {
  if (!isGeneratedQuestionAnswerSequence(slide)) return [];
  const strategyCellIds = new Set(
    (slide.geminiImageCells || [])
      .filter((cell) => cell?.strategy === "question-answer-reveal")
      .map((cell) => cell.id)
  );
  return normalizeBuildSteps(slide).filter(
    (step) =>
      isApprovedGeminiImageStep(step) &&
      (strategyCellIds.size === 0 || strategyCellIds.has(step.id))
  );
}

function questionAnswerRevealCountForCurrentStep(slide) {
  if (!isGeneratedQuestionAnswerSequence(slide)) return null;
  const stageSteps = getStageBuildSteps(slide);
  if (currentMediaBuildStep <= 0) return 0;
  const currentStep = stageSteps[currentMediaBuildStep - 1];
  const cells = getInteractiveCells(slide);
  if (currentStep?.kind === "web-embed") return cells.length;

  const answerBuilds = questionAnswerBuildSteps(slide);
  const answerBuildIndex = answerBuilds.findIndex((step) => step.id === currentStep?.id);
  if (answerBuildIndex >= 0) return clamp(answerBuildIndex, 0, cells.length);

  const currentStageIndex = stageSteps.findIndex((step) => step.id === currentStep?.id);
  const lastAnswerStageIndex = stageSteps.findIndex(
    (step) => step.id === answerBuilds.at(-1)?.id
  );
  return currentStageIndex > lastAnswerStageIndex ? cells.length : 0;
}

function syncQuestionAnswersToCurrentBuild(slide) {
  const revealCount = questionAnswerRevealCountForCurrentStep(slide);
  if (revealCount === null) return null;
  getInteractiveCells(slide).forEach((cell, index) => {
    setAnswerRevealed(slide, cell, index < revealCount);
  });
  return revealCount;
}

function setQuestionAnswerRevealCount(slide, requestedCount) {
  if (!isGeneratedQuestionAnswerSequence(slide)) return false;
  const cells = getInteractiveCells(slide);
  const answerBuilds = questionAnswerBuildSteps(slide);
  if (answerBuilds.length === 0) return false;
  const revealCount = clamp(Number(requestedCount) || 0, 0, cells.length);
  const targetBuild = answerBuilds[Math.min(revealCount, answerBuilds.length - 1)];
  const stageIndex = getStageBuildSteps(slide).findIndex(
    (step) => step.id === targetBuild?.id
  );
  if (stageIndex < 0) return false;
  currentMediaBuildStep = stageIndex + 1;
  syncQuestionAnswersToCurrentBuild(slide);
  return true;
}

function currentBuildForSlide(slide) {
  const steps = getStageBuildSteps(slide);
  return currentMediaBuildStep > 0 ? steps[currentMediaBuildStep - 1] || null : null;
}

function isSequenceComplete(slide) {
  const buildsComplete = currentMediaBuildStep >= getStageBuildSteps(slide).length;
  const answersComplete = getRevealedAnswerCount(slide) >= getInteractiveCells(slide).length;
  return buildsComplete && answersComplete;
}

function updateStageControls(slide) {
  const buildSteps = getStageBuildSteps(slide);
  const cells = getInteractiveCells(slide);
  const hasBuilds = buildSteps.length > 0;
  const hasAnswers = cells.length > 0;
  const synchronizedAnswers = isGeneratedQuestionAnswerSequence(slide);
  const revealedCount = getRevealedAnswerCount(slide);
  const currentBuild = currentBuildForSlide(slide);
  const hasVideo = currentBuild?.kind === "video" || Boolean(slideVideo && !slideVideo.classList.contains("hidden") && slideVideo.src);
  // In student mode, serial build steps are teacher-only and hidden, so only answer reveals or video controls can be shown.
  // In presenter mode (or dual-screen Presenter View on laptop), build steps, answers, or video controls allow controls.
  const hasComponentsToHideOrReveal = (presenterMode || dualPresenterViewActive)
    ? (hasBuilds || hasAnswers || hasVideo)
    : (hasAnswers || hasVideo);

  qaControls?.classList.toggle("hidden", !hasComponentsToHideOrReveal);
  videoControlsGroup?.classList.toggle("hidden", !hasVideo || isPresentationWindow);
  if (stageVideoToggleBtn) {
    stageVideoToggleBtn.classList.toggle("hidden", !hasVideo || isPresentationWindow);
  }
  buildControlsGroup?.classList.toggle("hidden", !hasBuilds);
  answerControlsGroup?.classList.toggle("hidden", !hasAnswers || synchronizedAnswers);
  answerActionsGroup?.classList.toggle("hidden", !hasAnswers);
  autoPlaySequenceGroup?.classList.toggle("hidden", (!hasBuilds && !hasAnswers) || hasVideo);
  qaControlsDivider?.classList.toggle("hidden", !hasAnswers || !hasVideo);
  if (hasVideo) {
    updateVideoPlaybackStateUI(slideVideo ? !slideVideo.paused : false);
  }

  if (qaControls) {
    qaControls.setAttribute(
      "aria-label",
      hasVideo
        ? "Video playback and stage controls"
        : synchronizedAnswers
          ? "Synchronized question and answer build controls"
          : hasBuilds && hasAnswers
            ? "Build and answer controls"
            : hasBuilds
              ? "Progressive build controls"
              : "Answer reveal controls"
    );
  }
  const minStep = buildSteps.length > 0 ? 1 : 0;
  if (serialStepBadge) {
    serialStepBadge.textContent = buildSteps.length > 0
      ? `${currentMediaBuildStep} / ${buildSteps.length} · ${currentBuild?.label || `Build ${currentMediaBuildStep}`}`
      : "0 / 0";
  }
  if (answerStepBadge) {
    answerStepBadge.textContent = revealedCount === 0
      ? `0 / ${cells.length} · hidden`
      : `${revealedCount} / ${cells.length} revealed`;
  }

  if (prevBuildStepBtn) prevBuildStepBtn.disabled = currentMediaBuildStep <= minStep;
  if (nextBuildStepBtn) nextBuildStepBtn.disabled = currentMediaBuildStep >= buildSteps.length;
  if (prevAnswerBtn) prevAnswerBtn.disabled = revealedCount === 0;
  if (nextAnswerBtn) nextAnswerBtn.disabled = revealedCount >= cells.length;
  if (revealAllBtn) revealAllBtn.disabled = !hasAnswers || revealedCount >= cells.length;
  if (hideAllBtn) hideAllBtn.disabled = !hasAnswers || revealedCount === 0;
  if (autoPlayBuildsBtn && !autoPlayInterval) {
    autoPlayBuildsBtn.disabled = isSequenceComplete(slide);
  }
}

function stopAutoPlay() {
  if (autoPlayInterval) clearTimeout(autoPlayInterval);
  autoPlayInterval = null;
  if (autoPlayBuildsBtn) {
    autoPlayBuildsBtn.classList.remove("active");
    autoPlayBuildsBtn.innerHTML = "<span>▶</span> Auto play";
  }
}

function autoPlayDelayForSlide(slide) {
  const currentBuild = currentBuildForSlide(slide);
  if (
    currentBuild?.kind === "video" &&
    currentBuild.endTime !== null &&
    currentBuild.endTime > currentBuild.startTime
  ) {
    return Math.max(800, (currentBuild.endTime - currentBuild.startTime) * 1000 + 200);
  }
  return Number(currentBuild?.autoAdvanceDelayMs) ||
    Number(slide.serialAnimation?.autoAdvanceDelayMs) ||
    2500;
}

function scheduleAutoPlay(slide) {
  autoPlayInterval = setTimeout(() => {
    if (currentDeck?.slides[currentSlideIndex] !== slide || isSequenceComplete(slide)) {
      stopAutoPlay();
      updateStageControls(slide);
      return;
    }
    advanceSerialBuildStep();
    if (!isSequenceComplete(slide)) scheduleAutoPlay(slide);
    else {
      stopAutoPlay();
      updateStageControls(slide);
    }
  }, autoPlayDelayForSlide(slide));
}

function toggleAutoPlay() {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  if (getStageBuildSteps(slide).length === 0 && getInteractiveCells(slide).length === 0) return;

  if (autoPlayInterval) {
    stopAutoPlay();
    updateStageControls(slide);
    return;
  }

  if (isSequenceComplete(slide)) return;

  autoPlayBuildsBtn?.classList.add("active");
  if (autoPlayBuildsBtn) {
    autoPlayBuildsBtn.disabled = false;
    autoPlayBuildsBtn.innerHTML = "<span>Ⅱ</span> Pause";
  }
  scheduleAutoPlay(slide);
}

let imageRenderToken = 0;
let videoPlaybackToken = 0;
let videoCleanupCallbacks = [];
let pendingVideoReplay = null;

function setSlideImageSource(imageUrl) {
  if (!slideImage || !imageUrl) return;
  const fullUrl = new URL(imageUrl, window.location.href).href;
  if (slideImage.src === fullUrl) return;

  const token = ++imageRenderToken;
  const preloader = new Image();
  preloader.decoding = "async";
  preloader.src = imageUrl;

  const commit = () => {
    if (token !== imageRenderToken) return;
    slideImage.src = imageUrl;
  };
  if (typeof preloader.decode === "function") {
    preloader.decode().then(commit).catch(commit);
  } else {
    preloader.addEventListener("load", commit, { once: true });
    preloader.addEventListener("error", commit, { once: true });
  }
}

function formatVideoTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function updateVideoTimeBadge() {
  if (!videoTimeBadge) return;
  if (!slideVideo || slideVideo.classList.contains("hidden")) {
    videoTimeBadge.textContent = "0:00 / 0:00";
    return;
  }
  const current = formatVideoTime(slideVideo.currentTime || 0);
  const total = formatVideoTime(slideVideo.duration || 0);
  videoTimeBadge.textContent = `${current} / ${total}`;
}

function updateVideoPlaybackStateUI(isPlaying) {
  if (videoPlayPauseBtn) {
    videoPlayPauseBtn.classList.toggle("is-playing", isPlaying);
    if (videoPlayPauseIcon) {
      videoPlayPauseIcon.textContent = isPlaying ? "⏸" : "▶";
    }
    if (videoPlayPauseText) {
      videoPlayPauseText.textContent = isPlaying ? "Stop video" : "Start video";
    }
    videoPlayPauseBtn.setAttribute(
      "title",
      isPlaying
        ? "Stop playing video on presentation and control screens (K or P, Space when focused)"
        : "Start video playback on presentation and control screens (K or P, Space when focused)"
    );
    videoPlayPauseBtn.setAttribute("aria-label", isPlaying ? "Stop video" : "Start video");
  }

  if (stageVideoToggleBtn) {
    stageVideoToggleBtn.classList.toggle("is-playing", isPlaying);
    if (stageVideoToggleIcon) {
      stageVideoToggleIcon.textContent = isPlaying ? "⏸" : "▶";
    }
    if (stageVideoToggleText) {
      stageVideoToggleText.textContent = isPlaying ? "Stop video" : "Start video";
    }
    stageVideoToggleBtn.setAttribute(
      "title",
      isPlaying ? "Stop video (Click, Space, or K)" : "Start video (Click, Space, or K)"
    );
    stageVideoToggleBtn.setAttribute("aria-label", isPlaying ? "Stop video" : "Start video");
  }

  updateVideoTimeBadge();
}

function isCurrentSlideVideo() {
  const slide = currentDeck?.slides?.[currentSlideIndex];
  const build = currentBuildForSlide(slide);
  return Boolean(
    build?.kind === "video" ||
    (slideVideo && !slideVideo.classList.contains("hidden") && slideVideo.src)
  );
}

function playSlideVideo({ broadcast = true, currentTime = null } = {}) {
  if (!slideVideo) return Promise.resolve(false);
  const activeSlide = currentDeck?.slides?.[currentSlideIndex];
  const build = currentBuildForSlide(activeSlide);
  const isForceMuted = Boolean(
    build?.muted ||
    build?.forceMuted ||
    activeSlide?.muted ||
    activeSlide?.forceMuted ||
    build?.volume === 0 ||
    activeSlide?.volume === 0 ||
    build?.videoUrl?.includes("Please_take_the_attached_slide.mp4")
  );

  if (isForceMuted) {
    slideVideo.muted = true;
    slideVideo.volume = 0;
  } else if (slideVideo.muted) {
    slideVideo.muted = false;
  }

  const activeStartTime = Math.max(0, build?.startTime || 0);
  const activeEndTime = build?.endTime !== null && build?.endTime > activeStartTime ? build.endTime : null;

  if (Number.isFinite(currentTime) && Math.abs(slideVideo.currentTime - currentTime) > 0.3) {
    try {
      slideVideo.currentTime = currentTime;
    } catch (_) { }
  } else if (!Number.isFinite(currentTime) && activeEndTime !== null && slideVideo.currentTime >= activeEndTime - 0.05) {
    try {
      slideVideo.currentTime = activeStartTime;
    } catch (_) { }
  }

  const playPromise = slideVideo.play();
  const handlePlaySuccess = () => {
    slideVideo.classList.remove("playback-blocked");
    videoPlayFallback?.classList.add("hidden");
    updateVideoPlaybackStateUI(true);
    if (broadcast && !isPresentationWindow) {
      broadcastSlideshowMessage({
        type: "VIDEO_CONTROL",
        action: "play",
        currentTime: slideVideo.currentTime,
        slideIndex: currentSlideIndex,
        mediaBuildStep: currentMediaBuildStep
      });
    }
    return true;
  };

  if (playPromise && typeof playPromise.then === "function") {
    return playPromise
      .then(handlePlaySuccess)
      .catch((err) => {
        console.warn("Unmuted play rejected, trying muted fallback:", err);
        slideVideo.muted = true;
        slideVideo.volume = 0;
        return slideVideo.play()
          .then(handlePlaySuccess)
          .catch((mutedErr) => {
            console.warn("Playback blocked completely:", mutedErr);
            slideVideo.classList.add("playback-blocked");
            videoPlayFallback?.classList.remove("hidden");
            updateVideoPlaybackStateUI(false);
            return false;
          });
      });
  }

  handlePlaySuccess();
  return Promise.resolve(true);
}

function pauseSlideVideo({ broadcast = true, currentTime = null } = {}) {
  if (!slideVideo) return;
  slideVideo.pause();
  if (Number.isFinite(currentTime)) {
    try {
      slideVideo.currentTime = currentTime;
    } catch (_) { }
  }
  updateVideoPlaybackStateUI(false);
  if (broadcast && !isPresentationWindow) {
    broadcastSlideshowMessage({
      type: "VIDEO_CONTROL",
      action: "pause",
      currentTime: slideVideo.currentTime,
      slideIndex: currentSlideIndex,
      mediaBuildStep: currentMediaBuildStep
    });
  }
}

function toggleSlideVideoPlayback({ broadcast = true } = {}) {
  if (!slideVideo) return;
  const activeSlide = currentDeck?.slides?.[currentSlideIndex];
  const build = currentBuildForSlide(activeSlide);
  const buildSteps = getStageBuildSteps(activeSlide);
  if (
    slideVideo.paused &&
    build?.endTime !== null &&
    build?.endTime !== undefined &&
    slideVideo.currentTime >= build.endTime - 0.08 &&
    currentMediaBuildStep < buildSteps.length
  ) {
    advanceMediaBuildStep();
    return;
  }
  if (slideVideo.paused) {
    playSlideVideo({ broadcast });
  } else {
    pauseSlideVideo({ broadcast });
  }
}

function replaySlideVideo({ broadcast = true } = {}) {
  if (!slideVideo) return;
  const activeSlide = currentDeck?.slides?.[currentSlideIndex];
  const build = currentBuildForSlide(activeSlide);
  const startTime = Math.max(0, build?.startTime || 0);
  try {
    slideVideo.currentTime = startTime;
  } catch (_) { }
  playSlideVideo({ broadcast, currentTime: startTime });
  if (broadcast && !isPresentationWindow) {
    broadcastSlideshowMessage({
      type: "VIDEO_CONTROL",
      action: "replay",
      currentTime: startTime,
      slideIndex: currentSlideIndex,
      mediaBuildStep: currentMediaBuildStep
    });
  }
}

function broadcastVideoStateFromPresentation() {
  if (!isPresentationWindow) return;
  if (!slideVideo || slideVideo.classList.contains("hidden")) return;
  broadcastSlideshowMessage({
    type: "VIDEO_STATE",
    isPlaying: !slideVideo.paused,
    currentTime: slideVideo.currentTime,
    duration: slideVideo.duration,
    slideIndex: currentSlideIndex,
    mediaBuildStep: currentMediaBuildStep
  });
}

function handleVideoControlSyncMessage(data) {
  if (!data || typeof data !== "object") return;

  if (Number.isFinite(data.slideIndex) && data.slideIndex !== currentSlideIndex) {
    if (!currentDeck?.slides?.[data.slideIndex]?.hidden) {
      renderSlide(data.slideIndex);
    }
  }
  if (Number.isFinite(data.mediaBuildStep) && data.mediaBuildStep !== currentMediaBuildStep) {
    currentMediaBuildStep = data.mediaBuildStep;
    renderSlideStage();
  }

  if (!slideVideo || slideVideo.classList.contains("hidden")) {
    renderSlideStage();
  }

  if (!slideVideo) return;

  const action = data.action;
  if (action === "play") {
    if (Number.isFinite(data.currentTime)) {
      try {
        if (Math.abs(slideVideo.currentTime - data.currentTime) > 0.5) {
          slideVideo.currentTime = data.currentTime;
        }
      } catch (_) { }
    }
    slideVideo.classList.remove("playback-blocked");
    videoPlayFallback?.classList.add("hidden");
    const p = slideVideo.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        slideVideo.muted = true;
        slideVideo.volume = 0;
        slideVideo.play().catch(() => { });
      });
    }
  } else if (action === "pause") {
    slideVideo.pause();
    if (Number.isFinite(data.currentTime)) {
      try {
        slideVideo.currentTime = data.currentTime;
      } catch (_) { }
    }
  } else if (action === "toggle") {
    if (slideVideo.paused) {
      slideVideo.play().catch(() => {
        slideVideo.muted = true;
        slideVideo.volume = 0;
        slideVideo.play().catch(() => { });
      });
    } else {
      slideVideo.pause();
    }
  } else if (action === "replay") {
    const activeSlide = currentDeck?.slides?.[currentSlideIndex];
    const build = currentBuildForSlide(activeSlide);
    const startTime = Math.max(0, build?.startTime || Number(data.currentTime) || 0);
    try {
      slideVideo.currentTime = startTime;
    } catch (_) { }
    slideVideo.play().catch(() => {
      slideVideo.muted = true;
      slideVideo.volume = 0;
      slideVideo.play().catch(() => { });
    });
  } else if (action === "seek") {
    if (Number.isFinite(data.currentTime)) {
      try {
        slideVideo.currentTime = data.currentTime;
      } catch (_) { }
    }
  }
}

function cleanupVideoSegmentHandler(videoEl = slideVideo) {
  videoPlaybackToken++;
  videoCleanupCallbacks.forEach((cleanup) => cleanup());
  videoCleanupCallbacks = [];
  pendingVideoReplay = null;
  videoPlayFallback?.classList.add("hidden");
  videoEl?.classList.remove("playback-blocked");
}

function addVideoListener(videoEl, eventName, handler, options) {
  videoEl.addEventListener(eventName, handler, options);
  videoCleanupCallbacks.push(() => videoEl.removeEventListener(eventName, handler, options));
}

function hideSlideVideo() {
  if (!slideVideo) return;
  slideVideo.pause();
  cleanupVideoSegmentHandler(slideVideo);
  slideVideo.loop = false;
  slideVideo.removeAttribute("loop");
  slideVideo.classList.add("hidden");
  slideVideo.classList.remove("playback-blocked", "is-fill-cover");
  videoPlayFallback?.classList.add("hidden");
  stageVideoToggleBtn?.classList.add("hidden");
  videoControlsGroup?.classList.add("hidden");
  updateVideoPlaybackStateUI(false);
}

function triggerSlide1VideoCompletionTransition() {
  if (currentSlideIndex !== 0 || !currentDeck || currentDeck.slides.length <= 1) return;
  const activeSlide = currentDeck.slides[0];
  const build = currentBuildForSlide(activeSlide);
  if (
    build?.loop ||
    activeSlide?.loop ||
    build?.holdFinalFrame ||
    activeSlide?.holdFinalFrame ||
    activeSlide?.autoAdvanceOnVideoEnd === false
  ) {
    return;
  }
  if (slide1VideoAutoTransitionTimer) return;

  // Gracefully hold the final video frame momentarily, then auto-transition to slide 2
  slide1VideoAutoTransitionTimer = setTimeout(() => {
    slide1VideoAutoTransitionTimer = null;
    if (currentSlideIndex === 0 && currentDeck && currentDeck.slides.length > 1) {
      goToNextSlide();
    }
  }, 350);
}

function showVideoBuild(slide, build) {
  if (!slideVideo || !build?.videoUrl) return;
  slideVideo.pause();
  cleanupVideoSegmentHandler(slideVideo);

  const isForceMuted = Boolean(
    build?.muted ||
    build?.forceMuted ||
    slide?.muted ||
    slide?.forceMuted ||
    build?.volume === 0 ||
    slide?.volume === 0 ||
    build?.videoUrl?.includes("Please_take_the_attached_slide.mp4")
  );

  const isClickToPlay = Boolean(
    build?.clickToPlay ||
    slide?.clickToPlay ||
    build?.autoplay === false ||
    slide?.autoplay === false ||
    build?.requireClickToPlay ||
    slide?.requireClickToPlay
  );

  const isLooping = Boolean(build?.loop || slide?.loop);
  const isFillCover = Boolean(
    build?.fillSlide ||
    slide?.fillSlide ||
    build?.objectFit === "cover" ||
    slide?.objectFit === "cover"
  );

  const token = videoPlaybackToken;
  const fullUrl = new URL(build.videoUrl, window.location.href).href;
  const posterUrl = build.posterUrl || build.imageUrl || slide.imageUrl || "";
  if (posterUrl) slideVideo.poster = posterUrl;
  slideVideo.controls = false;
  slideVideo.removeAttribute("controls");
  slideVideo.loop = isLooping;
  if (isLooping) slideVideo.setAttribute("loop", "");
  else slideVideo.removeAttribute("loop");
  slideVideo.classList.toggle("is-fill-cover", isFillCover);
  slideVideo.classList.remove("hidden");
  if (!isPresentationWindow) {
    stageVideoToggleBtn?.classList.remove("hidden");
    videoControlsGroup?.classList.remove("hidden");
  }

  if (isForceMuted) {
    slideVideo.muted = true;
    slideVideo.defaultMuted = true;
    slideVideo.volume = 0;
  }

  // Allow clicking anywhere on the video player to toggle play / pause and sync across displays
  addVideoListener(slideVideo, "click", (event) => {
    event.stopPropagation();
    toggleSlideVideoPlayback({ broadcast: true });
  });

  // Keep UI and presentation window state synchronized
  addVideoListener(slideVideo, "play", () => {
    updateVideoPlaybackStateUI(true);
    if (isPresentationWindow) broadcastVideoStateFromPresentation();
  });
  addVideoListener(slideVideo, "pause", () => {
    updateVideoPlaybackStateUI(false);
    if (isPresentationWindow) broadcastVideoStateFromPresentation();
    const reachedEnd = (endTime !== null && slideVideo.currentTime >= endTime - 0.05) || slideVideo.ended;
    if (!reachedEnd && slide1VideoAutoTransitionTimer) {
      clearTimeout(slide1VideoAutoTransitionTimer);
      slide1VideoAutoTransitionTimer = null;
    }
  });
  addVideoListener(slideVideo, "ended", () => {
    if (isLooping) {
      try {
        slideVideo.currentTime = startTime;
        const replay = slideVideo.play();
        if (replay?.catch) replay.catch(() => {});
      } catch (_) {}
      return;
    }
    updateVideoPlaybackStateUI(false);
    if (isPresentationWindow) broadcastVideoStateFromPresentation();
    if (currentSlideIndex === 0) {
      triggerSlide1VideoCompletionTransition();
    }
  });
  addVideoListener(slideVideo, "timeupdate", () => {
    updateVideoTimeBadge();
  });

  // Guard against any attempt to change volume or unmute when force muted
  addVideoListener(slideVideo, "volumechange", () => {
    if (isForceMuted && (!slideVideo.muted || slideVideo.volume > 0)) {
      slideVideo.muted = true;
      slideVideo.volume = 0;
    }
  });

  addVideoListener(slideVideo, "error", () => {
    if (token !== videoPlaybackToken) return;
    console.error("Slide video error encountered:", slideVideo.error);
    slideVideo.classList.add("playback-blocked");
    if (videoPlayFallback) {
      videoPlayFallback.innerHTML = '<span aria-hidden="true">▶</span><span>Play video</span>';
      videoPlayFallback.classList.remove("hidden");
    }
    updateVideoPlaybackStateUI(false);
  });

  if (slideVideo.src !== fullUrl) {
    slideVideo.src = build.videoUrl;
    slideVideo.load();
  }

  const startTime = Math.max(0, build.startTime || 0);
  const endTime = build.endTime !== null && build.endTime > startTime ? build.endTime : null;

  const attemptPlay = () => {
    if (token !== videoPlaybackToken) return;
    if (isForceMuted) {
      slideVideo.muted = true;
      slideVideo.volume = 0;
    }
    const playResult = slideVideo.play();
    if (playResult?.then) {
      playResult
        .then(() => {
          if (token !== videoPlaybackToken) return;
          if (isForceMuted) {
            slideVideo.muted = true;
            slideVideo.volume = 0;
          }
          pendingVideoReplay = null;
          slideVideo.classList.remove("playback-blocked");
          videoPlayFallback?.classList.add("hidden");
          updateVideoPlaybackStateUI(true);
        })
        .catch((err) => {
          if (token !== videoPlaybackToken) return;
          console.warn("Autoplay restricted by browser policy; trying muted autoplay:", err);
          // Browsers allow muted autoplay without prior user interaction.
          slideVideo.muted = true;
          slideVideo.volume = 0;
          const mutedResult = slideVideo.play();
          if (mutedResult?.then) {
            mutedResult
              .then(() => {
                if (token !== videoPlaybackToken) return;
                if (isForceMuted) {
                  slideVideo.volume = 0;
                }
                pendingVideoReplay = null;
                slideVideo.classList.remove("playback-blocked");
                videoPlayFallback?.classList.add("hidden");
                updateVideoPlaybackStateUI(true);
              })
              .catch(() => {
                pendingVideoReplay = () => {
                  playSlideVideo({ broadcast: true });
                };
                slideVideo.classList.add("playback-blocked");
                if (videoPlayFallback) {
                  videoPlayFallback.innerHTML = '<span aria-hidden="true">▶</span><span>Play video</span>';
                  videoPlayFallback.classList.remove("hidden");
                }
                updateVideoPlaybackStateUI(false);
              });
          }
        });
    }
  };

  const beginSegment = () => {
    if (token !== videoPlaybackToken) return;
    const safeStart = Number.isFinite(slideVideo.duration)
      ? Math.min(startTime, Math.max(0, slideVideo.duration - 0.05))
      : startTime;
    try {
      if (Math.abs(slideVideo.currentTime - safeStart) > 0.05) {
        slideVideo.currentTime = safeStart;
      }
    } catch (error) {
      console.warn("Could not seek video build:", error);
    }

    if (endTime !== null) {
      let segmentAnimFrame = null;
      const checkSegmentEnd = () => {
        if (token !== videoPlaybackToken) return;
        if (slideVideo.currentTime >= endTime || (endTime > 0 && Math.abs(slideVideo.currentTime - endTime) < 0.04)) {
          slideVideo.pause();
          try {
            slideVideo.currentTime = endTime;
          } catch (error) { }
          updateVideoPlaybackStateUI(false);
          if (isPresentationWindow) broadcastVideoStateFromPresentation();
          if (currentSlideIndex === 0) {
            triggerSlide1VideoCompletionTransition();
          }
          return;
        }
        if (!slideVideo.paused) {
          segmentAnimFrame = requestAnimationFrame(checkSegmentEnd);
        }
      };
      const stopAtSegmentEnd = () => {
        if (token !== videoPlaybackToken) return;
        if (slideVideo.currentTime >= endTime || (endTime > 0 && Math.abs(slideVideo.currentTime - endTime) < 0.04)) {
          slideVideo.pause();
          try {
            slideVideo.currentTime = endTime;
          } catch (error) { }
          updateVideoPlaybackStateUI(false);
          if (isPresentationWindow) broadcastVideoStateFromPresentation();
          if (currentSlideIndex === 0) {
            triggerSlide1VideoCompletionTransition();
          }
        } else if (!slideVideo.paused && !segmentAnimFrame) {
          segmentAnimFrame = requestAnimationFrame(checkSegmentEnd);
        }
      };
      addVideoListener(slideVideo, "timeupdate", stopAtSegmentEnd);
      addVideoListener(slideVideo, "play", () => {
        if (segmentAnimFrame) cancelAnimationFrame(segmentAnimFrame);
        segmentAnimFrame = requestAnimationFrame(checkSegmentEnd);
      });
      addVideoListener(slideVideo, "pause", () => {
        if (segmentAnimFrame) cancelAnimationFrame(segmentAnimFrame);
        segmentAnimFrame = null;
      });
      videoCleanupCallbacks.push(() => {
        if (segmentAnimFrame) cancelAnimationFrame(segmentAnimFrame);
      });
    }
    updateVideoPlaybackStateUI(!slideVideo.paused);
    if (!isClickToPlay) {
      attemptPlay();
    }
  };

  if (slideVideo.readyState >= HTMLMediaElement.HAVE_METADATA) beginSegment();
  else addVideoListener(slideVideo, "loadedmetadata", beginSegment, { once: true });
}

function triggerDisintegrationEffect() {
  const stage = document.getElementById("slideStage");
  if (!stage) return;

  let canvas = document.getElementById("disintegrateCanvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "disintegrateCanvas";
    canvas.className = "disintegrate-canvas";
    stage.appendChild(canvas);
  }

  const rect = stage.getBoundingClientRect();
  canvas.width = rect.width || 1280;
  canvas.height = rect.height || 720;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const particles = [];
  const particleCount = 320;
  const colors = ["#38bdf8", "#06b6d4", "#2dd4bf", "#a7f3d0", "#ffffff", "#0284c7"];

  for (let i = 0; i < particleCount; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const angle = Math.atan2(y - canvas.height / 2, x - canvas.width / 2) + (Math.random() - 0.5) * 0.8;
    const speed = 2.5 + Math.random() * 8.5;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 4,
      vy: Math.sin(angle) * speed + (Math.random() - 0.5) * 4 - 1.2,
      size: 2.5 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      decay: 0.016 + Math.random() * 0.02,
      spin: (Math.random() - 0.5) * 0.25,
      rotation: Math.random() * Math.PI * 2
    });
  }

  const startTime = performance.now();
  const duration = 750;

  function animate(now) {
    const elapsed = now - startTime;
    if (elapsed > duration || particles.length === 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.remove();
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.alpha -= p.decay;
      p.rotation += p.spin;

      if (p.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

function renderMediaBuild(slide, build) {
  const isDisintegrate =
    build?.kind === "video" &&
    build?.transition !== "none" &&
    build?.transition !== "direct" &&
    (build?.transition === "blur-disintegrate" || slide?.number === 1);
  const wasImageVisible = Boolean(slideImage && !slideImage.classList.contains("hidden") && !slideImage.classList.contains("is-disintegrating"));

  if (isDisintegrate && wasImageVisible) {
    // Blur and disintegrate the poster image to reveal the video underneath
    slideImage.classList.add("is-disintegrating");
    slideImage.style.zIndex = "10";
    triggerDisintegrationEffect();
    showVideoBuild(slide, build);

    setTimeout(() => {
      slideImage.classList.add("hidden");
      slideImage.classList.remove("is-disintegrating");
      slideImage.style.zIndex = "";
    }, 750);
  } else {
    slideImage?.classList.remove("is-disintegrating");
    slideImage?.classList.remove("hidden");
    if (slideImage) slideImage.style.zIndex = "";
    const imageUrl = build?.kind === "video"
      ? build.posterUrl || build.imageUrl || slide.imageUrl
      : build?.imageUrl || slide.imageUrl;
    setSlideImageSource(imageUrl);

    if (build?.kind === "video") showVideoBuild(slide, build);
    else hideSlideVideo();
  }

  const buildSteps = getStageBuildSteps(slide);
  slideImage?.classList.toggle("is-clickable", currentMediaBuildStep < buildSteps.length);
}

function normalizeRevealMode(cell) {
  const explicitMode = String(cell?.revealMode || cell?.answerRevealMode || "").toLowerCase();
  if (explicitMode === "blur" || explicitMode === "unmask") {
    return explicitMode;
  }
  if (
    explicitMode === "overlay" ||
    cell?.overlayAnswer === true ||
    cell?.answerIsBaked === false
  ) {
    return "overlay";
  }
  return "blur";
}

function appendInteractiveGrid(slide) {
  const cells = getInteractiveCells(slide);
  let renderedCount = 0;

  cells.forEach((cell, index) => {
    if (cell.minBuildStep && currentMediaBuildStep > 0 && currentMediaBuildStep < cell.minBuildStep) {
      return;
    }
    renderedCount++;
    const revealed = isAnswerRevealed(slide, cell);
    const revealMode = isGeneratedQuestionAnswerSequence(slide)
      ? "blur"
      : normalizeRevealMode(cell);
    const regions = getAnswerRegionSet(cell);
    const bounds = regions.primary;
    if (!bounds) return;

    if (!revealed && (revealMode === "unmask" || revealMode === "blur")) {
      regions.secondary.forEach((secondaryBounds, regionIndex) => {
        const secondaryMask = document.createElement("div");
        secondaryMask.id = `qa_region_${cell.id}_${regionIndex + 2}`;
        secondaryMask.className = `qa-card-overlay qa-secondary-region ${revealMode === "blur" ? "masked masked-blur" : "masked"}`;
        secondaryMask.setAttribute("aria-hidden", "true");
        secondaryMask.style.left = `${secondaryBounds.x}%`;
        secondaryMask.style.top = `${secondaryBounds.y}%`;
        secondaryMask.style.width = `${secondaryBounds.w}%`;
        secondaryMask.style.height = `${secondaryBounds.h}%`;
        secondaryMask.style.cursor = "pointer";
        secondaryMask.addEventListener("click", () => card.click());
        interactiveOverlay.appendChild(secondaryMask);
      });
    }

    const card = document.createElement("button");

    card.type = "button";
    card.id = `qa_card_${cell.id}`;
    card.className = `qa-card-overlay ${revealed ? `revealed reveal-${revealMode}` : revealMode === "blur" ? "masked masked-blur" : revealMode === "overlay" ? "masked masked-overlay" : "masked masked-blur"}`;
    card.style.left = `${bounds.x}%`;
    card.style.top = `${bounds.y}%`;
    card.style.width = `${bounds.w}%`;
    card.style.height = `${bounds.h}%`;
    card.title = revealed ? "Hide this answer" : `Reveal answer: ${cell.question || `Question ${index + 1}`}`;
    card.setAttribute("aria-pressed", String(revealed));
    card.setAttribute(
      "aria-label",
      revealed
        ? `Hide answer for ${cell.question || `question ${index + 1}`}`
        : `Reveal answer for ${cell.question || `question ${index + 1}`}`
    );

    const content = document.createElement("span");
    content.className = "qa-card-content";
    if (!revealed) {
      if (revealMode !== "blur" && revealMode !== "unmask") {
        const prompt = document.createElement("span");
        prompt.className = "qa-prompt-badge";
        prompt.textContent = "Click to reveal";
        content.appendChild(prompt);
      }
    } else if (revealMode === "overlay") {
      const tag = document.createElement("span");
      tag.className = "qa-answer-tag";
      tag.textContent = "Answer";
      content.appendChild(tag);
      const answer = document.createElement("span");
      answer.className = "qa-answer-text";
      answer.textContent = cell.expectedAnswer || cell.answer || "Answer revealed";
      content.appendChild(answer);
    } else {
      const revealedStatus = document.createElement("span");
      revealedStatus.className = "sr-only";
      revealedStatus.textContent = "Answer revealed. Activate again to hide it.";
      content.appendChild(revealedStatus);
    }
    card.appendChild(content);

    card.addEventListener("click", () => {
      const shouldReveal = !isAnswerRevealed(slide, cell);
      if (isGeneratedQuestionAnswerSequence(slide)) {
        setQuestionAnswerRevealCount(slide, shouldReveal ? index + 1 : index);
      } else {
        setAnswerRevealed(slide, cell, shouldReveal);
      }
      if (answerLiveRegion) {
        answerLiveRegion.textContent = shouldReveal
          ? `Answer ${index + 1} revealed${cell.expectedAnswer ? `: ${cell.expectedAnswer}` : "."}`
          : `Answer ${index + 1} hidden.`;
      }
      announceAnswerReveal(cell, index, shouldReveal);
      renderSlideStage(slide);
      if (activeSidebarTab === "editor") renderComponentEditorPanel();
      if (!isPresentationWindow) broadcastSlideshowSync("ANSWERS_UPDATE");
    });

    interactiveOverlay.appendChild(card);
  });
  return renderedCount > 0;
}

function appendSlideLinkHotspots(slide) {
  if (!interactiveOverlay || !Array.isArray(slide?.links)) return false;
  let renderedCount = 0;

  slide.links.forEach((link, index) => {
    const url = typeof link?.url === "string" ? link.url.trim() : "";
    const b = link?.bounds;
    if (
      !url ||
      !/^(?:https?:\/\/|\/)/i.test(url) ||
      !b ||
      !Number.isFinite(Number(b.x)) ||
      !Number.isFinite(Number(b.y)) ||
      !Number.isFinite(Number(b.w)) ||
      !Number.isFinite(Number(b.h))
    ) {
      return;
    }

    const anchor = document.createElement("a");
    anchor.className = "slide-link-hotspot";
    anchor.id = `slide_link_${slide.number || "s"}_${index + 1}`;
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.style.left = `${Number(b.x)}%`;
    anchor.style.top = `${Number(b.y)}%`;
    anchor.style.width = `${Number(b.w)}%`;
    anchor.style.height = `${Number(b.h)}%`;
    anchor.title = `Open ${link.label || url}`;
    anchor.setAttribute("aria-label", `Open link: ${link.label || url}`);
    anchor.addEventListener("click", (event) => {
      event.stopPropagation();
    });

    interactiveOverlay.appendChild(anchor);
    renderedCount++;
  });

  return renderedCount > 0;
}

function renderSlideStage(slide = currentDeck?.slides[currentSlideIndex]) {
  if (!slide) return;

  if (shouldRenderDirectWebEmbed(slide)) {
    renderWebEmbed(slide);
    if (typeof renderPresenterNextPreview === "function") renderPresenterNextPreview();
    return;
  }

  const buildSteps = getStageBuildSteps(slide);
  const minStep = buildSteps.length > 0 ? 1 : 0;
  currentMediaBuildStep = clamp(currentMediaBuildStep, minStep, buildSteps.length);
  const currentBuild = currentBuildForSlide(slide);
  syncQuestionAnswersToCurrentBuild(slide);

  if (currentBuild?.kind === "web-embed") {
    renderWebEmbed(slide, { preserveSequenceControls: true });
    updateStageControls(slide);
    renderEditTargetSelection();
    if (typeof renderPresenterNextPreview === "function") renderPresenterNextPreview();
    return;
  }

  hideWebEmbed();
  renderMediaBuild(slide, currentBuild);

  if (interactiveOverlay) {
    interactiveOverlay.innerHTML = "";
    const hasAnswers = appendInteractiveGrid(slide);
    const hasLinks = appendSlideLinkHotspots(slide);
    interactiveOverlay.classList.toggle("hidden", !(hasAnswers || hasLinks));
  }
  updateStageControls(slide);
  if (typeof renderComponentEditorPanel === "function") renderComponentEditorPanel();
  if (typeof renderStageCognitiveGuide === "function") renderStageCognitiveGuide(slide);
  if (typeof renderPresenterNextPreview === "function") renderPresenterNextPreview();
}

function moveMediaBuildStep(slide, direction) {
  const totalSteps = getStageBuildSteps(slide).length;
  const minStep = totalSteps > 0 ? 1 : 0;
  const nextStep = clamp(currentMediaBuildStep + direction, minStep, totalSteps);
  if (nextStep === currentMediaBuildStep) return false;
  currentMediaBuildStep = nextStep;
  renderSlideStage(slide);
  if (activeSidebarTab === "editor") renderComponentEditorPanel();
  return true;
}

function advanceMediaBuildStep() {
  if (!currentDeck) return false;
  const slide = currentDeck.slides[currentSlideIndex];
  if (!moveMediaBuildStep(slide, 1)) return false;
  if (!isPresentationWindow) broadcastSlideshowSync("BUILD_UPDATE");
  return true;
}

function regressMediaBuildStep() {
  if (!currentDeck) return false;
  const slide = currentDeck.slides[currentSlideIndex];
  const minStep = getStageBuildSteps(slide).length > 0 ? 1 : 0;
  if (currentMediaBuildStep <= minStep) return false;
  if (!moveMediaBuildStep(slide, -1)) return false;
  if (!isPresentationWindow) broadcastSlideshowSync("BUILD_UPDATE");
  return true;
}

function revealNextAnswer() {
  if (!currentDeck) return false;
  const slide = currentDeck.slides[currentSlideIndex];
  const cells = getInteractiveCells(slide);
  if (isGeneratedQuestionAnswerSequence(slide)) {
    const revealedCount = getRevealedAnswerCount(slide);
    if (revealedCount >= cells.length) return false;
    setQuestionAnswerRevealCount(slide, revealedCount + 1);
    renderSlideStage(slide);
    if (activeSidebarTab === "editor") renderComponentEditorPanel();
    if (!isPresentationWindow) broadcastSlideshowSync("ANSWERS_UPDATE");
    return true;
  }
  const nextCell = cells.find((cell) => {
    if (cell.minBuildStep && currentMediaBuildStep > 0 && currentMediaBuildStep < cell.minBuildStep) {
      return false;
    }
    return !isAnswerRevealed(slide, cell);
  });
  if (!nextCell) return false;
  setAnswerRevealed(slide, nextCell, true);
  renderSlideStage(slide);
  if (activeSidebarTab === "editor") renderComponentEditorPanel();
  if (!isPresentationWindow) broadcastSlideshowSync("ANSWERS_UPDATE");
  return true;
}

function hidePreviousAnswer() {
  if (!currentDeck) return false;
  const slide = currentDeck.slides[currentSlideIndex];
  const cells = getInteractiveCells(slide);
  if (isGeneratedQuestionAnswerSequence(slide)) {
    const revealedCount = getRevealedAnswerCount(slide);
    if (revealedCount <= 0) return false;
    setQuestionAnswerRevealCount(slide, revealedCount - 1);
    renderSlideStage(slide);
    if (activeSidebarTab === "editor") renderComponentEditorPanel();
    if (!isPresentationWindow) broadcastSlideshowSync("ANSWERS_UPDATE");
    return true;
  }
  const revealOrder = getAnswerRevealOrder(slide);
  const previousId = revealOrder.at(-1) || [...cells].reverse().find((cell) => isAnswerRevealed(slide, cell))?.id;
  const previousCell = cells.find((cell) => cell.id === previousId);
  if (!previousCell) return false;
  setAnswerRevealed(slide, previousCell, false);
  renderSlideStage(slide);
  if (activeSidebarTab === "editor") renderComponentEditorPanel();
  if (!isPresentationWindow) broadcastSlideshowSync("ANSWERS_UPDATE");
  return true;
}

function advanceSerialBuildStep() {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  if (!advanceMediaBuildStep() && !revealNextAnswer()) {
    stopAutoPlay();
    updateStageControls(slide);
  }
}

function regressSerialBuildStep() {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  if (isGeneratedQuestionAnswerSequence(slide)) {
    regressMediaBuildStep();
    return;
  }
  if (!hidePreviousAnswer()) regressMediaBuildStep();
}

/* ==========================================================================
   ♿ VISUAL IMPAIRMENT (VI) & ACCESSIBILITY CONTROLLER
   RNIB / APH / Perkins / WCAG 2.2 Level AAA Educational Accommodations
   ========================================================================== */

const DEFAULT_VI_SETTINGS = {
  enabled: false,
  theme: "yellow-black", // "yellow-black", "cyan-black", "cream-black"
  fontScale: "large",    // "normal", "large", "xlarge"
  spacing: true,
  slideFilter: false,
  autoReadAnswer: true,

  zoomLevel: 1.0,
};

let viSettings = { ...DEFAULT_VI_SETTINGS };
let viPanState = { isPanning: false, startX: 0, startY: 0, panX: 0, panY: 0 };

function loadViSettings() {
  try {
    const raw = localStorage.getItem("vibeDeck_vi_settings");
    if (raw) {
      viSettings = { ...DEFAULT_VI_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn("Could not parse saved VI settings:", err);
  }
}

function saveViSettings() {
  try {
    localStorage.setItem("vibeDeck_vi_settings", JSON.stringify(viSettings));
  } catch (err) {
    console.warn("Could not save VI settings:", err);
  }
}

function applyViSettings() {
  const isEnabled = Boolean(viSettings.enabled);
  document.body.classList.toggle("vi-mode", isEnabled);

  // Clear existing VI theme and typography classes
  document.body.classList.remove(
    "vi-theme-yellow-black",
    "vi-theme-cyan-black",
    "vi-theme-cream",
    "vi-text-lg",
    "vi-text-xl"
  );

  if (isEnabled) {
    const themeClass =
      viSettings.theme === "cyan-black"
        ? "vi-theme-cyan-black"
        : viSettings.theme === "cream-black"
          ? "vi-theme-cream"
          : "vi-theme-yellow-black";
    document.body.classList.add(themeClass);

    if (viSettings.fontScale === "large") {
      document.body.classList.add("vi-text-lg");
    } else if (viSettings.fontScale === "xlarge") {
      document.body.classList.add("vi-text-xl");
    }

    document.body.classList.toggle("vi-spacing", Boolean(viSettings.spacing));
    if (slideImage) {
      slideImage.classList.toggle("vi-invert-filter", Boolean(viSettings.slideFilter));
    }
  } else {
    document.body.classList.remove("vi-spacing");
    if (slideImage) {
      slideImage.classList.remove("vi-invert-filter");
    }
    const savedTheme = localStorage.getItem("vibeDeck_theme") || "light";
    applyTheme(savedTheme);
  }



  // Header VI Toggle status
  const viToggleBtn = document.getElementById("viModeToggleBtn");
  if (viToggleBtn) {
    viToggleBtn.setAttribute("aria-pressed", String(isEnabled));
    viToggleBtn.setAttribute(
      "title",
      isEnabled
        ? "Visual Impairment Accommodations Active (Alt+A)"
        : "Visual Impairment & Accessibility Accommodations (Alt+A)"
    );
  }

  syncViModalInputs();
}

function syncViModalInputs() {
  const masterCb = document.getElementById("viModeMasterCheckbox");
  if (masterCb) masterCb.checked = Boolean(viSettings.enabled);

  const themeButtons = document.querySelectorAll(".vi-theme-choice");
  themeButtons.forEach((btn) => {
    const theme = btn.getAttribute("data-vi-theme");
    const isActive = theme === viSettings.theme;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-checked", String(isActive));
  });

  const fontSelect = document.getElementById("viTextScaleSelect");
  if (fontSelect) fontSelect.value = viSettings.fontScale || "large";

  const spacingCb = document.getElementById("viSpacingCheckbox");
  if (spacingCb) spacingCb.checked = Boolean(viSettings.spacing);

  const filterCb = document.getElementById("viSlideFilterCheckbox");
  if (filterCb) filterCb.checked = Boolean(viSettings.slideFilter);

  const autoReadCb = document.getElementById("viAutoReadAnswerCheckbox");
  if (autoReadCb) autoReadCb.checked = Boolean(viSettings.autoReadAnswer);


}

function openViSettingsModal() {
  const modal = document.getElementById("viSettingsModal");
  if (!modal) return;
  syncViModalInputs();
  modal.classList.remove("hidden");
  const masterCb = document.getElementById("viModeMasterCheckbox");
  masterCb?.focus();
}

function closeViSettingsModal() {
  const modal = document.getElementById("viSettingsModal");
  if (modal && !modal.classList.contains("hidden")) {
    modal.classList.add("hidden");
    const viBtn = document.getElementById("viModeToggleBtn");
    viBtn?.focus();
  }
}

// Slide Zoom & Pan
function setSlideZoom(level) {
  const clamped = Math.min(2.5, Math.max(1.0, Math.round(level * 100) / 100));
  viSettings.zoomLevel = clamped;
  const zoomText = document.getElementById("zoomLevelText");
  if (zoomText) zoomText.textContent = `${Math.round(clamped * 100)}%`;

  const zoomActiveDot = document.getElementById("zoomActiveDot");
  if (zoomActiveDot) {
    zoomActiveDot.classList.toggle("hidden", clamped <= 1.0);
  }

  if (clamped <= 1.0) {
    viPanState.panX = 0;
    viPanState.panY = 0;
    slideWrapper?.classList.remove("is-zoomed", "is-panning");
  } else {
    slideWrapper?.classList.add("is-zoomed");
  }

  applySlideTransform();
}

function resetSlideZoom() {
  setSlideZoom(1.0);
}

function applySlideTransform() {
  const { zoomLevel } = viSettings;
  const { panX, panY } = viPanState;
  const transform = zoomLevel > 1.0
    ? `scale(${zoomLevel}) translate(${panX / zoomLevel}px, ${panY / zoomLevel}px)`
    : "none";

  if (slideImage) slideImage.style.transform = transform;
  if (interactiveOverlay) interactiveOverlay.style.transform = transform;
  if (slideVideo) slideVideo.style.transform = transform;
}

// Text-to-Speech (TTS)
function speakText(text, isInterrupt = true) {
  if (!("speechSynthesis" in window) || !text) return;
  if (isInterrupt && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  }

  const cleanText = String(text).replace(/[\n\r]+/g, " ").replace(/\s{2,}/g, " ").trim();
  if (!cleanText) return;

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 0.95; // Slightly measured rate for low-vision educational clarity
  utterance.pitch = 1.0;

  const speechBtn = document.getElementById("speechReadBtn");
  utterance.onstart = () => {
    speechBtn?.classList.add("is-speaking");
  };
  utterance.onend = utterance.onerror = () => {
    speechBtn?.classList.remove("is-speaking");
  };

  window.speechSynthesis.speak(utterance);
}

function stopSpeech() {
  if ("speechSynthesis" in window && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  }
  const speechBtn = document.getElementById("speechReadBtn");
  speechBtn?.classList.remove("is-speaking");
}

function readCurrentSlideAloud() {
  if (!currentDeck || !currentDeck.slides || !currentDeck.slides[currentSlideIndex]) {
    speakText("No slide is currently loaded.");
    return;
  }

  const slide = currentDeck.slides[currentSlideIndex];
  const total = currentDeck.totalSlides || currentDeck.slides.length;
  const title = slide.title || `Slide ${slide.number}`;

  let narration = `Slide ${currentSlideIndex + 1} of ${total}: ${title}. `;

  if (slide.cognitiveGuide) {
    narration += `Processing level: ${slide.cognitiveGuide.ragLabel || slide.cognitiveGuide.complexityCategory || "Standard"}. `;
  }

  if (slide.starterQuestions && slide.starterQuestions.length > 0) {
    narration += `Active retrieval slide with ${slide.starterQuestions.length} starter questions. `;
    slide.starterQuestions.forEach((q, idx) => {
      narration += `Question ${idx + 1}: ${q.question || q.label || ""}. `;
    });
  } else if (slide.text) {
    const cleanBody = slide.text
      .replace(/[\n\r]+/g, ". ")
      .replace(/[|—_]+/g, " ")
      .slice(0, 300);
    narration += `Content: ${cleanBody}. `;
  }

  speakText(narration);
}

function announceAnswerReveal(cell, index, revealed) {
  if (!viSettings.enabled || !viSettings.autoReadAnswer) return;
  const answer = cell.expectedAnswer || cell.label || "";
  const announcement = revealed
    ? `Answer ${index + 1} revealed: ${answer}`
    : `Answer ${index + 1} hidden.`;
  speakText(announcement, false);
}

function initVisualImpairmentMode() {
  loadViSettings();
  applyViSettings();

  const viToggleBtn = document.getElementById("viModeToggleBtn");
  viToggleBtn?.addEventListener("click", openViSettingsModal);

  const speechBtn = document.getElementById("speechReadBtn");
  speechBtn?.addEventListener("click", () => {
    if ("speechSynthesis" in window && window.speechSynthesis.speaking) {
      stopSpeech();
    } else {
      readCurrentSlideAloud();
    }
  });

  const closeViBtn = document.getElementById("closeViModalBtn");
  closeViBtn?.addEventListener("click", closeViSettingsModal);

  const skipLink = document.getElementById("skipToViSettingsLink");
  skipLink?.addEventListener("click", (e) => {
    e.preventDefault();
    openViSettingsModal();
  });

  const modalReadBtn = document.getElementById("viModalReadAloudBtn");
  modalReadBtn?.addEventListener("click", () => {
    readCurrentSlideAloud();
  });

  // Master Checkbox
  const masterCb = document.getElementById("viModeMasterCheckbox");
  masterCb?.addEventListener("change", (e) => {
    viSettings.enabled = e.target.checked;
    saveViSettings();
    applyViSettings();
  });

  // Theme choices
  const themeChoices = document.querySelectorAll(".vi-theme-choice");
  themeChoices.forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = btn.getAttribute("data-vi-theme");
      if (theme) {
        viSettings.theme = theme;
        if (!viSettings.enabled) viSettings.enabled = true;
        saveViSettings();
        applyViSettings();
      }
    });
  });

  // Text Scaling
  const fontSelect = document.getElementById("viTextScaleSelect");
  fontSelect?.addEventListener("change", (e) => {
    viSettings.fontScale = e.target.value;
    if (!viSettings.enabled) viSettings.enabled = true;
    saveViSettings();
    applyViSettings();
  });

  // Spacing
  const spacingCb = document.getElementById("viSpacingCheckbox");
  spacingCb?.addEventListener("change", (e) => {
    viSettings.spacing = e.target.checked;
    saveViSettings();
    applyViSettings();
  });

  // Anti-glare slide filter
  const filterCb = document.getElementById("viSlideFilterCheckbox");
  filterCb?.addEventListener("change", (e) => {
    viSettings.slideFilter = e.target.checked;
    saveViSettings();
    applyViSettings();
  });

  // Auto read answers
  const autoReadCb = document.getElementById("viAutoReadAnswerCheckbox");
  autoReadCb?.addEventListener("change", (e) => {
    viSettings.autoReadAnswer = e.target.checked;
    saveViSettings();
  });



  // Zoom buttons
  const zoomInBtn = document.getElementById("zoomInBtn");
  zoomInBtn?.addEventListener("click", () => {
    setSlideZoom(viSettings.zoomLevel + 0.25);
  });

  const zoomOutBtn = document.getElementById("zoomOutBtn");
  zoomOutBtn?.addEventListener("click", () => {
    setSlideZoom(viSettings.zoomLevel - 0.25);
  });

  const zoomResetBtn = document.getElementById("zoomResetBtn");
  zoomResetBtn?.addEventListener("click", resetSlideZoom);

  const slideZoomBar = document.getElementById("slideZoomBar");
  const zoomCollapsedTrigger = document.getElementById("zoomCollapsedTrigger");

  zoomCollapsedTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    slideZoomBar?.classList.toggle("is-approached");
  });

  let approachLeaveTimeout = null;
  let navApproachLeaveTimeout = null;
  const appFooter = document.querySelector(".app-footer");
  window.addEventListener(
    "mousemove",
    (e) => {
      const isFS = Boolean(
        document.fullscreenElement ||
        document.webkitIsFullScreen ||
        document.body.classList.contains("is-fullscreen")
      );
      if (!isFS) {
        if (appFooter?.classList.contains("is-nav-approached")) {
          appFooter.classList.remove("is-nav-approached");
        }
        return;
      }

      // Fullscreen navigation bar approach on MacBook (hidden on secondary presentation window)
      if (!isPresentationWindow && appFooter) {
        const distFromBottom = window.innerHeight - e.clientY;
        if (distFromBottom <= 80) {
          if (navApproachLeaveTimeout) {
            clearTimeout(navApproachLeaveTimeout);
            navApproachLeaveTimeout = null;
          }
          appFooter.classList.add("is-nav-approached");
        } else if (distFromBottom > 110 && appFooter.classList.contains("is-nav-approached")) {
          if (!navApproachLeaveTimeout) {
            navApproachLeaveTimeout = setTimeout(() => {
              appFooter.classList.remove("is-nav-approached");
              navApproachLeaveTimeout = null;
            }, 350);
          }
        }
      }

      if (!slideZoomBar) return;

      const rect = slideZoomBar.getBoundingClientRect();
      const dx = Math.max(rect.left - e.clientX, 0, e.clientX - rect.right);
      const dy = Math.max(rect.top - e.clientY, 0, e.clientY - rect.bottom);
      const dist = Math.hypot(dx, dy);

      if (dist <= 65) {
        if (approachLeaveTimeout) {
          clearTimeout(approachLeaveTimeout);
          approachLeaveTimeout = null;
        }
        slideZoomBar.classList.add("is-approached");
      } else if (dist > 85 && slideZoomBar.classList.contains("is-approached")) {
        if (!approachLeaveTimeout) {
          approachLeaveTimeout = setTimeout(() => {
            slideZoomBar.classList.remove("is-approached");
            approachLeaveTimeout = null;
          }, 180);
        }
      }
    },
    { passive: true }
  );

  // Drag pan on slide
  if (slideWrapper) {
    slideWrapper.addEventListener("mousedown", (e) => {
      if (viSettings.zoomLevel <= 1.0) return;
      viPanState.isPanning = true;
      viPanState.startX = e.clientX - viPanState.panX;
      viPanState.startY = e.clientY - viPanState.panY;
      slideWrapper.classList.add("is-panning");
    });
    window.addEventListener("mousemove", (e) => {
      if (!viPanState.isPanning) return;
      viPanState.panX = e.clientX - viPanState.startX;
      viPanState.panY = e.clientY - viPanState.startY;
      applySlideTransform();
    });
    window.addEventListener("mouseup", () => {
      if (viPanState.isPanning) {
        viPanState.isPanning = false;
        slideWrapper.classList.remove("is-panning");
      }
    });
  }


}

// ==========================================================================
// Modified Large Print (MLP) Export System (RNIB / JCQ / APH Educational Specs)
// ==========================================================================

function openMlpExportModal() {
  const modal = document.getElementById("mlpExportModal");
  if (!modal) return;
  const themeSelect = document.getElementById("mlpThemeSelect");
  if (themeSelect && currentDeck) {
    const deckKey = `${currentDeck.id || ""} ${currentDeck.title || ""}`.toLowerCase();
    if (deckKey.includes("dyslexia")) {
      themeSelect.value = "dyslexia-blue";
    }
  }
  modal.classList.remove("hidden");
  const scopeSelect = document.getElementById("mlpScopeSelect");
  scopeSelect?.focus();
}

function closeMlpExportModal() {
  const modal = document.getElementById("mlpExportModal");
  if (modal && !modal.classList.contains("hidden")) {
    modal.classList.add("hidden");
    const viLaunchBtn = document.getElementById("viLaunchMlpBtn");
    const exportBtn = document.getElementById("mlpExportBtn");
    (viLaunchBtn || exportBtn)?.focus();
  }
}

function getSlideQuestions(slide) {
  if (Array.isArray(slide?.interactiveCells) && slide.interactiveCells.length > 0) {
    return slide.interactiveCells;
  }
  if (Array.isArray(slide?.starterQuestions) && slide.starterQuestions.length > 0) {
    return slide.starterQuestions;
  }
  return [];
}

function formatMlpBodyText(text, speakerNotes = "") {
  const blocks = [];
  if (Array.isArray(text)) {
    for (const entry of text) {
      if (typeof entry === "string" && entry.trim()) {
        blocks.push(entry.trim());
      } else if (entry && typeof entry === "object") {
        const line = [entry.heading, entry.title, entry.label, entry.text, entry.description]
          .filter(Boolean)
          .join(": ");
        if (line.trim()) blocks.push(line.trim());
      }
    }
  } else if (typeof text === "string" && text.trim()) {
    blocks.push(...text.split(/\r?\n\r?\n/).map((s) => s.trim()).filter(Boolean));
  }

  const notesStr = typeof speakerNotes === "string" ? speakerNotes.trim() : "";
  if (notesStr && !blocks.includes(notesStr)) {
    blocks.push(`Facilitator Notes: ${notesStr}`);
  }

  if (blocks.length === 0) return "";

  return blocks
    .map((para) => {
      const trimmed = String(para).trim();
      if (!trimmed) return "";
      const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const isList = lines.length > 1 && lines.every((l) => /^[-•*]|\d+\.\s/.test(l));
      if (isList) {
        const items = lines
          .map((l) => `<li>${escapeHtml(l.replace(/^[-•*]|\d+\.\s*/, ""))}</li>`)
          .join("");
        return `<ul class="mlp-list">${items}</ul>`;
      }
      return `<p class="mlp-paragraph">${escapeHtml(trimmed.replace(/\s+/g, " "))}</p>`;
    })
    .filter(Boolean)
    .join("");
}

function generateMlpDocument(options = {}) {
  if (!currentDeck || !Array.isArray(currentDeck.slides)) {
    return `<!DOCTYPE html><html lang="en"><body><p>No presentation deck is currently loaded.</p></body></html>`;
  }

  const {
    scope = "all",
    fontSize = "18",
    theme = "black-white",
    mode = "study-guide",
    includeImages = true,
    includeText = true,
    includeQuestions = true,
    includeCognitive = false
  } = options;

  const visibleSlides = currentDeck.slides.filter((s) => s && !s.hidden);
  const slidesToExport = scope === "current"
    ? [currentDeck.slides[currentSlideIndex]].filter(Boolean)
    : (visibleSlides.length > 0 ? visibleSlides : currentDeck.slides);

  let bg = "#ffffff";
  let text = "#000000";
  let border = "#000000";
  let softBg = "#f8fafc";
  let answerBg = "#f1f5f9";
  let accent = "#222222";
  let themeLabel = "Black on White";

  if (theme === "dyslexia-blue") {
    bg = "#c6e2f8";
    text = "#141c2b";
    border = "#1e3a5f";
    softBg = "#e4f2fc";
    answerBg = "#d5eaf9";
    accent = "#1e3a5f";
    themeLabel = "Black on Light Blue (Dyslexia-Friendly Pastel Sky)";
  } else if (theme === "black-cream") {
    bg = "#fffdec";
    text = "#0a0a0a";
    border = "#1a1a1a";
    softBg = "#f8f5df";
    answerBg = "#f2eed0";
    accent = "#2b2b2b";
    themeLabel = "Black on Soft Cream (Anti-Glare)";
  } else if (theme === "yellow-black") {
    bg = "#000000";
    text = "#ffff00";
    border = "#ffff00";
    softBg = "#141414";
    answerBg = "#1f1f00";
    accent = "#ffff55";
    themeLabel = "Yellow on Black (RNIB Low-Vision)";
  }

  const sizeConfigs = {
    "18": {
      body: "18pt",
      h1: "26pt",
      h2: "22pt",
      h3: "19pt",
      lineHeight: "1.65",
      letterSpacing: "0.02em",
      label: "18pt (Standard MLP Minimum)"
    },
    "24": {
      body: "24pt",
      h1: "34pt",
      h2: "28pt",
      h3: "25pt",
      lineHeight: "1.75",
      letterSpacing: "0.025em",
      label: "24pt (Large MLP)"
    },
    "36": {
      body: "36pt",
      h1: "44pt",
      h2: "38pt",
      h3: "36pt",
      lineHeight: "1.85",
      letterSpacing: "0.03em",
      label: "36pt (Super Large MLP)"
    }
  };

  const type = sizeConfigs[String(fontSize)] || sizeConfigs["18"];
  const deckTitle = currentDeck.title || "Lesson Presentation";
  const dateStr = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  const isSlidesOnly = mode === "slides-only";
  const totalNum = slidesToExport.length;

  const slidesHtml = slidesToExport
    .map((slide, sIdx) => {
      const slideNum = scope === "current" ? (slide.number || currentSlideIndex + 1) : sIdx + 1;
      const slideTitle = slide.title || `Slide ${slideNum}`;

      let imageHtml = "";
      if ((includeImages || isSlidesOnly) && slide.imageUrl) {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const resolvedUrl = slide.imageUrl.startsWith("http")
          ? slide.imageUrl
          : (origin ? `${origin}${slide.imageUrl.startsWith("/") ? "" : "/"}${slide.imageUrl}` : slide.imageUrl);

        imageHtml = `
          <figure class="mlp-figure">
            <img src="${escapeHtml(resolvedUrl)}" alt="${escapeHtml(slideTitle)}" class="mlp-img" />
            ${isSlidesOnly ? "" : `<figcaption class="mlp-caption">Slide ${slideNum}: ${escapeHtml(slideTitle)}</figcaption>`}
          </figure>
        `;
      }

      if (isSlidesOnly) {
        return `
          <article class="mlp-slide-section mlp-slide-landscape">
            <header class="mlp-slide-heading">
              <div class="mlp-slide-kicker">Slide ${slideNum} of ${totalNum} · ${escapeHtml(slideTitle)}</div>
            </header>
            ${imageHtml}
          </article>
        `;
      }

      let textHtml = "";
      const formattedBody = includeText
        ? formatMlpBodyText(slide.text, mode === "study-guide" ? (slide.speakerNotes || slide.notes || "") : "")
        : "";
      if (formattedBody) {
        textHtml = `
          <section class="mlp-text-block">
            <h3>Key Concepts &amp; Lesson Notes</h3>
            ${formattedBody}
          </section>
        `;
      }

      let questionsHtml = "";
      if (includeQuestions) {
        const questions = getSlideQuestions(slide);
        if (questions.length > 0) {
          const items = questions
            .map((q, qIdx) => {
              const qText = q.question || q.label || `Prompt ${qIdx + 1}`;
              const aText = q.expectedAnswer || q.label || "";
              let responseArea = "";

              if (mode === "worksheet") {
                responseArea = `
                  <div class="mlp-write-lines" aria-label="Ruled lines for written response">
                    <div class="mlp-line"></div>
                    <div class="mlp-line"></div>
                    <div class="mlp-line"></div>
                  </div>
                `;
              } else {
                responseArea = `
                  <div class="mlp-model-answer">
                    <div class="mlp-answer-heading">Model Answer / Key Fact:</div>
                    <div class="mlp-answer-text">${escapeHtml(aText || "Refer to teacher lesson commentary")}</div>
                  </div>
                `;
              }

              return `
                <div class="mlp-question-card">
                  <div class="mlp-q-prompt">
                    <strong>Question ${qIdx + 1}:</strong> ${escapeHtml(qText)}
                  </div>
                  ${responseArea}
                </div>
              `;
            })
            .join("");

          questionsHtml = `
            <section class="mlp-questions-block">
              <h3>Active Recall &amp; Knowledge Check</h3>
              ${items}
            </section>
          `;
        }
      }

      let cognitiveHtml = "";
      if (includeCognitive && slide.cognitiveGuide) {
        cognitiveHtml = `
          <div class="mlp-cognitive-box">
            <strong>Cognitive Load Pacing:</strong>
            Level ${escapeHtml(slide.cognitiveGuide.ragLabel || "Standard")} ·
            ${escapeHtml(slide.cognitiveGuide.complexityCategory || "Standard Pace")}
            ${slide.cognitiveGuide.timeGuideDisplay ? `(~${escapeHtml(slide.cognitiveGuide.timeGuideDisplay)})` : ""}
          </div>
        `;
      }

      return `
        <article class="mlp-slide-section">
          <header class="mlp-slide-heading">
            <div class="mlp-slide-kicker">Slide ${slideNum} of ${totalNum}</div>
            <h2 class="mlp-slide-h2">${escapeHtml(slideTitle)}</h2>
          </header>
          ${imageHtml}
          ${textHtml}
          ${questionsHtml}
          ${cognitiveHtml}
        </article>
      `;
    })
    .join("");

  const learnerBox = mode === "worksheet"
    ? `
      <div class="mlp-learner-box">
        <div><strong>Learner Name:</strong> ________________________________________________</div>
        <div><strong>Date:</strong> ________________________</div>
      </div>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(deckTitle)} — ${isSlidesOnly ? "Slide Deck Print" : `Modified Large Print (${type.label})`}</title>
  <style>
    @page {
      size: ${isSlidesOnly ? "A4 landscape" : "A4 portrait"};
      margin: ${isSlidesOnly ? "10mm 12mm" : "16mm 18mm"};
    }
    *, *:before, *:after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 24px;
      font-family: Arial, Helvetica, "Liberation Sans", sans-serif;
      font-size: ${type.body};
      line-height: ${type.lineHeight};
      letter-spacing: ${type.letterSpacing};
      background-color: ${bg};
      color: ${text};
      word-spacing: 0.08em;
      text-align: left;
    }
    .mlp-doc-header {
      border-bottom: 3px solid ${border};
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .mlp-doc-title {
      font-size: ${type.h1};
      font-weight: 800;
      margin: 0 0 8px 0;
      line-height: 1.2;
    }
    .mlp-doc-meta {
      font-size: 0.76em;
      color: ${accent};
      display: flex;
      flex-wrap: wrap;
      gap: 10px 20px;
      margin-top: 10px;
      font-weight: 700;
    }
    .mlp-badge {
      display: inline-block;
      border: 2px solid ${border};
      padding: 4px 10px;
      border-radius: 4px;
      font-weight: 700;
      background-color: ${softBg};
    }
    .mlp-learner-box {
      margin-top: 16px;
      padding: 14px 18px;
      border: 2px solid ${border};
      background-color: ${softBg};
      font-weight: 700;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 16px;
    }
    .mlp-slide-section {
      page-break-after: always;
      break-after: page;
      padding-top: 16px;
      margin-bottom: 36px;
      border-bottom: 2px dashed ${border};
    }
    .mlp-slide-section:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    @media print {
      html, body {
        padding: 0;
      }
      .mlp-slide-section {
        border-bottom: none;
        margin-bottom: 0;
        padding-top: 0;
      }
      .no-print {
        display: none !important;
      }
    }
    .mlp-slide-heading {
      border-bottom: 2.5px solid ${border};
      padding-bottom: 8px;
      margin-bottom: 18px;
    }
    .mlp-slide-kicker {
      font-size: 0.72em;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 800;
      color: ${accent};
    }
    .mlp-slide-h2 {
      font-size: ${type.h2};
      margin: 4px 0 0 0;
      font-weight: 800;
      line-height: 1.25;
    }
    .mlp-figure {
      margin: 18px 0 24px 0;
      text-align: center;
    }
    .mlp-img {
      max-width: 100%;
      max-height: ${isSlidesOnly ? "165mm" : "460px"};
      object-fit: contain;
      border: 2.5px solid ${border};
      border-radius: 4px;
      background: ${softBg};
      display: block;
      margin: 0 auto;
    }
    .mlp-caption {
      font-size: 0.74em;
      margin-top: 8px;
      font-weight: 700;
      text-align: left;
    }
    .mlp-text-block {
      margin: 20px 0;
    }
    .mlp-text-block h3, .mlp-questions-block h3 {
      font-size: ${type.h3};
      margin: 0 0 10px 0;
      font-weight: 800;
      text-decoration: underline;
    }
    .mlp-paragraph {
      margin: 0 0 14px 0;
    }
    .mlp-list {
      margin: 0 0 16px 0;
      padding-left: 28px;
    }
    .mlp-list li {
      margin-bottom: 8px;
    }
    .mlp-question-card {
      margin: 18px 0;
      padding: 16px 20px;
      border: 2px solid ${border};
      border-radius: 6px;
      background-color: ${softBg};
    }
    .mlp-q-prompt {
      margin: 0 0 12px 0;
      font-weight: 700;
    }
    .mlp-write-lines {
      margin-top: 14px;
      display: flex;
      flex-direction: column;
      gap: 15mm;
      padding-top: 4mm;
      padding-bottom: 2mm;
    }
    .mlp-line {
      border-bottom: 2px solid ${border};
      width: 100%;
    }
    .mlp-model-answer {
      margin-top: 12px;
      padding: 12px 16px;
      border: 2px solid ${border};
      border-radius: 4px;
      background-color: ${answerBg};
    }
    .mlp-answer-heading {
      font-weight: 800;
      margin-bottom: 6px;
      text-decoration: underline;
    }
    .mlp-answer-text {
      font-weight: 700;
    }
    .mlp-cognitive-box {
      margin: 18px 0;
      padding: 10px 14px;
      border: 2px solid ${border};
      border-radius: 4px;
      font-size: 0.8em;
      font-weight: 700;
      background-color: ${softBg};
    }
    .mlp-print-bar {
      position: sticky;
      top: 0;
      z-index: 1000;
      background: ${softBg};
      border: 2px solid ${border};
      padding: 10px 16px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-radius: 6px;
    }
    .mlp-print-bar button {
      font-size: 16px;
      font-weight: bold;
      padding: 8px 16px;
      border-radius: 6px;
      cursor: pointer;
      background: ${border};
      color: ${bg};
      border: none;
    }
  </style>
</head>
<body>
  <div class="mlp-print-bar no-print">
    <div><strong>Modified Large Print View (${escapeHtml(type.label)})</strong></div>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <header class="mlp-doc-header">
    <h1 class="mlp-doc-title">${escapeHtml(deckTitle)}</h1>
    <div class="mlp-doc-meta">
      <span class="mlp-badge">${escapeHtml(type.label)}</span>
      <span class="mlp-badge">${escapeHtml(themeLabel)}</span>
      <span class="mlp-badge">${mode === "worksheet" ? "Student Worksheet" : (mode === "slides-only" ? "Full-Slide Visual Deck" : "Teacher / Study Guide")}</span>
      <span>Date: ${escapeHtml(dateStr)}</span>
      <span>Standards: RNIB / JCQ / APH / BDA</span>
    </div>
    ${learnerBox}
  </header>

  <main>
    ${slidesHtml}
  </main>
</body>
</html>`;
}

function launchMlpPrint(options) {
  const docHtml = generateMlpDocument(options);
  const existingIframe = document.getElementById("mlpPrintIframe");
  if (existingIframe?.parentNode) {
    existingIframe.parentNode.removeChild(existingIframe);
  }

  const printIframe = document.createElement("iframe");
  printIframe.style.position = "fixed";
  printIframe.style.right = "0";
  printIframe.style.bottom = "0";
  printIframe.style.width = "0";
  printIframe.style.height = "0";
  printIframe.style.border = "0";
  printIframe.id = "mlpPrintIframe";
  document.body.appendChild(printIframe);

  const frameDoc = printIframe.contentDocument || printIframe.contentWindow.document;
  frameDoc.open();
  frameDoc.write(docHtml);
  frameDoc.close();

  let hasPrinted = false;
  const triggerPrint = () => {
    if (hasPrinted) return;
    hasPrinted = true;
    try {
      printIframe.contentWindow.focus();
      printIframe.contentWindow.print();
    } catch (e) {
      console.warn("Iframe print error, falling back to window popup:", e);
      const printWin = window.open("", "_blank");
      if (printWin) {
        printWin.document.open();
        printWin.document.write(docHtml);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => printWin.print(), 500);
      }
    }
  };

  const imgs = frameDoc.querySelectorAll("img");
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 250);
  } else {
    let loaded = 0;
    const checkAllLoaded = () => {
      loaded++;
      if (loaded >= imgs.length) {
        setTimeout(triggerPrint, 250);
      }
    };
    imgs.forEach((img) => {
      if (img.complete) {
        checkAllLoaded();
      } else {
        img.addEventListener("load", checkAllLoaded, { once: true });
        img.addEventListener("error", checkAllLoaded, { once: true });
      }
    });
    setTimeout(triggerPrint, 2500);
  }
}

function downloadMlpFile(options) {
  const docHtml = generateMlpDocument(options);
  const deckTitle = currentDeck?.title || "Lesson";
  const slug = deckTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "lesson";
  const filename = `${slug}_Modified_Large_Print_${options.fontSize || 18}pt_${options.mode || "study-guide"}.html`;

  const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadDeckPdf() {
  if (!currentDeck || !currentDeck.id) return;
  const deckTitle = currentDeck.title || currentDeck.id;
  const slug = deckTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || currentDeck.id;
  const pdfUrl = `/api/decks/${encodeURIComponent(currentDeck.id)}/export-pdf`;
  const anchor = document.createElement("a");
  anchor.href = pdfUrl;
  anchor.download = `${slug}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

function getMlpFormOptions() {
  const scopeSelect = document.getElementById("mlpScopeSelect");
  const sizeSelect = document.getElementById("mlpSizeSelect");
  const themeSelect = document.getElementById("mlpThemeSelect");
  const modeSelect = document.getElementById("mlpModeSelect");
  const includeImagesCb = document.getElementById("mlpIncludeImages");
  const includeTextCb = document.getElementById("mlpIncludeText");
  const includeQuestionsCb = document.getElementById("mlpIncludeQuestions");
  const includeCognitiveCb = document.getElementById("mlpIncludeCognitive");

  return {
    scope: scopeSelect?.value || "all",
    fontSize: sizeSelect?.value || "18",
    theme: themeSelect?.value || "black-white",
    mode: modeSelect?.value || "study-guide",
    includeImages: includeImagesCb ? includeImagesCb.checked : true,
    includeText: includeTextCb ? includeTextCb.checked : true,
    includeQuestions: includeQuestionsCb ? includeQuestionsCb.checked : true,
    includeCognitive: includeCognitiveCb ? includeCognitiveCb.checked : false
  };
}

function initMlpExport() {
  const exportBtn = document.getElementById("mlpExportBtn");
  const closeBtn = document.getElementById("closeMlpModalBtn");
  const viLaunchBtn = document.getElementById("viLaunchMlpBtn");
  const settingsPrintBtn = document.getElementById("settingsPrintExportBtn");
  const printBtn = document.getElementById("mlpPrintBtn");
  const downloadPdfBtn = document.getElementById("mlpDownloadPdfBtn");
  const downloadBtn = document.getElementById("mlpDownloadBtn");
  const modal = document.getElementById("mlpExportModal");

  exportBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    const viMlpSection = document.getElementById("viMlpSection");
    if (viMlpSection) {
      viMlpSection.scrollIntoView({ behavior: "smooth", block: "start" });
      viMlpSection.classList.add("vi-section-highlight");
      setTimeout(() => {
        viMlpSection.classList.remove("vi-section-highlight");
      }, 1800);
      const viLaunchBtn = document.getElementById("viLaunchMlpBtn");
      viLaunchBtn?.focus({ preventScroll: true });
    } else {
      openMlpExportModal();
    }
  });
  closeBtn?.addEventListener("click", closeMlpExportModal);

  modal?.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeMlpExportModal();
    }
  });

  viLaunchBtn?.addEventListener("click", () => {
    closeViSettingsModal();
    openMlpExportModal();
  });

  settingsPrintBtn?.addEventListener("click", () => {
    const settingsDropdownMenu = document.getElementById("settingsDropdownMenu");
    const settingsDropdownBtn = document.getElementById("settingsDropdownBtn");
    settingsDropdownMenu?.classList.add("hidden");
    settingsDropdownBtn?.setAttribute("aria-expanded", "false");
    openMlpExportModal();
  });

  printBtn?.addEventListener("click", () => {
    const options = getMlpFormOptions();
    launchMlpPrint(options);
  });

  downloadPdfBtn?.addEventListener("click", () => {
    downloadDeckPdf();
  });

  downloadBtn?.addEventListener("click", () => {
    const options = getMlpFormOptions();
    downloadMlpFile(options);
  });
}

function initTheme() {
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const savedTheme = localStorage.getItem("vibeDeck_theme") || "light";

  applyTheme(savedTheme);

  themeToggleBtn?.addEventListener("click", () => {
    const isCurrentlyDark = document.body.classList.contains("theme-dark");
    const newTheme = isCurrentlyDark ? "light" : "dark";
    applyTheme(newTheme);
    localStorage.setItem("vibeDeck_theme", newTheme);
  });
}

function applyTheme(theme) {
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const isDark = theme === "dark";

  document.body.classList.toggle("theme-dark", isDark);
  document.body.classList.toggle("theme-light", !isDark);

  if (themeToggleBtn) {
    const iconSpan = document.getElementById("themeToggleIcon");
    const labelSpan = document.getElementById("themeToggleLabel");
    const descSpan = document.getElementById("themeToggleDesc");
    const statusPill = document.getElementById("themeStatusPill");

    if (iconSpan) {
      iconSpan.textContent = isDark ? "☀️" : "🌙";
      if (labelSpan) labelSpan.textContent = isDark ? "Light Theme" : "Dark Theme";
      if (descSpan) descSpan.textContent = isDark ? "Switch to light mode" : "Switch to dark mode";
      if (statusPill) statusPill.textContent = isDark ? "Dark" : "Light";
    } else {
      themeToggleBtn.textContent = isDark ? "☀️" : "🌙";
    }

    themeToggleBtn.setAttribute(
      "title",
      isDark ? "Switch to Light theme" : "Switch to Dark theme"
    );
    themeToggleBtn.setAttribute(
      "aria-label",
      isDark ? "Switch to Light theme" : "Switch to Dark theme"
    );
  }
}

function initSettingsDropdown() {
  const settingsDropdownWrap = document.getElementById("settingsDropdownWrap");
  const settingsDropdownBtn = document.getElementById("settingsDropdownBtn");
  const settingsDropdownMenu = document.getElementById("settingsDropdownMenu");

  if (!settingsDropdownBtn || !settingsDropdownMenu) return;

  function closeMenu() {
    if (settingsDropdownMenu.classList.contains("hidden")) return;
    settingsDropdownMenu.classList.add("hidden");
    settingsDropdownBtn.setAttribute("aria-expanded", "false");
    settingsDropdownBtn.classList.remove("active");
  }

  function openMenu() {
    // Close other popovers/dropdowns if open
    const analyticsExportMenu = document.getElementById("analyticsExportMenu");
    analyticsExportMenu?.classList.add("hidden");

    settingsDropdownMenu.classList.remove("hidden");
    settingsDropdownBtn.setAttribute("aria-expanded", "true");
    settingsDropdownBtn.classList.add("active");

    const firstItem = settingsDropdownMenu.querySelector(".settings-dropdown-item");
    firstItem?.focus();
  }

  function toggleMenu() {
    if (settingsDropdownMenu.classList.contains("hidden")) {
      openMenu();
    } else {
      closeMenu();
    }
  }

  settingsDropdownBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMenu();
  });

  settingsDropdownMenu.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  document.addEventListener("click", (e) => {
    if (settingsDropdownWrap && !settingsDropdownWrap.contains(e.target)) {
      closeMenu();
    }
  });

  settingsDropdownMenu.addEventListener("keydown", (e) => {
    const items = Array.from(
      settingsDropdownMenu.querySelectorAll(".settings-dropdown-item:not([disabled])")
    );
    const currentIndex = items.indexOf(document.activeElement);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % items.length;
      items[nextIndex]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prevIndex = (currentIndex - 1 + items.length) % items.length;
      items[prevIndex]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
      settingsDropdownBtn.focus();
    }
  });

  const dashboardLink = document.getElementById("dashboardBtn");
  dashboardLink?.addEventListener("click", () => {
    closeMenu();
  });

  const sorterMenuBtn = document.getElementById("settingsSlideSorterBtn");
  sorterMenuBtn?.addEventListener("click", () => {
    closeMenu();
    openSlideSorterModal();
  });
}

let interactiveSyncChannel = null;
const nativeSyncInteractiveUrls = new Set();
let slideshowMessageSeq = 0;
const seenSlideshowMessageIds = new Set();
function markSlideshowMessageSeen(messageId) {
  if (!messageId || typeof messageId !== "string") return false;
  if (seenSlideshowMessageIds.has(messageId)) return true;
  seenSlideshowMessageIds.add(messageId);
  if (seenSlideshowMessageIds.size > 250) {
    const oldest = seenSlideshowMessageIds.values().next().value;
    if (oldest) seenSlideshowMessageIds.delete(oldest);
  }
  return false;
}

function canonicalInteractiveUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const base = window?.location?.href || window?.location?.origin || "http://localhost";
    const parsed = new URL(rawUrl, base);
    parsed.searchParams.delete("presentation");
    const sameOrigin = window?.location?.origin && parsed.origin === window.location.origin;
    return sameOrigin ? `${parsed.pathname}${parsed.search}` : parsed.href;
  } catch (_) {
    return rawUrl.replace(/([?&])presentation=1(&?)/g, (m, p1, p2) => (p1 === "?" && p2 ? "?" : p2 ? p1 : ""));
  }
}

function setCachedInteractiveState(rawUrl, nextState) {
  if (!nextState || typeof nextState !== "object") return;
  const slideUrl = currentDeck?.slides?.[currentSlideIndex]?.webEmbed?.url;
  const keys = new Set();
  if (rawUrl) {
    keys.add(rawUrl);
    keys.add(canonicalInteractiveUrl(rawUrl));
  }
  if (slideUrl) {
    keys.add(slideUrl);
    keys.add(canonicalInteractiveUrl(slideUrl));
  }
  for (const key of keys) {
    if (key) activeInteractiveStateByUrl[key] = nextState;
  }
}

function getCachedInteractiveState(rawUrl) {
  const slideUrl = currentDeck?.slides?.[currentSlideIndex]?.webEmbed?.url;
  const candidates = [
    canonicalInteractiveUrl(rawUrl),
    rawUrl,
    canonicalInteractiveUrl(slideUrl),
    slideUrl
  ];
  for (const key of candidates) {
    if (key && activeInteractiveStateByUrl[key]) return activeInteractiveStateByUrl[key];
  }
  return null;
}

function buildDomSelectorPath(el, doc) {
  if (!el || el.nodeType !== 1) return "";
  if (el.id) return `#${el.id.replace(/([^\w-])/g, "\\$1")}`;
  const parts = [];
  let node = el;
  while (node && node.nodeType === 1 && node !== doc.body && node !== doc.documentElement) {
    const tag = node.tagName.toLowerCase();
    if (node.id) {
      parts.unshift(`#${node.id.replace(/([^\w-])/g, "\\$1")}`);
      break;
    }
    let idx = 1;
    let sib = node.previousElementSibling;
    while (sib) {
      if (sib.tagName === node.tagName) idx++;
      sib = sib.previousElementSibling;
    }
    parts.unshift(`${tag}:nth-of-type(${idx})`);
    node = node.parentElement;
  }
  return parts.join(" > ");
}

function resolveDomSyncTarget(doc, domAction) {
  if (!doc || !domAction) return null;
  if (domAction.id) {
    const byId = doc.getElementById(domAction.id);
    if (byId) return byId;
  }
  if (domAction.selector) {
    try {
      const bySel = doc.querySelector(domAction.selector);
      if (bySel) return bySel;
    } catch (_) { }
  }
  if (domAction.tag) {
    const nodes = Array.from(doc.querySelectorAll(domAction.tag));
    if (domAction.text) {
      const byText = nodes.find((n) => (n.textContent || "").trim().slice(0, 80) === domAction.text);
      if (byText) return byText;
    }
    if (Number.isInteger(domAction.indexAmongTag) && nodes[domAction.indexAmongTag]) {
      return nodes[domAction.indexAmongTag];
    }
  }
  return null;
}

function applyRemoteDomActionToFrame(domAction) {
  if (!webEmbedFrame || !domAction) return false;
  let doc = null;
  try {
    doc = webEmbedFrame.contentDocument;
  } catch (_) {
    return false;
  }
  if (!doc) return false;
  const target = resolveDomSyncTarget(doc, domAction);
  if (!target) return false;

  webEmbedFrame.__vibeSuppressDomSync = true;
  try {
    const WinEvent = webEmbedFrame.contentWindow?.Event || (typeof Event === "function" ? Event : null);
    if (domAction.kind === "input" || domAction.kind === "change") {
      if (typeof domAction.checked === "boolean" && "checked" in target) {
        target.checked = domAction.checked;
      }
      if (Number.isInteger(domAction.selectedIndex) && "selectedIndex" in target) {
        target.selectedIndex = domAction.selectedIndex;
      }
      if (domAction.value !== undefined && "value" in target) {
        target.value = domAction.value;
      }
      if (WinEvent) {
        target.dispatchEvent(new WinEvent("input", { bubbles: true }));
        if (domAction.kind === "change") {
          target.dispatchEvent(new WinEvent("change", { bubbles: true }));
        }
      }
    } else if (domAction.kind === "click") {
      if (typeof target.click === "function") {
        target.click();
      } else if (WinEvent) {
        target.dispatchEvent(new WinEvent("click", { bubbles: true, cancelable: true }));
      }
    }
    return true;
  } catch (_) {
    return false;
  } finally {
    setTimeout(() => {
      if (webEmbedFrame) webEmbedFrame.__vibeSuppressDomSync = false;
    }, 0);
  }
}

function attachSameOriginDomSyncBridge(frame, embedUrl) {
  if (!frame || !embedUrl) return;
  const urlKey = canonicalInteractiveUrl(embedUrl);
  if (nativeSyncInteractiveUrls.has(urlKey)) return;

  let doc = null;
  let win = null;
  try {
    doc = frame.contentDocument;
    win = frame.contentWindow;
  } catch (_) {
    // Cross-origin embed (e.g. Codex Radioactivity Lab): uses postMessage sync instead.
    return;
  }
  if (!doc || !doc.documentElement || doc.__vibeDomSyncAttached) return;

  // Skip interactives that already implement native APPLY_INTERACTIVE_STATE syncing
  // so button clicks are never double-applied.
  try {
    const scripts = Array.from(doc.querySelectorAll("script"));
    const hasNativeSync = Boolean(win?.__vibeDeckNativeSync) || scripts.some((s) => {
      const txt = s.textContent || "";
      return txt.includes("APPLY_INTERACTIVE_STATE") || txt.includes("INTERACTIVE_STATE_UPDATE");
    });
    if (hasNativeSync) {
      nativeSyncInteractiveUrls.add(urlKey);
      return;
    }
  } catch (_) { }

  doc.__vibeDomSyncAttached = true;
  const interactiveClickSelector = [
    "button",
    "[role='button']",
    "a[href]",
    "label",
    "summary",
    "input[type='button']",
    "input[type='submit']",
    "input[type='reset']",
    ".btn",
    ".card",
    "#targetSeries",
    "#targetParallel",
    "#poolList",
    "[onclick]",
    "[data-action]",
    "[data-choice]",
    "[data-option]",
    "[data-tab]",
    "[data-mode]",
    "[data-preset]",
    "[data-step]",
    "[data-id]",
    "[data-card]",
    "[data-zone]",
    "[data-target]",
    "[data-component]",
    "[data-slot]",
    "[data-answer]",
    "[data-item]"
  ].join(", ");

  const emitDomAction = (kind, el) => {
    if (!el || frame.__vibeSuppressDomSync || nativeSyncInteractiveUrls.has(urlKey)) return;
    const tag = el.tagName ? el.tagName.toLowerCase() : "";
    const sameTagNodes = tag ? Array.from(doc.querySelectorAll(tag)) : [];
    const domAction = {
      kind,
      id: el.id || "",
      tag,
      selector: buildDomSelectorPath(el, doc),
      indexAmongTag: sameTagNodes.indexOf(el),
      text: (el.textContent || "").trim().slice(0, 80)
    };
    if (kind === "input" || kind === "change") {
      if ("value" in el) domAction.value = el.value;
      if ("checked" in el && (el.type === "checkbox" || el.type === "radio")) domAction.checked = Boolean(el.checked);
      if ("selectedIndex" in el) domAction.selectedIndex = el.selectedIndex;
    }
    broadcastSlideshowMessage({
      type: "INTERACTIVE_SYNC",
      deckId: currentDeck?.id,
      slideIndex: currentSlideIndex,
      interactiveUrl: urlKey,
      interactiveId: `dom:${urlKey}`,
      action: `dom_${kind}`,
      domAction,
      timestamp: Date.now()
    });
  };

  doc.addEventListener("click", (event) => {
    if (frame.__vibeSuppressDomSync || !event.isTrusted) return;
    const rawTarget = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
    if (!rawTarget) return;
    let target = rawTarget.closest?.(interactiveClickSelector) || null;
    if (!target && rawTarget !== doc.body && rawTarget !== doc.documentElement) {
      try {
        const cursor = win?.getComputedStyle?.(rawTarget)?.cursor;
        if (cursor === "pointer") target = rawTarget;
      } catch (_) { }
    }
    if (!target) return;
    // Skip native checkbox/radio/range clicks (and labels bound to them) since change/input syncs exact state
    if (target.tagName === "INPUT" && (target.type === "checkbox" || target.type === "radio" || target.type === "range")) return;
    if (target.tagName === "LABEL" && target.control && target.control.tagName === "INPUT" && (target.control.type === "checkbox" || target.control.type === "radio" || target.control.type === "range")) return;
    emitDomAction("click", target);
  }, true);

  doc.addEventListener("input", (event) => {
    if (frame.__vibeSuppressDomSync || !event.isTrusted) return;
    const el = event.target;
    if (!el || !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return;
    emitDomAction("input", el);
  }, true);

  doc.addEventListener("change", (event) => {
    if (frame.__vibeSuppressDomSync || !event.isTrusted) return;
    const el = event.target;
    if (!el || !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return;
    emitDomAction("change", el);
  }, true);
}

function forwardInteractiveStateToFrame(data) {
  if (!webEmbedFrame || !data) return;
  const activeSlideUrl = currentDeck?.slides?.[currentSlideIndex]?.webEmbed?.url;
  if (activeSlideUrl && data.interactiveUrl && canonicalInteractiveUrl(activeSlideUrl) !== canonicalInteractiveUrl(data.interactiveUrl)) {
    return;
  }
  if (data.domAction) {
    applyRemoteDomActionToFrame(data.domAction);
  }
  if (!webEmbedFrame.contentWindow || !data.state) return;
  try {
    webEmbedFrame.contentWindow.postMessage({
      type: "APPLY_INTERACTIVE_STATE",
      interactiveId: data.interactiveId,
      interactiveUrl: canonicalInteractiveUrl(data.interactiveUrl),
      state: data.state,
      action: data.action,
      senderInstanceId: data.senderInstanceId,
      syncEventId: data.syncEventId
    }, "*");
  } catch (_) { }
}

function handleInteractiveSyncMessage(data, { fromChannel = false } = {}) {
  if (!data || typeof data !== "object") return;

  const currentSlideUrl = currentDeck?.slides?.[currentSlideIndex]?.webEmbed?.url || "";
  const rawUrl = data.interactiveUrl || currentSlideUrl;
  const urlKey = canonicalInteractiveUrl(rawUrl);

  if (data.type === "INTERACTIVE_STATE_UPDATE" || data.type === "VIBE_INTERACTIVE_STATE") {
    if (urlKey && data.state) {
      nativeSyncInteractiveUrls.add(urlKey);
      setCachedInteractiveState(rawUrl, data.state);
    }

    if (fromChannel) {
      // Update arrived from another window via BroadcastChannel -> apply locally without re-broadcasting
      forwardInteractiveStateToFrame({
        ...data,
        interactiveUrl: urlKey
      });
    } else {
      // Update originated inside THIS window's embedded interactive -> broadcast two-way to the other screen!
      broadcastSlideshowMessage({
        type: "INTERACTIVE_SYNC",
        deckId: currentDeck?.id,
        slideIndex: currentSlideIndex,
        interactiveUrl: urlKey || rawUrl,
        interactiveId: data.interactiveId,
        state: data.state,
        action: data.action,
        domAction: data.domAction,
        senderInstanceId: data.senderInstanceId,
        syncEventId: data.syncEventId,
        timestamp: data.timestamp || Date.now()
      });
    }
  } else if (data.type === "REQUEST_INTERACTIVE_STATE") {
    if (urlKey) nativeSyncInteractiveUrls.add(urlKey);
    const cached = getCachedInteractiveState(rawUrl);
    if (cached) {
      forwardInteractiveStateToFrame({
        interactiveId: data.interactiveId,
        interactiveUrl: urlKey || rawUrl,
        state: cached,
        action: "state_reply"
      });
      if (!fromChannel) {
        broadcastSlideshowMessage({
          type: "INTERACTIVE_SYNC",
          deckId: currentDeck?.id,
          slideIndex: currentSlideIndex,
          interactiveUrl: urlKey || rawUrl,
          interactiveId: data.interactiveId,
          state: cached,
          action: "state_reply",
          timestamp: Date.now()
        });
      }
    } else if (!fromChannel) {
      // Ask the other screen for any cached state it holds for this interactive
      broadcastSlideshowMessage({
        type: "REQUEST_INTERACTIVE_STATE",
        interactiveId: data.interactiveId,
        interactiveUrl: urlKey || rawUrl
      });
    }
  }
}

async function requestPresentationFullscreen() {
  if (typeof document === "undefined") return false;
  if (document.fullscreenElement || document.webkitIsFullScreen) return true;
  try {
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    } else if (document.documentElement.webkitRequestFullscreen) {
      document.documentElement.webkitRequestFullscreen();
      return true;
    }
  } catch (err) {
    console.info("[Presentation] Fullscreen request deferred or waiting for user interaction:", err?.message || err);
  }
  return false;
}

function syncPlayerStateToFrame() {
  if (!webEmbedFrame?.contentWindow) return;
  const isFS = Boolean(
    document.fullscreenElement ||
    document.webkitIsFullScreen ||
    document.body.classList.contains("is-fullscreen")
  );
  const isPlaying = Boolean(startSlideshowBtn?.classList.contains("is-active"));
  const total = currentDeck?.slides?.length || 0;
  const num = currentSlideIndex + 1;
  const hasPrev = currentSlideIndex > 0;
  const hasNext = currentSlideIndex < total - 1;
  try {
    webEmbedFrame.contentWindow.postMessage(
      {
        type: "PLAYER_STATE_SYNC",
        isFullscreen: isFS,
        isSlideshowActive: isPlaying,
        slideNumber: num,
        totalSlides: total,
        hasPrev,
        hasNext
      },
      "*"
    );
  } catch (_) { }
}

function initSlideshowSync() {
  if (typeof BroadcastChannel === "function") {
    try {
      slideshowChannel = new BroadcastChannel("vibe_deck_slideshow");
      slideshowChannel.onmessage = handleSlideshowSyncMessage;
    } catch (e) {
      console.warn("BroadcastChannel initialization warning:", e);
    }

    try {
      interactiveSyncChannel = new BroadcastChannel("vibe-deck-interactive-sync");
      interactiveSyncChannel.onmessage = (event) => {
        if (event.data && typeof event.data === "object") {
          if (event.data.senderId === windowClientId || event.data.originSenderId === windowClientId) return;
          handleInteractiveSyncMessage(event.data, { fromChannel: true });
        }
      };
    } catch (e) {
      console.warn("Interactive BroadcastChannel initialization warning:", e);
    }
  }

  // Cross-window postMessage listener
  window.addEventListener("message", (event) => {
    if (event.data && typeof event.data === "object" && event.data.type) {
      if (event.data.type === "TOGGLE_SLIDESHOW") {
        handleSlideshowToggle();
      } else if (event.data.type === "TOGGLE_FULLSCREEN") {
        if (!document.fullscreenElement && !document.webkitIsFullScreen) {
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => { });
          } else if (document.documentElement.webkitRequestFullscreen) {
            document.documentElement.webkitRequestFullscreen();
          }
        } else {
          if (document.exitFullscreen) {
            document.exitFullscreen().catch(() => { });
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          }
        }
      } else if (event.data.type === "PREV_SLIDE") {
        goToPreviousSlide();
      } else if (event.data.type === "NEXT_SLIDE") {
        goToNextSlide();
      } else if (event.data.type === "REQUEST_PLAYER_STATE") {
        syncPlayerStateToFrame();
      } else if (
        event.data.type === "INTERACTIVE_STATE_UPDATE" ||
        event.data.type === "VIBE_INTERACTIVE_STATE" ||
        event.data.type === "REQUEST_INTERACTIVE_STATE"
      ) {
        handleInteractiveSyncMessage(event.data, { fromChannel: false });
      } else {
        handleSlideshowSyncMessage(event);
      }
    }
  });

  // LocalStorage multi-window fallback listener
  window.addEventListener("storage", (event) => {
    if (event.key === "vibe_deck_slideshow_sync" && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue);
        if (parsed?.message && typeof parsed.message === "object") {
          handleSlideshowSyncMessage({ data: parsed.message });
        }
      } catch (err) { }
    }
  });

  if (isPresentationWindow) {
    // Force student mode on the audience presentation display
    presenterMode = false;
    dualPresenterViewActive = false;
    document.body.classList.remove("presenter-mode", "dual-presenter-view");
    document.body.classList.add("student-mode");
    document.body.classList.add("slideshow-display");

    // Immediately trigger fullscreen attempt in presentation window
    requestPresentationFullscreen();

    // Notify any laptop controller window that the audience display is ready and request initial state
    broadcastSlideshowMessage({ type: "PRESENTATION_READY" });
    broadcastSlideshowMessage({ type: "REQUEST_STATE" });
  }
}

function broadcastSlideshowMessage(message) {
  if (!message || typeof message !== "object") return;
  if (!message.senderId) message.senderId = windowClientId;
  if (!message.timestamp) message.timestamp = Date.now();
  if (!message.messageId) message.messageId = `${windowClientId}_${++slideshowMessageSeq}_${message.timestamp}`;

  // 1. BroadcastChannel
  if (slideshowChannel) {
    try {
      slideshowChannel.postMessage(message);
    } catch (err) {
      console.warn("Slideshow broadcast error:", err);
    }
  }

  // 2. Direct postMessage to presentationWindowRef if opened
  if (presentationWindowRef && !presentationWindowRef.closed) {
    try {
      presentationWindowRef.postMessage(message, "*");
    } catch (err) { }
  }

  // 3. Direct postMessage to window.opener if in presentation window
  if (isPresentationWindow && window.opener && !window.opener.closed) {
    try {
      window.opener.postMessage(message, "*");
    } catch (err) { }
  }

  // 4. LocalStorage multi-window fallback
  try {
    localStorage.setItem("vibe_deck_slideshow_sync", JSON.stringify({
      message,
      t: Date.now()
    }));
  } catch (err) { }
}

function broadcastSlideshowSync(type = "SYNC_STATE", extra = {}) {
  // Only controller (MacBook) broadcasts state changes to the presentation window
  if (isPresentationWindow) return;
  if (!currentDeck) return;

  const isVideo = isCurrentSlideVideo();
  const currentSlide = currentDeck.slides?.[currentSlideIndex];
  const embedUrl = currentSlide?.webEmbed?.url;
  const interactiveState = embedUrl ? getCachedInteractiveState(embedUrl) : null;

  broadcastSlideshowMessage({
    type,
    deckId: currentDeck.id,
    slideIndex: currentSlideIndex,
    mediaBuildStep: currentMediaBuildStep,
    answerStates: { ...answerStates },
    answerRevealOrder: { ...answerRevealOrder },
    videoPlaying: isVideo && slideVideo ? !slideVideo.paused : false,
    videoCurrentTime: isVideo && slideVideo ? slideVideo.currentTime : 0,
    interactiveUrl: embedUrl,
    interactiveState: interactiveState,
    blankMode: audienceBlankMode,
    slideDrawKey: typeof getCurrentSlideDrawKey === "function" ? getCurrentSlideDrawKey() : "",
    slideDrawings: typeof getSlideDrawingsSnapshotForCurrentSlide === "function" ? getSlideDrawingsSnapshotForCurrentSlide() : [],
    ...extra
  });
}

function handleSlideshowSyncMessage(event) {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.senderId === windowClientId) return; // Prevent echo to self
  if (markSlideshowMessageSeen(data.messageId)) return; // Dedupe across BroadcastChannel + postMessage + localStorage

  if (isPresentationWindow) {
    // Secondary display presentation view
    switch (data.type) {
      case "REQUEST_STATE":
        break;

      case "INTERACTIVE_SYNC": {
        if (data.interactiveUrl && data.state) {
          setCachedInteractiveState(data.interactiveUrl, data.state);
        }
        forwardInteractiveStateToFrame(data);
        if (interactiveSyncChannel && data.state) {
          try {
            interactiveSyncChannel.postMessage({
              type: "INTERACTIVE_STATE_UPDATE",
              senderId: windowClientId,
              originSenderId: data.originSenderId || data.senderId,
              fromPresentation: true,
              interactiveId: data.interactiveId,
              interactiveUrl: canonicalInteractiveUrl(data.interactiveUrl),
              action: data.action,
              state: data.state,
              senderInstanceId: data.senderInstanceId,
              syncEventId: data.syncEventId,
              timestamp: data.timestamp || Date.now()
            });
          } catch (_) { }
        }
        break;
      }

      case "REQUEST_INTERACTIVE_STATE": {
        const url = data.interactiveUrl || currentDeck?.slides?.[currentSlideIndex]?.webEmbed?.url;
        const cached = getCachedInteractiveState(url);
        if (cached) {
          broadcastSlideshowMessage({
            type: "INTERACTIVE_SYNC",
            deckId: currentDeck?.id,
            slideIndex: currentSlideIndex,
            interactiveUrl: canonicalInteractiveUrl(url),
            interactiveId: data.interactiveId,
            state: cached,
            action: "state_reply",
            timestamp: Date.now()
          });
        } else if (webEmbedFrame?.contentWindow) {
          try {
            webEmbedFrame.contentWindow.postMessage({
              type: "REQUEST_INTERACTIVE_STATE",
              interactiveId: data.interactiveId,
              interactiveUrl: canonicalInteractiveUrl(url)
            }, "*");
          } catch (_) { }
        }
        break;
      }

      case "VIDEO_CONTROL": {
        handleVideoControlSyncMessage(data);
        break;
      }

      case "SLIDE_DRAW_SYNC": {
        if (Number.isFinite(data.slideIndex) && data.slideIndex !== currentSlideIndex) {
          if (currentDeck?.slides?.[data.slideIndex] && !currentDeck.slides[data.slideIndex].hidden) {
            renderSlide(data.slideIndex);
          }
        }
        if (typeof applyRemoteSlideDrawSync === "function") {
          applyRemoteSlideDrawSync(data.drawKey, data.strokes);
        }
        break;
      }

      case "SYNC_STATE":
      case "SLIDE_CHANGE":
      case "GOTO_SLIDE": {
        const applySync = () => {
          let targetIndex = Number.isFinite(data.slideIndex) ? data.slideIndex : currentSlideIndex;
          // Guard: Audience display should never show hidden slides
          if (currentDeck?.slides?.[targetIndex]?.hidden) {
            let visibleIndex = -1;
            for (let i = targetIndex - 1; i >= 0; i--) {
              if (!currentDeck.slides[i]?.hidden) {
                visibleIndex = i;
                break;
              }
            }
            if (visibleIndex === -1) {
              visibleIndex = currentDeck.slides.findIndex((s) => !s.hidden);
            }
            if (visibleIndex !== -1) targetIndex = visibleIndex;
          }

          if (data.answerStates) answerStates = { ...data.answerStates };
          if (data.answerRevealOrder) answerRevealOrder = { ...data.answerRevealOrder };

          if (targetIndex !== currentSlideIndex) {
            renderSlide(targetIndex);
          }
          if (Number.isFinite(data.mediaBuildStep)) {
            currentMediaBuildStep = data.mediaBuildStep;
          }
          renderSlideStage();

          if (data.interactiveUrl && data.interactiveState) {
            setCachedInteractiveState(data.interactiveUrl, data.interactiveState);
            forwardInteractiveStateToFrame({
              interactiveUrl: canonicalInteractiveUrl(data.interactiveUrl),
              state: data.interactiveState
            });
          }

          if (typeof data.blankMode === "string") {
            applyAudienceBlankOverlay(data.blankMode);
          }

          if (data.slideDrawKey && Array.isArray(data.slideDrawings) && typeof applyRemoteSlideDrawSync === "function") {
            applyRemoteSlideDrawSync(data.slideDrawKey, data.slideDrawings);
          } else if (typeof renderSlideDrawCanvas === "function") {
            renderSlideDrawCanvas();
          }

          if (typeof data.videoPlaying === "boolean" && slideVideo && !slideVideo.classList.contains("hidden")) {
            if (Number.isFinite(data.videoCurrentTime)) {
              try {
                slideVideo.currentTime = data.videoCurrentTime;
              } catch (_) { }
            }
            if (data.videoPlaying) {
              slideVideo.classList.remove("playback-blocked");
              videoPlayFallback?.classList.add("hidden");
              slideVideo.play().catch(() => {
                slideVideo.muted = true;
                slideVideo.volume = 0;
                slideVideo.play().catch(() => { });
              });
            } else {
              slideVideo.pause();
            }
          }
        };

        if (data.deckId && (!currentDeck || currentDeck.id !== data.deckId)) {
          loadDeck(data.deckId, Number.isFinite(data.slideIndex) ? data.slideIndex : 0).then(() => {
            applySync();
            if (!document.fullscreenElement && !document.webkitIsFullScreen) {
              requestPresentationFullscreen();
            }
          });
        } else {
          applySync();
          if (!document.fullscreenElement && !document.webkitIsFullScreen) {
            requestPresentationFullscreen();
          }
        }
        break;
      }

      case "BUILD_UPDATE":
      case "BUILD_STEP": {
        if (Number.isFinite(data.slideIndex) && data.slideIndex !== currentSlideIndex) {
          if (!currentDeck?.slides?.[data.slideIndex]?.hidden) {
            renderSlide(data.slideIndex);
          }
        }
        if (data.answerStates) answerStates = { ...data.answerStates };
        if (data.answerRevealOrder) answerRevealOrder = { ...data.answerRevealOrder };
        if (Number.isFinite(data.mediaBuildStep)) {
          currentMediaBuildStep = data.mediaBuildStep;
        }
        renderSlideStage();
        break;
      }

      case "SCREEN_BLANK": {
        applyAudienceBlankOverlay(data.mode || "none");
        break;
      }

      case "PING_PRESENTATION": {
        broadcastSlideshowMessage({ type: "PRESENTATION_READY" });
        break;
      }

      case "ANSWERS_UPDATE": {
        if (Number.isFinite(data.slideIndex) && data.slideIndex !== currentSlideIndex) {
          if (!currentDeck?.slides?.[data.slideIndex]?.hidden) {
            renderSlide(data.slideIndex);
          }
        }
        if (data.answerStates) answerStates = { ...data.answerStates };
        if (data.answerRevealOrder) answerRevealOrder = { ...data.answerRevealOrder };
        renderSlideStage();
        break;
      }

      case "DECK_CHANGE": {
        if (data.deckId && (!currentDeck || currentDeck.id !== data.deckId)) {
          loadDeck(data.deckId, Number.isFinite(data.slideIndex) ? data.slideIndex : 0).then(() => {
            if (data.answerStates) answerStates = { ...data.answerStates };
            if (data.answerRevealOrder) answerRevealOrder = { ...data.answerRevealOrder };
            if (Number.isFinite(data.mediaBuildStep)) currentMediaBuildStep = data.mediaBuildStep;
            renderSlideStage();
          });
        }
        break;
      }

      case "AUTOPLAY": {
        if (data.action === "start") {
          startAutoPlay(data.intervalMs);
        } else if (data.action === "stop") {
          stopAutoPlay();
        }
        break;
      }

      case "CLOSE_PRESENTATION": {
        try {
          window.close();
        } catch (_) { }
        break;
      }

      case "REQUEST_FULLSCREEN": {
        requestPresentationFullscreen();
        break;
      }
    }
  } else {
    // MacBook presenter view
    switch (data.type) {
      case "PRESENTATION_READY":
        setAudienceWindowConnected(true);
        broadcastSlideshowSync("SYNC_STATE");
        break;

      case "REQUEST_STATE":
        setAudienceWindowConnected(true);
        broadcastSlideshowSync("SYNC_STATE");
        break;

      case "INTERACTIVE_SYNC": {
        if (data.interactiveUrl && data.state) {
          setCachedInteractiveState(data.interactiveUrl, data.state);
        }
        if (data.state || data.domAction) {
          forwardInteractiveStateToFrame(data);
        }
        break;
      }

      case "REQUEST_INTERACTIVE_STATE": {
        const url = data.interactiveUrl || currentDeck?.slides?.[currentSlideIndex]?.webEmbed?.url;
        const cached = getCachedInteractiveState(url);
        if (cached) {
          broadcastSlideshowMessage({
            type: "INTERACTIVE_SYNC",
            deckId: currentDeck?.id,
            slideIndex: currentSlideIndex,
            interactiveUrl: canonicalInteractiveUrl(url),
            interactiveId: data.interactiveId,
            state: cached,
            action: "state_reply",
            timestamp: Date.now()
          });
        } else if (webEmbedFrame?.contentWindow) {
          try {
            webEmbedFrame.contentWindow.postMessage({
              type: "REQUEST_INTERACTIVE_STATE",
              interactiveId: data.interactiveId,
              interactiveUrl: canonicalInteractiveUrl(url)
            }, "*");
          } catch (_) { }
        }
        break;
      }

      case "VIDEO_STATE": {
        if (data && typeof data.isPlaying === "boolean") {
          updateVideoPlaybackStateUI(data.isPlaying);
          if (videoTimeBadge && Number.isFinite(data.currentTime)) {
            const current = formatVideoTime(data.currentTime);
            const total = formatVideoTime(data.duration || slideVideo?.duration || 0);
            videoTimeBadge.textContent = `${current} / ${total}`;
          }
        }
        break;
      }

      case "NAVIGATE":
        if (data.direction === 1) goToNextSlide();
        else if (data.direction === -1) goToPreviousSlide();
        break;

      case "GOTO_SLIDE":
        if (Number.isFinite(data.slideIndex)) renderSlide(data.slideIndex);
        break;

      case "PRESENTATION_CLOSED":
        setSlideshowButtonActive(false);
        presentationWindowRef = null;
        setAudienceWindowConnected(false);
        setAudienceBlankMode("none", { broadcast: false });
        stopSlideshowTracking({ finishSession: true });
        break;
    }
  }
}

function setSlideshowButtonActive(active) {
  if (!startSlideshowBtn) return;
  startSlideshowBtn.classList.toggle("is-active", active);
  startSlideshowBtn.setAttribute(
    "title",
    active
      ? "Stop slideshow (Closes external screen and ends analytics session)"
      : "Start slideshow (F5 / Presents in full screen on external display if connected)"
  );
  startSlideshowBtn.setAttribute("aria-label", active ? "Stop slideshow" : "Start slideshow");
  startSlideshowBtn.setAttribute("aria-pressed", String(active));

  const iconWrap = startSlideshowBtn.querySelector(".slideshow-icon-wrap");
  if (iconWrap && !iconWrap.querySelector(".slideshow-stop-svg")) {
    const stopSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    stopSvg.setAttribute("class", "slideshow-stop-svg");
    stopSvg.setAttribute("viewBox", "0 0 24 24");
    stopSvg.setAttribute("fill", "currentColor");
    stopSvg.innerHTML = '<rect x="6" y="6" width="12" height="12" rx="2" />';
    iconWrap.appendChild(stopSvg);
  }
  syncPlayerStateToFrame();
}

/* ==========================================================================
   Lesson Slideshow Analytics & Pedagogical Phase Tracking Engine
   ========================================================================== */

const LESSON_SCHEDULE = [
  { id: "tue-p2", day: "Tuesday", dayOfWeek: 2, period: 2, periodLabel: "Period 2", startTime: "10:45", endTime: "12:00", startMinutes: 645, endMinutes: 720, group: "Broadsands", room: "Lab 7 (2.095)", topic: "NITROGEN CYCLE", matchingDeckId: "Classic_Lesson_04_Nitrogen_Cycle" },
  { id: "tue-p3", day: "Tuesday", dayOfWeek: 2, period: 3, periodLabel: "Period 3", startTime: "12:45", endTime: "14:00", startMinutes: 765, endMinutes: 840, group: "A Level", room: "Lab 1 (3.096)", topic: "Lesson 1: Welcome to Human Biology: What do you already know?", matchingDeckId: "Lesson_01_Human_Biology_Scientist_Onboarding" },
  { id: "tue-p4", day: "Tuesday", dayOfWeek: 2, period: 4, periodLabel: "Period 4", startTime: "14:15", endTime: "15:30", startMinutes: 855, endMinutes: 930, group: "A Level", room: "Lab 1 (3.096)", topic: "Lesson 2: Working like a Human Biologist", matchingDeckId: "Lesson_01_Human_Biology_Scientist_Onboarding" },
  { id: "wed-p2", day: "Wednesday", dayOfWeek: 3, period: 2, periodLabel: "Period 2", startTime: "10:45", endTime: "12:00", startMinutes: 645, endMinutes: 720, group: "Goodrington", room: "Lab 7 (2.095)", topic: "NITROGEN CYCLE", matchingDeckId: "Classic_Lesson_04_Nitrogen_Cycle" },
  { id: "thu-p1", day: "Thursday", dayOfWeek: 4, period: 1, periodLabel: "Period 1", startTime: "09:15", endTime: "10:30", startMinutes: 555, endMinutes: 630, group: "Goodrington", room: "Lab 7 (2.095)", topic: "CARBON AND WATER CYCLE", matchingDeckId: "Classic_Lesson_05_Carbon_and_Water_Cycle" },
  { id: "fri-p1", day: "Friday", dayOfWeek: 5, period: 1, periodLabel: "Period 1", startTime: "09:15", endTime: "10:30", startMinutes: 555, endMinutes: 630, group: "Science Rip", room: "Lab 7 (2.095)", topic: "DNA", matchingDeckId: "Lesson_04_DNA" },
  { id: "fri-p4", day: "Friday", dayOfWeek: 5, period: 4, periodLabel: "Period 4", startTime: "14:15", endTime: "15:30", startMinutes: 855, endMinutes: 930, group: "Goodrington", room: "Lab 7 (2.095)", topic: "HUMAN IMPACTS ON BIODIVERSITY", matchingDeckId: "Classic_Lesson_06_Human_Impacts_on_Biodiversity" }
];

function getCurrentLessonSlot(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const day = d.getDay();
  const currentMinutes = d.getHours() * 60 + d.getMinutes();
  return LESSON_SCHEDULE.find((slot) => {
    return slot.dayOfWeek === day && currentMinutes >= slot.startMinutes && currentMinutes < slot.endMinutes;
  }) || null;
}

const DEFAULT_STAGE_BENCHMARKS = [
  {
    phaseKey: "starter",
    name: "Warm-Up / Retrieval Practice (Starter)",
    shortName: "Starter",
    targetPercentage: 10,
    actualPercentage: 0,
    color: "#3c73a8"
  },
  {
    phaseKey: "direct_instruction",
    name: "Teacher Direct Instruction",
    shortName: "Direct instruction",
    targetPercentage: 10,
    actualPercentage: 0,
    color: "#f28522"
  },
  {
    phaseKey: "modelling",
    name: "Modelling ('I Do')",
    shortName: "Modelling (I do)",
    targetPercentage: 10,
    actualPercentage: 0,
    color: "#fb923c"
  },
  {
    phaseKey: "guided_practice",
    name: "Guided Practice ('We Do')",
    shortName: "Guided practice (We do)",
    targetPercentage: 25,
    actualPercentage: 0,
    color: "#e05353"
  },
  {
    phaseKey: "independent_practice",
    name: "Independent Practice ('You Do')",
    shortName: "Independent practice (You do)",
    targetPercentage: 35,
    actualPercentage: 0,
    color: "#65aba0"
  },
  {
    phaseKey: "plenary",
    name: "Review & Plenary / Exit Ticket",
    shortName: "Plenary / review",
    targetPercentage: 10,
    actualPercentage: 0,
    color: "#529c42"
  }
];

const STAGE_SHORT_NAMES = Object.fromEntries(
  DEFAULT_STAGE_BENCHMARKS.map((item) => [item.phaseKey, item.shortName])
);

const analyticsTracker = {
  sessionId: null,
  active: false,
  deckId: null,
  currentSlideIndex: 0,
  currentSlideNum: 1,
  slideEnterTime: null,
  dwells: {}, // { [slideNumber]: totalMs }
  heartbeatInterval: null,
  cachedAnalysis: null,
  cachedAllDecksAverage: null,
  cachedLessonAnalysis: null,
  cachedTimetable: null,
  hoveredPhaseKey: null,
  selectedPhaseKey: null,
  deckScope: "current", // "current" | "timetable" | "all"
  timetableComponentOpen: true,
  selectedLessonId: null,
  selectionClearedExplicitly: false,
  selectedWeekId: "year11-week-4",
  logSortCol: "slideNumber",
  logSortAsc: true,
  lastRenderedSlides: [],
  lastRenderedCurrentSlide: 1,
  lastFocusedElement: null,
  noticeTimeout: null
};

function formatAnalyticsDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes > 0) {
    return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  }
  return `${seconds}s`;
}

function formatPercentagePointsDelta(delta) {
  const numeric = Number(delta) || 0;
  if (Math.abs(numeric) < 0.05) {
    return "0.0 pp";
  }
  const sign = numeric > 0 ? "+" : "";
  return `${sign}${numeric.toFixed(1)} pp`;
}

function getStageShortName(phase) {
  const key = phase?.phaseKey || phase?.key || "";
  return phase?.shortLabel || phase?.shortName || STAGE_SHORT_NAMES[key] || phase?.name || phase?.label || "Stage";
}

function updateAnalyticsButtonStatus(active) {
  if (!analyticsModalBtn) return;
  analyticsModalBtn.classList.toggle("tracking-active", active);
  analyticsModalBtn.setAttribute(
    "title",
    active
      ? "Slideshow Analytics (Recording Live - Click to view)"
      : "Slideshow Analytics (Click to view)"
  );
  if (analyticsStatusBadge) {
    const currentSlot = getCurrentLessonSlot();
    if (active && currentSlot) {
      analyticsStatusBadge.textContent = `Recording · ${currentSlot.group}`;
      analyticsStatusBadge.className = "analytics-status-pill recording";
    } else if (active) {
      analyticsStatusBadge.textContent = "Recording Live";
      analyticsStatusBadge.className = "analytics-status-pill recording";
    } else if (!currentSlot) {
      analyticsStatusBadge.textContent = "Outside Lesson Times";
      analyticsStatusBadge.className = "analytics-status-pill idle";
    } else {
      analyticsStatusBadge.textContent = "Idle";
      analyticsStatusBadge.className = "analytics-status-pill idle";
    }
  }
}

function setAnalyticsNotice(msg, type = "info") {
  if (!analyticsModalNotice) return;
  analyticsModalNotice.textContent = msg;
  analyticsModalNotice.className = `analytics-modal-notice ${type}`;
  analyticsModalNotice.classList.remove("hidden");
  clearTimeout(analyticsTracker.noticeTimeout);
  analyticsTracker.noticeTimeout = setTimeout(() => {
    analyticsModalNotice.classList.add("hidden");
  }, 6000);
}

function getAnalyticsRequestHeaders() {
  const headers = { "Content-Type": "application/json" };
  const isLocalHost = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const isAllowedAgent = urlParams?.get("allowAgent") === "1" || urlParams?.get("antigravity") === "1" || Boolean(window?.__ANTIGRAVITY_AGENT__);

  if (isLocalHost || isAllowedAgent) {
    headers["X-Antigravity-Agent"] = "1";
  }
  return headers;
}

async function startSlideshowTracking() {
  if (!currentDeck?.id) return;

  const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const isWebDriver = typeof navigator !== "undefined" && Boolean(navigator.webdriver);
  const isLocalHost = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const isAllowedAgent = urlParams?.get("allowAgent") === "1" || urlParams?.get("antigravity") === "1" || Boolean(window?.__ANTIGRAVITY_AGENT__);

  // If a headless browser / webdriver visits on a remote host (e.g. Vercel) without allowed agent flag, skip tracking
  if (isWebDriver && !isLocalHost && !isAllowedAgent) {
    console.info("[Analytics] Automated crawler/browser detected on remote host; recording ignored.");
    analyticsTracker.active = false;
    updateAnalyticsButtonStatus(false);
    return;
  }

  // Strict Lesson Schedule Check: Automatically prevent recording outside scheduled teaching periods
  // (unless preview/testing bypass is requested via query param ?bypassSchedule=1 or ?testSchedule=1)
  const isBypassRequested = urlParams?.get("bypassSchedule") === "1" || urlParams?.get("testSchedule") === "1";

  const currentSlot = getCurrentLessonSlot();
  if (!currentSlot && !isBypassRequested) {
    analyticsTracker.active = false;
    updateAnalyticsButtonStatus(false);
    if (analyticsStatusBadge) {
      analyticsStatusBadge.textContent = "Outside Lesson Times";
      analyticsStatusBadge.className = "analytics-status-pill idle";
    }
    setAnalyticsNotice("ℹ️ Analytics recording standby: You are currently outside your scheduled teaching timetable hours. (Add ?bypassSchedule=1 to URL to test live recording)", "info");
    return;
  }

  const effectiveSlot = currentSlot || {
    id: "preview-test-slot",
    group: "Preview",
    periodLabel: "Test Period",
    topic: currentDeck.title || currentDeck.id
  };

  analyticsTracker.deckId = currentDeck.id;
  analyticsTracker.currentSlideIndex = currentSlideIndex;
  analyticsTracker.currentSlideNum = currentSlideIndex + 1;
  analyticsTracker.slideEnterTime = Date.now();
  if (!analyticsTracker.dwells) analyticsTracker.dwells = {};

  try {
    const res = await fetch("/api/analytics/session/start", {
      method: "POST",
      headers: getAnalyticsRequestHeaders(),
      body: JSON.stringify({
        deckId: currentDeck.id,
        totalSlides: currentDeck.slides ? currentDeck.slides.length : 0,
        lessonId: effectiveSlot.id,
        lessonGroup: effectiveSlot.group,
        lessonPeriod: effectiveSlot.periodLabel,
        lessonTopic: effectiveSlot.topic,
        weekId: analyticsTracker.selectedWeekId || "year11-week-4",
        bypassSchedule: isBypassRequested
      })
    });
    if (res.ok) {
      const data = await res.json();
      analyticsTracker.sessionId = data.session?.id || `sess_${Date.now()}`;
    } else {
      const errData = await res.json().catch(() => ({}));
      if (errData.outsideSchedule) {
        analyticsTracker.active = false;
        updateAnalyticsButtonStatus(false);
        setAnalyticsNotice(errData.error || "Outside scheduled lesson times.", "info");
        return;
      }
      analyticsTracker.sessionId = `sess_${Date.now()}`;
    }
  } catch (err) {
    analyticsTracker.sessionId = `sess_${Date.now()}`;
  }

  // Cloud Firestore session replication
  const bridge = typeof window !== "undefined" ? window.FirebaseBridge : null;
  if (bridge && bridge.isUserAuthorized && bridge.isUserAuthorized()) {
    bridge.saveFirestoreSession({
      id: analyticsTracker.sessionId,
      deckId: currentDeck.id,
      deckTitle: currentDeck.title || currentDeck.id,
      lessonId: currentSlot.id,
      lessonGroup: currentSlot.group,
      lessonPeriod: currentSlot.periodLabel,
      lessonTopic: currentSlot.topic,
      weekId: analyticsTracker.selectedWeekId || "year11-week-4"
    }).catch((err) => console.warn("[Analytics] Firestore session save notice:", err));
  }

  analyticsTracker.active = true;
  updateAnalyticsButtonStatus(true);
  if (analyticsStatusBadge) {
    analyticsStatusBadge.textContent = `Recording · ${currentSlot.group}`;
    analyticsStatusBadge.className = "analytics-status-pill recording";
  }

  if (analyticsTracker.heartbeatInterval) clearInterval(analyticsTracker.heartbeatInterval);
  analyticsTracker.heartbeatInterval = setInterval(sendAnalyticsHeartbeat, 2000);

  // Background fetch phase mapping
  fetchDeckAnalyticsData(currentDeck.id).catch(() => { });
}

async function stopSlideshowTracking({ finishSession = true } = {}) {
  if (!analyticsTracker.active) return;

  if (analyticsTracker.heartbeatInterval) {
    clearInterval(analyticsTracker.heartbeatInterval);
    analyticsTracker.heartbeatInterval = null;
  }

  const now = Date.now();
  if (analyticsTracker.slideEnterTime) {
    const elapsed = now - analyticsTracker.slideEnterTime;
    const sNum = analyticsTracker.currentSlideNum || (currentSlideIndex + 1);
    analyticsTracker.dwells[sNum] = (analyticsTracker.dwells[sNum] || 0) + elapsed;
    analyticsTracker.slideEnterTime = null;
    await sendSlideDwell(sNum, analyticsTracker.dwells[sNum]);
  }

  if (finishSession && analyticsTracker.sessionId && analyticsTracker.deckId) {
    try {
      await fetch("/api/analytics/session/finish", {
        method: "POST",
        headers: getAnalyticsRequestHeaders(),
        body: JSON.stringify({
          sessionId: analyticsTracker.sessionId,
          deckId: analyticsTracker.deckId
        })
      });
    } catch (_) { }

    // Cloud Firestore session finish
    const bridge = typeof window !== "undefined" ? window.FirebaseBridge : null;
    if (bridge && bridge.isUserAuthorized && bridge.isUserAuthorized()) {
      const totalSec = Object.values(analyticsTracker.dwells || {}).reduce((a, b) => a + b, 0) / 1000;
      bridge.finishFirestoreSession(analyticsTracker.sessionId, totalSec).catch(() => { });
    }
  }

  analyticsTracker.active = false;
  updateAnalyticsButtonStatus(false);

  // Invalidate cached analysis so next modal open pulls fresh DB records
  if (analyticsTracker.deckId) {
    fetchDeckAnalyticsData(analyticsTracker.deckId).catch(() => { });
  }
}

function recordSlideTransition(newIndex) {
  if (!analyticsTracker.active || !analyticsTracker.slideEnterTime) return;
  const now = Date.now();
  const elapsed = now - analyticsTracker.slideEnterTime;
  const prevSlideNum = analyticsTracker.currentSlideNum || (currentSlideIndex + 1);
  analyticsTracker.dwells[prevSlideNum] = (analyticsTracker.dwells[prevSlideNum] || 0) + elapsed;
  analyticsTracker.slideEnterTime = now;
  analyticsTracker.currentSlideIndex = newIndex;
  analyticsTracker.currentSlideNum = newIndex + 1;

  sendSlideDwell(prevSlideNum, analyticsTracker.dwells[prevSlideNum]);
}

async function sendSlideDwell(slideNumber, dwellMs) {
  if (!analyticsTracker.sessionId || !analyticsTracker.deckId) return;
  let phaseKey = null;
  if (analyticsTracker.cachedAnalysis?.slides) {
    const s = analyticsTracker.cachedAnalysis.slides.find((item) => item.slideNumber === slideNumber);
    if (s) phaseKey = s.phaseKey;
  }
  try {
    await fetch("/api/analytics/session/heartbeat", {
      method: "POST",
      headers: getAnalyticsRequestHeaders(),
      body: JSON.stringify({
        sessionId: analyticsTracker.sessionId,
        deckId: analyticsTracker.deckId,
        slideIndex: slideNumber - 1,
        slideNumber,
        dwellMs: Math.round(dwellMs),
        phaseKey
      })
    });
  } catch (_) { }

  // Cloud Firestore dwell sync
  const bridge = typeof window !== "undefined" ? window.FirebaseBridge : null;
  if (bridge && bridge.isUserAuthorized && bridge.isUserAuthorized()) {
    const totalSec = Object.values(analyticsTracker.dwells || {}).reduce((a, b) => a + b, 0) / 1000;
    bridge.recordFirestoreSlideDwell({
      sessionId: analyticsTracker.sessionId,
      deckId: analyticsTracker.deckId,
      slideNumber,
      slideTitle: `Slide ${slideNumber}`,
      lessonPhase: phaseKey || "direct_instruction",
      durationSeconds: Math.round(dwellMs) / 1000,
      totalSessionSeconds: totalSec
    }).catch(() => { });
  }
}

async function sendAnalyticsHeartbeat() {
  if (!analyticsTracker.active || !analyticsTracker.slideEnterTime) return;

  const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const isBypassRequested = urlParams?.get("bypassSchedule") === "1" || urlParams?.get("testSchedule") === "1";

  // Auto-stop if lesson time has concluded
  const currentSlot = getCurrentLessonSlot();
  if (!currentSlot && !isBypassRequested) {
    await stopSlideshowTracking({ finishSession: true });
    setAnalyticsNotice("⏱️ Lesson period ended. Slideshow analytics automatically stopped recording.", "info");
    if (analyticsStatusBadge) {
      analyticsStatusBadge.textContent = "Lesson Ended";
      analyticsStatusBadge.className = "analytics-status-pill idle";
    }
    return;
  }

  const now = Date.now();
  const currentElapsed = now - analyticsTracker.slideEnterTime;
  const sNum = analyticsTracker.currentSlideNum || (currentSlideIndex + 1);
  const totalDwell = (analyticsTracker.dwells[sNum] || 0) + currentElapsed;

  await sendSlideDwell(sNum, totalDwell);

  if (analyticsModal && !analyticsModal.classList.contains("hidden")) {
    refreshAnalyticsModalViews(false);
  }
}

async function fetchDeckAnalyticsData(deckId) {
  if (!deckId) return null;

  // 1. Try Cloud Firestore when user is authenticated
  const bridge = typeof window !== "undefined" ? window.FirebaseBridge : null;
  if (bridge && bridge.isUserAuthorized && bridge.isUserAuthorized()) {
    try {
      const fsData = await bridge.getFirestoreDeckAnalytics(deckId);
      if (fsData && fsData.hasData) {
        analyticsTracker.cachedAnalysis = fsData;
        return fsData;
      }
    } catch (fsErr) {
      console.warn("[Analytics] Firestore deck query notice:", fsErr.message);
    }
  }

  // 2. Fetch from server endpoint (backed by resilient SQLite)
  try {
    const res = await fetch(`/api/analytics/deck/${encodeURIComponent(deckId)}`);
    if (!res.ok) throw new Error("Failed to load analytics");
    const data = await res.json();
    analyticsTracker.cachedAnalysis = data;
    return data;
  } catch (err) {
    console.warn("Could not fetch deck analytics:", err);
    return null;
  }
}

async function fetchAllDecksAverageData() {
  // 1. Try Cloud Firestore when user is authenticated
  const bridge = typeof window !== "undefined" ? window.FirebaseBridge : null;
  if (bridge && bridge.isUserAuthorized && bridge.isUserAuthorized()) {
    try {
      const fsAvg = await bridge.getFirestoreAllDecksAverage();
      if (fsAvg && fsAvg.hasData) {
        analyticsTracker.cachedAllDecksAverage = fsAvg;
        return fsAvg;
      }
    } catch (fsErr) {
      console.warn("[Analytics] Firestore average query notice:", fsErr.message);
    }
  }

  // 2. Fetch from server endpoint
  try {
    const res = await fetch("/api/analytics/all-decks-average");
    if (!res.ok) throw new Error("Failed to load all decks average");
    const json = await res.json();
    analyticsTracker.cachedAllDecksAverage = json?.data || json;
    return analyticsTracker.cachedAllDecksAverage;
  } catch (err) {
    console.warn("Could not fetch all decks average:", err);
    return null;
  }
}

async function fetchLessonAnalyticsData(lessonId, weekId = null) {
  if (!lessonId) return null;
  try {
    const url = `/api/analytics/lesson/${encodeURIComponent(lessonId)}${weekId ? `?weekId=${encodeURIComponent(weekId)}` : ""}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to load lesson analytics");
    const json = await res.json();
    analyticsTracker.cachedLessonAnalysis = json?.data || json;
    return analyticsTracker.cachedLessonAnalysis;
  } catch (err) {
    console.warn("Could not fetch lesson analytics:", err);
    return null;
  }
}

async function renderTimetableCalendar(weekId = "year11-week-4") {
  if (!planningTable) return;

  try {
    const res = await fetch(`/api/analytics/timetable?weekId=${encodeURIComponent(weekId)}`);
    if (!res.ok) throw new Error("Failed to load timetable");
    const data = await res.json();
    analyticsTracker.cachedTimetable = data;

    analyticsTracker.selectedWeekId = weekId;

    // Populate week select dropdown if needed
    if (timetableWeekSelect && data.allWeeks) {
      timetableWeekSelect.innerHTML = data.allWeeks.map((w) => `
        <option value="${w.id}" ${w.id === weekId ? "selected" : ""}>
          ${w.displayLabel || `${w.label} (${w.dateRange})`}
        </option>
      `).join("");
      timetableWeekSelect.value = weekId;
    }

    const currentSlot = getCurrentLessonSlot();

    let html = `
      <div class="planner-header-row">
        <div>Time</div>
        <div>Period</div>
        <div>Type</div>
        ${data.days.map((d) => `
          <div class="planner-day-heading">
            <strong>${d.name}</strong>
            <span>${d.dateFormatted}</span>
          </div>
        `).join("")}
      </div>
    `;

    data.periods.forEach((period) => {
      html += `
        <div class="planner-period-row">
          <div class="planner-time-cell" aria-label="${period.timeSpan}">
            <span class="planner-time-start">${period.startTime}</span>
            <span class="planner-time-separator" aria-hidden="true">–</span>
            <span class="planner-time-end">${period.endTime}</span>
          </div>
          <div class="planner-number-cell">${period.period}</div>
          <div class="planner-type-cell">
            <strong>Class / Room</strong>
            <span>Title / Topic</span>
          </div>
      `;

      period.daySlots.forEach((slot) => {
        if (slot.isFree) {
          html += `
            <div class="planner-free-cell">
              <span>${slot.label || "FREE"}</span>
            </div>
          `;
        } else {
          const isSelected = analyticsTracker.selectedLessonId === slot.id;
          const isLive = currentSlot && currentSlot.id === slot.id;
          const groupClass = `planner-${(slot.group || "").toLowerCase().replace(/\s+/g, "-")}`;

          html += `
            <div class="planner-session-cell ${groupClass} ${isSelected ? "is-selected" : ""} ${isLive ? "is-live-now" : ""}"
                 data-slot-id="${slot.id}"
                 data-group="${slot.group}"
                 data-topic="${slot.topic}"
                 data-room="${slot.room}"
                 data-deck-id="${slot.matchingDeckId || ""}"
                 role="button"
                 tabindex="0"
                 title="Click to view analytics for ${slot.group} - ${slot.topic}">
              <div class="planner-class-row">
                <div class="planner-class-info">
                  <div class="planner-class-name">
                    <strong>${slot.group}</strong>
                    ${isLive ? '<span class="live-pulse-badge" title="Live Lesson Now">● LIVE</span>' : ''}
                  </div>
                  <div class="planner-badges-row">
                    <span class="planner-room-tag">${slot.room}</span>
                  </div>
                </div>
              </div>
              <div class="planner-topic-field">
                <div class="planner-topic-display">${slot.topic}</div>
              </div>
            </div>
          `;
        }
      });

      html += `</div>`;
    });

    planningTable.innerHTML = html;

    // Attach click listeners to session cells
    planningTable.querySelectorAll(".planner-session-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        const slotId = cell.dataset.slotId;
        selectTimetableLesson(slotId);
      });
      cell.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const slotId = cell.dataset.slotId;
          selectTimetableLesson(slotId);
        }
      });
    });

    // If a lesson is currently selected, update filter bar with this week's lesson details
    if (analyticsTracker.selectedLessonId) {
      let activeSlot = null;
      if (data.periods) {
        for (const p of data.periods) {
          const found = p.daySlots.find((s) => s.id === analyticsTracker.selectedLessonId && !s.isFree);
          if (found) {
            activeSlot = found;
            break;
          }
        }
      }
      if (activeSlot && activeLessonFilterBar) {
        activeLessonFilterBar.classList.remove("hidden");
        activeLessonFilterBar.style.display = "flex";
        if (activeFilterGroupBadge) activeFilterGroupBadge.textContent = activeSlot.group;
        if (activeFilterTopicText) activeFilterTopicText.textContent = activeSlot.topic;
        if (activeFilterSlotTag) activeFilterSlotTag.textContent = `${activeSlot.day} ${activeSlot.periodLabel} (${activeSlot.startTime}–${activeSlot.endTime})`;
        if (loadFilteredDeckBtn && activeSlot.matchingDeckId) {
          loadFilteredDeckBtn.classList.remove("hidden");
          loadFilteredDeckBtn.style.display = "inline-flex";
          loadFilteredDeckBtn.onclick = () => {
            loadDeck(activeSlot.matchingDeckId);
            closeAnalyticsModal();
          };
        } else if (loadFilteredDeckBtn) {
          loadFilteredDeckBtn.classList.add("hidden");
          loadFilteredDeckBtn.style.display = "none";
        }
      }
    } else {
      if (activeLessonFilterBar) {
        activeLessonFilterBar.classList.add("hidden");
        activeLessonFilterBar.style.display = "none";
      }
      if (loadFilteredDeckBtn) {
        loadFilteredDeckBtn.classList.add("hidden");
        loadFilteredDeckBtn.style.display = "none";
      }
    }

  } catch (err) {
    console.error("Error rendering timetable:", err);
    planningTable.innerHTML = `<div class="timetable-error">⚠️ Could not load timetable schedule.</div>`;
  }
}

async function selectTimetableLesson(slotId) {
  if (!slotId) return;
  analyticsTracker.selectedLessonId = slotId;
  analyticsTracker.selectionClearedExplicitly = false;
  analyticsTracker.deckScope = "timetable";

  // Update selection indicator on table cells
  planningTable?.querySelectorAll(".planner-session-cell").forEach((cell) => {
    cell.classList.toggle("is-selected", cell.dataset.slotId === slotId);
  });

  let slot = null;
  if (analyticsTracker.cachedTimetable?.periods) {
    for (const period of analyticsTracker.cachedTimetable.periods) {
      const found = period.daySlots.find((s) => s.id === slotId && !s.isFree);
      if (found) {
        slot = found;
        break;
      }
    }
  }
  if (!slot) {
    slot = LESSON_SCHEDULE.find((s) => s.id === slotId);
  }

  if (slot && activeLessonFilterBar) {
    activeLessonFilterBar.classList.remove("hidden");
    activeLessonFilterBar.style.display = "flex";
    if (activeFilterGroupBadge) activeFilterGroupBadge.textContent = slot.group;
    if (activeFilterTopicText) activeFilterTopicText.textContent = slot.topic;
    if (activeFilterSlotTag) activeFilterSlotTag.textContent = `${slot.day} ${slot.periodLabel} (${slot.startTime}–${slot.endTime})`;

    if (loadFilteredDeckBtn && slot.matchingDeckId) {
      loadFilteredDeckBtn.classList.remove("hidden");
      loadFilteredDeckBtn.style.display = "inline-flex";
      loadFilteredDeckBtn.onclick = () => {
        loadDeck(slot.matchingDeckId);
        closeAnalyticsModal();
      };
    } else if (loadFilteredDeckBtn) {
      loadFilteredDeckBtn.classList.add("hidden");
      loadFilteredDeckBtn.style.display = "none";
    }
  }

  await refreshAnalyticsModalViews(true);
}

function clearTimetableLessonSelection() {
  analyticsTracker.selectedLessonId = null;
  analyticsTracker.selectionClearedExplicitly = true;
  analyticsTracker.cachedLessonAnalysis = null;
  planningTable?.querySelectorAll(".planner-session-cell").forEach((cell) => {
    cell.classList.remove("is-selected");
  });
  if (activeFilterGroupBadge) activeFilterGroupBadge.textContent = "";
  if (activeFilterTopicText) activeFilterTopicText.textContent = "";
  if (activeFilterSlotTag) activeFilterSlotTag.textContent = "";
  if (activeLessonFilterBar) {
    activeLessonFilterBar.classList.add("hidden");
    activeLessonFilterBar.style.display = "none";
  }
  if (loadFilteredDeckBtn) {
    loadFilteredDeckBtn.classList.add("hidden");
    loadFilteredDeckBtn.style.display = "none";
  }
  if (analyticsTracker.deckScope === "timetable") {
    analyticsTracker.deckScope = "current";
  }
  refreshAnalyticsModalViews(true);
}

function navigateTimetableWeek(direction) {
  if (!timetableWeekSelect) return;
  const newIndex = timetableWeekSelect.selectedIndex + direction;
  if (newIndex >= 0 && newIndex < timetableWeekSelect.options.length) {
    timetableWeekSelect.selectedIndex = newIndex;
    const weekId = timetableWeekSelect.value;
    analyticsTracker.selectedWeekId = weekId;
    renderTimetableCalendar(weekId);
    if (analyticsTracker.selectedLessonId) {
      refreshAnalyticsModalViews(true);
    }
  }
}

function describeDonutSegment(cx, cy, rOuter, rInner, startAngleDeg, endAngleDeg) {
  if (endAngleDeg - startAngleDeg >= 359.999) {
    endAngleDeg = startAngleDeg + 359.99;
  }
  const toRad = (deg) => ((deg - 90) * Math.PI) / 180;

  const startOuter = {
    x: cx + rOuter * Math.cos(toRad(startAngleDeg)),
    y: cy + rOuter * Math.sin(toRad(startAngleDeg))
  };
  const endOuter = {
    x: cx + rOuter * Math.cos(toRad(endAngleDeg)),
    y: cy + rOuter * Math.sin(toRad(endAngleDeg))
  };
  const startInner = {
    x: cx + rInner * Math.cos(toRad(startAngleDeg)),
    y: cy + rInner * Math.sin(toRad(startAngleDeg))
  };
  const endInner = {
    x: cx + rInner * Math.cos(toRad(endAngleDeg)),
    y: cy + rInner * Math.sin(toRad(endAngleDeg))
  };

  const largeArcFlag = endAngleDeg - startAngleDeg > 180 ? 1 : 0;

  return [
    `M ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArcFlag} 1 ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
    `L ${endInner.x.toFixed(2)} ${endInner.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArcFlag} 0 ${startInner.x.toFixed(2)} ${startInner.y.toFixed(2)}`,
    "Z"
  ].join(" ");
}

function syncFocusedStageHighlight(phases = [], isPreview = false, totalDwellMs = 0) {
  const activeKey = analyticsTracker.hoveredPhaseKey || analyticsTracker.selectedPhaseKey || null;
  const focusedPhase = activeKey
    ? phases.find((p) => (p.phaseKey || p.key) === activeKey)
    : null;

  // 1. Update donut slices & center info
  const slices = donutChartSvg?.querySelectorAll(".donut-slice");
  slices?.forEach((slice) => {
    const isMatch = Boolean(activeKey && slice.dataset.phaseKey === activeKey);
    slice.classList.toggle("active", isMatch);
    slice.classList.toggle("dimmed", Boolean(activeKey && !isMatch));
  });

  if (donutCenterInfo && donutCenterMetric) {
    const titleEl = donutCenterInfo.querySelector(".center-title");
    const subEl = donutCenterInfo.querySelector(".center-sub");
    if (focusedPhase) {
      if (titleEl) titleEl.textContent = getStageShortName(focusedPhase);
      if (isPreview) {
        if (subEl) subEl.textContent = "Target Plan";
        donutCenterMetric.textContent = `${focusedPhase.targetPercentage}%`;
      } else {
        if (subEl) subEl.textContent = `Plan ${focusedPhase.targetPercentage}%`;
        donutCenterMetric.textContent = `${focusedPhase.actualPercentage}%`;
      }
      donutCenterMetric.style.color = focusedPhase.color;
    } else {
      if (isPreview) {
        if (titleEl) titleEl.textContent = "Target plan";
        if (subEl) subEl.textContent = "6 lesson stages";
        donutCenterMetric.textContent = "100%";
      } else {
        if (titleEl) titleEl.textContent = "Total time";
        if (subEl) subEl.textContent = "Recorded";
        donutCenterMetric.textContent = totalDwellMs > 0 ? formatAnalyticsDuration(totalDwellMs) : "0m 00s";
      }
      donutCenterMetric.style.color = "";
    }
  }

  // 2. Update stacked comparison bars
  [actualStackBar, targetStackBar].forEach((bar) => {
    bar?.querySelectorAll(".segment").forEach((seg) => {
      const isMatch = Boolean(activeKey && seg.dataset.phaseKey === activeKey);
      seg.classList.toggle("is-focused", isMatch);
      seg.classList.toggle("is-dimmed", Boolean(activeKey && !isMatch));
    });
  });

  // 3. Update stage comparison legend & compact ring legend
  stageComparisonLegend?.querySelectorAll(".legend-btn").forEach((btn) => {
    const isMatch = Boolean(activeKey && btn.dataset.phaseKey === activeKey);
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-pressed", String(analyticsTracker.selectedPhaseKey === btn.dataset.phaseKey));
  });
  chartLegend?.querySelectorAll(".legend-item").forEach((item) => {
    const isMatch = Boolean(activeKey && item.dataset.phaseKey === activeKey);
    item.classList.toggle("active", isMatch);
  });

  // 4. Update full-width stage rows
  phaseCardsList?.querySelectorAll(".phase-card").forEach((card) => {
    const isMatch = Boolean(activeKey && card.dataset.phaseKey === activeKey);
    card.classList.toggle("active", isMatch);
  });

  // 5. Update Teaching Intelligence side callout
  if (sideCalloutTitle && sideCalloutBody) {
    if (focusedPhase) {
      const actualPct = Number(focusedPhase.actualPercentage ?? focusedPhase.actualPercent ?? 0);
      const targetPct = Number(focusedPhase.targetPercentage ?? focusedPhase.targetPercent ?? 0);
      const ppText = formatPercentagePointsDelta(actualPct - targetPct);
      const dwellText = focusedPhase.actualDwellFormatted || focusedPhase.formattedDwell || "0m 00s";
      const slideCount = Array.isArray(focusedPhase.slideNumbers) ? focusedPhase.slideNumbers.length : null;
      const slideNote = slideCount !== null && analyticsTracker.deckScope !== "all"
        ? ` Mapped across ${slideCount} slide${slideCount === 1 ? "" : "s"}.`
        : "";
      sideCalloutTitle.textContent = `${getStageShortName(focusedPhase)}: ${actualPct}% vs ${targetPct}% plan (${ppText})`;
      sideCalloutBody.textContent = totalDwellMs > 0
        ? `Recorded ${dwellText} in this stage (${ppText} relative to the ${targetPct}% reference allocation).${slideNote} Stage targets act as a reflective reference rather than an evaluative score.`
        : `This stage is allocated ${targetPct}% in the reference lesson structure.${slideNote} Start a live presentation session to compare recorded dwell time.`;
    } else {
      sideCalloutTitle.textContent = "Stage targets are a guide, not a score";
      sideCalloutBody.textContent =
        "Different lessons intentionally weight explanation, modelling or independent work differently. Select or hover any stage to inspect its timing and percentage-point comparison.";
    }
  }
}

function toggleSelectedPhase(phaseKey, phases, isPreview, totalDwellMs) {
  if (analyticsTracker.selectedPhaseKey === phaseKey) {
    analyticsTracker.selectedPhaseKey = null;
  } else {
    analyticsTracker.selectedPhaseKey = phaseKey;
  }
  syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
}

function renderComparisonBarsAndLegend(phases, isPreview = false, totalDwellMs = 0) {
  if (actualStackRowLabel) {
    actualStackRowLabel.textContent = isPreview
      ? (totalDwellMs > 0 ? "Target view" : "Recorded (0s)")
      : "Recorded";
  }

  if (actualStackBar) {
    actualStackBar.innerHTML = "";
    const hasActualValues = totalDwellMs > 0 && phases.some((p) => (p.actualPercentage || 0) > 0);
    if (!hasActualValues && !isPreview) {
      const emptySeg = document.createElement("div");
      emptySeg.className = "stack-empty-placeholder";
      emptySeg.textContent = "No live dwell time recorded yet — showing target plan below";
      actualStackBar.appendChild(emptySeg);
    } else {
      phases.forEach((phase) => {
        const key = phase.phaseKey || phase.key;
        const actualPct = Number(phase.actualPercentage ?? phase.actualPercent ?? 0);
        const targetPct = Number(phase.targetPercentage ?? phase.targetPercent ?? 0);
        const pct = isPreview ? targetPct : actualPct;
        if (pct <= 0) return;

        const ppText = formatPercentagePointsDelta(actualPct - targetPct);
        const dwell = phase.actualDwellFormatted || phase.formattedDwell || "0m 00s";
        const label = `${getStageShortName(phase)}: ${actualPct}% (${dwell}) vs ${targetPct}% target (${ppText})`;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "segment";
        btn.dataset.phaseKey = key;
        btn.style.width = `${pct}%`;
        btn.style.backgroundColor = phase.color;
        btn.title = label;
        btn.setAttribute("aria-label", label);

        btn.addEventListener("mouseenter", () => {
          analyticsTracker.hoveredPhaseKey = key;
          syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
        });
        btn.addEventListener("mouseleave", () => {
          analyticsTracker.hoveredPhaseKey = null;
          syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
        });
        btn.addEventListener("focus", () => {
          analyticsTracker.hoveredPhaseKey = key;
          syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
        });
        btn.addEventListener("blur", () => {
          analyticsTracker.hoveredPhaseKey = null;
          syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
        });
        btn.addEventListener("click", () => toggleSelectedPhase(key, phases, isPreview, totalDwellMs));

        actualStackBar.appendChild(btn);
      });
    }
  }

  if (targetStackBar) {
    targetStackBar.innerHTML = "";
    phases.forEach((phase) => {
      const key = phase.phaseKey || phase.key;
      const targetPct = Number(phase.targetPercentage ?? phase.targetPercent ?? 0);
      const actualPct = Number(phase.actualPercentage ?? phase.actualPercent ?? 0);
      if (targetPct <= 0) return;

      const ppText = formatPercentagePointsDelta(actualPct - targetPct);
      const label = `Target plan — ${getStageShortName(phase)}: ${targetPct}% (recorded ${actualPct}%, ${ppText})`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "segment";
      btn.dataset.phaseKey = key;
      btn.style.width = `${targetPct}%`;
      btn.style.backgroundColor = phase.color;
      btn.title = label;
      btn.setAttribute("aria-label", label);

      btn.addEventListener("mouseenter", () => {
        analyticsTracker.hoveredPhaseKey = key;
        syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
      });
      btn.addEventListener("mouseleave", () => {
        analyticsTracker.hoveredPhaseKey = null;
        syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
      });
      btn.addEventListener("focus", () => {
        analyticsTracker.hoveredPhaseKey = key;
        syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
      });
      btn.addEventListener("blur", () => {
        analyticsTracker.hoveredPhaseKey = null;
        syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
      });
      btn.addEventListener("click", () => toggleSelectedPhase(key, phases, isPreview, totalDwellMs));

      targetStackBar.appendChild(btn);
    });
  }

  if (stageComparisonLegend) {
    stageComparisonLegend.innerHTML = "";
    phases.forEach((phase) => {
      const key = phase.phaseKey || phase.key;
      const shortName = getStageShortName(phase);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "legend-btn";
      btn.dataset.phaseKey = key;
      btn.setAttribute("aria-pressed", String(analyticsTracker.selectedPhaseKey === key));
      btn.innerHTML = `<span class="dot" style="background-color: ${phase.color}" aria-hidden="true"></span>${shortName}`;

      btn.addEventListener("mouseenter", () => {
        analyticsTracker.hoveredPhaseKey = key;
        syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
      });
      btn.addEventListener("mouseleave", () => {
        analyticsTracker.hoveredPhaseKey = null;
        syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
      });
      btn.addEventListener("click", () => toggleSelectedPhase(key, phases, isPreview, totalDwellMs));

      stageComparisonLegend.appendChild(btn);
    });
  }
}

function renderDonutChart(phases, isPreview = false, totalDwellMs = 0) {
  if (!donutChartSvg) return;
  donutChartSvg.innerHTML = "";

  const cx = 180;
  const cy = 180;
  const rOuter = 145;
  const rInner = 92;
  const activePhases = phases.filter((phase) => {
    const pct = isPreview ? phase.targetPercentage : phase.actualPercentage;
    return pct > 0;
  });
  const gapDeg = activePhases.length > 1 ? 2 : 0;

  // Subtle background track circle so 0% or single-slice states still look clean
  const bgTrack = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  bgTrack.setAttribute("cx", String(cx));
  bgTrack.setAttribute("cy", String(cy));
  bgTrack.setAttribute("r", String((rOuter + rInner) / 2));
  bgTrack.setAttribute("fill", "none");
  bgTrack.setAttribute("stroke", "rgba(148, 163, 184, 0.16)");
  bgTrack.setAttribute("stroke-width", String(rOuter - rInner));
  donutChartSvg.appendChild(bgTrack);

  let currentAngle = 0;
  phases.forEach((phase) => {
    const key = phase.phaseKey || phase.key;
    const pct = isPreview ? phase.targetPercentage : phase.actualPercentage;
    const spanDeg = (pct / 100) * 360;
    if (spanDeg <= 0) return;

    const startAngle = currentAngle + gapDeg / 2;
    const endAngle = currentAngle + spanDeg - gapDeg / 2;
    currentAngle += spanDeg;

    const pathD = describeDonutSegment(cx, cy, rOuter, rInner, startAngle, endAngle);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pathD);
    path.setAttribute("fill", phase.color);
    path.setAttribute("class", "donut-slice");
    path.dataset.phaseKey = key;
    path.dataset.phaseName = phase.name;
    path.dataset.pct = pct;
    path.dataset.color = phase.color;
    path.dataset.dwell = phase.actualDwellFormatted || "0m 00s";
    path.dataset.target = phase.targetPercentage;

    path.addEventListener("mouseenter", () => {
      analyticsTracker.hoveredPhaseKey = key;
      handleSliceHover(phase, isPreview);
      syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
    });
    path.addEventListener("mouseleave", () => {
      analyticsTracker.hoveredPhaseKey = null;
      handleSliceLeave(isPreview, totalDwellMs);
      syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
    });
    path.addEventListener("click", () => toggleSelectedPhase(key, phases, isPreview, totalDwellMs));

    donutChartSvg.appendChild(path);
  });

  renderChartLegend(phases, isPreview, totalDwellMs);
  renderComparisonBarsAndLegend(phases, isPreview, totalDwellMs);
}

function handleSliceHover(phase, isPreview) {
  if (!donutCenterInfo || !donutCenterMetric) return;
  const titleEl = donutCenterInfo.querySelector(".center-title");
  const subEl = donutCenterInfo.querySelector(".center-sub");
  if (titleEl) titleEl.textContent = getStageShortName(phase);

  if (isPreview) {
    if (subEl) subEl.textContent = "Target Plan";
    donutCenterMetric.textContent = `${phase.targetPercentage}%`;
  } else {
    if (subEl) subEl.textContent = `Plan ${phase.targetPercentage}%`;
    donutCenterMetric.textContent = `${phase.actualPercentage}%`;
  }
  donutCenterMetric.style.color = phase.color;

  const cards = phaseCardsList?.querySelectorAll(".phase-card");
  cards?.forEach((card) => {
    const match = card.dataset.phaseKey === (phase.phaseKey || phase.key);
    card.classList.toggle("active", match);
  });
}

function handleSliceLeave(isPreview, totalDwellMs) {
  if (!donutCenterInfo || !donutCenterMetric) return;
  const titleEl = donutCenterInfo.querySelector(".center-title");
  const subEl = donutCenterInfo.querySelector(".center-sub");

  if (isPreview) {
    if (titleEl) titleEl.textContent = "Target plan";
    if (subEl) subEl.textContent = "6 lesson stages";
    donutCenterMetric.textContent = "100%";
  } else {
    if (titleEl) titleEl.textContent = "Total time";
    if (subEl) subEl.textContent = "Recorded";
    donutCenterMetric.textContent = totalDwellMs > 0 ? formatAnalyticsDuration(totalDwellMs) : "0m 00s";
  }
  donutCenterMetric.style.color = "";

  const cards = phaseCardsList?.querySelectorAll(".phase-card");
  cards?.forEach((card) => card.classList.remove("active"));
}

function renderChartLegend(phases, isPreview, totalDwellMs = 0) {
  if (!chartLegend) return;
  chartLegend.innerHTML = "";

  phases.forEach((phase) => {
    const key = phase.phaseKey || phase.key;
    const pct = isPreview ? phase.targetPercentage : phase.actualPercentage;
    const item = document.createElement("div");
    item.className = "legend-item";
    item.dataset.phaseKey = key;
    item.innerHTML = `
      <span class="legend-swatch" style="background-color: ${phase.color}"></span>
      <span class="legend-label" title="${phase.name}">${getStageShortName(phase)}</span>
      <span class="legend-pct">${pct}%</span>
    `;

    item.addEventListener("mouseenter", () => {
      analyticsTracker.hoveredPhaseKey = key;
      handleSliceHover(phase, isPreview);
      syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
    });
    item.addEventListener("mouseleave", () => {
      analyticsTracker.hoveredPhaseKey = null;
      handleSliceLeave(isPreview, totalDwellMs);
      syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
    });
    item.addEventListener("click", () => toggleSelectedPhase(key, phases, isPreview, totalDwellMs));

    chartLegend.appendChild(item);
  });
}

function renderPhaseCards(phases, totalDwellMs, isAllDecks = false) {
  if (!phaseCardsList) return;
  phaseCardsList.innerHTML = "";

  const isPreview = analyticsTracker.viewMode === "target" || totalDwellMs <= 0;

  phases.forEach((phase) => {
    const key = phase.phaseKey || phase.key;
    const actualPct = Number(phase.actualPercentage ?? phase.actualPercent ?? 0);
    const targetPct = Number(phase.targetPercentage ?? phase.targetPercent ?? 0);
    const delta = phase.deltaPercentage !== undefined
      ? Number(phase.deltaPercentage)
      : (phase.delta !== undefined ? Number(phase.delta) : (actualPct - targetPct));

    const ppText = formatPercentagePointsDelta(delta);
    let deltaClass = "balanced";
    if (delta > 0.5) {
      deltaClass = "positive";
    } else if (delta < -0.5) {
      deltaClass = "negative";
    }

    const card = document.createElement("div");
    card.className = "phase-card stage-row";
    card.dataset.phaseKey = key;
    card.tabIndex = 0;
    card.style.borderLeftColor = phase.color;

    // In All Decks Average mode, individual slide references MUST NOT appear
    const slideListHtml = isAllDecks
      ? ""
      : `
        <div class="phase-slides-list slide-ref-badges">
          ${(phase.slideNumbers || [])
        .map((sNum) => `<span class="phase-slide-chip" title="Slide ${sNum}">Slide ${sNum}</span>`)
        .join(" ") || '<span class="text-muted">No slides mapped</span>'
      }
        </div>
      `;

    const fillPct = isPreview && totalDwellMs <= 0 ? targetPct : actualPct;
    const dwellText = phase.actualDwellFormatted || phase.formattedDwell || "0m 00s";

    card.innerHTML = `
      <div class="stage-row-main">
        <div class="stage-name-block">
          <div class="phase-card-top">
            <span class="phase-card-title">
              <span class="dot" style="background:${phase.color}" aria-hidden="true"></span>
              ${phase.name || phase.label}
            </span>
          </div>
          ${slideListHtml}
        </div>
        <div class="mini-track-wrap" aria-hidden="true">
          <div class="phase-bar-track mini-track">
            <div class="phase-bar-fill mini-fill" style="width: ${Math.min(100, fillPct)}%; background-color: ${phase.color}"></div>
            <span class="target-tick" style="left: ${Math.min(100, targetPct)}%" title="Target plan: ${targetPct}%"></span>
          </div>
        </div>
        <div class="stage-metrics-block">
          <span class="phase-card-time">${dwellText}</span>
          <span class="pct">${actualPct}% <small>/ ${targetPct}%</small></span>
          <span class="phase-delta-badge pp-pill ${deltaClass}" title="Percentage-point difference from ${targetPct}% target plan">${ppText}</span>
        </div>
      </div>
    `;

    card.addEventListener("mouseenter", () => {
      analyticsTracker.hoveredPhaseKey = key;
      syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
    });
    card.addEventListener("mouseleave", () => {
      analyticsTracker.hoveredPhaseKey = null;
      syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
    });
    card.addEventListener("click", () => toggleSelectedPhase(key, phases, isPreview, totalDwellMs));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleSelectedPhase(key, phases, isPreview, totalDwellMs);
      }
    });

    phaseCardsList.appendChild(card);
  });

  syncFocusedStageHighlight(phases, isPreview, totalDwellMs);
}

function renderReflectiveInsights(phases = [], context = {}) {
  if (!analyticsInsightsGrid) return;

  const {
    totalTrackedMs = 0,
    sessionCount = 0,
    deckCount = 1,
    visitedSlides = 0,
    totalSlides = 0,
    avgPaceMs = 0,
    isAllDecks = false,
    scopeTitle = "this deck"
  } = context;

  if (!phases.length || totalTrackedMs <= 0) {
    const mappedSlidesCount = phases.reduce((acc, p) => acc + ((p.slideNumbers || []).length), 0) || totalSlides;
    analyticsInsightsGrid.innerHTML = `
      <article class="insight-card">
        <span class="insight-tag">↗ Allocation pattern</span>
        <h4>Ready to record stage distribution</h4>
        <p>No live slide dwell time has been recorded for ${scopeTitle} yet. The reference curriculum plan allocates <strong>60%</strong> to learner practice (<strong>25% Guided</strong>, <strong>35% Independent</strong>) and <strong>30%</strong> across starter, direct instruction and modelling.</p>
        <p class="question">Reflective prompt: Which stage of this lesson do you expect will benefit most from extra discussion or live examples?</p>
      </article>
      <article class="insight-card">
        <span class="insight-tag">◷ Pacing &amp; coverage</span>
        <h4>Slide structure &amp; reference rhythm</h4>
        <p>${mappedSlidesCount > 0 ? `<strong>${mappedSlidesCount} slides</strong> are mapped across the 6 pedagogical stages.` : "Slides are ready for live stage tracking."} The reference pace guide is <strong>1m 30s – 3m 00s per slide</strong> once presentation mode is active.</p>
        <p class="question">Reflective prompt: Are there specific slides where students will work in books or discuss in pairs while a prompt remains on screen?</p>
      </article>
    `;
    return;
  }

  const normalized = phases.map((p) => {
    const actualPct = Number(p.actualPercentage ?? p.actualPercent ?? 0);
    const targetPct = Number(p.targetPercentage ?? p.targetPercent ?? 0);
    const delta = p.deltaPercentage !== undefined
      ? Number(p.deltaPercentage)
      : (p.delta !== undefined ? Number(p.delta) : Math.round((actualPct - targetPct) * 10) / 10);
    return {
      ...p,
      key: p.phaseKey || p.key,
      shortName: getStageShortName(p),
      actualPct,
      targetPct,
      delta,
      dwellText: p.actualDwellFormatted || p.formattedDwell || "0m 00s"
    };
  });

  const sortedByDeltaDesc = [...normalized].sort((a, b) => b.delta - a.delta);
  const topOver = sortedByDeltaDesc[0];
  const topUnder = sortedByDeltaDesc[sortedByDeltaDesc.length - 1];

  const teacherLedKeys = new Set(["starter", "direct_instruction", "modelling"]);
  const learnerPracticeKeys = new Set(["guided_practice", "independent_practice"]);

  const teacherLedPct = Math.round(
    normalized.filter((p) => teacherLedKeys.has(p.key)).reduce((sum, p) => sum + p.actualPct, 0) * 10
  ) / 10;
  const teacherLedTargetPct = Math.round(
    normalized.filter((p) => teacherLedKeys.has(p.key)).reduce((sum, p) => sum + p.targetPct, 0) * 10
  ) / 10;

  const practiceActualPct = Math.round(
    normalized.filter((p) => learnerPracticeKeys.has(p.key)).reduce((sum, p) => sum + p.actualPct, 0) * 10
  ) / 10;
  const practiceTargetPct = Math.round(
    normalized.filter((p) => learnerPracticeKeys.has(p.key)).reduce((sum, p) => sum + p.targetPct, 0) * 10
  ) / 10;
  const practiceDeltaText = formatPercentagePointsDelta(practiceActualPct - practiceTargetPct);

  const zeroStages = normalized.filter((p) => p.actualPct <= 0).map((p) => p.shortName);
  const scopeContextLabel = isAllDecks
    ? (deckCount <= 1 ? `across ${sessionCount} session${sessionCount === 1 ? "" : "s"} in 1 recorded deck` : `across ${sessionCount} sessions and ${deckCount} decks`)
    : `across ${sessionCount} recorded session${sessionCount === 1 ? "" : "s"}`;

  const card1Title = topOver && topOver.actualPct > 0
    ? `${topOver.shortName} led allocation (${topOver.actualPct}%)`
    : "Balanced stage distribution";
  const card1Body = topOver && topOver.actualPct > 0
    ? `<strong>${topOver.shortName}</strong> accounted for <strong>${topOver.actualPct}%</strong> (${topOver.dwellText}) ${scopeContextLabel}, <strong>${formatPercentagePointsDelta(topOver.delta)}</strong> compared with its ${topOver.targetPct}% reference plan. Teacher-led stages totalled <strong>${teacherLedPct}%</strong> vs the ${teacherLedTargetPct}% benchmark.`
    : `Recorded time ${scopeContextLabel} tracked closely with the 6-stage lesson benchmark.`;
  const card1Question = topOver && topOver.delta > 5
    ? `Reflective prompt: Did ${topOver.shortName.toLowerCase()} stay projected while students completed off-screen tasks, or was extra explanation needed for this topic?`
    : `Reflective prompt: Did the balance between explanation and modelling match what this class needed today?`;

  const paceFormatted = formatAnalyticsDuration(avgPaceMs);
  const coverageText = !isAllDecks && totalSlides > 0
    ? `<strong>${visitedSlides} of ${totalSlides} slides</strong> were visited at an average pace of <strong>${paceFormatted}/slide</strong>.`
    : `Average dwell pace was <strong>${paceFormatted} per recorded slide</strong>.`;
  const zeroStageNote = zeroStages.length > 0
    ? ` No live time was logged on <strong>${zeroStages.slice(0, 3).join(", ")}</strong>${topUnder ? ` (${topUnder.shortName}: ${formatPercentagePointsDelta(topUnder.delta)})` : ""}.`
    : "";

  analyticsInsightsGrid.innerHTML = `
    <article class="insight-card">
      <span class="insight-tag">↗ Allocation pattern</span>
      <h4>${card1Title}</h4>
      <p>${card1Body}</p>
      <p class="question">${card1Question}</p>
    </article>
    <article class="insight-card">
      <span class="insight-tag">◎ Learner activity &amp; pacing</span>
      <h4>Practice share (${practiceActualPct}% vs ${practiceTargetPct}% plan)</h4>
      <p>Guided and independent practice combined for <strong>${practiceActualPct}%</strong> of recorded time (<strong>${practiceDeltaText}</strong> vs plan). ${coverageText}${zeroStageNote}</p>
      <p class="question">Reflective prompt: Would advancing to the practice or plenary slide earlier help make student task time visible in future sessions?</p>
    </article>
  `;
}

function renderSlideDwellTable(slides, currentSlideNum) {
  if (!slideDwellTableBody) return;
  analyticsTracker.lastRenderedSlides = Array.isArray(slides) ? slides : [];
  analyticsTracker.lastRenderedCurrentSlide = currentSlideNum;
  slideDwellTableBody.innerHTML = "";

  const sortCol = analyticsTracker.logSortCol || "slideNumber";
  const sortAsc = analyticsTracker.logSortAsc !== false;

  const sortedSlides = [...analyticsTracker.lastRenderedSlides].sort((a, b) => {
    let valA = a?.[sortCol];
    let valB = b?.[sortCol];
    if (sortCol === "title" || sortCol === "phaseName") {
      valA = String(valA || "").toLowerCase();
      valB = String(valB || "").toLowerCase();
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return (a.slideNumber || 0) - (b.slideNumber || 0);
    }
    const numA = Number(valA) || 0;
    const numB = Number(valB) || 0;
    if (numA !== numB) {
      return sortAsc ? numA - numB : numB - numA;
    }
    return (a.slideNumber || 0) - (b.slideNumber || 0);
  });

  // Update header sort indicators
  slideDwellTable?.querySelectorAll("th.sortable-th").forEach((th) => {
    const col = th.dataset.sortCol;
    const isMatched = col === sortCol;
    th.classList.toggle("is-sorted", isMatched);
    th.setAttribute("aria-sort", isMatched ? (sortAsc ? "ascending" : "descending") : "none");
    const ind = th.querySelector(".sort-indicator");
    if (ind) {
      ind.textContent = isMatched ? (sortAsc ? "▴" : "▾") : "";
    }
  });

  sortedSlides.forEach((slide) => {
    const isCurrent = slide.slideNumber === currentSlideNum;
    const row = document.createElement("tr");
    if (isCurrent) row.className = "current-active-slide";

    const guidance = slide.phaseGuidance || "Class instruction & participation";

    row.innerHTML = `
      <td class="num-col"><strong>${slide.slideNumber}</strong></td>
      <td title="${slide.title || 'Slide ' + slide.slideNumber}">${slide.title || 'Slide ' + slide.slideNumber}</td>
      <td>
        <span class="slide-phase-pill" style="background-color: ${slide.phaseColor}">
          ${slide.phaseName}
        </span>
      </td>
      <td class="num-col"><strong>${slide.formattedDwell || "0m 00s"}</strong></td>
      <td class="num-col">${slide.visitCount || 0}</td>
      <td class="text-muted guidance-col">${guidance}</td>
    `;

    slideDwellTableBody.appendChild(row);
  });
}

async function openAnalyticsModal() {
  if (!currentDeck?.id) return;

  analyticsTracker.lastFocusedElement = document.activeElement;

  const bridge = typeof window !== "undefined" ? window.FirebaseBridge : null;
  if (bridge && !bridge.isUserAuthorized()) {
    setAnalyticsNotice("ℹ️ Viewing server analytics. Sign in with Google in the top bar to enable live Cloud Firestore sync across devices.", "info");
  }

  if (analyticsModal) analyticsModal.classList.remove("hidden");

  // Only show timetable if explicitly on timetable tab; default to current deck on fresh modal open
  if (analyticsTracker.deckScope !== "timetable") {
    analyticsTracker.deckScope = "current";
    analyticsTracker.selectedLessonId = null;
    if (activeLessonFilterBar) {
      activeLessonFilterBar.classList.add("hidden");
      activeLessonFilterBar.style.display = "none";
    }
    if (loadFilteredDeckBtn) {
      loadFilteredDeckBtn.classList.add("hidden");
      loadFilteredDeckBtn.style.display = "none";
    }
  }

  await refreshAnalyticsModalViews(true);
  closeAnalyticsModalBtn?.focus();
}

function closeAnalyticsModal() {
  if (analyticsModal) analyticsModal.classList.add("hidden");
  if (analyticsExportMenu) analyticsExportMenu.classList.add("hidden");
  if (analyticsExportBtn) analyticsExportBtn.setAttribute("aria-expanded", "false");
  if (analyticsOptionsMenu) analyticsOptionsMenu.classList.add("hidden");
  if (analyticsOptionsBtn) analyticsOptionsBtn.setAttribute("aria-expanded", "false");
  const focusTarget = analyticsTracker.lastFocusedElement || analyticsModalBtn;
  if (focusTarget && typeof focusTarget.focus === "function") {
    focusTarget.focus();
  }
}

async function refreshAnalyticsModalViews(fullFetch = true) {
  const isAllDecksScope = analyticsTracker.deckScope === "all";
  const isTimetableScope = analyticsTracker.deckScope === "timetable";
  const isCurrentDeckScope = !isAllDecksScope && !isTimetableScope;

  // Toggle modal-card CSS class for scoping
  const modalCard = analyticsModal?.querySelector(".analytics-modal-card");
  if (modalCard) {
    modalCard.classList.toggle("analytics-view-all-decks", isAllDecksScope);
    modalCard.classList.toggle("analytics-view-timetable", isTimetableScope);
  }
  if (analyticsModal) {
    analyticsModal.classList.toggle("analytics-view-all-decks", isAllDecksScope);
    analyticsModal.classList.toggle("analytics-view-timetable", isTimetableScope);
  }

  // Update scope tab states
  if (scopeDeckBtn) {
    scopeDeckBtn.classList.toggle("active", isCurrentDeckScope);
    scopeDeckBtn.setAttribute("aria-selected", String(isCurrentDeckScope));
  }
  if (scopeTimetableBtn) {
    scopeTimetableBtn.classList.toggle("active", isTimetableScope);
    scopeTimetableBtn.setAttribute("aria-selected", String(isTimetableScope));
    scopeTimetableBtn.setAttribute("aria-expanded", String(isTimetableScope && analyticsTracker.timetableComponentOpen !== false));
    scopeTimetableBtn.title = isTimetableScope
      ? (analyticsTracker.timetableComponentOpen !== false ? "Lesson Timetable (Open - Click to minimize)" : "Lesson Timetable (Minimized - Click to reopen)")
      : "Select Lesson from Teaching Timetable Calendar";
  }
  if (scopeAllDecksBtn) {
    scopeAllDecksBtn.classList.toggle("active", isAllDecksScope);
    scopeAllDecksBtn.setAttribute("aria-selected", String(isAllDecksScope));
  }

  // Strictly show timetable ONLY when timetable scope is selected
  if (isTimetableScope) {
    const isComponentOpen = analyticsTracker.timetableComponentOpen !== false;
    if (analyticsTimetableSection) {
      analyticsTimetableSection.classList.toggle("hidden", !isComponentOpen);
      analyticsTimetableSection.style.display = isComponentOpen ? "" : "none";
    }
    if (reopenTimetableNavBtn) {
      reopenTimetableNavBtn.classList.toggle("hidden", isComponentOpen);
      reopenTimetableNavBtn.style.display = isComponentOpen ? "none" : "inline-flex";
    }
    const hasFilter = Boolean(analyticsTracker.selectedLessonId);
    if (activeLessonFilterBar) {
      activeLessonFilterBar.classList.toggle("hidden", !hasFilter);
      activeLessonFilterBar.style.display = hasFilter ? "flex" : "none";
    }
    if (loadFilteredDeckBtn && !hasFilter) {
      loadFilteredDeckBtn.classList.add("hidden");
      loadFilteredDeckBtn.style.display = "none";
    }
  } else {
    if (analyticsTimetableSection) {
      analyticsTimetableSection.classList.add("hidden");
      analyticsTimetableSection.style.display = "none";
    }
    if (reopenTimetableNavBtn) {
      reopenTimetableNavBtn.classList.add("hidden");
      reopenTimetableNavBtn.style.display = "none";
    }
    if (activeLessonFilterBar) {
      activeLessonFilterBar.classList.add("hidden");
      activeLessonFilterBar.style.display = "none";
    }
    if (loadFilteredDeckBtn) {
      loadFilteredDeckBtn.classList.add("hidden");
      loadFilteredDeckBtn.style.display = "none";
    }
  }

  // Disable/enable deck-specific actions
  if (analyticsResetBtn) {
    analyticsResetBtn.disabled = !isCurrentDeckScope;
    analyticsResetBtn.title = isCurrentDeckScope
      ? "Archive & Reset Analytics for this Deck"
      : "Switch to Current Deck tab to reset this deck's analytics";
  }
  if (analyticsDeleteLatestBtn) {
    analyticsDeleteLatestBtn.disabled = !isCurrentDeckScope;
    analyticsDeleteLatestBtn.title = isCurrentDeckScope
      ? "Delete Most Recent Session for this Deck"
      : "Switch to Current Deck tab to delete latest session for this deck";
  }

  // Subtitle update (clean one-line subtitle)
  const subtitle = document.getElementById("analyticsModalSubtitle");
  const chartSubheading = document.getElementById("chartSubheading");
  const activeDeckTitle = currentDeck?.name || currentDeck?.title || currentDeck?.id || "Active Deck";
  if (subtitle) {
    subtitle.textContent = "Teaching rhythm, pacing and reflective insights";
  }

  if (isTimetableScope) {
    // -------------------------------------------------------------
    // TIMETABLE LESSON VIEW
    // -------------------------------------------------------------
    if (!analyticsTracker.cachedTimetable || fullFetch) {
      await renderTimetableCalendar(analyticsTracker.selectedWeekId || "year11-week-4");
    }

    if (!analyticsTracker.selectedLessonId && !analyticsTracker.selectionClearedExplicitly) {
      const currentSlot = getCurrentLessonSlot();
      if (currentSlot) {
        await selectTimetableLesson(currentSlot.id);
        return;
      }
    }

    if (analyticsTracker.selectedLessonId) {
      let lessonData = analyticsTracker.cachedLessonAnalysis;
      if (fullFetch || !lessonData || lessonData.lessonId !== analyticsTracker.selectedLessonId) {
        lessonData = await fetchLessonAnalyticsData(analyticsTracker.selectedLessonId, analyticsTracker.selectedWeekId);
      }

      if (lessonData) {
        const totalTrackedMs = lessonData.totalDurationMs || 0;
        const isPreview = totalTrackedMs <= 0;
        const sessCount = lessonData.totalSessions || 0;
        const slidesArr = lessonData.slides || [];
        const totalSlides = slidesArr.length;
        const visitedSlides = slidesArr.filter((s) => (s.totalDwellMs || 0) > 0).length;

        if (analyticsOverviewTitle) {
          analyticsOverviewTitle.textContent = "Timetable lesson overview";
        }
        if (analyticsScopeCaption) {
          analyticsScopeCaption.textContent = `${sessCount} session${sessCount === 1 ? "" : "s"} recorded · ${lessonData.lessonGroup || "Lesson"} — ${lessonData.lessonTopic || "Scheduled slot"}`;
        }
        if (analyticsTotalTime) {
          analyticsTotalTime.textContent = isPreview ? "0m 00s" : formatAnalyticsDuration(totalTrackedMs);
        }
        if (analyticsSessionCount) {
          analyticsSessionCount.textContent = sessCount === 1
            ? "Latest session · 1 session recorded"
            : (sessCount > 1 ? `Cumulative total · ${sessCount} sessions recorded` : "0 sessions recorded");
        }
        if (analyticsSlidesTracked) {
          analyticsSlidesTracked.textContent = totalSlides > 0 ? `${visitedSlides || totalSlides} / ${totalSlides}` : `${totalSlides} slides`;
        }
        if (analyticsCurrentSlidePhase) {
          analyticsCurrentSlidePhase.textContent = `${lessonData.lessonGroup || "Lesson"} · ${lessonData.lessonPeriod || ""}`;
        }
        const denomSlides = visitedSlides || totalSlides || 1;
        const avgMs = denomSlides > 0 ? Math.round(totalTrackedMs / denomSlides) : 0;
        if (analyticsAvgPace) {
          analyticsAvgPace.textContent = formatAnalyticsDuration(avgMs);
        }
        if (analyticsPaceGuide) {
          analyticsPaceGuide.textContent = "Reference guide: 1m 30s – 3m 00s";
        }
        if (analyticsSlideCountBadge) {
          analyticsSlideCountBadge.textContent = `${totalSlides} slides`;
        }

        const isTargetView = analyticsTracker.viewMode === "target" || totalTrackedMs <= 0;
        if (chartModeActualBtn && chartModeTargetBtn) {
          chartModeActualBtn.classList.toggle("active", !isTargetView);
          chartModeTargetBtn.classList.toggle("active", isTargetView);
        }

        const chartHeading = document.getElementById("chartHeading");
        if (chartHeading) {
          chartHeading.textContent = "Actual vs planned allocation";
        }
        if (chartSubheading) {
          chartSubheading.textContent = isTargetView
            ? `Curriculum target plan for ${lessonData.lessonTopic || lessonData.lessonGroup}`
            : `Recorded lesson time vs target plan for ${lessonData.lessonTopic || lessonData.lessonGroup}`;
        }

        const phases = (lessonData.phases || lessonData.phaseBreakdown || DEFAULT_STAGE_BENCHMARKS).map((p) => {
          const targetPercentage = Number(p.targetPercentage ?? p.targetPercent ?? 0);
          const actualPercentage = Number(p.actualPercentage ?? p.actualPercent ?? 0);
          return {
            ...p,
            phaseKey: p.phaseKey || p.key,
            name: p.name || p.label,
            targetPercentage,
            actualPercentage,
            deltaPercentage: Math.round((actualPercentage - targetPercentage) * 10) / 10,
            actualDwellFormatted: p.actualDwellFormatted || p.formattedDwell || formatAnalyticsDuration(p.totalDwellMs || 0)
          };
        });

        renderDonutChart(phases, isTargetView, totalTrackedMs);
        handleSliceLeave(isTargetView, totalTrackedMs);
        renderPhaseCards(phases, totalTrackedMs, false);
        renderReflectiveInsights(phases, {
          totalTrackedMs,
          sessionCount: sessCount,
          deckCount: 1,
          visitedSlides: visitedSlides || totalSlides,
          totalSlides,
          avgPaceMs: avgMs,
          isAllDecks: false,
          scopeTitle: lessonData.lessonTopic || lessonData.lessonGroup || "this timetable lesson"
        });
        renderSlideDwellTable(slidesArr, 0);
        return;
      }
    } else {
      if (analyticsOverviewTitle) {
        analyticsOverviewTitle.textContent = "Teaching timetable overview";
      }
      if (analyticsScopeCaption) {
        analyticsScopeCaption.textContent = "Select a scheduled class slot above to inspect its lesson analytics";
      }
    }
  }

  if (isAllDecksScope) {
    // -------------------------------------------------------------
    // ALL DECKS AVERAGE VIEW
    // -------------------------------------------------------------
    let allData = analyticsTracker.cachedAllDecksAverage;
    if (fullFetch || !allData) {
      allData = await fetchAllDecksAverageData();
    }
    if (!allData) {
      allData = {
        hasData: false,
        isAllDecks: true,
        totalSessions: 0,
        deckCount: 0,
        totalDurationMs: 0,
        phases: DEFAULT_STAGE_BENCHMARKS.map((b) => ({ ...b }))
      };
    }

    const totalTrackedMs = allData.totalDurationMs || 0;
    const isPreview = totalTrackedMs <= 0;
    const sessCount = allData.totalSessions || 0;
    const deckCount = allData.deckCount || 0;
    const avgSessionMs = sessCount > 0 ? Math.round(totalTrackedMs / sessCount) : 0;
    const totalSlideRecords = allData.totalSlidesTracked || 0;
    const avgMs = (allData.avgPacePerSlideSeconds || 0) * 1000;

    if (analyticsOverviewTitle) {
      analyticsOverviewTitle.textContent = deckCount <= 1
        ? "Cross-deck overview (1 deck recorded)"
        : "Cross-deck overview";
    }
    if (analyticsScopeCaption) {
      analyticsScopeCaption.textContent = deckCount <= 1
        ? `${sessCount} session${sessCount === 1 ? "" : "s"} in 1 recorded deck · Additional decks will average automatically`
        : `${sessCount} sessions across ${deckCount} recorded decks`;
    }
    if (analyticsAllDecksNotice) {
      analyticsAllDecksNotice.innerHTML = deckCount <= 1
        ? `🌐 <strong>Single-deck dataset (${deckCount} deck, ${sessCount} session${sessCount === 1 ? "" : "s"}):</strong> Currently reflecting recorded sessions from 1 slide deck (${sessCount > 0 ? `${formatAnalyticsDuration(avgSessionMs)} avg / session` : "0m 00s"}). Additional decks will be combined here automatically as they are taught.`
        : `🌐 <strong>All Slide Sets Aggregate View (${deckCount} decks, ${sessCount} sessions):</strong> Showing cumulative stage distribution (${formatAnalyticsDuration(avgSessionMs)} avg per session) across all recorded slide decks.`;
    }

    if (analyticsTotalTime) {
      analyticsTotalTime.textContent = isPreview ? "0m 00s" : formatAnalyticsDuration(totalTrackedMs);
    }
    if (analyticsSessionCount) {
      analyticsSessionCount.textContent = sessCount > 0
        ? `Cumulative (${formatAnalyticsDuration(avgSessionMs)} avg/session · ${sessCount} session${sessCount === 1 ? "" : "s"} · ${deckCount} deck${deckCount === 1 ? "" : "s"})`
        : "0 sessions across 0 decks";
    }
    if (analyticsSlidesTracked) {
      analyticsSlidesTracked.textContent = `${totalSlideRecords} slide dwells`;
    }
    if (analyticsCurrentSlidePhase) {
      analyticsCurrentSlidePhase.textContent = deckCount <= 1
        ? `Logged across ${sessCount} session${sessCount === 1 ? "" : "s"} in 1 deck`
        : `Logged across ${sessCount} sessions in ${deckCount} decks`;
    }
    if (analyticsAvgPace) {
      analyticsAvgPace.textContent = formatAnalyticsDuration(avgMs);
    }
    if (analyticsPaceGuide) {
      analyticsPaceGuide.textContent = "Reference guide: 1m 30s – 3m 00s";
    }

    const isTargetView = analyticsTracker.viewMode === "target" || totalTrackedMs <= 0;
    if (chartModeActualBtn && chartModeTargetBtn) {
      chartModeActualBtn.classList.toggle("active", !isTargetView);
      chartModeTargetBtn.classList.toggle("active", isTargetView);
    }

    const chartHeading = document.getElementById("chartHeading");
    if (chartHeading) {
      chartHeading.textContent = "Actual vs planned allocation";
    }
    if (chartSubheading) {
      chartSubheading.textContent = isTargetView
        ? "Reference curriculum stage allocation across all lesson sets"
        : (deckCount <= 1
          ? `Stage distribution across ${sessCount} session${sessCount === 1 ? "" : "s"} in 1 recorded deck`
          : `Cross-deck stage distribution across ${sessCount} sessions in ${deckCount} decks`);
    }

    const phases = (allData.phases || allData.phaseBreakdown || DEFAULT_STAGE_BENCHMARKS).map((p) => {
      const targetPercentage = Number(p.targetPercentage ?? p.targetPercent ?? 0);
      const actualPercentage = Number(p.actualPercentage ?? p.actualPercent ?? 0);
      return {
        ...p,
        phaseKey: p.phaseKey || p.key,
        name: p.name || p.label,
        targetPercentage,
        actualPercentage,
        deltaPercentage: Math.round((actualPercentage - targetPercentage) * 10) / 10,
        actualDwellFormatted: p.actualDwellFormatted || p.formattedDwell || formatAnalyticsDuration(p.totalDwellMs || 0)
      };
    });

    renderDonutChart(phases, isTargetView, totalTrackedMs);
    handleSliceLeave(isTargetView, totalTrackedMs);
    // Render phase cards with isAllDecks = true (strictly no slide reference badges)
    renderPhaseCards(phases, totalTrackedMs, true);
    renderReflectiveInsights(phases, {
      totalTrackedMs,
      sessionCount: sessCount,
      deckCount,
      visitedSlides: totalSlideRecords,
      totalSlides: totalSlideRecords,
      avgPaceMs: avgMs,
      isAllDecks: true,
      scopeTitle: deckCount <= 1 ? "the 1 recorded deck" : `all ${deckCount} recorded decks`
    });
    return;
  }

  // -------------------------------------------------------------
  // CURRENT DECK VIEW
  // -------------------------------------------------------------
  let data = analyticsTracker.cachedAnalysis;
  if (fullFetch || !data) {
    data = await fetchDeckAnalyticsData(currentDeck?.id);
  }
  if (!data) {
    data = {
      hasData: false,
      deckId: currentDeck?.id,
      totalDurationMs: 0,
      phases: DEFAULT_STAGE_BENCHMARKS.map((b) => ({ ...b })),
      slides: []
    };
  }

  let activeInFlightMs = 0;
  if (analyticsTracker.active && analyticsTracker.slideEnterTime) {
    activeInFlightMs = Date.now() - analyticsTracker.slideEnterTime;
  }

  const currentSlide = analyticsTracker.currentSlideNum || (currentSlideIndex + 1);

  let totalTrackedMs = data.totalDurationMs || 0;
  totalTrackedMs += activeInFlightMs;
  Object.entries(analyticsTracker.dwells || {}).forEach(([sNum, ms]) => {
    const sMetric = data.slides?.find((s) => s.slideNumber === Number(sNum));
    const dbMs = sMetric ? sMetric.totalDwellMs : 0;
    if (ms > dbMs) {
      totalTrackedMs += (ms - dbMs);
    }
  });

  const isPreview = totalTrackedMs <= 0;
  const sessCount = (data.sessionCount || 0) + (analyticsTracker.active ? 1 : 0);
  const totalS = data.totalSlides || currentDeck?.slides?.length || 0;
  const visited = data.slides?.filter((s) => (s.totalDwellMs > 0 || analyticsTracker.dwells[s.slideNumber] > 0)).length || 0;
  const visitedPct = totalS > 0 ? Math.round((visited / totalS) * 100) : 0;

  if (analyticsOverviewTitle) {
    analyticsOverviewTitle.textContent = "Current deck overview";
  }
  if (analyticsScopeCaption) {
    analyticsScopeCaption.textContent = `${sessCount} session${sessCount === 1 ? "" : "s"} recorded · ${activeDeckTitle}`;
  }
  if (analyticsTotalTime) {
    analyticsTotalTime.textContent = isPreview ? "0m 00s" : formatAnalyticsDuration(totalTrackedMs);
  }
  if (analyticsSessionCount) {
    if (sessCount <= 0) {
      analyticsSessionCount.textContent = "0 sessions recorded";
    } else if (sessCount === 1) {
      analyticsSessionCount.textContent = "Latest session · 1 session recorded";
    } else {
      const avgSessMs = Math.round(totalTrackedMs / sessCount);
      analyticsSessionCount.textContent = `Cumulative · ${sessCount} sessions (${formatAnalyticsDuration(avgSessMs)} avg)`;
    }
  }
  if (analyticsSlidesTracked) {
    analyticsSlidesTracked.textContent = `${visited} / ${totalS}`;
  }
  if (analyticsCurrentSlidePhase) {
    const currentSlideInfo = data.slides?.find((s) => s.slideNumber === currentSlide);
    const stageLabel = currentSlideInfo ? currentSlideInfo.phaseName : "Ready";
    analyticsCurrentSlidePhase.textContent = `${visitedPct}% visited · Slide ${currentSlide}: ${stageLabel}`;
  }
  const avgMs = visited > 0 ? Math.round(totalTrackedMs / visited) : 0;
  if (analyticsAvgPace) {
    analyticsAvgPace.textContent = formatAnalyticsDuration(avgMs);
  }
  if (analyticsPaceGuide) {
    analyticsPaceGuide.textContent = "Reference guide: 1m 30s – 3m 00s";
  }
  if (analyticsSlideCountBadge) {
    analyticsSlideCountBadge.textContent = `${totalS} slides`;
  }

  updateAnalyticsButtonStatus(analyticsTracker.active);

  const computedPhases = (data.phases || DEFAULT_STAGE_BENCHMARKS).map((p) => {
    const targetPct = Number(p.targetPercentage ?? p.targetPercent ?? 0);
    if (isPreview) {
      return {
        ...p,
        actualDwellMs: 0,
        actualDwellFormatted: "0m 00s",
        actualPercentage: 0,
        targetPercentage: targetPct,
        deltaPercentage: Math.round((0 - targetPct) * 10) / 10
      };
    }
    let phaseDwell = p.actualDwellMs || 0;
    (p.slideNumbers || []).forEach((sNum) => {
      const localDwell = analyticsTracker.dwells[sNum] || 0;
      const sMetric = data.slides?.find((s) => s.slideNumber === sNum);
      const dbDwell = sMetric ? sMetric.totalDwellMs : 0;
      if (localDwell > dbDwell) {
        phaseDwell += (localDwell - dbDwell);
      }
      if (sNum === currentSlide && activeInFlightMs > 0) {
        phaseDwell += activeInFlightMs;
      }
    });

    const actualPct = totalTrackedMs > 0 ? Math.round((phaseDwell / totalTrackedMs) * 1000) / 10 : 0;
    return {
      ...p,
      actualDwellMs: phaseDwell,
      actualDwellFormatted: formatAnalyticsDuration(phaseDwell),
      actualPercentage: actualPct,
      targetPercentage: targetPct,
      deltaPercentage: Math.round((actualPct - targetPct) * 10) / 10
    };
  });

  const isTargetView = analyticsTracker.viewMode === "target" || totalTrackedMs <= 0;

  if (chartModeActualBtn && chartModeTargetBtn) {
    chartModeActualBtn.classList.toggle("active", !isTargetView);
    chartModeTargetBtn.classList.toggle("active", isTargetView);
  }

  const chartHeading = document.getElementById("chartHeading");
  if (chartHeading) {
    chartHeading.textContent = "Actual vs planned allocation";
  }
  if (chartSubheading) {
    chartSubheading.textContent = isTargetView
      ? `Reference curriculum target plan for ${activeDeckTitle}`
      : "Compare how recorded lesson time was distributed across stages";
  }

  renderDonutChart(computedPhases, isTargetView, totalTrackedMs);
  handleSliceLeave(isTargetView, totalTrackedMs);
  renderPhaseCards(computedPhases, totalTrackedMs, false);
  renderReflectiveInsights(computedPhases, {
    totalTrackedMs,
    sessionCount: sessCount,
    deckCount: 1,
    visitedSlides: visited,
    totalSlides: totalS,
    avgPaceMs: avgMs,
    isAllDecks: false,
    scopeTitle: activeDeckTitle
  });

  const updatedSlides = (data.slides || []).map((s) => {
    let dwell = s.totalDwellMs || 0;
    const localDwell = analyticsTracker.dwells[s.slideNumber] || 0;
    if (localDwell > dwell) dwell = localDwell;
    if (s.slideNumber === currentSlide && activeInFlightMs > 0) dwell += activeInFlightMs;

    return {
      ...s,
      totalDwellMs: dwell,
      formattedDwell: formatAnalyticsDuration(dwell),
      visitCount: (s.visitCount || 0) + (analyticsTracker.dwells[s.slideNumber] ? 1 : 0)
    };
  });

  renderSlideDwellTable(updatedSlides, currentSlide);
}

async function handleResetDeckAnalytics() {
  if (!currentDeck?.id) return;
  const deckTitle = currentDeck.name || currentDeck.id;
  const confirmed = window.confirm(
    `Are you sure you want to reset analytics for "${deckTitle}"?\n\nAll tracking sessions for this slide set will be safely archived to a JSON backup file before being cleared.`
  );
  if (!confirmed) return;

  try {
    const res = await fetch(`/api/analytics/deck/${encodeURIComponent(currentDeck.id)}/reset`, {
      method: "POST"
    });
    const result = await res.json();
    if (result.success) {
      analyticsTracker.dwells = {};
      analyticsTracker.cachedAnalysis = null;
      analyticsTracker.cachedAllDecksAverage = null;
      setAnalyticsNotice(
        `✅ Analytics safely archived (${result.archiveFilename || "snapshot"}) and reset for this deck.`,
        "success"
      );
      await refreshAnalyticsModalViews(true);
    } else {
      setAnalyticsNotice(`⚠️ ${result.error || "Failed to reset analytics."}`, "error");
    }
  } catch (err) {
    setAnalyticsNotice(`⚠️ Reset error: ${err.message}`, "error");
  }
}

async function handleDeleteLatestSession() {
  if (!currentDeck?.id) return;
  const deckTitle = currentDeck.name || currentDeck.id;
  const confirmed = window.confirm(
    `Delete the most recent tracking session for "${deckTitle}"?\n\nThis cannot be undone.`
  );
  if (!confirmed) return;

  try {
    const res = await fetch(`/api/analytics/deck/${encodeURIComponent(currentDeck.id)}/latest`, {
      method: "DELETE"
    });
    const result = await res.json();
    if (result.success) {
      analyticsTracker.dwells = {};
      analyticsTracker.cachedAnalysis = null;
      analyticsTracker.cachedAllDecksAverage = null;
      setAnalyticsNotice(
        `🗑️ Latest session deleted. ${result.remainingSessionsCount} session(s) remaining for this slide set.`,
        "success"
      );
      await refreshAnalyticsModalViews(true);
    } else {
      setAnalyticsNotice(`⚠️ ${result.message || result.error || "No session found to delete."}`, "info");
    }
  } catch (err) {
    setAnalyticsNotice(`⚠️ Delete error: ${err.message}`, "error");
  }
}

function triggerAnalyticsExport(format = "json", scope = "current") {
  const deckId = scope === "current" && currentDeck?.id ? currentDeck.id : "all";
  const url = `/api/analytics/export?deckId=${encodeURIComponent(deckId)}&format=${encodeURIComponent(format)}`;
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (analyticsExportMenu) analyticsExportMenu.classList.add("hidden");
  setAnalyticsNotice(
    `📥 Exporting ${scope === "current" ? "current slide set" : "all slide sets"} analytics (${format.toUpperCase()})...`,
    "success"
  );
}


/* ==========================================================================
   Dual-Screen PowerPoint-Style Presenter View & Persistent Presenter Notes
   ========================================================================== */

function getSlideNotesText(slide) {
  if (!slide) return "";
  if (typeof slide.speakerNotes === "string") return slide.speakerNotes;
  if (typeof slide.notes === "string") return slide.notes;
  return "";
}

function getLocalNotesStorageKey(deckId) {
  return `vibe_deck_presenter_notes_${deckId}`;
}

function readLocalNotesMap(deckId) {
  if (!deckId || typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(getLocalNotesStorageKey(deckId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalNotesMap(deckId, notesMap) {
  if (!deckId || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(getLocalNotesStorageKey(deckId), JSON.stringify(notesMap || {}));
  } catch { }
}

function syncLocalNotesCacheFromDeck(deck) {
  if (!deck?.id || !Array.isArray(deck.slides)) return;
  const nextMap = {};
  deck.slides.forEach((slide) => {
    const text = getSlideNotesText(slide);
    if (text || slide.notesUpdatedAt) {
      nextMap[String(slide.number)] = {
        text,
        updatedAt: slide.notesUpdatedAt || new Date().toISOString()
      };
    }
  });
  writeLocalNotesMap(deck.id, nextMap);
}

function parseTimestampMs(iso) {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function hydrateDeckNotes(deck) {
  if (!deck?.id || !Array.isArray(deck.slides)) return;
  const localMap = readLocalNotesMap(deck.id);

  // Layer 1: Merge localStorage notes when newer than manifest or when manifest is empty
  deck.slides.forEach((slide) => {
    const key = String(slide.number);
    const localEntry = localMap[key];
    const manifestText = getSlideNotesText(slide);
    if (localEntry && typeof localEntry.text === "string") {
      const localTs = parseTimestampMs(localEntry.updatedAt);
      const manifestTs = parseTimestampMs(slide.notesUpdatedAt);
      const shouldPreferLocal =
        (localTs > manifestTs) ||
        (!manifestText && localEntry.text.length > 0 && manifestTs === 0);
      if (shouldPreferLocal) {
        slide.speakerNotes = localEntry.text;
        slide.notes = localEntry.text;
        if (localEntry.updatedAt) slide.notesUpdatedAt = localEntry.updatedAt;
      }
    }
  });

  // Layer 2: Background merge from Cloud Firestore when authenticated
  const targetDeckId = deck.id;
  if (
    typeof window !== "undefined" &&
    window.FirebaseBridge?.isUserAuthorized?.() &&
    typeof window.FirebaseBridge?.getFirestoreDeckNotes === "function"
  ) {
    window.FirebaseBridge.getFirestoreDeckNotes(targetDeckId)
      .then((cloudMap) => {
        if (!cloudMap || !currentDeck || currentDeck.id !== targetDeckId) return;
        let activeSlideUpdated = false;
        const mergedLocal = readLocalNotesMap(targetDeckId);

        currentDeck.slides.forEach((slide, idx) => {
          const key = String(slide.number);
          const dirtyKey = `${targetDeckId}::${slide.number}`;
          if (presenterNotesDirtyKeys.has(dirtyKey)) return;

          const cloudEntry = cloudMap[key];
          if (!cloudEntry || typeof cloudEntry.speakerNotes !== "string") return;

          const cloudTs = parseTimestampMs(cloudEntry.updatedAt);
          const currentTs = parseTimestampMs(slide.notesUpdatedAt);
          const currentText = getSlideNotesText(slide);
          if (cloudTs > currentTs || (!currentText && cloudEntry.speakerNotes.length > 0 && currentTs === 0)) {
            slide.speakerNotes = cloudEntry.speakerNotes;
            slide.notes = cloudEntry.speakerNotes;
            slide.notesUpdatedAt = cloudEntry.updatedAt || slide.notesUpdatedAt;
            mergedLocal[key] = {
              text: cloudEntry.speakerNotes,
              updatedAt: cloudEntry.updatedAt || new Date().toISOString()
            };
            if (idx === currentSlideIndex) {
              activeSlideUpdated = true;
            }
          }
        });

        writeLocalNotesMap(targetDeckId, mergedLocal);
        if (activeSlideUpdated) {
          renderCurrentSlideNotes();
        }
        if (dualPresenterViewActive) {
          renderPresenterFilmstrip();
        }
      })
      .catch(() => { });
  }
}

function setNotesSaveStatus(state, label) {
  const pills = [pvNotesSaveStatus, normalNotesSaveStatus].filter(Boolean);
  pills.forEach((pill) => {
    pill.classList.remove("is-saved", "is-saving", "is-local");
    if (state === "saving") pill.classList.add("is-saving");
    else if (state === "local") pill.classList.add("is-local");
    else pill.classList.add("is-saved");
    pill.textContent = label;
  });
}

function formatNotesMetaSummary(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "No notes yet";
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const estSeconds = Math.max(5, Math.round((words / 135) * 60));
  const mins = Math.floor(estSeconds / 60);
  const secs = estSeconds % 60;
  const durStr = mins > 0 ? `~${mins}m ${String(secs).padStart(2, "0")}s spoken` : `~${secs}s spoken`;
  return `${words} ${words === 1 ? "word" : "words"} · ${durStr}`;
}

function updateNotesIndicatorsForCurrentSlide(text) {
  const summary = formatNotesMetaSummary(text);
  if (pvNotesMeta) pvNotesMeta.textContent = summary;
  if (normalNotesMeta) normalNotesMeta.textContent = summary;

  const hasNotes = String(text || "").trim().length > 0;
  if (normalNotesIndicatorDot) {
    normalNotesIndicatorDot.classList.toggle("hidden", !hasNotes);
  }

  // Update active filmstrip note indicator dot without full re-render
  if (presenterFilmstrip) {
    const activeThumb = presenterFilmstrip.querySelector?.(`.pv-filmstrip-item[data-slide-index="${currentSlideIndex}"]`);
    if (activeThumb) {
      let dot = activeThumb.querySelector(".pv-filmstrip-note-dot");
      if (hasNotes && !dot) {
        dot = document.createElement("span");
        dot.className = "pv-filmstrip-note-dot";
        dot.title = "Has presenter notes";
        activeThumb.appendChild(dot);
      } else if (!hasNotes && dot) {
        dot.remove();
      }
    }
  }
}

function renderCurrentSlideNotes() {
  if (!currentDeck?.slides?.[currentSlideIndex]) return;
  const slide = currentDeck.slides[currentSlideIndex];
  const slideLabel = `Slide ${slide.number || currentSlideIndex + 1}`;
  const notesText = getSlideNotesText(slide);

  if (pvNotesSlideBadge) pvNotesSlideBadge.textContent = slideLabel;
  if (normalNotesSlideBadge) normalNotesSlideBadge.textContent = slideLabel;

  if (presenterNotesTextarea && presenterNotesTextarea.value !== notesText) {
    presenterNotesTextarea.value = notesText;
  }
  if (normalNotesTextarea && normalNotesTextarea.value !== notesText) {
    normalNotesTextarea.value = notesText;
  }

  updateNotesIndicatorsForCurrentSlide(notesText);
  const dirtyKey = `${currentDeck.id}::${slide.number}`;
  if (!presenterNotesDirtyKeys.has(dirtyKey)) {
    setNotesSaveStatus("saved", "Saved");
  }
}

async function persistPresenterNotesJob(deckId, slideNumber, notesText) {
  if (!deckId || !Number.isInteger(Number(slideNumber))) return;
  const jobKey = `${deckId}::${slideNumber}`;
  presenterNotesPendingPayloads.delete(jobKey);

  let persistedToServer = false;
  let persistedToCloud = false;

  if (typeof fetch === "function") {
    try {
      const res = await fetch(
        `/api/decks/${encodeURIComponent(deckId)}/slides/${encodeURIComponent(slideNumber)}/notes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ speakerNotes: notesText })
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        persistedToServer = data.persistedToDisk !== false;
      }
    } catch (err) {
      console.warn("[Presenter Notes] Server save skipped or failed:", err?.message || err);
    }
  }

  if (
    typeof window !== "undefined" &&
    window.FirebaseBridge?.isUserAuthorized?.() &&
    typeof window.FirebaseBridge?.saveFirestoreSlideNotes === "function"
  ) {
    try {
      const cloudRes = await window.FirebaseBridge.saveFirestoreSlideNotes(deckId, slideNumber, notesText);
      if (cloudRes) persistedToCloud = true;
    } catch (err) {
      console.warn("[Presenter Notes] Firestore save warning:", err?.message || err);
    }
  }

  // Only clear dirty flag & update badge if no newer edit arrived while saving
  if (!presenterNotesPendingPayloads.has(jobKey)) {
    presenterNotesDirtyKeys.delete(jobKey);
    const activeSlide = currentDeck?.slides?.[currentSlideIndex];
    if (currentDeck?.id === deckId && Number(activeSlide?.number) === Number(slideNumber)) {
      if (persistedToServer && persistedToCloud) {
        setNotesSaveStatus("saved", "Saved & synced");
      } else if (persistedToServer) {
        setNotesSaveStatus("saved", "Saved");
      } else if (persistedToCloud) {
        setNotesSaveStatus("saved", "Cloud synced");
      } else {
        setNotesSaveStatus("local", "Saved locally");
      }
    }
  }
}

function flushPendingNotesSaves() {
  for (const [jobKey, timer] of presenterNotesSaveTimers.entries()) {
    clearTimeout(timer);
    presenterNotesSaveTimers.delete(jobKey);
    const payload = presenterNotesPendingPayloads.get(jobKey);
    if (payload) {
      persistPresenterNotesJob(payload.deckId, payload.slideNumber, payload.notesText);
    }
  }
}

function handlePresenterNotesInput(newText, sourceTextarea = null) {
  if (!currentDeck?.slides?.[currentSlideIndex]) return;
  const slide = currentDeck.slides[currentSlideIndex];
  const deckId = currentDeck.id;
  const slideNumber = Number(slide.number) || currentSlideIndex + 1;
  const normalized = String(newText ?? "").replace(/\r\n/g, "\n");
  const nowIso = new Date().toISOString();

  slide.speakerNotes = normalized;
  slide.notes = normalized;
  slide.notesUpdatedAt = nowIso;

  // Mirror across Presenter View & Standard View textareas
  if (presenterNotesTextarea && sourceTextarea !== presenterNotesTextarea) {
    presenterNotesTextarea.value = normalized;
  }
  if (normalNotesTextarea && sourceTextarea !== normalNotesTextarea) {
    normalNotesTextarea.value = normalized;
  }

  // Layer 1: Immediate localStorage write-through
  const localMap = readLocalNotesMap(deckId);
  localMap[String(slideNumber)] = { text: normalized, updatedAt: nowIso };
  writeLocalNotesMap(deckId, localMap);

  updateNotesIndicatorsForCurrentSlide(normalized);
  setNotesSaveStatus("saving", "Saving…");

  // Layer 2 & 3: Debounced save to Express manifest API + Cloud Firestore
  const jobKey = `${deckId}::${slideNumber}`;
  presenterNotesDirtyKeys.add(jobKey);
  presenterNotesPendingPayloads.set(jobKey, { deckId, slideNumber, notesText: normalized });

  if (presenterNotesSaveTimers.has(jobKey)) {
    clearTimeout(presenterNotesSaveTimers.get(jobKey));
  }
  const timerId = setTimeout(() => {
    presenterNotesSaveTimers.delete(jobKey);
    const payload = presenterNotesPendingPayloads.get(jobKey);
    if (payload) {
      persistPresenterNotesJob(payload.deckId, payload.slideNumber, payload.notesText);
    }
  }, 450);
  presenterNotesSaveTimers.set(jobKey, timerId);
}

function setPresenterNotesFontSize(px) {
  presenterNotesFontSize = clamp(Math.round(Number(px) || 18), 13, 32);
  if (document.body?.style?.setProperty) {
    document.body.style.setProperty("--pv-notes-font-size", `${presenterNotesFontSize}px`);
  }
  if (pvNotesFontSizeLabel) {
    pvNotesFontSizeLabel.textContent = `${presenterNotesFontSize}px`;
  }
  try {
    localStorage.setItem(PRESENTER_NOTES_FONT_KEY, String(presenterNotesFontSize));
  } catch { }
}

function insertPresenterNoteCue(cueText) {
  if (!presenterNotesTextarea || !cueText) return;
  const current = presenterNotesTextarea.value || "";
  const needsNewline = current.length > 0 && !current.endsWith("\n");
  const insertion = `${needsNewline ? "\n" : ""}${cueText}`;
  const start = typeof presenterNotesTextarea.selectionStart === "number"
    ? presenterNotesTextarea.selectionStart
    : current.length;
  const end = typeof presenterNotesTextarea.selectionEnd === "number"
    ? presenterNotesTextarea.selectionEnd
    : current.length;
  const prefix = current.slice(0, start);
  const suffix = current.slice(end);
  const smartInsert = prefix.length > 0 && !prefix.endsWith("\n") ? `\n${cueText}` : cueText;
  const updated = `${prefix}${smartInsert}${suffix}`;
  presenterNotesTextarea.value = updated;
  presenterNotesTextarea.focus?.();
  const caretPos = prefix.length + smartInsert.length;
  try {
    presenterNotesTextarea.setSelectionRange?.(caretPos, caretPos);
  } catch { }
  handlePresenterNotesInput(updated, presenterNotesTextarea);
}

function toggleReadPresenterNotesAloud() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (isReadingPresenterNotes && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    isReadingPresenterNotes = false;
    pvReadNotesBtn?.classList.remove("is-speaking");
    return;
  }
  const slide = currentDeck?.slides?.[currentSlideIndex];
  const notesText = getSlideNotesText(slide).trim();
  if (!notesText) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(notesText);
    utterance.rate = 1.0;
    utterance.onend = () => {
      isReadingPresenterNotes = false;
      pvReadNotesBtn?.classList.remove("is-speaking");
    };
    utterance.onerror = () => {
      isReadingPresenterNotes = false;
      pvReadNotesBtn?.classList.remove("is-speaking");
    };
    isReadingPresenterNotes = true;
    pvReadNotesBtn?.classList.add("is-speaking");
    window.speechSynthesis.speak(utterance);
  } catch {
    isReadingPresenterNotes = false;
  }
}

function toggleNormalNotesDrawer(forceOpen) {
  if (isPresentationWindow) return;
  normalNotesDrawerOpen = typeof forceOpen === "boolean" ? forceOpen : !normalNotesDrawerOpen;
  normalNotesDrawer?.classList.toggle("hidden", !normalNotesDrawerOpen);
  normalNotesToggleBtn?.setAttribute("aria-expanded", String(normalNotesDrawerOpen));
  if (normalNotesDrawerOpen) {
    renderCurrentSlideNotes();
    normalNotesTextarea?.focus?.();
  }
}

/* --- PowerPoint Presenter View Timer & Wall Clock --- */

function formatPresenterElapsed(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getCurrentPresenterElapsedMs() {
  if (presenterTimerRunning && presenterTimerStartedAt !== null) {
    return presenterTimerElapsedMs + (Date.now() - presenterTimerStartedAt);
  }
  return presenterTimerElapsedMs;
}

function updatePresenterTimerDisplay() {
  if (pvTimerDisplay) {
    pvTimerDisplay.textContent = formatPresenterElapsed(getCurrentPresenterElapsedMs());
    pvTimerDisplay.classList.toggle("is-paused", !presenterTimerRunning && presenterTimerElapsedMs > 0);
  }
  if (pvTimerToggleBtn) {
    pvTimerToggleBtn.textContent = presenterTimerRunning ? "⏸" : "▶";
    pvTimerToggleBtn.setAttribute("title", presenterTimerRunning ? "Pause timer" : "Resume timer");
    pvTimerToggleBtn.setAttribute("aria-label", presenterTimerRunning ? "Pause presentation timer" : "Resume presentation timer");
  }
}

function updatePresenterClockDisplay() {
  if (!pvClockDisplay) return;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  pvClockDisplay.textContent = `${hh}:${mm}`;
}

function ensurePresenterClockTicker() {
  updatePresenterClockDisplay();
  updatePresenterTimerDisplay();
  if (!presenterClockInterval) {
    presenterClockInterval = setInterval(() => {
      updatePresenterClockDisplay();
      if (presenterTimerRunning) updatePresenterTimerDisplay();
    }, 1000);
  }
}

function startPresenterTimer() {
  if (!presenterTimerRunning) {
    presenterTimerStartedAt = Date.now();
    presenterTimerRunning = true;
  }
  ensurePresenterClockTicker();
}

function pausePresenterTimer() {
  if (presenterTimerRunning && presenterTimerStartedAt !== null) {
    presenterTimerElapsedMs += Date.now() - presenterTimerStartedAt;
    presenterTimerStartedAt = null;
    presenterTimerRunning = false;
  }
  updatePresenterTimerDisplay();
}

function togglePresenterTimer() {
  if (presenterTimerRunning) pausePresenterTimer();
  else startPresenterTimer();
}

function resetPresenterTimer() {
  presenterTimerElapsedMs = 0;
  presenterTimerStartedAt = presenterTimerRunning ? Date.now() : null;
  updatePresenterTimerDisplay();
}

/* --- Next Slide / Next Build Preview & Filmstrip --- */

function getNextPresenterPreview(deck = currentDeck, slideIdx = currentSlideIndex, buildStep = currentMediaBuildStep) {
  if (!deck?.slides?.length) return { kind: "end" };
  const slide = deck.slides[slideIdx];
  if (!slide) return { kind: "end" };

  // 1. Check if current slide still has unshown progressive build steps
  const buildSteps = getStageBuildSteps(slide);
  if (buildSteps.length > 0 && buildStep < buildSteps.length) {
    const nextBuild = buildSteps[buildStep];
    const stepNum = buildStep + 1;
    return {
      kind: "build",
      stepNumber: stepNum,
      totalSteps: buildSteps.length,
      imageUrl: nextBuild?.imageUrl || nextBuild?.posterUrl || slide.imageUrl || "",
      title: nextBuild?.label || `Build step ${stepNum}`,
      badge: nextBuild?.kind === "video" ? "▶ Next: Video" : `Build ${stepNum}/${buildSteps.length}`,
      metaLabel: `Step ${stepNum} of ${buildSteps.length}`
    };
  }

  // 2. Otherwise find the next visible slide (skipping hidden slides)
  let skippedHiddenCount = 0;
  for (let i = slideIdx + 1; i < deck.slides.length; i++) {
    const candidate = deck.slides[i];
    if (candidate?.hidden) {
      skippedHiddenCount++;
      continue;
    }
    const candidateBuilds = getStageBuildSteps(candidate);
    const previewImg = candidateBuilds.length > 0
      ? (candidateBuilds[0].imageUrl || candidateBuilds[0].posterUrl || candidate.imageUrl || "")
      : (candidate.imageUrl || "");
    let badge = "";
    if (skippedHiddenCount > 0) {
      badge = `Skipping ${skippedHiddenCount} hidden`;
    } else if (candidate.webEmbed?.url) {
      badge = "Interactive";
    } else if (candidate.interactiveType === "question_reveal" || candidate.interactiveType === "starter_qa_grid") {
      badge = "Click-to-Reveal";
    }
    return {
      kind: "slide",
      slideIndex: i,
      slideNumber: candidate.number || i + 1,
      imageUrl: previewImg,
      title: candidate.title || `Slide ${candidate.number || i + 1}`,
      skippedHiddenCount,
      badge,
      metaLabel: `Slide ${candidate.number || i + 1}`
    };
  }

  return { kind: "end" };
}

function renderPresenterNextPreview() {
  const preview = getNextPresenterPreview();

  if (preview.kind === "end") {
    if (pvNextSlideLabel) pvNextSlideLabel.textContent = "Up Next";
    if (pvNextSlideMeta) pvNextSlideMeta.textContent = "End";
    if (pvNextSlideImg) pvNextSlideImg.classList.add("hidden");
    if (pvNextSlideEndState) pvNextSlideEndState.classList.remove("hidden");
    if (pvNextSlideBadge) pvNextSlideBadge.classList.add("hidden");
    if (pvNextSlideTitle) pvNextSlideTitle.textContent = "Final slide in this lesson";
    if (pvNextSlidePreviewBtn) pvNextSlidePreviewBtn.disabled = true;
    return;
  }

  if (pvNextSlidePreviewBtn) pvNextSlidePreviewBtn.disabled = false;
  if (pvNextSlideEndState) pvNextSlideEndState.classList.add("hidden");
  if (pvNextSlideLabel) {
    pvNextSlideLabel.textContent = preview.kind === "build" ? "Next Build Step" : "Next Slide";
  }
  if (pvNextSlideMeta) pvNextSlideMeta.textContent = preview.metaLabel;
  if (pvNextSlideImg) {
    if (preview.imageUrl) {
      pvNextSlideImg.src = preview.imageUrl;
      pvNextSlideImg.alt = preview.title;
      pvNextSlideImg.classList.remove("hidden");
    } else {
      pvNextSlideImg.classList.add("hidden");
    }
  }
  if (pvNextSlideBadge) {
    if (preview.badge) {
      pvNextSlideBadge.textContent = preview.badge;
      pvNextSlideBadge.classList.remove("hidden");
    } else {
      pvNextSlideBadge.classList.add("hidden");
    }
  }
  if (pvNextSlideTitle) pvNextSlideTitle.textContent = preview.title;
}

function advanceFromNextPreviewCard() {
  const preview = getNextPresenterPreview();
  if (preview.kind === "build") {
    advanceMediaBuildStep();
  } else if (preview.kind === "slide") {
    renderSlide(preview.slideIndex);
  }
}

function renderPresenterFilmstrip() {
  if (!presenterFilmstrip || !currentDeck?.slides) return;
  presenterFilmstrip.innerHTML = "";

  currentDeck.slides.forEach((slide, idx) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = `pv-filmstrip-item${idx === currentSlideIndex ? " is-current" : ""}${slide.hidden ? " is-hidden-slide" : ""}`;
    item.setAttribute("role", "listitem");
    item.dataset.slideIndex = String(idx);
    const notesText = getSlideNotesText(slide).trim();
    item.title = `Slide ${slide.number || idx + 1}: ${slide.title || ""}${slide.hidden ? " (Hidden from audience)" : ""}${notesText ? " · Has notes" : ""}`;
    item.setAttribute("aria-label", item.title);

    const img = document.createElement("img");
    img.src = slide.imageUrl || "";
    img.alt = "";
    img.loading = "lazy";
    item.appendChild(img);

    const num = document.createElement("span");
    num.className = "pv-filmstrip-num";
    num.textContent = String(idx + 1);
    item.appendChild(num);

    if (slide.hidden) {
      const hiddenBadge = document.createElement("span");
      hiddenBadge.className = "pv-filmstrip-hidden-badge";
      hiddenBadge.textContent = "⊘";
      hiddenBadge.title = "Hidden from audience display";
      item.appendChild(hiddenBadge);
    }

    if (notesText) {
      const dot = document.createElement("span");
      dot.className = "pv-filmstrip-note-dot";
      dot.title = "Has presenter notes";
      item.appendChild(dot);
    }

    item.addEventListener("click", () => {
      renderSlide(idx);
    });

    presenterFilmstrip.appendChild(item);
  });

  scrollActiveFilmstripItemIntoView();
}

function scrollActiveFilmstripItemIntoView() {
  if (!presenterFilmstrip) return;
  const items = presenterFilmstrip.querySelectorAll?.(".pv-filmstrip-item") || [];
  items.forEach((el, idx) => {
    el.classList.toggle("is-current", idx === currentSlideIndex);
    if (idx === currentSlideIndex && typeof el.scrollIntoView === "function") {
      try {
        el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      } catch { }
    }
  });
}

function setPresenterFilmstripVisible(visible) {
  presenterFilmstripVisible = Boolean(visible);
  document.body?.classList?.toggle("pv-filmstrip-hidden", !presenterFilmstripVisible);
  pvFilmstripToggleBtn?.classList?.toggle("is-active", presenterFilmstripVisible);
  pvFilmstripToggleBtn?.setAttribute("aria-pressed", String(presenterFilmstripVisible));
  try {
    localStorage.setItem(PRESENTER_FILMSTRIP_KEY, presenterFilmstripVisible ? "1" : "0");
  } catch { }
}

/* --- Audience Screen Blank (PowerPoint B / W) --- */

function applyAudienceBlankOverlay(mode = "none") {
  audienceBlankMode = mode === "black" || mode === "white" ? mode : "none";
  if (!audienceBlankOverlay) return;
  if (isPresentationWindow) {
    audienceBlankOverlay.classList.toggle("hidden", audienceBlankMode === "none");
    audienceBlankOverlay.classList.toggle("is-white", audienceBlankMode === "white");
  }
}

function setAudienceBlankMode(mode = "none", { broadcast = true } = {}) {
  const normalized = mode === "black" || mode === "white" ? mode : "none";
  audienceBlankMode = normalized;

  if (pvBlackScreenBtn) {
    const isBlanked = normalized !== "none";
    pvBlackScreenBtn.classList.toggle("is-active", isBlanked);
    pvBlackScreenBtn.setAttribute("aria-pressed", String(isBlanked));
  }

  if (pvBlankedNotice) {
    pvBlankedNotice.classList.toggle("hidden", !dualPresenterViewActive || normalized === "none");
    if (pvBlankedNoticeText && normalized !== "none") {
      const label = normalized === "white" ? "White Screen" : "Black Screen";
      pvBlankedNoticeText.textContent = `Audience display is blanked (${label}) — Click or press B to resume`;
    }
  }

  if (broadcast && !isPresentationWindow) {
    broadcastSlideshowMessage({
      type: "SCREEN_BLANK",
      mode: normalized
    });
  }
}

function toggleAudienceBlankMode(targetMode = "black") {
  const nextMode = audienceBlankMode === targetMode ? "none" : targetMode;
  setAudienceBlankMode(nextMode, { broadcast: true });
}

/* --- Dual-Screen Detection & Presenter View Lifecycle --- */

function setPresenterAutoOpenPreference(enabled) {
  presenterAutoOpenOnDualScreen = Boolean(enabled);
  if (pvAutoOpenCheckbox) pvAutoOpenCheckbox.checked = presenterAutoOpenOnDualScreen;
  if (dualScreenAutoCheckbox) dualScreenAutoCheckbox.checked = presenterAutoOpenOnDualScreen;
  try {
    localStorage.setItem(PRESENTER_AUTO_OPEN_KEY, presenterAutoOpenOnDualScreen ? "1" : "0");
  } catch { }
}

function detectExternalDisplay() {
  if (isPresentationWindow) return false;
  const extended = Boolean(typeof window !== "undefined" && window.screen?.isExtended);
  isExternalDisplayDetected = extended;
  updateDualScreenPresenceUI();
  return extended;
}

function setAudienceWindowConnected(connected) {
  if (isPresentationWindow) return;
  const wasConnected = isAudienceWindowConnected;
  isAudienceWindowConnected = Boolean(connected);
  if (isAudienceWindowConnected && !wasConnected) {
    dualScreenBannerDismissed = false;
  }
  updateDualScreenPresenceUI();
}

function updateDualScreenPresenceUI() {
  if (isPresentationWindow) return;
  const hasLiveAudience = Boolean(isAudienceWindowConnected || (presentationWindowRef && !presentationWindowRef.closed));
  const hasDualScreenContext = hasLiveAudience || isExternalDisplayDetected;

  if (presenterViewBtn) {
    presenterViewBtn.classList.toggle("has-dual-screen", hasDualScreenContext);
    presenterViewBtn.classList.toggle("is-active", dualPresenterViewActive);
    presenterViewBtn.setAttribute("aria-pressed", String(dualPresenterViewActive));
    presenterViewBtn.setAttribute(
      "title",
      hasLiveAudience
        ? "Switch laptop window into PowerPoint-style Presenter View (2nd screen live · Shift+P)"
        : isExternalDisplayDetected
          ? "Presenter View with notes & next slide (2nd display detected · Shift+P)"
          : "Presenter View with speaker notes & next slide preview (Shift+P)"
    );
  }
  if (presenterViewDualDot) {
    presenterViewDualDot.classList.toggle("hidden", !hasDualScreenContext);
  }

  // Show dual-screen option banner on laptop when showing across 2 screens and not already in Presenter View
  const shouldShowPromptBanner =
    !dualPresenterViewActive &&
    !dualScreenBannerDismissed &&
    (hasLiveAudience || isExternalDisplayDetected);

  if (dualScreenPromptBar) {
    dualScreenPromptBar.classList.toggle("hidden", !shouldShowPromptBanner);
  }
  if (dualScreenPromptText && shouldShowPromptBanner) {
    dualScreenPromptText.innerHTML = hasLiveAudience
      ? "<strong>Live on 2nd Screen</strong> — Switch this laptop window into Presenter View for speaker notes, timer &amp; next slide preview."
      : "<strong>2nd Display Detected</strong> — Open Presenter View on your laptop for speaker notes, timer &amp; synced audience projection.";
  }

  // Update Presenter View top bar connection status & action buttons
  if (pvConnectionPill && pvConnectionText) {
    pvConnectionPill.classList.toggle("is-live", hasLiveAudience);
    pvConnectionPill.classList.toggle("is-standby", !hasLiveAudience);
    pvConnectionText.textContent = hasLiveAudience
      ? "Live on 2nd Screen"
      : isExternalDisplayDetected
        ? "2nd Screen Ready"
        : "Laptop Presenter Mode";
  }
  if (pvLaunchAudienceBtn && pvLaunchAudienceBtnText) {
    pvLaunchAudienceBtnText.textContent = hasLiveAudience
      ? "Focus 2nd Screen"
      : "Project to 2nd Screen";
    pvLaunchAudienceBtn.classList.toggle("pv-top-btn-accent", !hasLiveAudience);
  }
  if (pvEndSlideshowBtn) {
    pvEndSlideshowBtn.classList.toggle("hidden", !hasLiveAudience && !isSlideshowActive());
  }
}

function updatePresenterStageUI() {
  if (!currentDeck?.slides) return;
  const slide = currentDeck.slides[currentSlideIndex];
  const total = currentDeck.slides.length;

  if (pvDeckTitle) {
    const title = currentDeck.title || currentDeck.id || "";
    pvDeckTitle.textContent = title;
    pvDeckTitle.title = title;
  }
  if (pvCurrentSlideNum) pvCurrentSlideNum.textContent = String(currentSlideIndex + 1);
  if (pvTotalSlidesNum) pvTotalSlidesNum.textContent = String(total);
  if (pvCurrentSlideTitle) {
    pvCurrentSlideTitle.textContent = slide?.title || `Slide ${currentSlideIndex + 1}`;
  }
  if (pvSlideHiddenTag) {
    pvSlideHiddenTag.classList.toggle("hidden", !slide?.hidden);
  }
  if (pvPrevSlideBtn && prevBtn) pvPrevSlideBtn.disabled = prevBtn.disabled;
  if (pvNextSlideBtn && nextBtn) pvNextSlideBtn.disabled = nextBtn.disabled;

  if (pvCognitivePill && pvCognitiveText) {
    const rag = getRagStatus(slide?.cognitiveGuide);
    pvCognitivePill.classList.remove("rag-low", "rag-medium", "rag-high");
    pvCognitivePill.classList.add(rag.class);
    pvCognitiveText.textContent = slide?.cognitiveGuide
      ? `~${slide.cognitiveGuide.timeGuideDisplay}`
      : "~30–45s";
    pvCognitivePill.setAttribute(
      "title",
      slide?.cognitiveGuide
        ? `Cognitive Load: ${rag.label} (~${slide.cognitiveGuide.timeGuideDisplay}, VCI: ${slide.cognitiveGuide.vciScore})`
        : "Current slide cognitive processing estimate"
    );
  }

  if (pvBlankedNotice) {
    pvBlankedNotice.classList.toggle("hidden", !dualPresenterViewActive || audienceBlankMode === "none");
  }

  updateDualScreenPresenceUI();
  renderPresenterNextPreview();
  renderCurrentSlideNotes();
  scrollActiveFilmstripItemIntoView();
}

function enterDualPresenterView({ startTimer = true } = {}) {
  if (isPresentationWindow) return false;
  dualPresenterViewActive = true;
  document.body.classList.add("dual-presenter-view");
  presenterTopBar?.classList.remove("hidden");
  presenterSidePane?.classList.remove("hidden");
  presenterStageControls?.classList.remove("hidden");
  presenterFilmstrip?.classList.remove("hidden");
  dualScreenPromptBar?.classList.add("hidden");
  normalNotesDrawer?.classList.add("hidden");
  normalNotesDrawerOpen = false;
  normalNotesToggleBtn?.setAttribute("aria-expanded", "false");

  setPresenterFilmstripVisible(presenterFilmstripVisible);
  setPresenterNotesFontSize(presenterNotesFontSize);
  ensurePresenterClockTicker();
  if (startTimer && !presenterTimerRunning && presenterTimerElapsedMs === 0) {
    startPresenterTimer();
  }

  if (currentDeck?.slides?.[currentSlideIndex]) {
    updateStageControls(currentDeck.slides[currentSlideIndex]);
  }
  renderPresenterFilmstrip();
  updatePresenterStageUI();
  requestAnimationFrame(() => {
    if (typeof syncSlideDrawCanvasResolution === "function") syncSlideDrawCanvasResolution();
    if (typeof updateSlideDrawControlsUI === "function") updateSlideDrawControlsUI();
  });
  return true;
}

function exitDualPresenterView({ keepSlideshowRunning = true } = {}) {
  if (isPresentationWindow) return false;
  flushPendingNotesSaves();
  if (typeof setSlideDrawActive === "function") setSlideDrawActive(false);
  dualPresenterViewActive = false;
  document.body.classList.remove("dual-presenter-view");
  presenterTopBar?.classList.add("hidden");
  presenterSidePane?.classList.add("hidden");
  presenterStageControls?.classList.add("hidden");
  presenterFilmstrip?.classList.add("hidden");
  pvBlankedNotice?.classList.add("hidden");

  if (!keepSlideshowRunning) {
    pausePresenterTimer();
  }
  if (currentDeck?.slides?.[currentSlideIndex]) {
    updateStageControls(currentDeck.slides[currentSlideIndex]);
  }
  updateDualScreenPresenceUI();
  requestAnimationFrame(() => {
    if (typeof syncSlideDrawCanvasResolution === "function") syncSlideDrawCanvasResolution();
  });
  return true;
}

// =========================================================================
// Presenter Mode Freeform Pen / Highlighter / Eraser Annotation Layer
// =========================================================================
let slideDrawActive = false;
let slideDrawTool = "pen"; // "pen" | "highlighter" | "eraser"
let slideDrawColor = "#ef4444";
let slideDrawSizeNorm = 0.0042;
const slideDrawingsByKey = new Map();
const slideDrawUndoStacks = new Map();
let activeDrawStroke = null;
let activeDrawPointerId = null;
let eraseDragSnapshotTaken = false;
let eraseDragChanged = false;
let lastDrawLiveBroadcastMs = 0;

function getCurrentSlideDrawKey() {
  const deckId = currentDeck?.id || "deck";
  const slide = currentDeck?.slides?.[currentSlideIndex];
  const slideTag = slide?.imageFileName || slide?.number || currentSlideIndex;
  return `${deckId}::${slideTag}`;
}

function getSlideDrawStrokes(key = getCurrentSlideDrawKey()) {
  if (!key) return [];
  let list = slideDrawingsByKey.get(key);
  if (!list) {
    list = [];
    slideDrawingsByKey.set(key, list);
  }
  return list;
}

function getSlideDrawingsSnapshotForCurrentSlide() {
  const key = getCurrentSlideDrawKey();
  const committed = getSlideDrawStrokes(key);
  return activeDrawStroke ? [...committed, activeDrawStroke] : [...committed];
}

function pushSlideDrawUndoSnapshot(key = getCurrentSlideDrawKey()) {
  const current = getSlideDrawStrokes(key);
  let stack = slideDrawUndoStacks.get(key);
  if (!stack) {
    stack = [];
    slideDrawUndoStacks.set(key, stack);
  }
  stack.push(current.map((s) => ({ ...s, points: s.points.map((pt) => ({ ...pt })) })));
  if (stack.length > 40) stack.shift();
}

function syncSlideDrawCanvasResolution() {
  if (!slideDrawCanvas || !slideWrapper) return;
  const rect = slideWrapper.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));
  if (slideDrawCanvas.width !== targetW || slideDrawCanvas.height !== targetH) {
    slideDrawCanvas.width = targetW;
    slideDrawCanvas.height = targetH;
  }
  renderSlideDrawCanvas();
}

function drawFreeformStroke(ctx, stroke, widthPx, heightPx) {
  if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) return;
  const isHighlighter = stroke.mode === "highlighter";
  const baseWidth = Math.max(1.5, (Number(stroke.widthNorm) || 0.0042) * widthPx * (isHighlighter ? 3.2 : 1));

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = stroke.color || "#ef4444";
  ctx.fillStyle = stroke.color || "#ef4444";
  ctx.globalAlpha = isHighlighter ? 0.34 : 1.0;
  ctx.lineWidth = baseWidth;

  const pts = stroke.points;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x * widthPx, pts[0].y * heightPx, baseWidth * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x * widthPx, pts[0].y * heightPx);
  for (let i = 1; i < pts.length - 1; i++) {
    const cx = pts[i].x * widthPx;
    const cy = pts[i].y * heightPx;
    const nx = pts[i + 1].x * widthPx;
    const ny = pts[i + 1].y * heightPx;
    ctx.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x * widthPx, last.y * heightPx);
  ctx.stroke();
  ctx.restore();
}

function renderSlideDrawCanvas() {
  if (!slideDrawCanvas) return;
  const ctx = slideDrawCanvas.getContext("2d");
  if (!ctx) return;
  const w = slideDrawCanvas.width;
  const h = slideDrawCanvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!w || !h) return;

  const strokes = getSlideDrawStrokes(getCurrentSlideDrawKey());
  for (let i = 0; i < strokes.length; i++) {
    drawFreeformStroke(ctx, strokes[i], w, h);
  }
  if (activeDrawStroke) {
    drawFreeformStroke(ctx, activeDrawStroke, w, h);
  }
}

function broadcastSlideDrawSync({ liveOnly = false } = {}) {
  if (isPresentationWindow || !currentDeck) return;
  const drawKey = getCurrentSlideDrawKey();
  const strokes = getSlideDrawingsSnapshotForCurrentSlide();
  const payload = {
    type: "SLIDE_DRAW_SYNC",
    deckId: currentDeck.id,
    slideIndex: currentSlideIndex,
    drawKey,
    strokes,
    senderId: windowClientId,
    messageId: `${windowClientId}_draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  };

  if (liveOnly) {
    if (slideshowChannel) {
      try { slideshowChannel.postMessage(payload); } catch (_) { }
    }
    if (presentationWindowRef && !presentationWindowRef.closed) {
      try { presentationWindowRef.postMessage(payload, "*"); } catch (_) { }
    }
    return;
  }
  broadcastSlideshowMessage(payload);
}

function applyRemoteSlideDrawSync(drawKey, strokes) {
  if (!drawKey || !Array.isArray(strokes)) return;
  slideDrawingsByKey.set(drawKey, strokes);
  if (drawKey === getCurrentSlideDrawKey()) {
    syncSlideDrawCanvasResolution();
  }
}

function updateSlideDrawCursorClass() {
  if (!slideDrawCanvas) return;
  const canDraw = slideDrawActive && dualPresenterViewActive && !isPresentationWindow;
  slideDrawCanvas.classList.toggle("is-drawing", canDraw && slideDrawTool !== "eraser");
  slideDrawCanvas.classList.toggle("is-erasing", canDraw && slideDrawTool === "eraser");
}

function updateSlideDrawControlsUI() {
  const key = getCurrentSlideDrawKey();
  const strokes = getSlideDrawStrokes(key);
  const undoStack = slideDrawUndoStacks.get(key) || [];
  const hasInk = strokes.length > 0;

  if (pvDrawToggleBtn) {
    pvDrawToggleBtn.classList.toggle("is-active", slideDrawActive);
    pvDrawToggleBtn.setAttribute("aria-pressed", String(slideDrawActive));
  }
  if (pvDrawInkDot) {
    pvDrawInkDot.classList.toggle("hidden", !hasInk);
  }
  if (pvDrawTools) {
    pvDrawTools.classList.toggle("hidden", !slideDrawActive);
  }
  if (pvDrawEraserBtn) {
    const erasing = slideDrawTool === "eraser";
    pvDrawEraserBtn.classList.toggle("is-active", erasing);
    pvDrawEraserBtn.setAttribute("aria-pressed", String(erasing));
  }
  if (pvDrawUndoBtn) {
    pvDrawUndoBtn.disabled = undoStack.length === 0;
  }
  if (pvDrawClearBtn) {
    pvDrawClearBtn.disabled = !hasInk;
  }

  document.querySelectorAll("#pvDrawTools .pv-color-swatch").forEach((btn) => {
    const color = btn.dataset.drawColor;
    const mode = btn.dataset.drawMode || "pen";
    const active = slideDrawTool !== "eraser" && slideDrawColor === color && slideDrawTool === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-checked", String(active));
  });

  document.querySelectorAll("#pvDrawTools .pv-size-btn").forEach((btn) => {
    const sz = Number(btn.dataset.drawSize);
    const active = Math.abs(sz - slideDrawSizeNorm) < 0.0005;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-checked", String(active));
  });

  document.body.classList.toggle("pv-draw-active", slideDrawActive && dualPresenterViewActive);
  updateSlideDrawCursorClass();
}

function setSlideDrawActive(active) {
  if (isPresentationWindow) return;
  const next = Boolean(active) && dualPresenterViewActive;
  if (!next) {
    finishActiveDrawStroke({ commit: true });
  }
  slideDrawActive = next;
  if (slideDrawActive) {
    syncSlideDrawCanvasResolution();
  }
  updateSlideDrawControlsUI();
}

function undoSlideDraw() {
  const key = getCurrentSlideDrawKey();
  const stack = slideDrawUndoStacks.get(key);
  if (!stack || stack.length === 0) return;
  const prev = stack.pop();
  slideDrawingsByKey.set(key, prev);
  renderSlideDrawCanvas();
  updateSlideDrawControlsUI();
  broadcastSlideDrawSync({ liveOnly: false });
}

function clearSlideDraw() {
  const key = getCurrentSlideDrawKey();
  const current = getSlideDrawStrokes(key);
  if (current.length === 0) return;
  pushSlideDrawUndoSnapshot(key);
  slideDrawingsByKey.set(key, []);
  renderSlideDrawCanvas();
  updateSlideDrawControlsUI();
  broadcastSlideDrawSync({ liveOnly: false });
}

function pointToSegmentDistSqAspect(px, py, ax, ay, bx, by, aspect) {
  const apx = (px - ax) * aspect;
  const apy = py - ay;
  const abx = (bx - ax) * aspect;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = abLenSq > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq)) : 0;
  const dx = apx - abx * t;
  const dy = apy - aby * t;
  return dx * dx + dy * dy;
}

function eraseStrokesAtNormalizedPoint(nx, ny) {
  const key = getCurrentSlideDrawKey();
  const strokes = getSlideDrawStrokes(key);
  if (strokes.length === 0) return false;
  const rect = slideDrawCanvas?.getBoundingClientRect();
  const aspect = rect && rect.height ? rect.width / rect.height : 16 / 9;
  const hitRadius = 0.028; // normalized against height (~2.8% of slide height)
  const hitRadSq = hitRadius * hitRadius;

  const remaining = [];
  let removed = false;
  for (const stroke of strokes) {
    let hit = false;
    const pts = stroke.points || [];
    if (pts.length === 1) {
      const dx = (nx - pts[0].x) * aspect;
      const dy = ny - pts[0].y;
      if (dx * dx + dy * dy <= hitRadSq) hit = true;
    } else {
      for (let i = 1; i < pts.length; i++) {
        if (pointToSegmentDistSqAspect(nx, ny, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, aspect) <= hitRadSq) {
          hit = true;
          break;
        }
      }
    }
    if (hit) removed = true;
    else remaining.push(stroke);
  }

  if (removed) {
    if (!eraseDragSnapshotTaken) {
      pushSlideDrawUndoSnapshot(key);
      eraseDragSnapshotTaken = true;
    }
    eraseDragChanged = true;
    slideDrawingsByKey.set(key, remaining);
    renderSlideDrawCanvas();
    updateSlideDrawControlsUI();
    const now = performance.now();
    if (now - lastDrawLiveBroadcastMs > 32) {
      lastDrawLiveBroadcastMs = now;
      broadcastSlideDrawSync({ liveOnly: true });
    }
  }
  return removed;
}

function getNormalizedCanvasPoint(event) {
  const rect = slideDrawCanvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * 10000) / 10000;
  const y = Math.round(Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) * 10000) / 10000;
  return { x, y };
}

function finishActiveDrawStroke({ commit = true } = {}) {
  if (activeDrawStroke) {
    if (commit && activeDrawStroke.points.length > 0) {
      const key = getCurrentSlideDrawKey();
      pushSlideDrawUndoSnapshot(key);
      getSlideDrawStrokes(key).push(activeDrawStroke);
      activeDrawStroke = null;
      renderSlideDrawCanvas();
      updateSlideDrawControlsUI();
      broadcastSlideDrawSync({ liveOnly: false });
    } else {
      activeDrawStroke = null;
      renderSlideDrawCanvas();
    }
  } else if (eraseDragChanged) {
    broadcastSlideDrawSync({ liveOnly: false });
  }
  activeDrawPointerId = null;
  eraseDragSnapshotTaken = false;
  eraseDragChanged = false;
}

function initSlideDrawCanvasListeners() {
  if (!slideDrawCanvas) return;

  if (typeof ResizeObserver === "function" && slideWrapper) {
    const drawResizeObserver = new ResizeObserver(() => {
      syncSlideDrawCanvasResolution();
    });
    drawResizeObserver.observe(slideWrapper);
  }
  window.addEventListener("resize", syncSlideDrawCanvasResolution);
  document.addEventListener("fullscreenchange", () => {
    setTimeout(syncSlideDrawCanvasResolution, 60);
  });

  slideDrawCanvas.addEventListener("pointerdown", (event) => {
    if (!slideDrawActive || !dualPresenterViewActive || isPresentationWindow) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();

    syncSlideDrawCanvasResolution();
    const pt = getNormalizedCanvasPoint(event);
    if (!pt) return;

    activeDrawPointerId = event.pointerId;
    try { slideDrawCanvas.setPointerCapture(event.pointerId); } catch (_) { }

    if (slideDrawTool === "eraser") {
      eraseDragSnapshotTaken = false;
      eraseDragChanged = false;
      eraseStrokesAtNormalizedPoint(pt.x, pt.y);
      return;
    }

    activeDrawStroke = {
      id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: slideDrawTool === "highlighter" ? "highlighter" : "pen",
      color: slideDrawColor,
      widthNorm: slideDrawSizeNorm,
      points: [pt]
    };
    renderSlideDrawCanvas();
    lastDrawLiveBroadcastMs = performance.now();
    broadcastSlideDrawSync({ liveOnly: true });
  });

  slideDrawCanvas.addEventListener("pointermove", (event) => {
    if (activeDrawPointerId === null || event.pointerId !== activeDrawPointerId) return;
    event.preventDefault();

    const pt = getNormalizedCanvasPoint(event);
    if (!pt) return;

    if (slideDrawTool === "eraser") {
      eraseStrokesAtNormalizedPoint(pt.x, pt.y);
      return;
    }

    if (!activeDrawStroke) return;
    const pts = activeDrawStroke.points;
    const prev = pts[pts.length - 1];
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    if (dist < 0.0018) return; // Filter microscopic jitter for crisp curves
    pts.push(pt);
    renderSlideDrawCanvas();

    const now = performance.now();
    if (now - lastDrawLiveBroadcastMs > 32) {
      lastDrawLiveBroadcastMs = now;
      broadcastSlideDrawSync({ liveOnly: true });
    }
  });

  const endPointer = (event) => {
    if (activeDrawPointerId === null || event.pointerId !== activeDrawPointerId) return;
    event.preventDefault();
    try { slideDrawCanvas.releasePointerCapture(event.pointerId); } catch (_) { }
    finishActiveDrawStroke({ commit: true });
  };

  slideDrawCanvas.addEventListener("pointerup", endPointer);
  slideDrawCanvas.addEventListener("pointercancel", endPointer);
  slideDrawCanvas.addEventListener("mousedown", (event) => {
    if (slideDrawActive && dualPresenterViewActive && !isPresentationWindow) {
      event.stopPropagation();
    }
  });
  slideDrawCanvas.addEventListener("click", (event) => {
    if (slideDrawActive && dualPresenterViewActive && !isPresentationWindow) {
      event.stopPropagation();
    }
  });
}

function toggleDualPresenterView() {
  if (isPresentationWindow) return false;
  if (dualPresenterViewActive) {
    return exitDualPresenterView({ keepSlideshowRunning: true });
  }
  return enterDualPresenterView({ startTimer: true });
}

async function launchAudienceWindowForPresenter() {
  if (isPresentationWindow) return;
  if (presentationWindowRef && !presentationWindowRef.closed) {
    try {
      presentationWindowRef.focus?.();
      presentationWindowRef.postMessage({ type: "REQUEST_FULLSCREEN" }, "*");
    } catch { }
    broadcastSlideshowSync("SYNC_STATE");
    return;
  }

  // Try to locate a secondary display via Window Management API or screen.isExtended
  let secondaryScreen = null;
  if (typeof window.getScreenDetails === "function") {
    try {
      const screenDetails = await window.getScreenDetails();
      if (screenDetails?.screens?.length > 1) {
        secondaryScreen =
          screenDetails.screens.find((s) => s !== screenDetails.currentScreen) ||
          screenDetails.screens.find((s) => !s.isPrimary) ||
          screenDetails.screens[1];
      }
    } catch { }
  }
  if (!secondaryScreen && window.screen?.isExtended) {
    secondaryScreen = {
      availLeft: window.screen.availWidth,
      availTop: 0,
      availWidth: window.screen.availWidth,
      availHeight: window.screen.availHeight
    };
  }

  // Even if browser doesn't expose isExtended (e.g. Safari/AirPlay), still open a clean synced audience popup window
  const left = secondaryScreen?.availLeft ?? secondaryScreen?.left ?? 80;
  const top = secondaryScreen?.availTop ?? secondaryScreen?.top ?? 60;
  const width = secondaryScreen?.availWidth ?? secondaryScreen?.width ?? Math.min(1280, window.screen?.availWidth || 1280);
  const height = secondaryScreen?.availHeight ?? secondaryScreen?.height ?? Math.min(720, window.screen?.availHeight || 720);
  const features = `popup=yes,left=${left},top=${top},width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no,resizable=yes`;
  const presentationUrl = `${window.location.origin}${window.location.pathname}?presentation=1&fullscreen=1&deck=${encodeURIComponent(currentDeck?.id || "")}&slide=${currentSlideIndex}`;

  presentationWindowRef = window.open(presentationUrl, "VibeDeckPresentationWindow", features);
  if (presentationWindowRef) {
    startSlideshowTracking();
    setSlideshowButtonActive(true);
    setAudienceWindowConnected(true);
    startPresenterTimer();

    const triggerChildFullscreen = () => {
      try {
        if (presentationWindowRef && !presentationWindowRef.closed) {
          presentationWindowRef.postMessage({ type: "REQUEST_FULLSCREEN" }, "*");
        }
      } catch { }
    };

    presentationWindowRef.addEventListener?.("load", async () => {
      triggerChildFullscreen();
      if (secondaryScreen) {
        try {
          if (presentationWindowRef.document?.documentElement?.requestFullscreen) {
            await presentationWindowRef.document.documentElement.requestFullscreen({ screen: secondaryScreen });
          }
        } catch { }
      }
      broadcastSlideshowSync("SYNC_STATE");
    });

    setTimeout(() => broadcastSlideshowSync("SYNC_STATE"), 400);
    setTimeout(() => broadcastSlideshowSync("SYNC_STATE"), 1000);

    const closeWatcher = setInterval(() => {
      if (!presentationWindowRef || presentationWindowRef.closed) {
        clearInterval(closeWatcher);
        presentationWindowRef = null;
        setSlideshowButtonActive(false);
        setAudienceWindowConnected(false);
        setAudienceBlankMode("none", { broadcast: false });
        stopSlideshowTracking({ finishSession: true });
      }
    }, 1000);
  }
}

function initDualScreenPresenterView() {
  if (isPresentationWindow) return;

  try {
    presenterAutoOpenOnDualScreen = localStorage.getItem(PRESENTER_AUTO_OPEN_KEY) === "1";
    const savedFont = Number.parseInt(localStorage.getItem(PRESENTER_NOTES_FONT_KEY) || "18", 10);
    if (Number.isFinite(savedFont)) presenterNotesFontSize = clamp(savedFont, 13, 32);
    const savedFilmstrip = localStorage.getItem(PRESENTER_FILMSTRIP_KEY);
    if (savedFilmstrip === "0") presenterFilmstripVisible = false;
  } catch { }

  setPresenterAutoOpenPreference(presenterAutoOpenOnDualScreen);
  setPresenterNotesFontSize(presenterNotesFontSize);
  setPresenterFilmstripVisible(presenterFilmstripVisible);
  detectExternalDisplay();

  // Monitor external screen connect/disconnect when supported by Chromium
  try {
    window.screen?.addEventListener?.("change", () => {
      detectExternalDisplay();
    });
  } catch { }

  // Probe for an already-open synced audience display after channels finish initializing
  setTimeout(() => {
    if (!isPresentationWindow && slideshowChannel) {
      broadcastSlideshowMessage({ type: "PING_PRESENTATION" });
    }
  }, 180);
}

function isSlideshowActive() {
  const hasExtWindow = Boolean(presentationWindowRef && !presentationWindowRef.closed);
  const isFS = Boolean(document.fullscreenElement || document.webkitIsFullScreen);
  const isButtonActive = Boolean(startSlideshowBtn?.classList.contains("is-active"));
  const isTracking = Boolean(analyticsTracker?.active);
  return hasExtWindow || isButtonActive || (isFS && isTracking);
}

async function stopSlideshow() {
  if (isPresentationWindow) return;

  // Clear audience blackout state
  setAudienceBlankMode("none", { broadcast: true });

  // 1. Close secondary presentation window on extended screen if open
  if (presentationWindowRef) {
    try {
      if (!presentationWindowRef.closed) {
        presentationWindowRef.close();
      }
    } catch (err) {
      console.warn("Could not close presentation window:", err);
    }
    presentationWindowRef = null;
  }
  setAudienceWindowConnected(false);

  // Broadcast presentation closed and close command to ensure presentation window closes
  try {
    broadcastSlideshowMessage({ type: "CLOSE_PRESENTATION" });
  } catch (_) { }
  try {
    broadcastSlideshowMessage({ type: "PRESENTATION_CLOSED" });
  } catch (_) { }

  // 2. Stop live analytics tracking and finalize session
  await stopSlideshowTracking({ finishSession: true });

  // 3. Exit dual-screen Presenter View cleanly when ending slideshow
  if (dualPresenterViewActive) {
    exitDualPresenterView({ keepSlideshowRunning: false });
  }

  // 4. Exit fullscreen if the main presenter window was in fullscreen
  if (document.fullscreenElement || document.webkitIsFullScreen) {
    try {
      if (document.exitFullscreen) {
        await document.exitFullscreen().catch(() => { });
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch (_) { }
  }

  // 5. Reset the slideshow button to inactive green play state
  setSlideshowButtonActive(false);
}

async function handleSlideshowToggle() {
  if (isSlideshowActive()) {
    await stopSlideshow();
  } else {
    await startSlideshow();
  }
}

async function startSlideshow() {
  if (isPresentationWindow) return;

  // If already running, stopping takes precedence
  if (isSlideshowActive()) {
    await stopSlideshow();
    return;
  }

  // Automatically switch into student mode so that hidden slides are not visible
  if (presenterMode) {
    togglePresenterMode();
  }

  // If currently on a hidden slide, jump to nearest visible slide
  if (currentDeck?.slides?.[currentSlideIndex]?.hidden) {
    let target = currentDeck.slides.findIndex((s, idx) => idx >= currentSlideIndex && !s.hidden);
    if (target === -1) {
      target = currentDeck.slides.findIndex((s) => !s.hidden);
    }
    if (target !== -1) {
      renderSlide(target);
    }
  }

  // Initiate automatic slideshow tracking
  startSlideshowTracking();

  // If a secondary presentation window is already open, stop it or focus
  if (presentationWindowRef && !presentationWindowRef.closed) {
    await stopSlideshow();
    return;
  }

  let secondaryScreen = null;
  if (typeof window.getScreenDetails === "function") {
    try {
      const screenDetails = await window.getScreenDetails();
      if (screenDetails && screenDetails.screens && screenDetails.screens.length > 1) {
        secondaryScreen =
          screenDetails.screens.find((s) => s !== screenDetails.currentScreen) ||
          screenDetails.screens.find((s) => !s.isPrimary) ||
          screenDetails.screens[1];
      }
    } catch (err) {
      console.warn("Screen details query skipped or denied:", err);
    }
  }

  if (!secondaryScreen && window.screen?.isExtended) {
    // Fallback if permission was denied or getScreenDetails is unavailable but extended display exists
    secondaryScreen = {
      availLeft: window.screen.availWidth,
      availTop: 0,
      availWidth: window.screen.availWidth,
      availHeight: window.screen.availHeight
    };
  }

  if (secondaryScreen) {
    // Multi-display: Open fullscreen presentation on the secondary display while keeping MacBook in normal mode
    const left = secondaryScreen.availLeft ?? secondaryScreen.left ?? 0;
    const top = secondaryScreen.availTop ?? secondaryScreen.top ?? 0;
    const width = secondaryScreen.availWidth ?? secondaryScreen.width ?? window.screen.width;
    const height = secondaryScreen.availHeight ?? secondaryScreen.height ?? window.screen.height;
    const features = `popup=yes,left=${left},top=${top},width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no,resizable=yes`;

    const presentationUrl = `${window.location.origin}${window.location.pathname}?presentation=1&fullscreen=1&deck=${encodeURIComponent(currentDeck?.id || "")}&slide=${currentSlideIndex}`;
    presentationWindowRef = window.open(presentationUrl, "VibeDeckPresentationWindow", features);

    if (presentationWindowRef) {
      setSlideshowButtonActive(true);
      isExternalDisplayDetected = true;
      setAudienceWindowConnected(true);
      resetPresenterTimer();
      startPresenterTimer();

      if (presenterAutoOpenOnDualScreen && !dualPresenterViewActive) {
        enterDualPresenterView({ startTimer: true });
      } else {
        dualScreenBannerDismissed = false;
        updateDualScreenPresenceUI();
      }

      const triggerChildFullscreen = () => {
        try {
          if (presentationWindowRef && !presentationWindowRef.closed) {
            presentationWindowRef.focus?.();
            presentationWindowRef.postMessage({ type: "REQUEST_FULLSCREEN" }, "*");
          }
        } catch (_) { }
      };

      // Staged triggering to ensure the child window receives activation/message
      triggerChildFullscreen();

      // Attempt fullscreen on secondary screen when loaded and broadcast state
      presentationWindowRef.addEventListener("load", async () => {
        triggerChildFullscreen();
        try {
          if (presentationWindowRef.document?.documentElement?.requestFullscreen) {
            await presentationWindowRef.document.documentElement.requestFullscreen({ screen: secondaryScreen });
          }
        } catch (_) { }
        broadcastSlideshowSync("SYNC_STATE");
        setTimeout(triggerChildFullscreen, 100);
      });

      setTimeout(triggerChildFullscreen, 150);
      setTimeout(triggerChildFullscreen, 400);
      setTimeout(triggerChildFullscreen, 800);

      setTimeout(() => {
        broadcastSlideshowSync("SYNC_STATE");
      }, 400);
      setTimeout(() => {
        broadcastSlideshowSync("SYNC_STATE");
      }, 1000);

      const closeWatcher = setInterval(() => {
        if (!presentationWindowRef || presentationWindowRef.closed) {
          clearInterval(closeWatcher);
          presentationWindowRef = null;
          setSlideshowButtonActive(false);
          setAudienceWindowConnected(false);
          setAudienceBlankMode("none", { broadcast: false });
          stopSlideshowTracking({ finishSession: true });
        }
      }, 1000);
      return;
    }
  }

  // Single-display fallback: toggle fullscreen on the current window
  if (!document.fullscreenElement && !document.webkitIsFullScreen) {
    setSlideshowButtonActive(true);
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => { });
    } else if (document.documentElement.webkitRequestFullscreen) {
      document.documentElement.webkitRequestFullscreen();
    }
  } else {
    await stopSlideshow();
  }
}

async function init() {
  initTheme();
  initVisualImpairmentMode();
  initSettingsDropdown();
  initMlpExport();
  initDualScreenPresenterView();
  initSlideshowSync();
  setupEventListeners();
  initWelcomeModal();
  await fetchSlideSets();
}

function renderSlideSetsCards() {
  if (!setsCardsContainer || !availableSlideSets?.length) return;
  setsCardsContainer.innerHTML = "";

  availableSlideSets.forEach((set) => {
    const card = document.createElement("button");
    const isActive = set.id === currentSlideSetId;
    card.type = "button";
    card.className = `set-card${isActive ? " is-active-set" : ""}`;
    card.setAttribute("aria-pressed", isActive ? "true" : "false");

    const lessonCount = set.decks?.length || set.totalLessons || 0;
    const categoryLabel = set.category || "Curriculum";

    card.innerHTML = `
      <div class="set-card-top">
        <span class="set-card-icon" aria-hidden="true">${set.icon || "📁"}</span>
        <div class="set-card-badges">
          <span class="set-card-category">${escapeHtml(categoryLabel)}</span>
          ${isActive ? '<span class="set-card-active-tag">Active</span>' : ""}
        </div>
      </div>
      <div class="set-card-content">
        <h4 class="set-card-title">${escapeHtml(set.title)}</h4>
        ${set.description ? `<p class="set-card-description">${escapeHtml(set.description)}</p>` : ""}
      </div>
      <div class="set-card-footer">
        <span class="set-card-count">📚 ${lessonCount} ${lessonCount === 1 ? "Lesson" : "Lessons"}</span>
        <span class="set-card-action">Select →</span>
      </div>
    `;

    card.addEventListener("click", () => {
      currentSlideSetId = set.id;
      try {
        localStorage.setItem("vibe_deck_current_set", set.id);
      } catch { }
      populateLessonsForSlideSet(set.id);
      if (deckSelect?.value) {
        loadDeck(deckSelect.value);
      }
      if (setsModal) setsModal.classList.add("hidden");
    });

    setsCardsContainer.appendChild(card);
  });
}

async function fetchSlideSets() {
  try {
    const response = await fetch("/api/slide-sets");
    if (!response.ok) throw new Error("Could not load slide sets.");
    const data = await response.json();

    if (data.slideSets?.length) {
      availableSlideSets = data.slideSets;
      renderSlideSetsCards();

      // Check URL query parameters and dedicated `.html` sub-URL bootstrap (`window.__VIBE_DECK_INITIAL__`)
      const urlParams = new URLSearchParams(window.location.search);
      const initialDeckMeta = typeof window !== "undefined" ? window.__VIBE_DECK_INITIAL__ : null;
      const urlDeck = urlParams.get("deck") || initialDeckMeta?.deckId || null;
      const urlSet = urlParams.get("set") || (!urlParams.get("deck") ? initialDeckMeta?.slideSet : null) || null;
      const urlSlide = parseInt(urlParams.get("slide"), 10);

      let targetSet = null;
      if (urlSet) {
        targetSet = data.slideSets.find((s) => s.id === urlSet);
      }
      if (!targetSet && urlDeck) {
        targetSet = data.slideSets.find((s) =>
          s.decks.some((d) => d.id === urlDeck)
        );
      }
      if (!targetSet) {
        const savedDeckId = localStorage.getItem("vibe_deck_current_deck");
        const savedSetId = localStorage.getItem("vibe_deck_current_set");
        if (savedSetId) {
          const candidate = data.slideSets.find((s) => s.id === savedSetId);
          if (candidate && (!savedDeckId || candidate.decks?.some((d) => d.id === savedDeckId))) {
            targetSet = candidate;
          }
        }
        if (!targetSet && savedDeckId) {
          targetSet = data.slideSets.find((s) =>
            s.decks?.some((d) => d.id === savedDeckId)
          );
        }
      }
      if (!targetSet) {
        targetSet =
          data.slideSets.find((s) => s.id === data.defaultSlideSetId) ||
          data.slideSets[0];
      }

      currentSlideSetId = targetSet.id;

      let targetDeckId = null;
      if (urlDeck && targetSet.decks.some((d) => d.id === urlDeck)) {
        targetDeckId = urlDeck;
      } else {
        const savedDeckId = localStorage.getItem("vibe_deck_current_deck");
        if (savedDeckId && targetSet.decks.some((d) => d.id === savedDeckId)) {
          targetDeckId = savedDeckId;
        } else {
          targetDeckId = targetSet.decks[0]?.id;
        }
      }

      populateLessonsForSlideSet(targetSet.id, targetDeckId);

      const targetSlideIdx = !isNaN(urlSlide) && urlSlide > 0 ? urlSlide - 1 : 0;
      await loadDeck(targetDeckId || targetSet.decks[0]?.id, targetSlideIdx);
      return;
    }
  } catch (error) {
    console.warn("Could not load slide sets, falling back to /api/decks:", error);
  }

  // Fallback to fetchDecks
  await fetchDecks();
}

function populateLessonsForSlideSet(setId, targetDeckId = null) {
  const set = availableSlideSets.find((s) => s.id === setId);
  if (!set || !deckSelect) return;

  if (slideSetBtn) {
    const shortTitle = set.title.includes("·") ? set.title.split("·")[1].trim() : set.title;
    slideSetBtn.innerHTML = `${set.icon || "📁"} ${escapeHtml(shortTitle)}`;
    slideSetBtn.setAttribute("title", `Current Slide Set: ${set.title}. Click to switch sets.`);
  }

  deckSelect.innerHTML = "";
  set.decks.forEach((deck) => {
    const option = document.createElement("option");
    option.value = deck.id;
    option.textContent = deck.title || deck.id;
    deckSelect.appendChild(option);
  });

  if (targetDeckId && set.decks.some((d) => d.id === targetDeckId)) {
    deckSelect.value = targetDeckId;
  } else if (set.decks.length > 0) {
    deckSelect.value = set.decks[0].id;
  }
}

async function fetchDecks() {
  try {
    const response = await fetch("/api/decks");
    if (!response.ok) throw new Error("Could not load converted decks.");
    const data = await response.json();

    if (deckSelect) deckSelect.innerHTML = "";
    if (data.decks?.length) {
      data.decks.forEach((deck) => {
        const option = document.createElement("option");
        option.value = deck.id;
        let displayTitle = deck.title || deck.id;
        if (!/^\d+\./.test(displayTitle)) {
          const match = deck.id.match(/^(?:Classic_)?Lesson_(\d+)_/i);
          if (match) {
            displayTitle = `${parseInt(match[1], 10)}. ${displayTitle}`;
          }
        }
        option.textContent = displayTitle;
        if (deckSelect) deckSelect.appendChild(option);
      });

      const urlParams = new URLSearchParams(window.location.search);
      const initialDeckMeta = typeof window !== "undefined" ? window.__VIBE_DECK_INITIAL__ : null;
      const requestedDeckId = urlParams.get("deck") || initialDeckMeta?.deckId || null;
      const requestedSlideIdx = parseInt(urlParams.get("slide") || "0", 10);
      const requestedDeck = requestedDeckId ? data.decks.find((deck) => deck.id === requestedDeckId) : null;
      const trialDeck = data.decks.find((deck) => deck.id === DEFAULT_TRIAL_DECK);
      await loadDeck(
        requestedDeck?.id || trialDeck?.id || data.defaultDeckId || data.decks[0].id,
        Number.isFinite(requestedSlideIdx) ? requestedSlideIdx : 0
      );
      return;
    }

    if (deckTitle) deckTitle.textContent = "Converting trial deck…";
    if (srDeckTitle) srDeckTitle.textContent = "Converting trial deck…";
    const convertResponse = await fetch("/api/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pathway: DEFAULT_AGENT_PATHWAY,
        pptxPath:
          "../NotebookLMagent/output/powerpoints_cellbio_sequence_v2/Lesson_01_CELL_STRUCTURE.pptx"
      })
    });

    if (convertResponse.ok) await fetchDecks();
  } catch (error) {
    if (deckTitle) deckTitle.textContent = "Presentation unavailable";
    if (srDeckTitle) srDeckTitle.textContent = "Presentation unavailable";
    console.error("Error loading decks:", error);
  }
}

async function loadDeck(deckId, initialSlideIndex = 0) {
  const loadSessionToken = ++deckSessionToken;
  try {
    const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}`);
    if (!response.ok) throw new Error(`Deck ${deckId} could not be loaded.`);
    const loadedDeck = await response.json();
    if (loadSessionToken !== deckSessionToken) return;
    flushPendingNotesSaves();
    currentDeck = loadedDeck;
    hydrateDeckNotes(currentDeck);
    answerStates = {};
    answerRevealOrder = {};
    activeInteractiveStateByUrl = {};
    editTargetsBySlide = {};
    geminiBuildRequestStates = {};
    currentSlideIndex = 0;
    currentMediaBuildStep = 0;
    if (answerLiveRegion) answerLiveRegion.textContent = "";

    // Reset analytics tracker for new deck
    analyticsTracker.cachedAnalysis = null;
    analyticsTracker.dwells = {};
    if (analyticsTracker.active) {
      analyticsTracker.deckId = currentDeck.id;
      analyticsTracker.currentSlideIndex = 0;
      analyticsTracker.currentSlideNum = 1;
      analyticsTracker.slideEnterTime = Date.now();
    }

    // Sync slide set dropdown if needed
    if (availableSlideSets?.length) {
      const parentSet = availableSlideSets.find((s) =>
        s.decks?.some((d) => d.id === currentDeck.id)
      );
      if (parentSet && parentSet.id !== currentSlideSetId) {
        currentSlideSetId = parentSet.id;
        populateLessonsForSlideSet(parentSet.id, currentDeck.id);
      }
    }

    if (deckSelect) deckSelect.value = currentDeck.id;
    if (deckTitle) deckTitle.textContent = currentDeck.title || deckId;
    if (srDeckTitle) srDeckTitle.textContent = currentDeck.title || deckId;
    document.title = `${currentDeck.title || deckId} · Vibe Deck Agent`;
    updateShareUrlForDeck(currentDeck);
    try {
      localStorage.setItem("vibe_deck_current_deck", currentDeck.id);
      if (currentSlideSetId)
        localStorage.setItem("vibe_deck_current_set", currentSlideSetId);
    } catch { }

    totalSlidesNum.textContent = currentDeck.totalSlides;
    slideCountBadge.textContent = `${currentDeck.totalSlides} slides`;
    progressBar.setAttribute("aria-valuemax", String(currentDeck.totalSlides));

    renderThumbnails();
    if (!isPresentationWindow) {
      renderPresenterFilmstrip();
    }
    const safeSlideIndex = Math.min(
      Math.max(0, initialSlideIndex),
      (currentDeck.slides?.length || 1) - 1
    );
    if (!isPresentationWindow && currentDeck) {
      broadcastSlideshowSync("DECK_CHANGE", { deckId: currentDeck.id, slideIndex: safeSlideIndex });
    }
    renderSlide(safeSlideIndex);
  } catch (error) {
    console.error(`Error loading deck ${deckId}:`, error);
  }
}

function updateShareUrlForDeck(deck) {
  if (!deck || typeof window === "undefined") return;
  const sharePath = deck.shareUrl || null;
  const copyBtn = document.getElementById("copyDeckShareBtn");
  if (copyBtn && sharePath) {
    const fullUrl = `${window.location.origin}${sharePath}`;
    copyBtn.dataset.shareUrl = fullUrl;
    copyBtn.title = `Copy shareable link: ${sharePath}`;
  }
  if (!isPresentationWindow && sharePath && typeof window.history?.replaceState === "function") {
    try {
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.delete("deck");
      currentUrl.searchParams.delete("set");
      const nextSearch = currentUrl.searchParams.toString();
      const nextHref = `${sharePath}${nextSearch ? `?${nextSearch}` : ""}${currentUrl.hash || ""}`;
      const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextHref !== currentHref) {
        window.history.replaceState({ deckId: deck.id }, "", nextHref);
      }
    } catch { }
  }
}

function initDeckShareButton() {
  const copyBtn = document.getElementById("copyDeckShareBtn");
  const copyLabel = document.getElementById("copyDeckShareLabel");
  if (!copyBtn) return;
  let resetTimer = null;
  copyBtn.addEventListener("click", async () => {
    const targetUrl =
      copyBtn.dataset.shareUrl ||
      (currentDeck?.shareUrl ? `${window.location.origin}${currentDeck.shareUrl}` : window.location.href);
    try {
      await navigator.clipboard.writeText(targetUrl);
      copyBtn.classList.add("is-copied");
      if (copyLabel) copyLabel.textContent = "Copied!";
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyBtn.classList.remove("is-copied");
        if (copyLabel) copyLabel.textContent = "Share";
      }, 2000);
    } catch {
      window.prompt("Copy shareable slide deck link:", targetUrl);
    }
  });
}

function restoreSavedBoundsForSlide(slide) {
  if (!currentDeck || !slide?.interactiveCells) return;
  const storageKey = `deck_bounds_${currentDeck.id}_slide_${slide.number}`;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!saved) return;
    slide.interactiveCells.forEach((cell) => {
      if (saved[cell.id]) {
        setPrimaryAnswerBounds(cell, saved[cell.id]);
      }
    });
  } catch (error) {
    console.warn("Could not restore saved component bounds:", error);
  }
}

function hideWebEmbed() {
  document.body?.classList.remove("is-pdf-mode");
  slideStage?.classList.remove("is-pdf-mode");
  if (!webEmbedLayer) return;
  webEmbedLayer.classList.add("hidden");
  if (webEmbedFrame && webEmbedFrame.src !== "about:blank") {
    webEmbedFrame.src = "about:blank";
  }
}

function renderWebEmbed(slide, { preserveSequenceControls = false } = {}) {
  const embed = slide?.webEmbed;
  if (!embed?.url || !webEmbedLayer || !webEmbedFrame) return false;

  const isPdf = Boolean(
    embed.url?.includes("exam_pdf") ||
    slide?.sourceMediaPath?.includes("exam_pdf") ||
    embed.url?.includes(".pdf")
  );
  document.body.classList.toggle("is-pdf-mode", isPdf);
  slideStage?.classList.toggle("is-pdf-mode", isPdf);

  hideSlideVideo();
  slideImage.classList.add("hidden");
  interactiveOverlay.classList.add("hidden");
  interactiveOverlay.innerHTML = "";
  if (!preserveSequenceControls) qaControls?.classList.add("hidden");

  let targetSrc = embed.url;
  if (isPresentationWindow) {
    try {
      const u = new URL(embed.url, window.location.href);
      u.searchParams.set("presentation", "1");
      targetSrc = (u.origin === window.location.origin) ? (u.pathname + u.search) : u.href;
    } catch (_) {
      targetSrc += (targetSrc.includes("?") ? "&" : "?") + "presentation=1";
    }
  }

  webEmbedLayer.classList.remove("hidden");

  const currentSrc = webEmbedFrame.getAttribute ? webEmbedFrame.getAttribute("src") : webEmbedFrame.src;
  if (currentSrc !== targetSrc) {
    webEmbedFrame.src = targetSrc;
  }

  webEmbedFrame.onload = () => {
    syncPlayerStateToFrame();
  };
  setTimeout(() => syncPlayerStateToFrame(), 100);

  return true;
}

function getRagStatus(cognitiveGuide) {
  if (!cognitiveGuide) {
    return { level: "low", label: "Low Processing", color: "green", class: "rag-low", badgeText: "Low" };
  }
  const category = (cognitiveGuide.complexityCategory || "").toLowerCase();
  const vci = Number(cognitiveGuide.vciScore) || 0;
  const time = cognitiveGuide.estimatedTimeSeconds || 0;

  if (category === "high" || vci >= 7.0 || time >= 36) {
    return { level: "high", label: "High Processing", color: "red", class: "rag-high", badgeText: "High" };
  }
  if (category === "moderate" || category === "medium" || vci >= 4.5 || time >= 20) {
    return { level: "medium", label: "Medium Processing", color: "amber", class: "rag-medium", badgeText: "Med" };
  }
  return { level: "low", label: "Low Processing", color: "green", class: "rag-low", badgeText: "Low" };
}

function renderSlide(index) {
  if (!currentDeck || index < 0 || index >= currentDeck.slides.length) return;

  if (index !== currentSlideIndex && !isPresentationWindow) {
    flushPendingNotesSaves();
  }

  if (slideAutoAdvanceTimer) {
    clearTimeout(slideAutoAdvanceTimer);
    slideAutoAdvanceTimer = null;
  }
  if (slide1VideoAutoTransitionTimer) {
    clearTimeout(slide1VideoAutoTransitionTimer);
    slide1VideoAutoTransitionTimer = null;
  }

  const prevSlideIndex = currentSlideIndex;
  const isTransitionToSlide2 = (index === 1 && prevSlideIndex !== 1);

  // Clean up any in-flight transition clone elements
  document.querySelectorAll(".slide-transition-clone").forEach((el) => el.remove());
  slideImage?.classList.remove("slide-gaussian-blur-enter");
  interactiveOverlay?.classList.remove("slide-gaussian-blur-enter");

  if (isTransitionToSlide2 && slideWrapper) {
    const isVideoVisible = Boolean(slideVideo && !slideVideo.classList.contains("hidden") && slideVideo.src);
    if (isVideoVisible) {
      try {
        const canvas = document.createElement("canvas");
        canvas.className = "slide-transition-clone slide-gaussian-blur-exit";
        canvas.width = slideVideo.videoWidth || slideWrapper.clientWidth || 1920;
        canvas.height = slideVideo.videoHeight || slideWrapper.clientHeight || 1080;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(slideVideo, 0, 0, canvas.width, canvas.height);
        slideWrapper.appendChild(canvas);
        setTimeout(() => canvas.remove(), 850);
      } catch (err) {
        if (slideImage?.src) {
          const cloneImg = document.createElement("img");
          cloneImg.className = "slide-transition-clone slide-gaussian-blur-exit";
          cloneImg.src = slideVideo.poster || slideImage.src;
          slideWrapper.appendChild(cloneImg);
          setTimeout(() => cloneImg.remove(), 850);
        }
      }
    } else if (slideImage?.src && !slideImage.classList.contains("hidden")) {
      const cloneImg = document.createElement("img");
      cloneImg.className = "slide-transition-clone slide-gaussian-blur-exit";
      cloneImg.src = slideImage.src;
      slideWrapper.appendChild(cloneImg);
      setTimeout(() => cloneImg.remove(), 850);
    }

    slideImage?.classList.add("slide-gaussian-blur-enter");
    if (interactiveOverlay) interactiveOverlay.classList.add("slide-gaussian-blur-enter");
    setTimeout(() => {
      slideImage?.classList.remove("slide-gaussian-blur-enter");
      interactiveOverlay?.classList.remove("slide-gaussian-blur-enter");
    }, 850);
  }

  stopAutoPlay();
  stopSpeech();
  resetSlideZoom();
  hideSlideVideo();
  hideWebEmbed();
  slideImage.classList.remove("hidden");
  if (answerLiveRegion) answerLiveRegion.textContent = "";

  if (typeof finishActiveDrawStroke === "function") finishActiveDrawStroke({ commit: true });
  currentSlideIndex = index;
  const slide = currentDeck.slides[index];

  // Slideshow tracking dwell record
  if (analyticsTracker.active) {
    recordSlideTransition(index);
  }

  const buildSteps = getStageBuildSteps(slide);
  currentMediaBuildStep = buildSteps.length > 0 ? 1 : 0;
  restoreSavedBoundsForSlide(slide);

  const mainContentEl = document.querySelector(".main-content");
  if (mainContentEl) mainContentEl.scrollLeft = 0;
  if (slideStage) slideStage.scrollLeft = 0;
  if (document.documentElement) document.documentElement.scrollLeft = 0;
  if (document.body) document.body.scrollLeft = 0;

  imageRenderToken++;
  const initialImageUrl = buildSteps.length > 0
    ? (buildSteps[0].imageUrl || slide.imageUrl)
    : slide.imageUrl;
  if (initialImageUrl) slideImage.src = initialImageUrl;
  slideImage.alt = slide.title || `Slide ${slide.number} of ${currentDeck.totalSlides}`;
  currentSlideNum.textContent = String(index + 1);
  if (slideHiddenBadge) {
    slideHiddenBadge.classList.toggle("hidden", !slide.hidden);
  }

  const progress = ((index + 1) / currentDeck.slides.length) * 100;
  progressBar.style.width = `${progress}%`;
  progressBar.setAttribute("aria-valuenow", String(index + 1));
  if (!presenterMode && currentDeck?.slides) {
    let hasPrev = false;
    for (let i = index - 1; i >= 0; i--) {
      if (!currentDeck.slides[i]?.hidden) {
        hasPrev = true;
        break;
      }
    }
    let hasNext = false;
    for (let i = index + 1; i < currentDeck.slides.length; i++) {
      if (!currentDeck.slides[i]?.hidden) {
        hasNext = true;
        break;
      }
    }
    prevBtn.disabled = !hasPrev;
    nextBtn.disabled = !hasNext;
  } else {
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === currentDeck.slides.length - 1;
  }

  updateActiveThumbnail(index);

  const rag = getRagStatus(slide.cognitiveGuide);
  if (cognitiveBadge) {
    cognitiveBadge.classList.remove("rag-low", "rag-medium", "rag-high");
    cognitiveBadge.classList.add(rag.class);
  }

  if (slide.cognitiveGuide) {
    cognitiveTimeText.textContent = `~${slide.cognitiveGuide.timeGuideDisplay}`;
    vciPill.textContent = `VCI: ${slide.cognitiveGuide.vciScore}`;
    if (cognitiveBadge) {
      cognitiveBadge.setAttribute(
        "title",
        `Cognitive Load: ${rag.label} (~${slide.cognitiveGuide.timeGuideDisplay}, VCI: ${slide.cognitiveGuide.vciScore}). Click for full breakdown.`
      );
    }
  } else {
    cognitiveTimeText.textContent = "~30–45s";
    vciPill.textContent = "VCI: 5.0";
    if (cognitiveBadge) {
      cognitiveBadge.setAttribute(
        "title",
        "View academic cognitive load & processing time analysis"
      );
    }
  }

  renderSlideStage(slide);

  if (Number.isFinite(slide.autoAdvanceMs) && slide.autoAdvanceMs > 0 && index < currentDeck.slides.length - 1) {
    slideAutoAdvanceTimer = setTimeout(() => {
      renderSlide(index + 1);
    }, slide.autoAdvanceMs);
  }

  if (activeSidebarTab === "editor") renderComponentEditorPanel();
  renderSelectedTargetSummary();
  if (typeof syncSlideDrawCanvasResolution === "function") syncSlideDrawCanvasResolution();
  if (!isPresentationWindow) {
    updatePresenterStageUI();
    if (typeof updateSlideDrawControlsUI === "function") updateSlideDrawControlsUI();
    broadcastSlideshowSync("SLIDE_CHANGE");
  }
}

function setAllAnswersRevealed(revealed) {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  const cells = getInteractiveCells(slide);
  if (cells.length === 0) return;

  if (isGeneratedQuestionAnswerSequence(slide)) {
    setQuestionAnswerRevealCount(slide, revealed ? cells.length : 0);
  } else {
    cells.forEach((cell) => setAnswerRevealed(slide, cell, revealed));
  }
  if (answerLiveRegion) {
    answerLiveRegion.textContent = revealed ? "All answers revealed." : "All answers hidden.";
  }
  renderSlideStage(slide);
  if (activeSidebarTab === "editor") renderComponentEditorPanel();
  if (!isPresentationWindow) {
    broadcastSlideshowSync("ANSWERS_UPDATE");
  }
}

function setSlideOrderFeedback(state, htmlContent, autoHideMs = 0) {
  const badges = [slideOrderStatusBadge, slideSorterSaveBadge].filter(Boolean);
  if (slideOrderSaveTimer) {
    clearTimeout(slideOrderSaveTimer);
    slideOrderSaveTimer = null;
  }
  badges.forEach((badge) => {
    badge.className = `slide-order-status ${state}`;
    badge.innerHTML = htmlContent;
    badge.classList.remove("hidden");
  });
  if (autoHideMs > 0) {
    slideOrderSaveTimer = setTimeout(() => {
      badges.forEach((badge) => badge.classList.add("hidden"));
    }, autoHideMs);
  }
}

function autoScrollContainerOnDrag(container, clientY) {
  if (!container) return;
  const rect = container.getBoundingClientRect();
  const edgeZone = 52;
  if (clientY < rect.top + edgeZone) {
    const intensity = Math.max(4, Math.round(((rect.top + edgeZone - clientY) / edgeZone) * 18));
    container.scrollTop -= intensity;
  } else if (clientY > rect.bottom - edgeZone) {
    const intensity = Math.max(4, Math.round(((clientY - (rect.bottom - edgeZone)) / edgeZone) * 18));
    container.scrollTop += intensity;
  }
}

function renderThumbnails() {
  if (!thumbnailsGrid || !currentDeck?.slides) return;
  const slideTotal = currentDeck.slides.length;
  const countText = `${slideTotal} ${slideTotal === 1 ? "slide" : "slides"}`;
  if (slideCountBadge) slideCountBadge.textContent = countText;
  if (slideSorterCountBadge) slideSorterCountBadge.textContent = countText;

  thumbnailsGrid.innerHTML = "";
  currentDeck.slides.forEach((slide, index) => {
    const thumb = document.createElement("button");
    thumb.type = "button";
    thumb.className = `thumb-item ${index === currentSlideIndex ? "active" : ""} ${slide.hidden ? "is-hidden" : ""}`;
    thumb.setAttribute(
      "aria-label",
      `Slide ${index + 1}: ${slide.title || "Slide"}${slide.hidden ? " (Hidden)" : ""}. Press Enter to view, Alt+Up/Down to reorder, or drag to move.`
    );
    thumb.setAttribute("draggable", "true");
    thumb.dataset.slideIndex = String(index);

    const image = document.createElement("img");
    image.src = slide.imageUrl;
    image.alt = "";
    image.loading = "lazy";
    image.draggable = false;

    const number = document.createElement("span");
    number.className = "thumb-num";
    number.textContent = String(index + 1);

    const rag = getRagStatus(slide.cognitiveGuide);
    const ragDot = document.createElement("span");
    ragDot.className = `thumb-rag-dot ${rag.class}`;
    ragDot.title = `${rag.label}: ~${slide.cognitiveGuide?.timeGuideDisplay || "20s"}`;

    const actions = document.createElement("div");
    actions.className = "thumb-actions";
    actions.setAttribute("role", "toolbar");
    actions.setAttribute("aria-label", "Slide actions");

    // Grab handle for rearranging slides
    const dragHandle = document.createElement("span");
    dragHandle.className = "thumb-action-btn thumb-drag-handle";
    dragHandle.setAttribute("role", "button");
    dragHandle.setAttribute("tabindex", "0");
    dragHandle.setAttribute("title", "Drag to reorder (drop above to place before)");
    dragHandle.setAttribute("aria-label", `Drag slide ${index + 1} to reorder`);
    dragHandle.textContent = "⋮⋮";

    // Hide / Unhide button (icon-only)
    const hideBtn = document.createElement("span");
    hideBtn.className = `thumb-action-btn thumb-hide-btn ${slide.hidden ? "is-hidden" : ""}`;
    hideBtn.setAttribute("role", "button");
    hideBtn.setAttribute("tabindex", "0");
    hideBtn.setAttribute("title", slide.hidden ? "Unhide slide" : "Hide slide");
    hideBtn.setAttribute("aria-label", slide.hidden ? `Unhide slide ${index + 1}` : `Hide slide ${index + 1}`);
    hideBtn.textContent = slide.hidden ? "⊘" : "👁";
    hideBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await toggleHideSlide(index);
    });
    hideBtn.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        await toggleHideSlide(index);
      }
    });

    // Delete button (icon-only)
    const deleteBtn = document.createElement("span");
    deleteBtn.className = "thumb-action-btn thumb-delete-btn";
    deleteBtn.setAttribute("role", "button");
    deleteBtn.setAttribute("tabindex", "0");
    deleteBtn.setAttribute("title", "Delete slide");
    deleteBtn.setAttribute("aria-label", `Delete slide ${index + 1}`);
    deleteBtn.textContent = "🗑";
    deleteBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await deleteSlide(index);
    });
    deleteBtn.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        await deleteSlide(index);
      }
    });

    actions.append(dragHandle, hideBtn, deleteBtn);
    thumb.append(image, number, ragDot, actions);

    if (slide.hidden) {
      const hiddenTag = document.createElement("span");
      hiddenTag.className = "thumb-hidden-tag";
      hiddenTag.textContent = "⊘ Hidden";
      thumb.appendChild(hiddenTag);
    }

    thumb.addEventListener("click", () => renderSlide(index));

    // Keyboard accessibility for reordering (Alt+ArrowUp, Alt+ArrowDown)
    thumb.addEventListener("keydown", async (e) => {
      if ((e.altKey || e.metaKey) && e.key === "ArrowUp" && index > 0) {
        e.preventDefault();
        await moveSlideOrder(index, index - 1);
        const updatedThumb = thumbnailsGrid.children[index - 1];
        updatedThumb?.focus();
      } else if (
        (e.altKey || e.metaKey) &&
        e.key === "ArrowDown" &&
        index < currentDeck.slides.length - 1
      ) {
        e.preventDefault();
        await moveSlideOrder(index, index + 1);
        const updatedThumb = thumbnailsGrid.children[index + 1];
        updatedThumb?.focus();
      }
    });

    // Drag-and-drop event handlers
    thumb.addEventListener("dragstart", (e) => {
      draggedSlideIndex = index;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(index));
      setTimeout(() => thumb.classList.add("is-dragging"), 0);
    });

    thumb.addEventListener("dragend", () => {
      draggedSlideIndex = null;
      thumbnailsGrid.querySelectorAll(".thumb-item").forEach((el) => {
        el.classList.remove("is-dragging", "drop-target-above", "drop-target-below");
      });
    });

    thumb.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      autoScrollContainerOnDrag(thumbnailsGrid, e.clientY);
      if (draggedSlideIndex === null || draggedSlideIndex === index) {
        thumb.classList.remove("drop-target-above", "drop-target-below");
        return;
      }

      const rect = thumb.getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      const isAbove = e.clientY < midpoint;

      thumb.classList.toggle("drop-target-above", isAbove);
      thumb.classList.toggle("drop-target-below", !isAbove);
    });

    thumb.addEventListener("dragleave", (e) => {
      if (!thumb.contains(e.relatedTarget)) {
        thumb.classList.remove("drop-target-above", "drop-target-below");
      }
    });

    thumb.addEventListener("drop", async (e) => {
      e.preventDefault();
      thumb.classList.remove("drop-target-above", "drop-target-below");
      const rawSource = e.dataTransfer.getData("text/plain");
      const sourceIdx =
        draggedSlideIndex ??
        (rawSource !== "" ? Number.parseInt(rawSource, 10) : null);
      if (sourceIdx === null || !Number.isInteger(sourceIdx) || sourceIdx === index) return;

      const rect = thumb.getBoundingClientRect();
      const isAbove = e.clientY < rect.top + rect.height / 2;

      // When isAbove is true: drop BEFORE this slide (shifts this and subsequent slides forward)
      // When isAbove is false: drop AFTER this slide
      let targetIdx;
      if (isAbove) {
        targetIdx = sourceIdx > index ? index : index - 1;
      } else {
        targetIdx = sourceIdx < index ? index : index + 1;
      }

      await moveSlideOrder(sourceIdx, targetIdx);
    });

    thumbnailsGrid.appendChild(thumb);
  });

  if (slideSorterModal?.open) {
    renderSlideSorterCards();
  }
}

function renderSlideSorterCards() {
  if (!slideSorterGrid || !currentDeck?.slides) return;
  const slides = currentDeck.slides;
  const total = slides.length;
  if (slideSorterCountBadge) {
    slideSorterCountBadge.textContent = `${total} ${total === 1 ? "slide" : "slides"}`;
  }

  slideSorterGrid.innerHTML = "";
  slides.forEach((slide, index) => {
    const card = document.createElement("div");
    card.className = `sorter-card ${index === currentSlideIndex ? "active" : ""} ${slide.hidden ? "is-hidden" : ""}`;
    card.setAttribute("role", "listitem");
    card.setAttribute("tabindex", "0");
    card.setAttribute("draggable", "true");
    card.dataset.slideIndex = String(index);
    const displayTitle = slide.title || `Slide ${index + 1}`;
    card.setAttribute(
      "aria-label",
      `Slide ${index + 1} of ${total}: ${displayTitle}${slide.hidden ? " (Hidden)" : ""}. Drag to rearrange, press Alt+Left or Alt+Right to move, Enter to open.`
    );

    const preview = document.createElement("div");
    preview.className = "sorter-card-preview";

    const img = document.createElement("img");
    img.src = slide.imageUrl;
    img.alt = "";
    img.loading = "lazy";
    img.draggable = false;

    const topLeft = document.createElement("div");
    topLeft.className = "sorter-card-top-left";

    const posBtn = document.createElement("button");
    posBtn.type = "button";
    posBtn.className = "sorter-pos-btn";
    posBtn.title = `Slide ${index + 1} · Click to type a new position (1–${total})`;
    posBtn.setAttribute("aria-label", `Move slide ${index + 1} to a specific position`);
    posBtn.innerHTML = `<span class="sorter-grip-dots" aria-hidden="true">⋮⋮</span><span>#${index + 1}</span>`;

    posBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (total <= 1) return;
      const input = document.createElement("input");
      input.type = "number";
      input.className = "sorter-pos-input";
      input.min = "1";
      input.max = String(total);
      input.value = String(index + 1);
      input.setAttribute("aria-label", `Target position for slide ${index + 1}`);

      let committed = false;
      const commitPosition = async () => {
        if (committed) return;
        committed = true;
        const parsed = Number.parseInt(input.value, 10);
        if (Number.isInteger(parsed)) {
          const destIdx = clamp(parsed - 1, 0, total - 1);
          if (destIdx !== index) {
            await moveSlideOrder(index, destIdx);
            const movedCard = slideSorterGrid.children[destIdx];
            movedCard?.focus();
            return;
          }
        }
        if (input.parentNode === topLeft) {
          topLeft.replaceChild(posBtn, input);
        }
      };

      input.addEventListener("click", (ev) => ev.stopPropagation());
      input.addEventListener("dblclick", (ev) => ev.stopPropagation());
      input.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitPosition();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          committed = true;
          if (input.parentNode === topLeft) {
            topLeft.replaceChild(posBtn, input);
          }
          card.focus();
        }
      });
      input.addEventListener("blur", () => {
        commitPosition();
      });

      topLeft.replaceChild(input, posBtn);
      input.focus();
      input.select();
    });

    topLeft.appendChild(posBtn);

    const actions = document.createElement("div");
    actions.className = "sorter-card-actions";
    actions.setAttribute("role", "toolbar");
    actions.setAttribute("aria-label", `Slide ${index + 1} quick actions`);

    const movePrevBtn = document.createElement("button");
    movePrevBtn.type = "button";
    movePrevBtn.className = "sorter-action-btn sorter-move-prev-btn";
    movePrevBtn.textContent = "←";
    movePrevBtn.disabled = index === 0;
    movePrevBtn.title = "Move slide earlier (Alt+Left)";
    movePrevBtn.setAttribute("aria-label", `Move slide ${index + 1} earlier`);
    movePrevBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (index > 0) {
        const dest = index - 1;
        await moveSlideOrder(index, dest);
        slideSorterGrid.children[dest]?.focus();
      }
    });

    const moveNextBtn = document.createElement("button");
    moveNextBtn.type = "button";
    moveNextBtn.className = "sorter-action-btn sorter-move-next-btn";
    moveNextBtn.textContent = "→";
    moveNextBtn.disabled = index === total - 1;
    moveNextBtn.title = "Move slide later (Alt+Right)";
    moveNextBtn.setAttribute("aria-label", `Move slide ${index + 1} later`);
    moveNextBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (index < total - 1) {
        const dest = index + 1;
        await moveSlideOrder(index, dest);
        slideSorterGrid.children[dest]?.focus();
      }
    });

    const hideBtn = document.createElement("button");
    hideBtn.type = "button";
    hideBtn.className = `sorter-action-btn sorter-hide-btn ${slide.hidden ? "is-hidden" : ""}`;
    hideBtn.textContent = slide.hidden ? "⊘" : "👁";
    hideBtn.title = slide.hidden ? "Unhide slide" : "Hide slide";
    hideBtn.setAttribute("aria-label", slide.hidden ? `Unhide slide ${index + 1}` : `Hide slide ${index + 1}`);
    hideBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await toggleHideSlide(index);
      slideSorterGrid.children[index]?.focus();
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "sorter-action-btn sorter-delete-btn";
    deleteBtn.textContent = "🗑";
    deleteBtn.disabled = total <= 1;
    deleteBtn.title = "Delete slide";
    deleteBtn.setAttribute("aria-label", `Delete slide ${index + 1}`);
    deleteBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await deleteSlide(index);
    });

    actions.append(movePrevBtn, moveNextBtn, hideBtn, deleteBtn);

    const rag = getRagStatus(slide.cognitiveGuide);
    const ragDot = document.createElement("span");
    ragDot.className = `sorter-card-rag ${rag.class}`;
    ragDot.title = `${rag.label}: ~${slide.cognitiveGuide?.timeGuideDisplay || "20s"}`;

    preview.append(img, topLeft, actions, ragDot);

    if (slide.hidden) {
      const hiddenTag = document.createElement("span");
      hiddenTag.className = "thumb-hidden-tag";
      hiddenTag.textContent = "⊘ Hidden";
      preview.appendChild(hiddenTag);
    }

    const footer = document.createElement("div");
    footer.className = "sorter-card-footer";

    const titleEl = document.createElement("span");
    titleEl.className = "sorter-card-title";
    titleEl.textContent = displayTitle;
    titleEl.title = displayTitle;

    const badges = document.createElement("span");
    badges.className = "sorter-card-badges";

    if (index === currentSlideIndex) {
      const currentPill = document.createElement("span");
      currentPill.className = "sorter-current-pill";
      currentPill.textContent = "Current";
      badges.appendChild(currentPill);
    }

    const pacePill = document.createElement("span");
    pacePill.className = "sorter-pace-pill";
    pacePill.textContent = `~${slide.cognitiveGuide?.timeGuideDisplay || "20s"}`;
    badges.appendChild(pacePill);

    footer.append(titleEl, badges);
    card.append(preview, footer);

    card.addEventListener("click", () => {
      renderSlide(index);
    });

    card.addEventListener("dblclick", () => {
      renderSlide(index);
      closeSlideSorterModal();
    });

    card.addEventListener("keydown", async (e) => {
      if (e.target !== card) return;
      if ((e.altKey || e.metaKey) && (e.key === "ArrowLeft" || e.key === "ArrowUp")) {
        e.preventDefault();
        if (index > 0) {
          const dest = index - 1;
          await moveSlideOrder(index, dest);
          slideSorterGrid.children[dest]?.focus();
        }
      } else if ((e.altKey || e.metaKey) && (e.key === "ArrowRight" || e.key === "ArrowDown")) {
        e.preventDefault();
        if (index < total - 1) {
          const dest = index + 1;
          await moveSlideOrder(index, dest);
          slideSorterGrid.children[dest]?.focus();
        }
      } else if (!e.altKey && !e.metaKey && !e.ctrlKey && e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) slideSorterGrid.children[index - 1]?.focus();
      } else if (!e.altKey && !e.metaKey && !e.ctrlKey && e.key === "ArrowRight") {
        e.preventDefault();
        if (index < total - 1) slideSorterGrid.children[index + 1]?.focus();
      } else if (e.key === "Enter") {
        e.preventDefault();
        renderSlide(index);
        closeSlideSorterModal();
      } else if (e.key === " ") {
        e.preventDefault();
        renderSlide(index);
      }
    });

    card.addEventListener("dragstart", (e) => {
      if (e.target instanceof HTMLInputElement) {
        e.preventDefault();
        return;
      }
      sorterDraggedSlideIndex = index;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(index));
      setTimeout(() => card.classList.add("is-dragging"), 0);
    });

    card.addEventListener("dragend", () => {
      sorterDraggedSlideIndex = null;
      slideSorterGrid.querySelectorAll(".sorter-card").forEach((el) => {
        el.classList.remove("is-dragging", "drop-target-before", "drop-target-after");
      });
    });

    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      autoScrollContainerOnDrag(slideSorterGrid, e.clientY);
      if (sorterDraggedSlideIndex === null || sorterDraggedSlideIndex === index) {
        card.classList.remove("drop-target-before", "drop-target-after");
        return;
      }

      slideSorterGrid.querySelectorAll(".sorter-card.drop-target-before, .sorter-card.drop-target-after").forEach((el) => {
        if (el !== card) el.classList.remove("drop-target-before", "drop-target-after");
      });

      const rect = card.getBoundingClientRect();
      const isBefore = e.clientX < rect.left + rect.width / 2;
      card.classList.toggle("drop-target-before", isBefore);
      card.classList.toggle("drop-target-after", !isBefore);
    });

    card.addEventListener("dragleave", (e) => {
      if (!card.contains(e.relatedTarget)) {
        card.classList.remove("drop-target-before", "drop-target-after");
      }
    });

    card.addEventListener("drop", async (e) => {
      e.preventDefault();
      card.classList.remove("drop-target-before", "drop-target-after");
      const rawSource = e.dataTransfer.getData("text/plain");
      const sourceIdx =
        sorterDraggedSlideIndex ??
        (rawSource !== "" ? Number.parseInt(rawSource, 10) : null);
      sorterDraggedSlideIndex = null;
      if (sourceIdx === null || !Number.isInteger(sourceIdx) || sourceIdx === index) return;

      const rect = card.getBoundingClientRect();
      const isBefore = e.clientX < rect.left + rect.width / 2;
      const targetIdx = isBefore
        ? (sourceIdx > index ? index : index - 1)
        : (sourceIdx < index ? index : index + 1);

      if (targetIdx === sourceIdx) return;
      await moveSlideOrder(sourceIdx, targetIdx);
      const finalIdx = clamp(targetIdx, 0, currentDeck.slides.length - 1);
      slideSorterGrid.children[finalIdx]?.focus();
    });

    slideSorterGrid.appendChild(card);
  });
}

function setSlideSorterDensity(density) {
  if (!slideSorterGrid) return;
  slideSorterDensity = density;
  slideSorterGrid.classList.toggle("density-compact", density === "compact");
  slideSorterGrid.classList.toggle("density-large", density === "large");
  slideSorterModal?.querySelectorAll(".sorter-density-btn").forEach((btn) => {
    const isActive = btn.dataset.sorterDensity === density;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

function openSlideSorterModal() {
  if (!slideSorterModal || !currentDeck?.slides) return;
  renderSlideSorterCards();
  if (!slideSorterModal.open) {
    if (typeof slideSorterModal.showModal === "function") {
      slideSorterModal.showModal();
    } else {
      slideSorterModal.setAttribute("open", "");
    }
  }
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      const activeCard = slideSorterGrid?.querySelector(".sorter-card.active");
      activeCard?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
}

function closeSlideSorterModal() {
  if (!slideSorterModal?.open) return;
  if (typeof slideSorterModal.close === "function") {
    slideSorterModal.close();
  } else {
    slideSorterModal.removeAttribute("open");
  }
}

function initSlideSorterModal() {
  openSlideSorterBtn?.addEventListener("click", () => {
    openSlideSorterModal();
  });

  if (!slideSorterModal) return;

  slideSorterModal.addEventListener("close", () => {
    slideSorterModal.returnValue = "";
    sorterDraggedSlideIndex = null;
  });

  slideSorterModal.querySelectorAll(".sorter-density-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sorterDensity) {
        setSlideSorterDensity(btn.dataset.sorterDensity);
      }
    });
  });

  // Fallback light-dismiss for browsers without native <dialog closedby="any">
  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    const isOutsideDialog = (event) => {
      const rect = slideSorterModal.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    slideSorterModal.addEventListener("pointerdown", (event) => {
      pressedOutside = event.target === slideSorterModal && isOutsideDialog(event);
    });
    slideSorterModal.addEventListener("pointerup", (event) => {
      if (pressedOutside && sorterDraggedSlideIndex === null && isOutsideDialog(event)) {
        closeSlideSorterModal();
      }
      pressedOutside = false;
    });
  }
}

async function toggleHideSlide(index) {
  if (!currentDeck?.slides || !currentDeck.slides[index]) return;
  const slide = currentDeck.slides[index];
  const slideNum = slide.number;
  slide.hidden = !slide.hidden;

  renderThumbnails();
  const slideHiddenBadge = document.getElementById("slideHiddenBadge");
  if (slideHiddenBadge && currentSlideIndex === index) {
    slideHiddenBadge.classList.toggle("hidden", !slide.hidden);
  }
  if (!isPresentationWindow) {
    renderPresenterFilmstrip();
    updatePresenterStageUI();
  }

  setSlideOrderFeedback("saving", '<span aria-hidden="true">⏳</span><span>Saving…</span>');

  try {
    const res = await fetch(`/api/decks/${encodeURIComponent(currentDeck.id)}/slides/${encodeURIComponent(slideNum)}/toggle-hide`, {
      method: "POST"
    });
    if (!res.ok) throw new Error("Failed to toggle slide hide status");
    setSlideOrderFeedback(
      "saved",
      `<span aria-hidden="true">✓</span><span>${slide.hidden ? "Slide hidden" : "Slide visible"}</span>`,
      2400
    );
  } catch (err) {
    console.error("Error toggling slide hide:", err);
    setSlideOrderFeedback("error", '<span aria-hidden="true">⚠️</span><span>Save failed</span>', 3500);
  }
}

async function deleteSlide(index) {
  if (!currentDeck?.slides || !currentDeck.slides[index]) return;
  if (currentDeck.slides.length <= 1) {
    alert("Cannot delete the only remaining slide in the deck.");
    return;
  }

  const slide = currentDeck.slides[index];
  const slideNum = slide.number;
  if (typeof window !== "undefined" && typeof window.confirm === "function") {
    if (!window.confirm(`Delete Slide ${slideNum}? This cannot be undone.`)) {
      return;
    }
  }

  currentDeck.slides.splice(index, 1);
  currentDeck.slides.forEach((s, i) => {
    const oldNum = s.number;
    const newNum = i + 1;
    s.number = newNum;
    if (typeof s.title === "string" && new RegExp(`^Slide\\s+${oldNum}$`, "i").test(s.title.trim())) {
      s.title = `Slide ${newNum}`;
    }
  });
  currentDeck.totalSlides = currentDeck.slides.length;

  if (currentSlideIndex >= currentDeck.slides.length) {
    currentSlideIndex = currentDeck.slides.length - 1;
  }

  syncLocalNotesCacheFromDeck(currentDeck);
  renderThumbnails();
  if (!isPresentationWindow) renderPresenterFilmstrip();
  renderSlide(currentSlideIndex);

  setSlideOrderFeedback("saving", '<span aria-hidden="true">⏳</span><span>Deleting…</span>');

  try {
    const res = await fetch(`/api/decks/${encodeURIComponent(currentDeck.id)}/slides/${encodeURIComponent(slideNum)}`, {
      method: "DELETE"
    });
    if (!res.ok) throw new Error("Failed to delete slide");
    setSlideOrderFeedback("saved", '<span aria-hidden="true">✓</span><span>Slide deleted</span>', 2400);
  } catch (err) {
    console.error("Error deleting slide:", err);
    setSlideOrderFeedback("error", '<span aria-hidden="true">⚠️</span><span>Delete failed</span>', 3500);
  }
}

async function moveSlideOrder(fromIndex, toIndex) {
  if (!currentDeck?.slides || fromIndex === toIndex) return;
  const targetIndex = clamp(toIndex, 0, currentDeck.slides.length - 1);
  if (fromIndex === targetIndex) return;

  const currentActiveSlide = currentDeck.slides[currentSlideIndex];
  const [movedSlide] = currentDeck.slides.splice(fromIndex, 1);
  currentDeck.slides.splice(targetIndex, 0, movedSlide);

  currentDeck.slides.forEach((slide, idx) => {
    const oldNum = slide.number;
    const newNum = idx + 1;
    slide.number = newNum;
    if (typeof slide.title === "string" && new RegExp(`^Slide\\s+${oldNum}$`, "i").test(slide.title.trim())) {
      slide.title = `Slide ${newNum}`;
    }
  });

  const newActiveIndex = currentDeck.slides.indexOf(currentActiveSlide);
  currentSlideIndex = newActiveIndex >= 0 ? newActiveIndex : 0;

  syncLocalNotesCacheFromDeck(currentDeck);
  renderThumbnails();
  if (!isPresentationWindow) {
    renderPresenterFilmstrip();
    updatePresenterStageUI();
  }
  updateActiveThumbnail(currentSlideIndex);
  if (currentSlideNum) currentSlideNum.textContent = String(currentSlideIndex + 1);
  if (totalSlidesNum) totalSlidesNum.textContent = String(currentDeck.slides.length);
  if (progressBar) {
    const progress = ((currentSlideIndex + 1) / currentDeck.slides.length) * 100;
    progressBar.style.width = `${progress}%`;
    progressBar.setAttribute("aria-valuenow", String(currentSlideIndex + 1));
  }
  if (prevBtn) prevBtn.disabled = currentSlideIndex === 0;
  if (nextBtn) nextBtn.disabled = currentSlideIndex === currentDeck.slides.length - 1;

  if (answerLiveRegion) {
    answerLiveRegion.textContent = `Slide moved from position ${fromIndex + 1} to position ${targetIndex + 1}.`;
  }
  if (!isPresentationWindow) {
    broadcastSlideshowSync("SLIDE_CHANGE");
  }

  await persistSlideOrder(currentDeck.id, fromIndex, targetIndex);
}

function persistSlideOrder(deckId, fromIndex, targetIndex) {
  if (!deckId) return Promise.resolve();

  setSlideOrderFeedback("saving", '<span aria-hidden="true">⏳</span><span>Saving…</span>');

  const runSave = async () => {
    try {
      const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}/reorder-slides`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromIndex, toIndex: targetIndex })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to save slide order.");
      }

      setSlideOrderFeedback("saved", '<span aria-hidden="true">✓</span><span>Saved</span>', 2400);
    } catch (error) {
      console.error("Error saving slide order:", error);
      setSlideOrderFeedback("error", '<span aria-hidden="true">⚠️</span><span>Save failed</span>', 3500);
    }
  };

  slideOrderPersistChain = slideOrderPersistChain.then(runSave, runSave);
  return slideOrderPersistChain;
}

function updateActiveThumbnail(index) {
  const items = thumbnailsGrid.querySelectorAll(".thumb-item");
  items.forEach((item, itemIndex) => {
    item.classList.toggle("active", itemIndex === index);
    item.setAttribute("aria-current", itemIndex === index ? "true" : "false");
    if (itemIndex === index && thumbnailsGrid) {
      const containerTop = thumbnailsGrid.scrollTop;
      const containerHeight = thumbnailsGrid.clientHeight;
      const itemTop = item.offsetTop;
      const itemHeight = item.offsetHeight;

      if (itemTop < containerTop) {
        thumbnailsGrid.scrollTo({ top: itemTop, behavior: "smooth" });
      } else if (itemTop + itemHeight > containerTop + containerHeight) {
        thumbnailsGrid.scrollTo({
          top: itemTop + itemHeight - containerHeight,
          behavior: "smooth"
        });
      }
    }
  });

  if (slideSorterModal?.open && slideSorterGrid) {
    const sorterCards = slideSorterGrid.querySelectorAll(".sorter-card");
    sorterCards.forEach((card, cardIdx) => {
      const isActive = cardIdx === index;
      card.classList.toggle("active", isActive);
      const badges = card.querySelector(".sorter-card-badges");
      const existingPill = badges?.querySelector(".sorter-current-pill");
      if (isActive && badges && !existingPill) {
        const currentPill = document.createElement("span");
        currentPill.className = "sorter-current-pill";
        currentPill.textContent = "Current";
        badges.prepend(currentPill);
      } else if (!isActive && existingPill) {
        existingPill.remove();
      }
    });
  }
}

function switchSidebarTab(tabName) {
  activeSidebarTab = tabName;
  sidebar.classList.remove("collapsed");
  toggleSidebarBtn?.setAttribute("aria-expanded", "true");

  const editorActive = tabName === "editor";
  tabOverviewBtn?.classList.toggle("active", !editorActive);
  tabOverviewBtn?.setAttribute("aria-selected", String(!editorActive));
  tabEditorBtn?.classList.toggle("active", editorActive);
  tabEditorBtn?.setAttribute("aria-selected", String(editorActive));
  thumbnailsGrid?.classList.toggle("hidden", editorActive);
  componentEditorView?.classList.toggle("hidden", !editorActive);

  if (editorActive) {
    renderComponentEditorPanel();
    updateAgentPathwayCopy();
  }
  renderEditTargetSelection();
}

function editorSubsectionHeading(title, description) {
  const heading = document.createElement("div");
  heading.className = "component-subsection-heading";

  const titleElement = document.createElement("strong");
  titleElement.textContent = title;
  heading.appendChild(titleElement);

  if (description) {
    const descriptionElement = document.createElement("span");
    descriptionElement.textContent = description;
    heading.appendChild(descriptionElement);
  }
  return heading;
}

function getGeminiBuildStatus(slide, cell) {
  const requestKey = geminiBuildRequestKey(currentDeck?.id, slide.number, cell.id);
  const requestState = geminiBuildRequestStates[requestKey] || null;
  const matchingBuild = Array.isArray(slide.progressiveBuilds)
    ? slide.progressiveBuilds.find((build) => build?.id === cell.id)
    : null;
  const storedStatus = normalizeMediaStatus(
    matchingBuild?.generationStatus || cell.generationStatus || cell.status || "planned"
  );
  const qaStatus = normalizeMediaStatus(matchingBuild?.qaStatus || cell.qaStatus);

  if (requestState) return { ...requestState, storedStatus, qaStatus };
  if (approvedGeminiImageUrl(slide, matchingBuild || cell)) {
    return { state: "success", label: "Approved", message: "", storedStatus, qaStatus };
  }
  if (
    storedStatus === "error" ||
    storedStatus === "failed" ||
    qaStatus === "failed" ||
    qaStatus === "rejected" ||
    qaStatus === "unapproved"
  ) {
    return {
      state: "error",
      label: qaStatus === "rejected" || qaStatus === "unapproved" ? "Not approved" : "Error",
      message: qaStatus === "rejected" || qaStatus === "unapproved"
        ? "This image did not pass approval and is not in the click sequence."
        : "Generation failed.",
      storedStatus,
      qaStatus
    };
  }
  if (
    storedStatus === "ready" ||
    storedStatus === "queued" ||
    storedStatus === "pending" ||
    qaStatus === "pending" ||
    qaStatus === "pending-qa" ||
    qaStatus === "awaiting-approval"
  ) {
    const awaitingQa = storedStatus === "ready" || qaStatus.includes("pending") || qaStatus === "awaiting-approval";
    return {
      state: "queued",
      label: awaitingQa ? "Pending QA" : "Queued",
      message: awaitingQa
        ? "Generated image is awaiting approval and is not yet a click build."
        : "Generation is queued.",
      storedStatus,
      qaStatus
    };
  }
  return { state: "planned", label: "Planned", message: "", storedStatus, qaStatus };
}

function setGeminiBuildRequestState(deckId, slideNumber, buildId, state) {
  geminiBuildRequestStates[geminiBuildRequestKey(deckId, slideNumber, buildId)] = state;
}

function clearGeminiBuildRequestStatesForSlide(deckId, slideNumber) {
  const keyPrefix = `${deckId}:${slideNumber}:`;
  Object.keys(geminiBuildRequestStates).forEach((key) => {
    if (key.startsWith(keyPrefix)) delete geminiBuildRequestStates[key];
  });
}

function slideHasWorkingGeminiRequest(deckId, slideNumber) {
  const keyPrefix = `${deckId}:${slideNumber}:`;
  return Object.entries(geminiBuildRequestStates).some(
    ([key, state]) => key.startsWith(keyPrefix) && state?.state === "working"
  );
}

function isCurrentGeminiBuildRequest(deckId, slideNumber, buildId, requestToken) {
  return geminiBuildRequestStates[
    geminiBuildRequestKey(deckId, slideNumber, buildId)
  ]?.requestToken === requestToken;
}

function updateGeneratedImageFallback(slide, buildId, imageUrl, qaStatus = null) {
  if (!imageUrl || slideHasProtectedVideoMedia(slide)) return;
  const cell = slide.geminiImageCells?.find((candidate) => candidate?.id === buildId);
  if (cell) {
    cell.status = "ready";
    cell.generationStatus = "ready";
    cell.qaStatus = qaStatus || cell.qaStatus || "pending-qa";
    cell.outputImageUrl = imageUrl;
  }
  const build = slide.progressiveBuilds?.find((candidate) => candidate?.id === buildId);
  if (build && !isVideoMediaEntry(build)) {
    build.kind = "image";
    build.mediaType = "image";
    build.imageUrl = imageUrl;
    build.outputImageUrl = imageUrl;
    build.generationStatus = "ready";
    build.qaStatus = qaStatus || build.qaStatus || cell?.qaStatus || "pending-qa";
  }
}

async function generateGeminiBuildCell(slide, cell) {
  if (!currentDeck || !slide || !cell?.id) return;

  const requestedDeckId = currentDeck.id;
  const requestedDeckSessionToken = deckSessionToken;
  const requestedSlideNumber = slide.number;
  const requestedBuildId = cell.id;
  if (
    slideHasProtectedVideoMedia(slide) ||
    slideHasWorkingGeminiRequest(requestedDeckId, requestedSlideNumber)
  ) return;
  const requestToken = ++geminiBuildRequestCounter;
  const initialBuild = slide.progressiveBuilds?.find(
    (candidate) => candidate?.id === requestedBuildId
  );
  const previousGeneratedImageUrl =
    cell.outputImageUrl ||
    (initialBuild?.generationStatus === "ready" ? initialBuild.imageUrl : "") ||
    "";

  setGeminiBuildRequestState(requestedDeckId, requestedSlideNumber, requestedBuildId, {
    state: "working",
    label: "Generating",
    message: "Sending this planned build to Gemini…",
    requestToken
  });
  if (activeSidebarTab === "editor") renderComponentEditorPanel();

  try {
    const response = await fetch(
      `/api/decks/${encodeURIComponent(requestedDeckId)}/slides/${encodeURIComponent(requestedSlideNumber)}/builds/${encodeURIComponent(requestedBuildId)}/generate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      }
    );
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) {
      throw new Error(data.error || `Gemini generation failed (${response.status}).`);
    }

    // A slow request may finish after the user changes decks. Never merge its
    // response into a different deck, and re-check protected media before any
    // client-side slide mutation.
    if (
      !currentDeck ||
      currentDeck.id !== requestedDeckId ||
      deckSessionToken !== requestedDeckSessionToken ||
      !isCurrentGeminiBuildRequest(
        requestedDeckId,
        requestedSlideNumber,
        requestedBuildId,
        requestToken
      )
    ) return;
    const liveSlide = currentDeck.slides.find(
      (candidate) => Number(candidate.number) === Number(requestedSlideNumber)
    );
    if (!liveSlide) return;
    if (slideHasProtectedVideoMedia(liveSlide)) {
      throw new Error("Image generation is unavailable while this slide contains protected video.");
    }

    if (data.protectedVideoDetected && !data.imageUrl) {
      throw new Error(
        String(data.status || "Gemini returned protected video instead of the requested image build.")
      );
    }

    if (data.slide && typeof data.slide === "object") {
      const liveInteractiveCells = liveSlide.interactiveCells;
      Object.assign(liveSlide, data.slide);
      if (liveInteractiveCells) liveSlide.interactiveCells = liveInteractiveCells;
    }
    if (data.imageUrl) {
      updateGeneratedImageFallback(
        liveSlide,
        requestedBuildId,
        data.imageUrl,
        data.qaStatus || null
      );
    }

    const returnedCell = liveSlide.geminiImageCells?.find(
      (candidate) => candidate?.id === requestedBuildId
    );
    const matchingBuild = liveSlide.progressiveBuilds?.find(
      (candidate) => candidate?.id === requestedBuildId
    );
    const returnedGeneratedImageUrl =
      returnedCell?.outputImageUrl ||
      (matchingBuild?.generationStatus === "ready" ? matchingBuild.imageUrl : "") ||
      "";
    const hasGeneratedImage = Boolean(
      data.imageUrl ||
      (returnedGeneratedImageUrl && returnedGeneratedImageUrl !== previousGeneratedImageUrl)
    );
    const isApproved = Boolean(
      matchingBuild && approvedGeminiImageUrl(liveSlide, matchingBuild)
    );
    setGeminiBuildRequestState(requestedDeckId, requestedSlideNumber, requestedBuildId, {
      state: isApproved ? "success" : "queued",
      label: isApproved ? "Approved" : hasGeneratedImage ? "Pending QA" : "Queued",
      message: isApproved
        ? "Approved image added to the click sequence."
        : hasGeneratedImage
          ? "Generated image is awaiting approval and is not yet a click build."
          : String(data.status || "Generation queued in Gemini.")
    });

    if (currentDeck.slides[currentSlideIndex] === liveSlide) {
      if (isApproved) {
        const generatedStepIndex = normalizeBuildSteps(liveSlide).findIndex(
          (build) => build.id === requestedBuildId
        );
        if (generatedStepIndex >= 0) currentMediaBuildStep = generatedStepIndex + 1;
      }
      renderSlideStage(liveSlide);
      if (activeSidebarTab === "editor") renderComponentEditorPanel();
    }
  } catch (error) {
    if (
      !currentDeck ||
      currentDeck.id !== requestedDeckId ||
      deckSessionToken !== requestedDeckSessionToken ||
      !isCurrentGeminiBuildRequest(
        requestedDeckId,
        requestedSlideNumber,
        requestedBuildId,
        requestToken
      )
    ) return;
    setGeminiBuildRequestState(requestedDeckId, requestedSlideNumber, requestedBuildId, {
      state: "error",
      label: "Error",
      message: error.message || "Gemini generation failed."
    });
    if (
      activeSidebarTab === "editor" &&
      Number(currentDeck.slides[currentSlideIndex]?.number) === Number(requestedSlideNumber)
    ) {
      renderComponentEditorPanel();
    }
  }
}

function appendGeminiBuildSection(container, slide, cells) {
  const section = document.createElement("section");
  section.className = "component-editor-section gemini-build-section";
  const slideGenerationInFlight = cells.some(
    (candidate) => getGeminiBuildStatus(slide, candidate).state === "working"
  );
  section.appendChild(
    editorSubsectionHeading(
      "Gemini image builds",
      `${cells.length} image ${cells.length === 1 ? "cell" : "cells"}`
    )
  );

  cells.forEach((cell, index) => {
    const status = getGeminiBuildStatus(slide, cell);
    const working = status.state === "working";
    const card = document.createElement("article");
    card.className = `gemini-build-card status-${status.state}${working ? " is-working" : ""}`;
    card.setAttribute("aria-busy", String(working));
    card.setAttribute("aria-disabled", String(working));

    const header = document.createElement("div");
    header.className = "gemini-build-card-header";
    const label = document.createElement("strong");
    label.textContent = cell.label || `Gemini image build ${index + 1}`;
    const badge = document.createElement("span");
    badge.className = `gemini-build-status status-${status.state}`;
    badge.textContent = status.label;
    header.append(label, badge);

    const promptDetails = document.createElement("details");
    promptDetails.className = "gemini-build-prompt";
    if (working) {
      promptDetails.setAttribute("aria-disabled", "true");
      promptDetails.setAttribute("inert", "");
    }
    const promptSummary = document.createElement("summary");
    promptSummary.textContent = "View Gemini prompt";
    const promptText = document.createElement("p");
    promptText.textContent = cell.prompt;
    promptDetails.append(promptSummary, promptText);

    const footer = document.createElement("div");
    footer.className = "gemini-build-card-footer";
    const feedback = document.createElement("span");
    feedback.className = "gemini-build-feedback";
    if (status.message) {
      feedback.setAttribute("role", "status");
      feedback.setAttribute("aria-live", "polite");
    }
    feedback.textContent = status.message || "Still-image build; video assets are left unchanged.";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-secondary-small gemini-build-generate-btn";
    button.disabled = slideGenerationInFlight;
    button.textContent = working
      ? "Generating…"
      : status.storedStatus === "ready" || status.state === "success"
        ? "Regenerate"
        : status.state === "queued" || status.state === "error"
          ? "Retry"
          : "Generate";
    button.setAttribute(
      "aria-label",
      `${button.textContent} ${cell.label || `Gemini image build ${index + 1}`}`
    );
    button.addEventListener("click", () => generateGeminiBuildCell(slide, cell));

    footer.append(feedback, button);
    card.append(header, promptDetails, footer);
    section.appendChild(card);
  });

  container.appendChild(section);
}

function renderComponentEditorPanel() {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  if (!slide) return;
  if (changeSlideHeading) changeSlideHeading.textContent = `Edit slide ${slide.number}`;
  renderSelectedTargetSummary();
  renderEditTargetSelection();
  renderVersionHistoryOptions(slide);
}

function renderVersionHistoryOptions(slide) {
  const versionSelect = document.getElementById("versionSelect");
  if (!versionSelect) return;

  const history =
    slide.history && slide.history.length > 0
      ? slide.history
      : [
        {
          id: "original",
          label: "Original Slide Image",
          imageUrl: slide.originalImageUrl || slide.imageUrl
        }
      ];

  versionSelect.innerHTML = history
    .map(
      (entry) => `
      <option value="${escapeHtml(entry.id)}" data-url="${escapeHtml(entry.imageUrl)}">
        ${escapeHtml(entry.label)}
      </option>
    `
    )
    .join("");
}

function triggerAutosaveBounds(slide) {
  if (!slide || !currentDeck) return;
  if (autosaveTimer) clearTimeout(autosaveTimer);
  const storageKey = `deck_bounds_${currentDeck.id}_slide_${slide.number}`;
  const cells = Array.isArray(slide.interactiveCells) ? slide.interactiveCells : [];
  const boundsMap = Object.fromEntries(
    cells.map((cell) => [cell.id, getAnswerRegionSet(cell).primary])
  );
  localStorage.setItem(storageKey, JSON.stringify(boundsMap));

  autosaveTimer = setTimeout(async () => {
    try {
      const response = await fetch(
        `/api/decks/${encodeURIComponent(currentDeck.id)}/slides/${slide.number}/bounds`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interactiveCells: cells })
        }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Boundary save failed (${response.status}).`);
      }
    } catch (error) {
      console.error("Autosave error:", error);
    }
  }, 400);
}

function startEditPointerInteraction(event) {
  if (
    activeSidebarTab !== "editor" ||
    !presenterMode ||
    sidebar?.classList.contains("collapsed")
  ) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  const target = getSelectedEditTarget();
  const resizeHandle = event.target.closest?.(".edit-resize-handle");
  const targetBox = event.target.closest?.(".edit-target-box");

  if (target && (resizeHandle || targetBox)) {
    editPointerInteraction = {
      pointerId: event.pointerId,
      mode: resizeHandle ? "resize" : "move",
      startPoint: pointFromPointerEvent(event),
      originalTarget: {
        ...target,
        bounds: { ...target.bounds },
        point: { ...target.point }
      }
    };
    editTargetOverlay.setPointerCapture?.(event.pointerId);
    return;
  }

  selectTargetAtPoint(pointFromPointerEvent(event));
}

function moveEditPointerInteraction(event) {
  if (!editPointerInteraction || editPointerInteraction.pointerId !== event.pointerId) {
    return;
  }

  event.preventDefault();
  const pointer = pointFromPointerEvent(event);
  const { mode, startPoint, originalTarget } = editPointerInteraction;
  const dx = pointer.x - startPoint.x;
  const dy = pointer.y - startPoint.y;
  const original = originalTarget.bounds;
  let bounds;

  if (mode === "move") {
    bounds = normalizeClientBounds({
      ...original,
      x: clamp(original.x + dx, 0, 100 - original.w),
      y: clamp(original.y + dy, 0, 100 - original.h)
    });
  } else {
    bounds = normalizeClientBounds({
      ...original,
      w: clamp(original.w + dx, 4, 100 - original.x),
      h: clamp(original.h + dy, 4, 100 - original.y)
    });
  }

  setSelectedEditTarget(
    {
      ...originalTarget,
      bounds,
      point:
        mode === "move"
          ? {
            x: originalTarget.point.x + (bounds.x - original.x),
            y: originalTarget.point.y + (bounds.y - original.y)
          }
          : originalTarget.point
    },
    { rerenderPanel: false }
  );
}

function finishEditPointerInteraction(event) {
  if (!editPointerInteraction || editPointerInteraction.pointerId !== event.pointerId) {
    return;
  }

  editTargetOverlay.releasePointerCapture?.(event.pointerId);
  editPointerInteraction = null;
  const target = getSelectedEditTarget();
  syncSelectedComponentBounds(target);
  renderComponentEditorPanel();
}

function togglePresenterMode() {
  presenterMode = !presenterMode;
  document.body.classList.toggle("presenter-mode", presenterMode);
  document.body.classList.toggle("student-mode", !presenterMode);
  modeToggleBtn?.setAttribute("aria-pressed", String(presenterMode));
  modeToggleBtn?.classList.toggle("is-presenter", presenterMode);
  modeToggleBtn?.classList.toggle("is-student", !presenterMode);
  modeToggleBtn?.setAttribute(
    "title",
    presenterMode
      ? "Presenter mode (click for Student mode)"
      : "Student mode (click for Presenter mode)"
  );
  modeToggleBtn?.setAttribute(
    "aria-label",
    presenterMode
      ? "Presenter mode active. Click to switch to Student mode"
      : "Student mode active. Click to switch to Presenter mode"
  );
  if (modeText) {
    modeText.textContent = presenterMode ? "Presenter mode" : "Student mode";
  }

  if (!presenterMode && activeSidebarTab === "editor") {
    switchSidebarTab("overview");
  }
  renderEditTargetSelection();
  if (currentDeck?.slides) {
    if (!presenterMode && currentDeck.slides[currentSlideIndex]?.hidden) {
      let target = currentDeck.slides.findIndex((s, idx) => idx >= currentSlideIndex && !s.hidden);
      if (target === -1) {
        target = currentDeck.slides.findIndex((s) => !s.hidden);
      }
      if (target !== -1) {
        renderSlide(target);
      }
    } else if (currentDeck.slides[currentSlideIndex]) {
      updateStageControls(currentDeck.slides[currentSlideIndex]);
      renderSlide(currentSlideIndex);
    }
  }
}

function openCognitiveModal() {
  if (!currentDeck) return;
  const slide = currentDeck.slides[currentSlideIndex];
  const guide = slide?.cognitiveGuide;
  if (!guide) return;

  const rag = getRagStatus(guide);

  cognitiveModalBody.innerHTML = `
    <div class="cognitive-rag-banner ${rag.class}">
      <div class="rag-banner-left">
        <span class="rag-banner-dot" aria-hidden="true"></span>
        <div>
          <span class="rag-banner-kicker">Slide ${slide.number} · Cognitive Demand</span>
          <strong class="rag-banner-title">${rag.label}</strong>
        </div>
      </div>
      <span class="rag-banner-pill">~${escapeHtml(guide.timeGuideDisplay)}</span>
    </div>

    <div class="metric-grid">
      <div class="metric-box">
        <label>Recommended processing time</label>
        <div class="val">~${escapeHtml(guide.timeGuideDisplay)}</div>
      </div>
      <div class="metric-box">
        <label>Visual complexity index</label>
        <div class="val">${escapeHtml(guide.vciScore)} / 10 <span class="vci-cat-label">(${guide.complexityCategory})</span></div>
      </div>
      <div class="metric-box">
        <label>Reading and scan burden</label>
        <div class="val metric-secondary">${guide.breakdown.wordCount} words · ${guide.breakdown.visualElementsCount} zones</div>
      </div>
      <div class="metric-box">
        <label>Semantic integration load</label>
        <div class="val metric-secondary">${(guide.breakdown.semanticProcessingMs / 1000).toFixed(1)}s active decoding</div>
      </div>
    </div>

    <div class="rag-modal-scale-card">
      <div class="rag-scale-title">
        <span aria-hidden="true">🚥</span>
        <strong>RAG Processing Time Reference</strong>
      </div>
      <div class="rag-scale-row">
        <div class="rag-scale-badge rag-pill-green">
          <span class="rag-dot" aria-hidden="true"></span>
          <span><strong>Low (~5–19s)</strong>: Quick orientation / summary</span>
        </div>
        <div class="rag-scale-badge rag-pill-amber">
          <span class="rag-dot" aria-hidden="true"></span>
          <span><strong>Medium (~20–35s)</strong>: Multi-zone concept decoding</span>
        </div>
        <div class="rag-scale-badge rag-pill-red">
          <span class="rag-dot" aria-hidden="true"></span>
          <span><strong>High (~36s+)</strong>: Dense diagrams &amp; active recall</span>
        </div>
      </div>
    </div>

    <div class="academic-section">
      <h4>Research foundations</h4>
      <ul class="reference-list">
        ${guide.academicReferences
      .map(
        (reference) => `
              <li class="reference-item">
                <strong>${escapeHtml(reference.citation)}</strong>
                <span>${escapeHtml(reference.relevance)}</span>
              </li>
            `
      )
      .join("")}
      </ul>
    </div>
  `;
  cognitiveModal.classList.remove("hidden");
}

function closeCognitiveModal() {
  cognitiveModal?.classList.add("hidden");
}

function initWelcomeModal() {
  const welcomeModal = document.getElementById("welcomeModal");
  const closeWelcomeModalBtn = document.getElementById("closeWelcomeModalBtn");
  const getStartedBtn = document.getElementById("getStartedBtn");
  const aboutAppBtn = document.getElementById("aboutAppBtn");
  const dontShowWelcomeCheckbox = document.getElementById("dontShowWelcomeCheckbox");

  const hidePref = localStorage.getItem("vibeDeck_hide_welcome_modal") === "true";
  if (dontShowWelcomeCheckbox) {
    dontShowWelcomeCheckbox.checked = hidePref;
  }

  // Do not open automatically on startup; users can open anytime via the About button

  function closeWelcome() {
    if (dontShowWelcomeCheckbox) {
      localStorage.setItem("vibeDeck_hide_welcome_modal", String(dontShowWelcomeCheckbox.checked));
    }
    welcomeModal?.classList.add("hidden");
  }

  function openWelcome() {
    welcomeModal?.classList.remove("hidden");
  }

  closeWelcomeModalBtn?.addEventListener("click", closeWelcome);
  getStartedBtn?.addEventListener("click", closeWelcome);
  aboutAppBtn?.addEventListener("click", openWelcome);

  welcomeModal?.addEventListener("click", (event) => {
    if (event.target === welcomeModal) closeWelcome();
  });
}

function goToPreviousSlide() {
  if (!currentDeck) return;
  let target = currentSlideIndex - 1;
  if (!presenterMode) {
    while (target >= 0 && currentDeck.slides[target]?.hidden) {
      target--;
    }
  }
  if (target >= 0) {
    renderSlide(target);
    if (isPresentationWindow) {
      broadcastSlideshowMessage({ type: "GOTO_SLIDE", slideIndex: target });
    }
  }
}

function goToNextSlide() {
  if (!currentDeck) return;
  let target = currentSlideIndex + 1;
  if (!presenterMode) {
    while (target < currentDeck.slides.length && currentDeck.slides[target]?.hidden) {
      target++;
    }
  }
  if (target < currentDeck.slides.length) {
    renderSlide(target);
    if (isPresentationWindow) {
      broadcastSlideshowMessage({ type: "GOTO_SLIDE", slideIndex: target });
    }
  }
}

function toggleSidebar() {
  const collapsed = sidebar.classList.toggle("collapsed");
  toggleSidebarBtn?.setAttribute("aria-expanded", String(!collapsed));
  renderEditTargetSelection();
}

function setupEventListeners() {
  prevBtn?.addEventListener("click", goToPreviousSlide);
  nextBtn?.addEventListener("click", goToNextSlide);
  prevBuildStepBtn?.addEventListener("click", regressMediaBuildStep);
  nextBuildStepBtn?.addEventListener("click", advanceMediaBuildStep);
  prevAnswerBtn?.addEventListener("click", hidePreviousAnswer);
  nextAnswerBtn?.addEventListener("click", revealNextAnswer);
  autoPlayBuildsBtn?.addEventListener("click", toggleAutoPlay);
  videoPlayPauseBtn?.addEventListener("click", () => toggleSlideVideoPlayback({ broadcast: true }));
  stageVideoToggleBtn?.addEventListener("click", () => toggleSlideVideoPlayback({ broadcast: true }));
  videoRestartBtn?.addEventListener("click", () => replaySlideVideo({ broadcast: true }));
  videoPlayFallback?.addEventListener("click", () => {
    playSlideVideo({ broadcast: true });
  });
  slideImage?.addEventListener("click", () => {
    const slide = currentDeck?.slides[currentSlideIndex];
    const buildSteps = getStageBuildSteps(slide);
    if (currentMediaBuildStep < buildSteps.length) {
      advanceMediaBuildStep();
      return;
    }
    if (isCurrentSlideVideo()) {
      toggleSlideVideoPlayback({ broadcast: true });
    }
  });
  editComponentBtn?.addEventListener("click", () => switchSidebarTab("editor"));
  clearEditTargetBtn?.addEventListener("click", () => {
    setSelectedEditTarget(null, { focusInput: true });
  });
  targetRevealModeSelect?.addEventListener("change", () => {
    const slide = currentDeck?.slides[currentSlideIndex];
    if (!slide) return;
    const target = getSelectedEditTarget(slide);
    if (!target) return;
    const newMode = targetRevealModeSelect.value;

    if (target.type === "component") {
      const cell = (slide.interactiveCells || []).find((c) => c.id === target.id);
      if (cell) {
        if (newMode === "none") {
          slide.interactiveCells = (slide.interactiveCells || []).filter((c) => c.id !== cell.id);
          if (slide.interactiveCells.length === 0) {
            slide.isInteractive = false;
          }
          triggerAutosaveBounds(slide);
          setSelectedEditTarget(
            {
              type: "region",
              id: `region_${slide.number}`,
              label: `Custom region on slide ${slide.number}`,
              bounds: { ...target.bounds },
              point: targetPointFromBounds(target.bounds)
            },
            { rerenderPanel: true }
          );
          renderSlideStage(slide);
          return;
        }
        cell.revealMode = newMode;
        triggerAutosaveBounds(slide);
        renderSlideStage(slide);
        renderComponentEditorPanel();
        renderSelectedTargetSummary();
      }
    } else if (target.type === "region") {
      target.revealMode = newMode;
      if (newMode !== "none") {
        if (!Array.isArray(slide.interactiveCells)) {
          slide.interactiveCells = [];
        }
        slide.isInteractive = true;
        if (!slide.interactiveType) {
          slide.interactiveType = "question_reveal";
        }
        const newCellId = `reveal_${slide.number}_${Date.now().toString(36)}`;
        const labelClean = String(target.label || "")
          .replace(/^Custom region on slide \d+/, "Custom reveal")
          .trim() || "Custom reveal";
        const newCell = {
          id: newCellId,
          question: labelClean,
          bounds: { ...target.bounds },
          answerBounds: { ...target.bounds },
          revealMode: newMode,
          confidence: 1,
          provenance: "user-created"
        };
        slide.interactiveCells.push(newCell);
        triggerAutosaveBounds(slide);
        const newTarget = componentEditTarget(slide, newCell, slide.interactiveCells.length - 1);
        setSelectedEditTarget(newTarget, { rerenderPanel: true });
        renderSlideStage(slide);
      }
    }
  });
  targetToggleRevealBtn?.addEventListener("click", () => {
    const slide = currentDeck?.slides[currentSlideIndex];
    if (!slide) return;
    const target = getSelectedEditTarget(slide);
    if (!target || target.type !== "component") return;
    const cell = (slide.interactiveCells || []).find((c) => c.id === target.id);
    if (!cell) return;
    const revealed = isAnswerRevealed(slide, cell);
    if (isGeneratedQuestionAnswerSequence(slide)) {
      const index = (slide.interactiveCells || []).indexOf(cell);
      setQuestionAnswerRevealCount(slide, revealed ? index : index + 1);
    } else {
      setAnswerRevealed(slide, cell, !revealed);
    }
    renderSlideStage(slide);
    renderSelectedTargetSummary();
    renderComponentEditorPanel();
  });
  const revertVersionBtn = document.getElementById("revertVersionBtn");
  if (revertVersionBtn) {
    revertVersionBtn.addEventListener("click", async () => {
      if (!currentDeck) return;
      const slide = currentDeck.slides[currentSlideIndex];
      const versionSelect = document.getElementById("versionSelect");
      const selectedOption = versionSelect?.selectedOptions[0];
      const versionId = versionSelect?.value;
      const imageUrl = selectedOption?.getAttribute("data-url");
      const protectedBuilds = Array.isArray(slide.progressiveBuilds)
        ? slide.progressiveBuilds.map((build) => ({ ...build }))
        : null;

      try {
        revertVersionBtn.disabled = true;
        revertVersionBtn.textContent = "Reverting...";
        const res = await fetch(
          `/api/decks/${encodeURIComponent(currentDeck.id)}/slides/${slide.number}/revert`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ versionId, imageUrl })
          }
        );

        let data = {};
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          data = await res.json();
        } else {
          const text = await res.text();
          throw new Error(`Server returned non-JSON error (${res.status}): ${text.replace(/<[^>]*>/g, " ").trim().slice(0, 100)}`);
        }

        if (!res.ok) throw new Error(data.error || "Revert failed.");

        if (data.restoredUrl) {
          const returnedSlide = data.slide || data.updatedSlide;
          if (returnedSlide && typeof returnedSlide === "object") {
            const { progressiveBuilds: ignoredBuilds, ...safeSlideUpdate } = returnedSlide;
            Object.assign(slide, safeSlideUpdate);
          }
          slide.imageUrl = data.restoredUrl;
          if (protectedBuilds) {
            slide.progressiveBuilds = protectedBuilds;
            slide.hasProgressiveBuilds = protectedBuilds.length > 0;
          }
          currentMediaBuildStep = protectedBuilds?.length > 0 ? 1 : 0;
          renderSlideStage(slide);
        }
      } catch (err) {
        console.error("Revert error:", err);
      } finally {
        revertVersionBtn.disabled = false;
        revertVersionBtn.textContent = "Revert to selected version";
      }
    });
  }

  const clearSequenceBtn = document.getElementById("clearSequenceBtn");
  if (clearSequenceBtn) {
    clearSequenceBtn.addEventListener("click", async () => {
      if (!currentDeck) return;
      const slide = currentDeck.slides[currentSlideIndex];
      const protectedVideoBuilds = Array.isArray(slide.progressiveBuilds)
        ? slide.progressiveBuilds
          .filter(isVideoMediaEntry)
          .map((build) => ({ ...build }))
        : [];
      try {
        clearSequenceBtn.disabled = true;
        clearSequenceBtn.textContent = "Clearing...";
        const res = await fetch(
          `/api/decks/${encodeURIComponent(currentDeck.id)}/slides/${slide.number}/clear-sequence`,
          { method: "POST" }
        );

        let data = {};
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          data = await res.json();
        } else {
          const text = await res.text();
          throw new Error(`Server returned error (${res.status}): ${text.replace(/<[^>]*>/g, " ").trim().slice(0, 100)}`);
        }

        if (!res.ok) throw new Error(data.error || "Clear image builds failed.");

        const returnedSlide = data.slide || data.updatedSlide;
        const authoritativeBuilds = Array.isArray(returnedSlide?.progressiveBuilds)
          ? returnedSlide.progressiveBuilds
          : Array.isArray(data.progressiveBuilds)
            ? data.progressiveBuilds
            : null;
        if (returnedSlide && typeof returnedSlide === "object") {
          const liveInteractiveCells = slide.interactiveCells;
          Object.assign(slide, returnedSlide);
          if (liveInteractiveCells) slide.interactiveCells = liveInteractiveCells;
        }

        let retainedBuilds;
        if (authoritativeBuilds) {
          // The server owns the final sequence. It may intentionally contain
          // protected video plus authored non-Gemini frames, so keep its array
          // and order intact instead of filtering it down to videos.
          slide.progressiveBuilds = authoritativeBuilds;
          retainedBuilds = authoritativeBuilds;
          slide.hasProgressiveBuilds = authoritativeBuilds.length > 0;
          if (
            authoritativeBuilds.length === 0 &&
            !Object.prototype.hasOwnProperty.call(returnedSlide || {}, "serialAnimation")
          ) {
            delete slide.serialAnimation;
          }
          currentMediaBuildStep = authoritativeBuilds.length > 0 ? 1 : 0;
        } else if (protectedVideoBuilds.length > 0) {
          // Compatibility fallback for older servers that return no updated
          // sequence at all. Preserve the local video entries verbatim.
          retainedBuilds = protectedVideoBuilds;
          slide.progressiveBuilds = protectedVideoBuilds;
          slide.hasProgressiveBuilds = true;
          slide.serialAnimation = {
            ...(slide.serialAnimation || {}),
            totalBuildSteps: protectedVideoBuilds.length
          };
          currentMediaBuildStep = 1;
        } else {
          retainedBuilds = [];
          slide.hasProgressiveBuilds = false;
          delete slide.progressiveBuilds;
          delete slide.serialAnimation;
          currentMediaBuildStep = 0;
        }
        clearGeminiBuildRequestStatesForSlide(currentDeck.id, slide.number);
        renderSlideStage(slide);
        if (activeSidebarTab === "editor") renderComponentEditorPanel();
      } catch (err) {
        console.error("Clear image builds error:", err);
      } finally {
        clearSequenceBtn.disabled = false;
        clearSequenceBtn.textContent = "Clear image builds";
      }
    });
  }
  tabOverviewBtn?.addEventListener("click", () => switchSidebarTab("overview"));
  tabEditorBtn?.addEventListener("click", () => switchSidebarTab("editor"));
  initSlideSorterModal();
  initDeckShareButton();
  slideSetBtn?.addEventListener("click", () => {
    renderSlideSetsCards();
    if (setsModal) setsModal.classList.remove("hidden");
  });
  closeSetsModalBtn?.addEventListener("click", () => {
    if (setsModal) setsModal.classList.add("hidden");
  });
  setsModal?.addEventListener("click", (event) => {
    if (event.target === setsModal) setsModal.classList.add("hidden");
  });
  deckSelect?.addEventListener("change", (event) => {
    if (event.target.value) loadDeck(event.target.value);
  });
  toggleSidebarBtn?.addEventListener("click", toggleSidebar);
  modeToggleBtn?.addEventListener("click", togglePresenterMode);
  revealAllBtn?.addEventListener("click", () => setAllAnswersRevealed(true));
  hideAllBtn?.addEventListener("click", () => setAllAnswersRevealed(false));
  cognitiveBadge?.addEventListener("click", openCognitiveModal);
  closeModalBtn?.addEventListener("click", closeCognitiveModal);
  cognitiveModal?.addEventListener("click", (event) => {
    if (event.target === cognitiveModal) closeCognitiveModal();
  });
  analyticsModalBtn?.addEventListener("click", openAnalyticsModal);
  closeAnalyticsModalBtn?.addEventListener("click", closeAnalyticsModal);
  analyticsModal?.addEventListener("click", (event) => {
    if (event.target === analyticsModal) closeAnalyticsModal();
  });
  console.log("[Analytics] Binding scope buttons. scopeDeckBtn:", Boolean(scopeDeckBtn), "scopeAllDecksBtn:", Boolean(scopeAllDecksBtn));
  scopeDeckBtn?.addEventListener("click", () => {
    console.log("[Analytics] scopeDeckBtn clicked");
    analyticsTracker.deckScope = "current";
    analyticsTracker.selectedLessonId = null;
    analyticsTracker.selectionClearedExplicitly = true;
    if (activeLessonFilterBar) {
      activeLessonFilterBar.classList.add("hidden");
      activeLessonFilterBar.style.display = "none";
    }
    if (loadFilteredDeckBtn) {
      loadFilteredDeckBtn.classList.add("hidden");
      loadFilteredDeckBtn.style.display = "none";
    }
    refreshAnalyticsModalViews(true);
  });
  scopeTimetableBtn?.addEventListener("click", () => {
    console.log("[Analytics] scopeTimetableBtn clicked");
    if (analyticsTracker.deckScope === "timetable") {
      // Toggle open / closed state of the timetable component when already selected
      analyticsTracker.timetableComponentOpen = !analyticsTracker.timetableComponentOpen;
    } else {
      analyticsTracker.deckScope = "timetable";
      analyticsTracker.timetableComponentOpen = true;
      analyticsTracker.selectionClearedExplicitly = false;
    }
    refreshAnalyticsModalViews(true);
  });
  closeTimetableComponentBtn?.addEventListener("click", () => {
    analyticsTracker.timetableComponentOpen = false;
    refreshAnalyticsModalViews(false);
  });
  reopenTimetableNavBtn?.addEventListener("click", () => {
    analyticsTracker.timetableComponentOpen = true;
    refreshAnalyticsModalViews(false);
  });
  scopeAllDecksBtn?.addEventListener("click", () => {
    console.log("[Analytics] scopeAllDecksBtn clicked");
    analyticsTracker.deckScope = "all";
    analyticsTracker.selectedLessonId = null;
    analyticsTracker.selectionClearedExplicitly = true;
    if (activeLessonFilterBar) {
      activeLessonFilterBar.classList.add("hidden");
      activeLessonFilterBar.style.display = "none";
    }
    if (loadFilteredDeckBtn) {
      loadFilteredDeckBtn.classList.add("hidden");
      loadFilteredDeckBtn.style.display = "none";
    }
    refreshAnalyticsModalViews(true);
  });
  timetableWeekSelect?.addEventListener("change", (e) => {
    analyticsTracker.selectedWeekId = e.target.value;
    renderTimetableCalendar(e.target.value);
    if (analyticsTracker.selectedLessonId) {
      refreshAnalyticsModalViews(true);
    }
  });
  prevTimetableWeekBtn?.addEventListener("click", () => {
    navigateTimetableWeek(-1);
  });
  nextTimetableWeekBtn?.addEventListener("click", () => {
    navigateTimetableWeek(1);
  });
  clearLessonFilterBtn?.addEventListener("click", clearTimetableLessonSelection);
  analyticsResetBtn?.addEventListener("click", () => {
    analyticsOptionsMenu?.classList.add("hidden");
    analyticsOptionsBtn?.setAttribute("aria-expanded", "false");
    handleResetDeckAnalytics();
  });
  analyticsDeleteLatestBtn?.addEventListener("click", () => {
    analyticsOptionsMenu?.classList.add("hidden");
    analyticsOptionsBtn?.setAttribute("aria-expanded", "false");
    handleDeleteLatestSession();
  });
  analyticsOptionsBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    analyticsExportMenu?.classList.add("hidden");
    analyticsExportBtn?.setAttribute("aria-expanded", "false");
    const isNowHidden = analyticsOptionsMenu?.classList.toggle("hidden");
    analyticsOptionsBtn?.setAttribute("aria-expanded", String(!isNowHidden));
  });
  analyticsExportBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    analyticsOptionsMenu?.classList.add("hidden");
    analyticsOptionsBtn?.setAttribute("aria-expanded", "false");
    const isNowHidden = analyticsExportMenu?.classList.toggle("hidden");
    analyticsExportBtn?.setAttribute("aria-expanded", String(!isNowHidden));
  });
  exportCurrentJsonBtn?.addEventListener("click", () => triggerAnalyticsExport("json", "current"));
  exportAllJsonBtn?.addEventListener("click", () => triggerAnalyticsExport("json", "all"));
  exportCsvBtn?.addEventListener("click", () => triggerAnalyticsExport("csv", analyticsTracker.deckScope));
  document.addEventListener("click", (event) => {
    if (analyticsExportDropdownWrap && !analyticsExportDropdownWrap.contains(event.target)) {
      analyticsExportMenu?.classList.add("hidden");
      analyticsExportBtn?.setAttribute("aria-expanded", "false");
    }
    if (analyticsOptionsDropdownWrap && !analyticsOptionsDropdownWrap.contains(event.target)) {
      analyticsOptionsMenu?.classList.add("hidden");
      analyticsOptionsBtn?.setAttribute("aria-expanded", "false");
    }
  });

  toggleSlideTableBtn?.addEventListener("click", () => {
    if (!slideDwellTableWrap) return;
    const isHidden = slideDwellTableWrap.classList.toggle("hidden");
    const isOpen = !isHidden;
    toggleSlideTableBtn.setAttribute("aria-expanded", String(isOpen));
    if (slideTableExpandIcon) {
      slideTableExpandIcon.classList.toggle("open", isOpen);
      slideTableExpandIcon.textContent = isOpen ? "Hide log ▴" : "Show log ▾";
    }
  });

  slideDwellTable?.querySelectorAll("th.sortable-th").forEach((th) => {
    const triggerSort = () => {
      const col = th.dataset.sortCol;
      if (!col) return;
      if (analyticsTracker.logSortCol === col) {
        analyticsTracker.logSortAsc = !analyticsTracker.logSortAsc;
      } else {
        analyticsTracker.logSortCol = col;
        analyticsTracker.logSortAsc = col === "slideNumber" || col === "title" || col === "phaseName";
      }
      renderSlideDwellTable(analyticsTracker.lastRenderedSlides, analyticsTracker.lastRenderedCurrentSlide);
    };
    th.addEventListener("click", triggerSort);
    th.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        triggerSort();
      }
    });
  });

  analyticsModal?.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || analyticsModal.classList.contains("hidden")) return;
    const focusables = Array.from(
      analyticsModal.querySelectorAll(
        'button:not([disabled]), [href], select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  chartModeActualBtn?.addEventListener("click", () => {
    analyticsTracker.viewMode = "actual";
    refreshAnalyticsModalViews(false);
  });
  chartModeTargetBtn?.addEventListener("click", () => {
    analyticsTracker.viewMode = "target";
    refreshAnalyticsModalViews(false);
  });
  editTargetOverlay?.addEventListener("pointerdown", startEditPointerInteraction);
  editTargetOverlay?.addEventListener("pointermove", moveEditPointerInteraction);
  editTargetOverlay?.addEventListener("pointerup", finishEditPointerInteraction);
  editTargetOverlay?.addEventListener("pointercancel", finishEditPointerInteraction);

  const updateFullscreenClass = () => {
    const isFS = Boolean(document.fullscreenElement || document.webkitIsFullScreen);
    document.body.classList.toggle("is-fullscreen", isFS);
    if (fullscreenBtn) {
      fullscreenBtn.setAttribute("title", isFS ? "Exit fullscreen (F)" : "Toggle fullscreen (F)");
      fullscreenBtn.setAttribute("aria-label", isFS ? "Exit fullscreen" : "Toggle fullscreen");
    }
    if (!isFS) {
      document.querySelector(".app-footer")?.classList.remove("is-nav-approached");
      // Stop slideshow tracking and reset button when exiting fullscreen (unless external presentation window is active)
      if (!presentationWindowRef || presentationWindowRef.closed) {
        if (analyticsTracker.active) {
          stopSlideshowTracking({ finishSession: true });
        }
        setSlideshowButtonActive(false);
      }
    } else {
      if (analyticsTracker.active) {
        setSlideshowButtonActive(true);
      }
    }
    syncPlayerStateToFrame();
  };

  fullscreenBtn?.addEventListener("click", () => {
    if (!document.fullscreenElement && !document.webkitIsFullScreen) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => { });
      } else if (document.documentElement.webkitRequestFullscreen) {
        document.documentElement.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => { });
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  });

  startSlideshowBtn?.addEventListener("click", handleSlideshowToggle);

  // Dual-Screen Presenter View & Persistent Notes Event Listeners
  presenterViewBtn?.addEventListener("click", () => {
    toggleDualPresenterView();
  });
  settingsPresenterViewBtn?.addEventListener("click", () => {
    const sMenu = document.getElementById("settingsDropdownMenu");
    const sBtn = document.getElementById("settingsDropdownBtn");
    sMenu?.classList.add("hidden");
    sBtn?.setAttribute("aria-expanded", "false");
    sBtn?.classList.remove("active");
    toggleDualPresenterView();
  });
  enterPresenterViewFromBannerBtn?.addEventListener("click", () => {
    enterDualPresenterView({ startTimer: true });
  });
  dismissDualScreenBannerBtn?.addEventListener("click", () => {
    dualScreenBannerDismissed = true;
    dualScreenPromptBar?.classList.add("hidden");
  });
  dualScreenAutoCheckbox?.addEventListener("change", (event) => {
    setPresenterAutoOpenPreference(Boolean(event.target.checked));
  });
  pvAutoOpenCheckbox?.addEventListener("change", (event) => {
    setPresenterAutoOpenPreference(Boolean(event.target.checked));
  });
  pvExitPresenterViewBtn?.addEventListener("click", () => {
    exitDualPresenterView({ keepSlideshowRunning: true });
  });
  pvEndSlideshowBtn?.addEventListener("click", () => {
    stopSlideshow();
  });
  pvLaunchAudienceBtn?.addEventListener("click", () => {
    launchAudienceWindowForPresenter();
  });
  pvBlackScreenBtn?.addEventListener("click", () => {
    toggleAudienceBlankMode("black");
  });
  pvBlankedNotice?.addEventListener("click", () => {
    setAudienceBlankMode("none", { broadcast: true });
  });
  pvFilmstripToggleBtn?.addEventListener("click", () => {
    setPresenterFilmstripVisible(!presenterFilmstripVisible);
  });
  pvTimerToggleBtn?.addEventListener("click", () => {
    togglePresenterTimer();
  });
  pvTimerResetBtn?.addEventListener("click", () => {
    resetPresenterTimer();
  });
  pvPrevSlideBtn?.addEventListener("click", goToPreviousSlide);
  pvNextSlideBtn?.addEventListener("click", goToNextSlide);
  pvNextSlidePreviewBtn?.addEventListener("click", advanceFromNextPreviewCard);

  // Presenter Mode Freeform Pen / Highlighter / Eraser Controls
  initSlideDrawCanvasListeners();
  pvDrawToggleBtn?.addEventListener("click", () => {
    setSlideDrawActive(!slideDrawActive);
  });
  document.querySelectorAll("#pvDrawTools .pv-color-swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      slideDrawColor = btn.dataset.drawColor || "#ef4444";
      slideDrawTool = btn.dataset.drawMode === "highlighter" ? "highlighter" : "pen";
      updateSlideDrawControlsUI();
    });
  });
  document.querySelectorAll("#pvDrawTools .pv-size-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sz = Number(btn.dataset.drawSize);
      if (Number.isFinite(sz) && sz > 0) slideDrawSizeNorm = sz;
      if (slideDrawTool === "eraser") slideDrawTool = "pen";
      updateSlideDrawControlsUI();
    });
  });
  pvDrawEraserBtn?.addEventListener("click", () => {
    slideDrawTool = slideDrawTool === "eraser" ? "pen" : "eraser";
    updateSlideDrawControlsUI();
  });
  pvDrawUndoBtn?.addEventListener("click", undoSlideDraw);
  pvDrawClearBtn?.addEventListener("click", clearSlideDraw);

  pvNotesFontDecBtn?.addEventListener("click", () => {
    setPresenterNotesFontSize(presenterNotesFontSize - 2);
  });
  pvNotesFontIncBtn?.addEventListener("click", () => {
    setPresenterNotesFontSize(presenterNotesFontSize + 2);
  });
  pvReadNotesBtn?.addEventListener("click", toggleReadPresenterNotesAloud);

  presenterNotesTextarea?.addEventListener("input", (event) => {
    handlePresenterNotesInput(event.target.value, presenterNotesTextarea);
  });
  presenterNotesTextarea?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      presenterNotesTextarea.blur?.();
    }
  });
  presenterNotesTextarea?.addEventListener("blur", () => {
    flushPendingNotesSaves();
  });

  normalNotesTextarea?.addEventListener("input", (event) => {
    handlePresenterNotesInput(event.target.value, normalNotesTextarea);
  });
  normalNotesTextarea?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      normalNotesTextarea.blur?.();
    }
  });
  normalNotesTextarea?.addEventListener("blur", () => {
    flushPendingNotesSaves();
  });

  normalNotesToggleBtn?.addEventListener("click", () => {
    toggleNormalNotesDrawer();
  });
  normalNotesCloseBtn?.addEventListener("click", () => {
    toggleNormalNotesDrawer(false);
  });
  normalNotesOpenPresenterBtn?.addEventListener("click", () => {
    enterDualPresenterView({ startTimer: true });
  });

  document.querySelectorAll?.(".pv-cue-chip")?.forEach((chip) => {
    chip.addEventListener("click", () => {
      const cue = chip.getAttribute("data-note-cue") || "";
      insertPresenterNoteCue(cue);
    });
  });

  document.addEventListener("fullscreenchange", updateFullscreenClass);
  document.addEventListener("webkitfullscreenchange", updateFullscreenClass);

  // Tab visibility: pause dwell tracking when hidden, resume when visible
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (analyticsTracker.active && analyticsTracker.slideEnterTime) {
        const now = Date.now();
        const elapsed = now - analyticsTracker.slideEnterTime;
        const sNum = analyticsTracker.currentSlideNum || (currentSlideIndex + 1);
        analyticsTracker.dwells[sNum] = (analyticsTracker.dwells[sNum] || 0) + elapsed;
        sendSlideDwell(sNum, analyticsTracker.dwells[sNum]);
        analyticsTracker.slideEnterTime = null; // paused while tab is hidden
      }
    } else if (document.visibilityState === "visible") {
      if (analyticsTracker.active && !analyticsTracker.slideEnterTime) {
        analyticsTracker.slideEnterTime = Date.now(); // resumed
      }
    }
  });

  // Browser / window close: flush pending notes saves, current dwell and finalize session
  window.addEventListener("pagehide", () => {
    if (!isPresentationWindow && presenterNotesPendingPayloads.size > 0) {
      for (const [jobKey, payload] of presenterNotesPendingPayloads.entries()) {
        if (presenterNotesSaveTimers.has(jobKey)) {
          clearTimeout(presenterNotesSaveTimers.get(jobKey));
          presenterNotesSaveTimers.delete(jobKey);
        }
        if (typeof navigator !== "undefined" && navigator.sendBeacon) {
          const url = `/api/decks/${encodeURIComponent(payload.deckId)}/slides/${encodeURIComponent(payload.slideNumber)}/notes`;
          navigator.sendBeacon(
            url,
            new Blob([JSON.stringify({ speakerNotes: payload.notesText })], { type: "application/json" })
          );
        }
      }
      presenterNotesPendingPayloads.clear();
    }
    if (analyticsTracker.active) {
      if (analyticsTracker.slideEnterTime) {
        const now = Date.now();
        const elapsed = now - analyticsTracker.slideEnterTime;
        const sNum = analyticsTracker.currentSlideNum || (currentSlideIndex + 1);
        analyticsTracker.dwells[sNum] = (analyticsTracker.dwells[sNum] || 0) + elapsed;
      }
      if (navigator.sendBeacon && analyticsTracker.sessionId && analyticsTracker.deckId) {
        const payload = JSON.stringify({
          sessionId: analyticsTracker.sessionId,
          deckId: analyticsTracker.deckId
        });
        navigator.sendBeacon("/api/analytics/session/finish", new Blob([payload], { type: "application/json" }));
      }
    }
  });

  slideStage?.addEventListener(
    "touchstart",
    (event) => {
      if (activeSidebarTab === "editor") return;
      touchStartX = event.changedTouches[0]?.clientX ?? null;
    },
    { passive: true }
  );
  slideStage?.addEventListener(
    "touchend",
    (event) => {
      if (activeSidebarTab === "editor") return;
      if (touchStartX === null) return;
      const distance = (event.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
      touchStartX = null;
      if (Math.abs(distance) < 50) return;
      if (distance < 0) goToNextSlide();
      else goToPreviousSlide();
    },
    { passive: true }
  );

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target?.isContentEditable;
    if (typing) return;

    if (slideSorterModal?.open) return;

    if (target instanceof HTMLButtonElement && (event.key === " " || event.key === "Enter")) {
      return;
    }

    if (!event.altKey && !event.ctrlKey && !event.metaKey) {
      const isKeyK = event.key.toLowerCase() === "k";
      const isKeyP = event.key.toLowerCase() === "p";
      if ((isKeyK || isKeyP) && isCurrentSlideVideo()) {
        event.preventDefault();
        toggleSlideVideoPlayback({ broadcast: true });
        return;
      }
    }

    const viModal = document.getElementById("viSettingsModal");
    const mlpModal = document.getElementById("mlpExportModal");
    const welcomeModal = document.getElementById("welcomeModal");

    if (event.key === "F5") {
      event.preventDefault();
      handleSlideshowToggle();
      return;
    }

    if (event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "p") {
      if (!isPresentationWindow) {
        event.preventDefault();
        toggleDualPresenterView();
      }
      return;
    }

    if (!event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !isPresentationWindow) {
      const lowerKey = event.key.toLowerCase();
      if ((lowerKey === "b" || lowerKey === "w") && (dualPresenterViewActive || isSlideshowActive())) {
        event.preventDefault();
        toggleAudienceBlankMode(lowerKey === "w" ? "white" : "black");
        return;
      }
      if (lowerKey === "d" && dualPresenterViewActive) {
        event.preventDefault();
        setSlideDrawActive(!slideDrawActive);
        return;
      }
    }

    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z") {
      if (dualPresenterViewActive && slideDrawActive && !isPresentationWindow) {
        event.preventDefault();
        undoSlideDraw();
        return;
      }
    }

    if (event.altKey && event.key.toLowerCase() === "p") {
      event.preventDefault();
      if (mlpModal && !mlpModal.classList.contains("hidden")) {
        closeMlpExportModal();
      } else {
        openMlpExportModal();
      }
      return;
    }

    if (event.altKey && (event.key.toLowerCase() === "a" || event.key.toLowerCase() === "v")) {
      event.preventDefault();
      if (viModal && !viModal.classList.contains("hidden")) {
        closeViSettingsModal();
      } else {
        openViSettingsModal();
      }
      return;
    }

    if (event.altKey && event.key.toLowerCase() === "r") {
      event.preventDefault();
      if ("speechSynthesis" in window && window.speechSynthesis.speaking) {
        stopSpeech();
      } else {
        readCurrentSlideAloud();
      }
      return;
    }

    if (event.key === "Escape" && !document.getElementById("authGateModal")?.classList.contains("hidden")) {
      document.getElementById("authGateModal")?.classList.add("hidden");
    } else if (event.key === "Escape" && mlpModal && !mlpModal.classList.contains("hidden")) {
      closeMlpExportModal();
    } else if (event.key === "Escape" && viModal && !viModal.classList.contains("hidden")) {
      closeViSettingsModal();
    } else if (event.key === "Escape" && welcomeModal && !welcomeModal.classList.contains("hidden")) {
      welcomeModal.classList.add("hidden");
    } else if (event.key === "Escape" && !cognitiveModal?.classList.contains("hidden")) {
      closeCognitiveModal();
    } else if (event.key === "Escape" && analyticsModal && !analyticsModal.classList.contains("hidden")) {
      if (analyticsExportMenu && !analyticsExportMenu.classList.contains("hidden")) {
        analyticsExportMenu.classList.add("hidden");
        analyticsExportBtn?.setAttribute("aria-expanded", "false");
        analyticsExportBtn?.focus();
      } else if (analyticsOptionsMenu && !analyticsOptionsMenu.classList.contains("hidden")) {
        analyticsOptionsMenu.classList.add("hidden");
        analyticsOptionsBtn?.setAttribute("aria-expanded", "false");
        analyticsOptionsBtn?.focus();
      } else {
        closeAnalyticsModal();
      }
    } else if (event.key === "Escape" && !document.getElementById("settingsDropdownMenu")?.classList.contains("hidden")) {
      const sMenu = document.getElementById("settingsDropdownMenu");
      const sBtn = document.getElementById("settingsDropdownBtn");
      sMenu?.classList.add("hidden");
      sBtn?.setAttribute("aria-expanded", "false");
      sBtn?.classList.remove("active");
      sBtn?.focus();
    } else if (
      event.key === "Escape" &&
      dualPresenterViewActive &&
      slideDrawActive
    ) {
      setSlideDrawActive(false);
    } else if (
      event.key === "Escape" &&
      dualPresenterViewActive &&
      audienceBlankMode !== "none"
    ) {
      setAudienceBlankMode("none", { broadcast: true });
    } else if (
      event.key === "Escape" &&
      activeSidebarTab === "editor" &&
      getSelectedEditTarget()
    ) {
      setSelectedEditTarget(null);
    } else if (event.key === "ArrowRight" || event.key === " " || event.key === "PageDown") {
      event.preventDefault();
      goToNextSlide();
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      goToPreviousSlide();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      advanceSerialBuildStep();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      regressSerialBuildStep();
    } else if (event.key === "Home") {
      event.preventDefault();
      renderSlide(0);
    } else if (event.key === "End" && currentDeck) {
      event.preventDefault();
      renderSlide(currentDeck.slides.length - 1);
    } else if (event.key === "+" || event.key === "=") {
      if (!event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        setSlideZoom(viSettings.zoomLevel + 0.25);
      }
    } else if (event.key === "-" || event.key === "_") {
      if (!event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        setSlideZoom(viSettings.zoomLevel - 0.25);
      }
    } else if (event.key === "0") {
      if (!event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        resetSlideZoom();
      }
    } else if (event.key.toLowerCase() === "t") {
      toggleSidebar();
    } else if (event.key.toLowerCase() === "g" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      openSlideSorterModal();
    } else if (event.key.toLowerCase() === "f") {
      fullscreenBtn?.click();
    }
  });

  if (isPresentationWindow) {
    document.body.classList.add("slideshow-display");
    document.body.classList.add("student-mode");
    document.body.classList.remove("presenter-mode");
    presenterMode = false;

    const fsBanner = document.getElementById("presentationFsBanner");

    const updateFsBannerVisibility = () => {
      const isFS = Boolean(document.fullscreenElement || document.webkitIsFullScreen);
      if (fsBanner) {
        fsBanner.classList.toggle("hidden", isFS);
      }
    };

    document.addEventListener("fullscreenchange", updateFsBannerVisibility);
    document.addEventListener("webkitfullscreenchange", updateFsBannerVisibility);

    // Initial fullscreen attempt
    requestPresentationFullscreen().then(() => {
      updateFsBannerVisibility();
    });

    // Re-attempt upon window load
    window.addEventListener("load", () => {
      requestPresentationFullscreen().then(updateFsBannerVisibility);
    });

    // Clicking anywhere in the presentation window requests fullscreen
    window.addEventListener("click", () => {
      if (!document.fullscreenElement && !document.webkitIsFullScreen) {
        requestPresentationFullscreen();
      }
    }, { capture: true });

    // Pressing F or Space in presentation window requests fullscreen
    window.addEventListener("keydown", (e) => {
      if (e.key.toLowerCase() === "f" || (!document.fullscreenElement && e.key === " ")) {
        requestPresentationFullscreen();
      }
    }, { capture: true });

    fsBanner?.addEventListener("click", (e) => {
      e.stopPropagation();
      requestPresentationFullscreen();
    });

    window.addEventListener("beforeunload", () => {
      broadcastSlideshowMessage({ type: "PRESENTATION_CLOSED" });
    });
  }
}

if (typeof window !== "undefined" && typeof localStorage !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}
