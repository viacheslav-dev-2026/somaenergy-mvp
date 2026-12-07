(function () {
  "use strict";

  const STORAGE_KEY = "soma_sessions";
  const DRAFT_DURATION_KEY = "soma_draft_duration";
  const SEEN_KEYS = {
    reset30: "somareset_seen_reset30",
    pause90: "somareset_seen_pause90"
  };
  const SETTINGS_KEY = "soma_settings_main_page";
  const CURRENT_CACHE_NAME = "somareset-v2.6";
  const LEGACY_CACHE_NAMES = [
    "somaenergy-v1.4",
    "somaenergy-v1.5",
    "somaenergy-mvp-v1.7",
    "somaenergy-mvp-v1.8",
    "somareset-v2.0",
    "somareset-v2.1",
    "somareset-v2.2",
    "somareset-v2.3",
    "somareset-v2.4",
    "somareset-v2.5"
  ];
  const DEFAULT_MAIN_PAGE_SETTINGS = {
    version: 1,
    practices: {
      reset30: { showDescLink: true, showPrep: true },
      pause90: { showDescLink: true, showPrep: true },
      draft15: { showDescLink: true, showPrep: false }
    }
  };
  const PREP_INSTRUCTION = {
    reset30:
      "Ознакомься с шагами сейчас. Во время практики можешь ориентироваться на звуковые сигналы — экран можно не смотреть.",
    pause90:
      "Ознакомься с шагами сейчас. Во время практики лучше не смотреть на экран: ориентируйся на стартовый тон, колокольчик на 45-й секунде и финальный двойной сигнал.",
    draft15:
      "Ознакомься с ходом сейчас. Во время черновика старт без тона; в конце выбранного интервала прозвучит двойной сигнал."
  };
  const PREP_ABOUT = {
    reset30:
      "Короткий сброс мышечного зажима за экраном: два дыхательных цикла. Высокий тон — вдох через нос, низкий — мягкий выдох ртом. На 14-й секунде разомкни челюсть и расслабь кисти: отдельного тона нет, только короткая вибрация. Это не медитация и не дыхательная терапия — ты просто даёшь телу короткий сигнал, что можно отпустить.",
    pause90:
      "90 секунд без экрана в фокусе. Отведи взгляд вдаль и дай глазам и вниманию разгрузиться. На 45-й секунде колокольчик напомнит пройтись вниманием по телу: челюсть, шея, плечи, кисти, поясница, икры. Это пауза, а не сессия осознанности.",
    draft15:
      "Ты выбираешь небольшой первый шаг и слот 5, 10 или 15 минут, чтобы набросать черновик без оценки качества. Старт без тона. На середине на экране появится «Черновик — это нормально». В конце выбранного интервала — двойной тон и вибрация. Фоновый шум можно включить по желанию."
  };
  const PREP_TIMELINES = {
    reset30: [
      { time: "0–4 сек", action: "Вдох через нос", signal: "Высокий тон (528 Гц)" },
      { time: "4–6 сек", action: "Короткий довдох", signal: "Отдельного сигнала нет" },
      { time: "6–14 сек", action: "Долгий мягкий выдох ртом", signal: "Низкий тон (264 Гц)" },
      { time: "14–16 сек", action: "Разомкни челюсть, расслабь кисти", signal: "Короткая вибрация (без тона)" },
      { time: "16–20 сек", action: "Вдох через нос", signal: "Высокий тон (528 Гц)" },
      { time: "20–22 сек", action: "Короткий довдох", signal: "Отдельного сигнала нет" },
      { time: "22–30 сек", action: "Выдох, опусти плечи, отпусти поясницу и стопы", signal: "Низкий тон (264 Гц)" },
      { time: "~29.2 сек", action: "Завершение практики", signal: "Двойной финальный тон + вибрация" }
    ],
    pause90: [
      { time: "0–15 сек", action: "Отведи взгляд от экрана вдаль (окно, небо, дальняя точка)", signal: "Короткий стартовый тон (440 Гц)" },
      { time: "15–30 сек", action: "Смотри мягко, расфокусированно", signal: "Отдельного сигнала нет" },
      { time: "30–45 сек", action: "Оставь взгляд мягким или прикрой глаза", signal: "Отдельного сигнала нет" },
      { time: "45–60 сек", action: "Пройдись вниманием по телу: челюсть, шея, плечи, кисти, поясница, икры", signal: "Колокольчик + короткая вибрация" },
      { time: "60–75 сек", action: "Замечай напряжение или шум как есть, без борьбы", signal: "Отдельного сигнала нет" },
      { time: "75–90 сек", action: "Спокойно дыши рядом с ощущением", signal: "Отдельного сигнала нет" },
      { time: "90 сек", action: "Завершение практики", signal: "Двойной финальный тон + вибрация" }
    ],
    draft15: [
      { time: "Старт", action: "Набросай черновик выбранного первого шага без оценки качества", signal: "Без стартового сигнала (опционально фоновый шум)" },
      { time: "Середина", action: "Напоминание на экране: «Черновик — это нормально»", signal: "Отдельного сигнала нет" },
      { time: "Финал", action: "Завершение выбранного интервала (5, 10 или 15 мин)", signal: "Двойной финальный тон + вибрация" }
    ]
  };
  const DRAFT_ALLOWED = [300, 600, 900];
  let draftDurationSec = 300;
  let prepView = "none";
  let prepReturnToTimeline = false;
  let lastMainTab = "now";

  const PRACTICE_HOWTO = {
    reset30: [
      "Сядь удобно, стопы на полу. За 30 секунд сделаешь 2 дыхательных цикла.",
      "Следуй за кругом и звуками:",
      [
        "Высокий тон — вдох носом (4 сек), затем короткий довдох.",
        "Низкий тон — длинный спокойный выдох ртом (8 сек). Отпусти плечи и челюсть.",
        "В конце — двойной сигнал."
      ],
      "Не старайся дышать идеально. Просто следуй ритму."
    ],
    pause90: [
      "Отведи взгляд от экрана вдаль (в окно или на дальнюю стену). Расслабь глаза, лоб и челюсть.",
      "Что происходит:",
      [
        "В начале — короткий сигнал старта.",
        "На 45-й секунде — мягкий колокольчик. После него мягко поморгай и просто следи за дыханием.",
        "В конце — двойной сигнал."
      ],
      "Можно закрыть глаза после старта. Главное — не смотреть в монитор."
    ],
    draft15: [
      "Что делать: выбери длительность (начни с 5 минут) и впиши минимальный шаг, который реально набросать без перфекционизма. При желании включи \"Фоновый шум\".",
      "Сигналы: таймер идет без отвлекающих звуков. В конце выбранного времени прозвучит двойной мягкий сигнал — сохрани черновик как есть.",
      "iphone"
    ]
  };

  const PRACTICES = {
    reset30: {
      id: "reset30",
      title: "Сброс зажима",
      subtitle: "30 секунд. Дыхание, снятие мышечного панциря и опора.",
      durationSec: 30,
      phases: [
        { start: 0, end: 4, text: "Вдох через нос", anim: "expand", sound: "soft" },
        { start: 4, end: 6, text: "Короткий довдох", anim: "expand-more", sound: "none" },
        { start: 6, end: 14, text: "Долгий мягкий выдох ртом", anim: "shrink", sound: "low" },
        { start: 14, end: 16, text: "Разомкни челюсть. Расслабь кисти рук", anim: "static", vibrate: true },
        { start: 16, end: 20, text: "Вдох через нос", anim: "expand", sound: "soft" },
        { start: 20, end: 22, text: "Короткий довдох", anim: "expand-more", sound: "none" },
        { start: 22, end: 30, text: "Выдох. Опусти плечи. Отпусти поясницу и почувствуй стопы", anim: "shrink", sound: "low" }
      ]
    },
    pause90: {
      id: "pause90",
      title: "Разгрузка фокуса",
      subtitle: "90 секунд. Панорамный взгляд в пространство и присутствие.",
      durationSec: 90,
      phases: [
        { start: 0, end: 15, text: "Отведи взгляд от экрана. Посмотри в окно, в небо или на дальнюю точку.", anim: "static" },
        { start: 15, end: 30, text: "Смотри мягко, расфокусированно. Не всматривайся в детали.", anim: "static" },
        { start: 30, end: 45, text: "Оставь взгляд мягким или прикрой глаза.", anim: "static" },
        { start: 45, end: 60, text: "Пройдись вниманием по телу: челюсть, шея, плечи, кисти рук, поясница, икры ног.", anim: "static" },
        { start: 60, end: 75, text: "Просто замечай любое ощущение напряжения или шума как оно есть.", anim: "static" },
        { start: 75, end: 90, text: "Не борись с ощущением и не оценивай его. Спокойно дыши рядом с ним.", anim: "static" }
      ]
    },
    draft15: {
      id: "draft15",
      title: "Сдвинуть с мёртвой точки",
      subtitle: "5–15 минут. Спокойный рабочий черновик без перфекционизма.",
      durationSec: 900,
      phases: []
    }
  };

  const PRACTICE_LABELS = {
    reset30: "Сброс зажима",
    pause90: "Разгрузка фокуса",
    draft15: "Сдвинуть с мёртвой точки"
  };

  let audioCtx = null;
  let brownNoiseNode = null;
  let brownGain = null;
  let brownBuffer = null;

  let currentPracticeId = null;
  let stressBefore = null;
  let microTaskText = "";
  let runStartTs = 0;
  let pausedAccum = 0;
  let pauseStarted = 0;
  let isPaused = false;
  let tickTimer = null;
  let lastPhaseKey = "";
  let playedSounds = new Set();
  let stressAfter = null;
  let completedNaturally = false;
  let wakeLock = null;
  let pendingCues = [];
  let cueTimers = [];

  const el = {
    datetime: document.getElementById("datetime"),
    viewIntro: document.getElementById("view-intro"),
    viewNow: document.getElementById("view-now"),
    viewDynamics: document.getElementById("view-dynamics"),
    bottomNav: document.querySelector(".bottom-nav"),
    btnGuide: document.getElementById("btn-guide"),
    btnIntroContinue: document.getElementById("btn-intro-continue"),
    practiceHowto: document.getElementById("practice-howto"),
    practiceHowtoBody: document.getElementById("practice-howto-body"),
    summaryWeek: document.getElementById("summary-week"),
    summaryAvg: document.getElementById("summary-avg"),
    sessionList: document.getElementById("session-list"),
    emptyState: document.getElementById("empty-state"),
    overlay: document.getElementById("overlay"),
    phasePre: document.getElementById("phase-pre"),
    phaseRun: document.getElementById("phase-run"),
    phaseComplete: document.getElementById("phase-complete"),
    preTitle: document.getElementById("pre-title"),
    preSub: document.getElementById("pre-sub"),
    draftTaskBlock: document.getElementById("draft-task-block"),
    microTask: document.getElementById("micro-task"),
    durationBtns: document.querySelectorAll("#duration-row .duration-btn"),
    stressBeforeBtns: document.querySelectorAll("#stress-before-row .stress-btn"),
    startWithoutRating: document.getElementById("start-without-rating"),
    btnPrepBack: document.getElementById("btn-prep-back"),
    prepInstruction: document.getElementById("prep-instruction"),
    prepAboutBlock: document.getElementById("prep-about-block"),
    prepAbout: document.getElementById("prep-about"),
    prepTimelineWrap: document.getElementById("prep-timeline-wrap"),
    prepTimelineBody: document.getElementById("prep-timeline-body"),
    btnSettings: document.getElementById("btn-settings"),
    modalSettings: document.getElementById("modal-settings"),
    settingsBackdrop: document.getElementById("settings-backdrop"),
    settingsClose: document.getElementById("settings-close"),
    settingsPractices: document.getElementById("settings-practices"),
    runTitle: document.getElementById("run-title"),
    timerDisplay: document.getElementById("timer-display"),
    breathCircle: document.getElementById("breath-circle"),
    practiceHint: document.getElementById("practice-hint"),
    draftMidline: document.getElementById("draft-midline"),
    draftControls: document.getElementById("draft-controls"),
    brownNoiseToggle: document.getElementById("brown-noise-toggle"),
    btnPause: document.getElementById("btn-pause"),
    btnStopEarly: document.getElementById("btn-stop-early"),
    overlayStopRun: document.getElementById("overlay-stop-run"),
    overlayStopTop: document.getElementById("overlay-stop-top"),
    completeTitle: document.getElementById("complete-title"),
    stressAfterBtns: document.querySelectorAll("#stress-after-row .stress-btn"),
    sessionNote: document.getElementById("session-note"),
    btnSaveSession: document.getElementById("btn-save-session"),
    btnHowtoComplete: document.getElementById("btn-howto-complete"),
    completeHowtoBody: document.getElementById("complete-howto-body"),
    modalAbout: document.getElementById("modal-about"),
    modalBackdrop: document.getElementById("modal-backdrop"),
    modalClose: document.getElementById("modal-close"),
    btnAbout: document.getElementById("btn-about"),
    btnCheckUpdate: document.getElementById("btn-check-update"),
    updateStatus: document.getElementById("update-status"),
    aboutTabs: document.querySelectorAll(".modal-tab"),
    aboutPanels: {
      method: document.getElementById("panel-method"),
      map: document.getElementById("panel-map"),
      research: document.getElementById("panel-research")
    }
  };

  function initAudio() {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        const resumed = audioCtx.resume();
        if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
      }
    } catch {
      audioCtx = null;
    }
  }

  async function ensureAudioRunning() {
    try {
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
    } catch {
      /* keep timer running even if audio is unavailable */
    }
  }

  function unlockAudio() {
    initAudio();
    if (!audioCtx) return;
    try {
      const buffer = audioCtx.createBuffer(1, 1, 22050);
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      src.connect(audioCtx.destination);
      src.start(0);
    } catch {
      /* silent unlock is best-effort on mobile */
    }
  }

  async function playTone(freq, duration, peakGain, delaySec) {
    try {
      if (!audioCtx) return;
      await ensureAudioRunning();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = audioCtx.currentTime + (delaySec || 0);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peakGain, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    } catch {
      /* skip sound, do not break the timer */
    }
  }

  async function playDoubleTone() {
    try {
      if (!audioCtx) return;
      await ensureAudioRunning();
      playTone(440, 0.16, 0.14, 0);
      playTone(587.33, 0.28, 0.14, 0.16 + 0.18);
    } catch {
      /* skip sound, do not break the timer */
    }
  }

  async function playBell() {
    try {
      if (!audioCtx) return;
      await ensureAudioRunning();
      const t = audioCtx.currentTime;
      const duration = 0.85;
      [
        { freq: 659.25, peak: 0.18 },
        { freq: 1318.5, peak: 0.07 },
        { freq: 1977.75, peak: 0.028 }
      ].forEach(({ freq, peak }) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(peak, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(peak * 0.32, t + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.05);
      });
    } catch {
      /* skip sound, do not break the timer */
    }
  }

  async function playSoundKind(kind) {
    if (!kind || kind === "none") return;
    try {
      await ensureAudioRunning();
      if (kind === "soft" || kind === "high") await playTone(528, 0.35, 0.12);
      else if (kind === "start") await playTone(440, 0.3, 0.12);
      else if (kind === "low") await playTone(264, 0.45, 0.14);
      else if (kind === "bell") await playBell();
      else if (kind === "final") await playDoubleTone();
    } catch {
      /* skip sound, do not break the timer */
    }
  }

  function vibrateShort() {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(120);
      }
    } catch {
      /* Vibration API is optional */
    }
  }

  function vibrateFinal() {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([100, 60, 100]);
      }
    } catch {
      /* Vibration API is optional */
    }
  }

  function buildSoundCues(practiceId) {
    if (practiceId === "pause90") {
      return [
        { atSec: 0, kind: "start" },
        { atSec: 45, kind: "bell", vibrate: "short" },
        { atSec: 90, kind: "final", vibrate: "final" }
      ];
    }
    if (practiceId === "reset30") {
      return [
        { atSec: 0, kind: "soft" },
        { atSec: 6, kind: "low" },
        { atSec: 14, vibrate: "short" },
        { atSec: 16, kind: "soft" },
        { atSec: 22, kind: "low" },
        { atSec: 29.2, kind: "final", vibrate: "final" }
      ];
    }
    if (practiceId === "draft15") {
      return [{ atSec: draftDurationSec, kind: "final", vibrate: "final" }];
    }
    return [];
  }

  function clearCueTimers() {
    cueTimers.forEach((id) => clearTimeout(id));
    cueTimers = [];
  }

  async function fireCue(cue) {
    if (!cue || cue._fired) return;
    cue._fired = true;
    if (cue.kind) await playSoundKind(cue.kind);
    if (cue.vibrate === "short") vibrateShort();
    if (cue.vibrate === "final") vibrateFinal();
  }

  function flushDueCues() {
    const elapsed = elapsedSec();
    pendingCues.forEach((cue) => {
      if (cue._fired) return;
      if (Math.abs(cue.atSec - elapsed) <= 0.35) fireCue(cue);
    });
  }

  function scheduleCuesFromNow() {
    clearCueTimers();
    const elapsed = elapsedSec();
    pendingCues.forEach((cue) => {
      if (cue._fired) return;
      const delayMs = (cue.atSec - elapsed) * 1000;
      if (delayMs <= 30) {
        if (delayMs >= -1200) fireCue(cue);
        else cue._fired = true;
        return;
      }
      const id = setTimeout(() => {
        if (isPaused) return;
        fireCue(cue);
      }, delayMs);
      cueTimers.push(id);
    });
  }

  function getBrownBuffer() {
    if (brownBuffer) return brownBuffer;
    const bufferSize = 2 * audioCtx.sampleRate;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    let peak = 0.0001;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.98 + white * 0.02;
      data[i] = last;
      const abs = last < 0 ? -last : last;
      if (abs > peak) peak = abs;
    }
    const scale = 0.85 / peak;
    for (let i = 0; i < bufferSize; i++) {
      data[i] *= scale;
    }
    brownBuffer = buffer;
    return brownBuffer;
  }

  function stopBrownSource() {
    if (brownNoiseNode) {
      try {
        brownNoiseNode.onended = null;
        brownNoiseNode.stop();
      } catch {
        /* already stopped */
      }
      try {
        brownNoiseNode.disconnect();
      } catch {
        /* already disconnected */
      }
      brownNoiseNode = null;
    }
  }

  async function setBrownNoise(on) {
    try {
      initAudio();
      await ensureAudioRunning();
      if (!audioCtx) return;

      if (!on) {
        if (brownGain) {
          const tOff = audioCtx.currentTime;
          brownGain.gain.cancelScheduledValues(tOff);
          brownGain.gain.setValueAtTime(0, tOff);
        }
        stopBrownSource();
        return;
      }

      if (!brownGain) {
        brownGain = audioCtx.createGain();
        brownGain.gain.value = 0;
        brownGain.connect(audioCtx.destination);
      }
      if (!brownNoiseNode) {
        const src = audioCtx.createBufferSource();
        src.buffer = getBrownBuffer();
        src.loop = true;
        src.connect(brownGain);
        src.onended = function () {
          if (brownNoiseNode === src) brownNoiseNode = null;
        };
        src.start();
        brownNoiseNode = src;
      }
      const t = audioCtx.currentTime;
      brownGain.gain.cancelScheduledValues(t);
      brownGain.gain.setValueAtTime(brownGain.gain.value || 0, t);
      brownGain.gain.linearRampToValueAtTime(0.22, t + 0.15);
    } catch {
      stopBrownSource();
    }
  }

  function formatClock(d) {
    const pad = (n) => String(n).padStart(2, "0");
    const days = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
    const months = [
      "января", "февраля", "марта", "апреля", "мая", "июня",
      "июля", "августа", "сентября", "октября", "ноября", "декабря"
    ];
    return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function updateDatetime() {
    el.datetime.textContent = formatClock(new Date());
  }

  function getSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function saveSessions(sessions) {
    return storageSet(STORAGE_KEY, JSON.stringify(sessions));
  }

  function startOfWeek(d) {
    const copy = new Date(d);
    const day = copy.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    copy.setHours(0, 0, 0, 0);
    copy.setDate(copy.getDate() + diff);
    return copy.getTime();
  }

  function renderDynamics() {
    const sessions = getSessions().sort((a, b) => b.ts - a.ts);
    const now = Date.now();
    const weekStart = startOfWeek(new Date(now));
    const weekSessions = sessions.filter((s) => s.ts >= weekStart);
    el.summaryWeek.textContent = `На этой неделе: ${weekSessions.length} практик`;

    const withBoth = weekSessions.filter(
      (s) => typeof s.stressBefore === "number" && typeof s.stressAfter === "number"
    );
    if (withBoth.length) {
      const avg =
        withBoth.reduce((sum, s) => sum + (s.stressBefore - s.stressAfter), 0) / withBoth.length;
      el.summaryAvg.textContent = `Среднее снижение напряжения: ${avg.toFixed(1)}`;
    } else {
      el.summaryAvg.textContent = "Среднее снижение напряжения: —";
    }

    el.sessionList.innerHTML = "";
    if (!sessions.length) {
      el.emptyState.hidden = false;
      return;
    }
    el.emptyState.hidden = true;

    sessions.forEach((s) => {
      const li = document.createElement("li");
      const time = new Date(s.ts);
      const pad = (n) => String(n).padStart(2, "0");
      const timeStr = `${pad(time.getHours())}:${pad(time.getMinutes())}`;
      const name = PRACTICE_LABELS[s.practice] || s.practice;
      let stressPart = "";
      if (typeof s.stressBefore === "number" && typeof s.stressAfter === "number") {
        stressPart = ` · ${s.stressBefore} → ${s.stressAfter}`;
      } else if (typeof s.stressAfter === "number") {
        stressPart = ` · → ${s.stressAfter}`;
      }
      let notePart = "";
      if (s.note) notePart = ` · «${s.note}»`;
      let draftPart = "";
      if (s.practice === "draft15" && s.microTask) {
        const mins = s.durationSec ? Math.round(s.durationSec / 60) + " мин · " : "";
        draftPart = ` · черновик ${mins}«${s.microTask}»`;
      }
      li.textContent = `${timeStr} · ${name}${stressPart}${notePart}${draftPart}`;
      el.sessionList.appendChild(li);
    });
  }

  function setNavVisible(visible) {
    if (!el.bottomNav) return;
    el.bottomNav.hidden = !visible;
    document.body.classList.toggle("intro-open", !visible);
  }

  function isOverlayOpen() {
    return !!(el.overlay && !el.overlay.hidden);
  }

  function isAboutOpen() {
    return !!(el.modalAbout && !el.modalAbout.hidden);
  }

  function isSettingsOpen() {
    return !!(el.modalSettings && !el.modalSettings.hidden);
  }

  function isIntroOpen() {
    return !!(el.viewIntro && !el.viewIntro.hidden);
  }

  function restoreBodyScroll() {
    const overlayOpen = el.overlay && !el.overlay.hidden;
    if (!overlayOpen && !isAboutOpen() && !isSettingsOpen()) {
      document.body.style.overflow = "";
    }
  }

  function showMainViews(tab) {
    const target = tab === "dynamics" ? "dynamics" : "now";
    lastMainTab = target;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("nav-active", btn.dataset.tab === target);
    });
    if (el.viewIntro) el.viewIntro.hidden = true;
    el.viewNow.hidden = target !== "now";
    el.viewDynamics.hidden = target !== "dynamics";
    setNavVisible(true);
    if (target === "dynamics") renderDynamics();
  }

  function showIntro() {
    if (isOverlayOpen()) return;
    if (isIntroOpen()) {
      switchTab(lastMainTab);
      return;
    }
    if (el.modalAbout) el.modalAbout.hidden = true;
    if (el.modalSettings) el.modalSettings.hidden = true;
    restoreBodyScroll();
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.remove("nav-active");
    });
    el.viewIntro.hidden = false;
    el.viewNow.hidden = true;
    el.viewDynamics.hidden = true;
    setNavVisible(true);
    window.scrollTo(0, 0);
  }

  function switchTab(tab) {
    if (isOverlayOpen()) closeOverlayCleanup();
    if (el.modalAbout) el.modalAbout.hidden = true;
    if (el.modalSettings) el.modalSettings.hidden = true;
    showMainViews(tab);
    restoreBodyScroll();
  }

  function goToExercisesFromIntro() {
    switchTab("now");
  }

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_MAIN_PAGE_SETTINGS));
  }

  function normalizePracticeFlags(raw, defaults) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      showDescLink: typeof src.showDescLink === "boolean" ? src.showDescLink : defaults.showDescLink,
      showPrep: typeof src.showPrep === "boolean" ? src.showPrep : defaults.showPrep
    };
  }

  function getMainPageSettings() {
    const defaults = cloneDefaults();
    try {
      const raw = storageGet(SETTINGS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const fromPractices = parsed && parsed.practices && typeof parsed.practices === "object" ? parsed.practices : parsed;
      defaults.practices.reset30 = normalizePracticeFlags(fromPractices && fromPractices.reset30, DEFAULT_MAIN_PAGE_SETTINGS.practices.reset30);
      defaults.practices.pause90 = normalizePracticeFlags(fromPractices && fromPractices.pause90, DEFAULT_MAIN_PAGE_SETTINGS.practices.pause90);
      defaults.practices.draft15 = normalizePracticeFlags(fromPractices && fromPractices.draft15, DEFAULT_MAIN_PAGE_SETTINGS.practices.draft15);
      return defaults;
    } catch {
      return cloneDefaults();
    }
  }

  function saveMainPageSettings(settings) {
    storageSet(SETTINGS_KEY, JSON.stringify(settings));
  }

  function applyDescLinkVisibility() {
    const settings = getMainPageSettings();
    document.querySelectorAll(".card-desc-link").forEach((btn) => {
      const id = btn.dataset.practice;
      const flags = settings.practices[id];
      btn.hidden = !(flags && flags.showDescLink);
    });
  }

  function renderPrepTimeline(practiceId) {
    if (!el.prepTimelineBody) return;
    el.prepTimelineBody.innerHTML = "";
    (PREP_TIMELINES[practiceId] || []).forEach((row) => {
      const tr = document.createElement("tr");
      [
        ["Время", row.time],
        ["Что делать", row.action],
        ["Сигнал приложения", row.signal]
      ].forEach(([label, text]) => {
        const td = document.createElement("td");
        td.setAttribute("data-label", label);
        td.textContent = text;
        tr.appendChild(td);
      });
      el.prepTimelineBody.appendChild(tr);
    });
  }

  function setPrepTimelineVisible(visible, practiceId) {
    if (el.prepInstruction) {
      el.prepInstruction.hidden = !visible;
      if (visible) el.prepInstruction.textContent = PREP_INSTRUCTION[practiceId] || PREP_INSTRUCTION.reset30;
    }
    if (el.prepAboutBlock) el.prepAboutBlock.hidden = !visible;
    if (el.prepAbout && visible) el.prepAbout.textContent = PREP_ABOUT[practiceId] || "";
    if (el.prepTimelineWrap) el.prepTimelineWrap.hidden = !visible;
    if (visible) renderPrepTimeline(practiceId);
  }

  function hasSeenHowto(practiceId) {
    const key = SEEN_KEYS[practiceId];
    if (!key) return true;
    return storageGet(key) === "true";
  }

  function markHowtoSeen(practiceId) {
    const key = SEEN_KEYS[practiceId];
    if (key) storageSet(key, "true");
  }

  function renderHowtoInto(container, practiceId) {
    if (!container) return;
    container.innerHTML = "";
    const blocks = PRACTICE_HOWTO[practiceId] || [];
    blocks.forEach((block) => {
      if (block === "iphone") {
        const p = document.createElement("p");
        p.className = "howto-iphone";
        p.textContent =
          "На iPhone убедитесь, что выключен боковой рычажок беззвучного режима, чтобы слышать сигналы.";
        container.appendChild(p);
        return;
      }
      if (Array.isArray(block)) {
        const ul = document.createElement("ul");
        ul.className = "howto-list";
        block.forEach((item) => {
          const li = document.createElement("li");
          li.textContent = item;
          ul.appendChild(li);
        });
        container.appendChild(ul);
        return;
      }
      const p = document.createElement("p");
      p.textContent = block;
      container.appendChild(p);
    });
  }

  function fillPracticeHowto(practiceId, open) {
    renderHowtoInto(el.practiceHowtoBody, practiceId);
    el.practiceHowto.open = !!open;
  }

  async function requestWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        wakeLock = await navigator.wakeLock.request("screen");
      }
    } catch {
      wakeLock = null;
    }
  }

  async function releaseWakeLock() {
    try {
      if (wakeLock) {
        await wakeLock.release();
      }
    } catch {
      /* ignore unsupported / already released */
    }
    wakeLock = null;
  }

  function draftPreReady() {
    return el.microTask.value.trim().length >= 3;
  }

  function updateDraftPreButtons() {
    const ready = draftPreReady();
    el.stressBeforeBtns.forEach((btn) => {
      btn.disabled = !ready;
    });
    if (prepView === "timeline") {
      el.startWithoutRating.disabled = false;
    } else if (currentPracticeId === "draft15") {
      el.startWithoutRating.disabled = !ready;
    } else {
      el.startWithoutRating.disabled = false;
    }
  }

  function showDraftForm() {
    prepView = "draft-form";
    setPrepTimelineVisible(false, "draft15");
    el.draftTaskBlock.hidden = false;
    if (el.practiceHowto) el.practiceHowto.hidden = false;
    fillPracticeHowto("draft15", false);
    el.startWithoutRating.textContent = "Старт";
    updateDraftPreButtons();
  }

  function showPrepScreen(practiceId) {
    prepView = "timeline";
    prepReturnToTimeline = practiceId === "draft15";
    setPrepTimelineVisible(true, practiceId);
    el.draftTaskBlock.hidden = true;
    if (el.practiceHowto) {
      el.practiceHowto.hidden = true;
      el.practiceHowto.open = false;
    }
    el.startWithoutRating.textContent = "Начать практику";
    el.startWithoutRating.disabled = false;
  }

  function openOverlay(practiceId, options) {
    options = options || {};
    const forcePrep = options.forcePrep === true;
    currentPracticeId = practiceId;
    stressBefore = null;
    microTaskText = "";
    stressAfter = null;
    completedNaturally = false;
    lastPhaseKey = "";
    playedSounds.clear();
    isPaused = false;
    pausedAccum = 0;
    prepReturnToTimeline = false;

    const p = PRACTICES[practiceId];
    el.preTitle.textContent = p.title;
    el.preSub.textContent = p.subtitle;
    el.microTask.value = "";
    el.durationBtns.forEach((b) => {
      const sel = Number(b.dataset.sec) === draftDurationSec;
      b.classList.toggle("selected", sel);
      b.setAttribute("aria-pressed", sel ? "true" : "false");
    });
    el.stressBeforeBtns.forEach((b) => {
      b.classList.remove("selected");
      b.disabled = true;
    });

    const flags = getMainPageSettings().practices[practiceId] || DEFAULT_MAIN_PAGE_SETTINGS.practices[practiceId];
    const showPrep = forcePrep || !!(flags && flags.showPrep);

    el.phaseRun.hidden = true;
    el.phaseComplete.hidden = true;
    el.overlay.hidden = false;
    document.body.style.overflow = "hidden";

    if (showPrep) {
      el.phasePre.hidden = false;
      showPrepScreen(practiceId);
      return;
    }

    if (practiceId === "draft15") {
      el.phasePre.hidden = false;
      showDraftForm();
      prepReturnToTimeline = false;
      return;
    }

    el.phasePre.hidden = true;
    startRun();
  }

  function closeOverlayCleanup() {
    stopTick();
    clearCueTimers();
    pendingCues = [];
    releaseWakeLock();
    setBrownNoise(false);
    if (el.brownNoiseToggle) el.brownNoiseToggle.checked = false;
    el.overlay.hidden = true;
    document.body.style.overflow = "";
    currentPracticeId = null;
    prepView = "none";
    prepReturnToTimeline = false;
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function elapsedSec() {
    if (!runStartTs) return 0;
    let elapsed = Date.now() - runStartTs - pausedAccum;
    if (isPaused && pauseStarted) {
      elapsed -= Date.now() - pauseStarted;
    }
    return Math.max(0, elapsed / 1000);
  }

  function applyBreathAnim(anim) {
    el.breathCircle.className = "breath-circle";
    if (anim) el.breathCircle.classList.add(anim);
  }

  function practiceDurationSec() {
    return currentPracticeId === "draft15" ? draftDurationSec : PRACTICES[currentPracticeId].durationSec;
  }

  function handlePhaseEvents(practice, t) {
    if (practice.id === "draft15") {
      const duration = practice.id === "draft15" ? draftDurationSec : practice.durationSec;
      const remaining = duration - t;
      if (remaining <= duration / 2 && !playedSounds.has("midline")) {
        playedSounds.add("midline");
        el.draftMidline.hidden = false;
      }
      return;
    }

    const phases = practice.phases;
    for (let i = 0; i < phases.length; i++) {
      const ph = phases[i];
      if (t >= ph.start && t < ph.end) {
        const key = `${i}-${ph.text}`;
        if (key !== lastPhaseKey) {
          lastPhaseKey = key;
          el.practiceHint.textContent = ph.text;
          if (ph.anim) applyBreathAnim(ph.anim);
          else applyBreathAnim("static");
        }
        if (practice.id !== "pause90" && practice.id !== "reset30") {
          const soundKey = `${i}-sound`;
          if (ph.sound && !playedSounds.has(soundKey)) {
            playedSounds.add(soundKey);
            playSoundKind(ph.sound);
          }
          const vibKey = `${i}-vib`;
          if (ph.vibrate && !playedSounds.has(vibKey)) {
            playedSounds.add(vibKey);
            vibrateShort();
          }
        }
        return;
      }
    }

    if (practice.id === "pause90" && t >= 90) {
      const key = "final-90";
      if (lastPhaseKey !== key) {
        lastPhaseKey = key;
        el.practiceHint.textContent = "Возвращайся. Следующий шаг — маленький.";
        applyBreathAnim("static");
      }
    }
  }

  function showComplete() {
    stopTick();
    if (completedNaturally) flushDueCues();
    clearCueTimers();
    pendingCues = [];
    releaseWakeLock();
    setBrownNoise(false);
    el.phaseRun.hidden = true;
    el.phaseComplete.hidden = false;
    if (currentPracticeId === "draft15") {
      el.completeTitle.textContent = "Стоп. Черновик можно сохранить как есть.";
    } else {
      el.completeTitle.textContent = "Готово. Как сейчас?";
    }
    el.stressAfterBtns.forEach((b) => b.classList.remove("selected"));
    el.sessionNote.value = "";
    stressAfter = null;
    el.btnSaveSession.disabled = false;
    if (el.completeHowtoBody) {
      el.completeHowtoBody.hidden = true;
      el.completeHowtoBody.innerHTML = "";
    }
  }

  function stopTick() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function startRun() {
    initAudio();
    const p = PRACTICES[currentPracticeId];
    microTaskText = currentPracticeId === "draft15" ? el.microTask.value.trim() : "";

    el.runTitle.textContent = p.title;
    el.phasePre.hidden = true;
    el.phaseRun.hidden = false;
    el.draftMidline.hidden = true;
    el.draftControls.hidden = currentPracticeId !== "draft15";
    el.overlayStopRun.hidden = currentPracticeId === "draft15";
    el.breathCircle.hidden = currentPracticeId === "draft15";
    el.practiceHint.textContent =
      currentPracticeId === "draft15" ? "Черновик без перфекционизма. Просто набросай." : "";
    el.practiceHint.classList.toggle("hint-emphasis", currentPracticeId === "pause90");

    runStartTs = Date.now();
    pausedAccum = 0;
    isPaused = false;
    lastPhaseKey = "";
    playedSounds.clear();
    el.btnPause.textContent = "Пауза";

    stopTick();
    clearCueTimers();
    pendingCues = buildSoundCues(currentPracticeId);
    unlockAudio();
    scheduleCuesFromNow();
    requestWakeLock();
    tickTimer = setInterval(tick, 100);
    tick();
  }

  function tick() {
    const p = PRACTICES[currentPracticeId];
    if (!p || isPaused) return;

    const t = elapsedSec();
    const remaining = practiceDurationSec() - t;

    handlePhaseEvents(p, t);

    el.timerDisplay.textContent = formatTimer(Math.max(0, Math.ceil(remaining)));

    if (remaining <= 0) {
      completedNaturally = true;
      showComplete();
    }
  }

  function beginWithStress(value) {
    unlockAudio();
    stressBefore = value;
    startRun();
  }

  function beginWithoutRating() {
    if (currentPracticeId === "draft15" && prepView === "timeline") {
      showDraftForm();
      return;
    }
    unlockAudio();
    stressBefore = null;
    if (currentPracticeId) markHowtoSeen(currentPracticeId);
    startRun();
  }

  function stopPracticeEarly() {
    if (!el.phasePre.hidden || !el.phaseComplete.hidden) {
      closeOverlayCleanup();
      return;
    }
    showComplete();
  }

  function togglePause() {
    if (isPaused) {
      pausedAccum += Date.now() - pauseStarted;
      pauseStarted = 0;
      isPaused = false;
      el.btnPause.textContent = "Пауза";
      stopTick();
      scheduleCuesFromNow();
      tickTimer = setInterval(tick, 100);
    } else {
      isPaused = true;
      pauseStarted = Date.now();
      el.btnPause.textContent = "Продолжить";
      clearCueTimers();
    }
  }

  function saveSession() {
    if (!currentPracticeId) return;
    const session = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      ts: Date.now(),
      practice: currentPracticeId,
      stressBefore: stressBefore,
      stressAfter: stressAfter,
      note: el.sessionNote.value.trim(),
      microTask: currentPracticeId === "draft15" ? microTaskText : "",
      durationSec: practiceDurationSec(),
      completed: true
    };
    const sessions = getSessions();
    sessions.push(session);
    const ok = saveSessions(sessions);
    if (!ok) {
      alert("Практика завершена, но запись не сохранена: хранилище браузера недоступно или переполнено.");
    }
    closeOverlayCleanup();
    switchTab("now");
  }

  document.querySelectorAll(".card").forEach((card) => {
    const startFromCard = () => {
      unlockAudio();
      openOverlay(card.dataset.practice);
    };
    card.addEventListener("click", (e) => {
      if (e.target.closest(".card-desc-link")) return;
      startFromCard();
    });
    card.addEventListener("keydown", (e) => {
      if (e.target.closest(".card-desc-link")) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        startFromCard();
      }
    });
  });

  document.querySelectorAll(".card-desc-link").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      unlockAudio();
      openOverlay(btn.dataset.practice, { forcePrep: true });
    });
  });

  if (el.btnPrepBack) {
    el.btnPrepBack.addEventListener("click", () => {
      if (currentPracticeId === "draft15" && prepView === "draft-form" && prepReturnToTimeline) {
        showPrepScreen("draft15");
        return;
      }
      closeOverlayCleanup();
    });
  }

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.stressBeforeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      beginWithStress(Number(btn.dataset.stress));
    });
  });

  el.startWithoutRating.addEventListener("click", () => {
    if (el.startWithoutRating.disabled) return;
    beginWithoutRating();
  });

  el.microTask.addEventListener("input", updateDraftPreButtons);

  el.durationBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      draftDurationSec = Number(btn.dataset.sec);
      storageSet(DRAFT_DURATION_KEY, String(draftDurationSec));
      el.durationBtns.forEach((b) => {
        const sel = b === btn;
        b.classList.toggle("selected", sel);
        b.setAttribute("aria-pressed", sel ? "true" : "false");
      });
    });
  });

  el.stressAfterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      stressAfter = Number(btn.dataset.stress);
      el.stressAfterBtns.forEach((b) => b.classList.toggle("selected", b === btn));
      el.btnSaveSession.disabled = false;
    });
  });

  el.btnSaveSession.addEventListener("click", saveSession);

  if (el.btnHowtoComplete) {
    el.btnHowtoComplete.addEventListener("click", () => {
      if (!el.completeHowtoBody || !currentPracticeId) return;
      if (el.completeHowtoBody.hidden) {
        renderHowtoInto(el.completeHowtoBody, currentPracticeId);
        el.completeHowtoBody.hidden = false;
      } else {
        el.completeHowtoBody.hidden = true;
      }
    });
  }

  [el.overlayStopRun, el.overlayStopTop, el.btnStopEarly].forEach((btn) => {
    btn.addEventListener("click", stopPracticeEarly);
  });

  el.btnPause.addEventListener("click", togglePause);

  el.brownNoiseToggle.addEventListener("change", () => {
    initAudio();
    setBrownNoise(el.brownNoiseToggle.checked);
  });

  function switchAboutTab(tabId) {
    el.aboutTabs.forEach((btn) => {
      const active = btn.dataset.aboutTab === tabId;
      btn.classList.toggle("modal-tab-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    Object.keys(el.aboutPanels).forEach((key) => {
      const panel = el.aboutPanels[key];
      if (!panel) return;
      const active = key === tabId;
      panel.hidden = !active;
      panel.classList.toggle("about-panel-active", active);
    });
  }

  function openAboutModal() {
    if (isOverlayOpen()) return;
    if (isAboutOpen()) {
      switchTab(lastMainTab);
      return;
    }
    if (el.modalSettings) el.modalSettings.hidden = true;
    if (el.viewIntro) el.viewIntro.hidden = true;
    showMainViews(lastMainTab);
    switchAboutTab("method");
    el.modalAbout.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeAboutModal() {
    switchTab(lastMainTab);
  }

  function renderSettingsForm() {
    if (!el.settingsPractices) return;
    const settings = getMainPageSettings();
    el.settingsPractices.innerHTML = "";
    ["reset30", "pause90", "draft15"].forEach((id) => {
      const flags = settings.practices[id];
      const block = document.createElement("section");
      block.className = "settings-practice";
      const title = document.createElement("h3");
      title.textContent = PRACTICE_LABELS[id];
      block.appendChild(title);

      const addToggle = (key, label) => {
        const lab = document.createElement("label");
        lab.className = "toggle";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = !!flags[key];
        input.setAttribute("data-practice", id);
        input.setAttribute("data-flag", key);
        input.addEventListener("change", () => {
          const next = getMainPageSettings();
          next.practices[id][key] = input.checked;
          saveMainPageSettings(next);
          applyDescLinkVisibility();
        });
        const span = document.createElement("span");
        span.textContent = label;
        lab.appendChild(input);
        lab.appendChild(span);
        block.appendChild(lab);
      };

      addToggle("showDescLink", "Показывать ссылку «Описание практики» на карточке");
      addToggle("showPrep", "Показывать подготовку перед запуском");
      el.settingsPractices.appendChild(block);
    });
  }

  function openSettingsModal() {
    if (isOverlayOpen()) return;
    if (isSettingsOpen()) {
      switchTab(lastMainTab);
      return;
    }
    if (el.modalAbout) el.modalAbout.hidden = true;
    if (el.viewIntro) el.viewIntro.hidden = true;
    showMainViews(lastMainTab);
    renderSettingsForm();
    if (el.modalSettings) el.modalSettings.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeSettingsModal() {
    switchTab(lastMainTab);
  }

  el.btnGuide.addEventListener("click", showIntro);
  if (el.btnIntroContinue) el.btnIntroContinue.addEventListener("click", goToExercisesFromIntro);

  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && tickTimer && !el.phaseRun.hidden) {
      requestWakeLock();
      await ensureAudioRunning();
      if (!isPaused) scheduleCuesFromNow();
    }
  });

  function checkForUpdates() {
    if (el.updateStatus) {
      el.updateStatus.textContent = "Проверка и обновление кэша...";
    }
    const reload = () => {
      setTimeout(() => window.location.reload(), 600);
    };
    const isObsoleteSomaResetCache = (name) => {
      if (name === CURRENT_CACHE_NAME) return false;
      if (LEGACY_CACHE_NAMES.indexOf(name) !== -1) return true;
      return name.indexOf("somareset-v") === 0;
    };
    const clearCaches = "caches" in window
      ? caches.keys().then((keys) =>
          Promise.all(keys.filter(isObsoleteSomaResetCache).map((k) => caches.delete(k)))
        )
      : Promise.resolve();
    const updateWorker = "serviceWorker" in navigator
      ? navigator.serviceWorker.getRegistration().then((reg) => {
          if (!reg) return null;
          return Promise.resolve(reg.update ? reg.update() : null)
            .then(() => reg.unregister());
        })
      : Promise.resolve();
    Promise.all([clearCaches, updateWorker]).finally(reload);
  }

  if (el.btnCheckUpdate) {
    el.btnCheckUpdate.addEventListener("click", checkForUpdates);
  }

  el.btnAbout.addEventListener("click", openAboutModal);
  el.modalClose.addEventListener("click", closeAboutModal);
  el.modalBackdrop.addEventListener("click", closeAboutModal);

  if (el.btnSettings) el.btnSettings.addEventListener("click", openSettingsModal);
  if (el.settingsClose) el.settingsClose.addEventListener("click", closeSettingsModal);
  if (el.settingsBackdrop) el.settingsBackdrop.addEventListener("click", closeSettingsModal);

  el.aboutTabs.forEach((btn) => {
    btn.addEventListener("click", () => switchAboutTab(btn.dataset.aboutTab));
  });

  updateDatetime();
  setInterval(updateDatetime, 30000);
  renderDynamics();
  const savedDur = Number(storageGet(DRAFT_DURATION_KEY));
  if (DRAFT_ALLOWED.includes(savedDur)) draftDurationSec = savedDur;
  switchTab("now");
  applyDescLinkVisibility();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
