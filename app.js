(function () {
  "use strict";

  const APP_VERSION = "2.7.3";
  const CURRENT_CACHE_NAME = `somareset-v${APP_VERSION}`;
  const STORAGE_KEY = "soma_sessions";
  const DRAFT_DURATION_KEY = "soma_draft_duration";
  const RATING_MODE_KEY = "somareset_rating_mode";
  const SEEN_KEYS = {
    reset30: "somareset_seen_reset30",
    pause90: "somareset_seen_pause90"
  };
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
    "somareset-v2.5",
    "somareset-v2.6",
    "somareset-v2.7",
    "somareset-v2.7.1",
    "somareset-v2.7.2"
  ];

  const PREP_INSTRUCTION = {
    reset30:
      "Коротко ознакомься с шагами. Во время практики можно не смотреть на экран: каждый переход отмечен тоном, а вибрация — только дополнительная подсказка.",
    pause90:
      "Во время практики лучше не смотреть на экран: стартовый тон, колокольчик на 45-й секунде и двойной сигнал в конце.",
    draft15:
      "Выбери первый шаг и длительность. Старт без тона; в конце выбранного интервала прозвучит двойной сигнал. Сам черновик пишется в твоём редакторе."
  };

  const PREP_ABOUT = {
    reset30:
      "Короткий сброс мышечного зажима за экраном: два спокойных дыхательных цикла. Тоны разной высоты нужны только для того, чтобы различать шаги, а не как «лечебные частоты». На 14-й секунде прозвучит мягкий средний тон (и вибрация на поддерживаемых устройствах): разомкни челюсть и расслабь кисти. Это не медитация и не дыхательная терапия.",
    pause90:
      "90 секунд без экрана в фокусе. Отведи взгляд вдаль и дай глазам и вниманию разгрузиться. На 45-й секунде колокольчик напомнит пройтись вниманием по телу: челюсть, шея, плечи, кисти, поясница, икры. Это гигиеническая пауза, а не сеанс терапии.",
    draft15:
      "Выбери небольшой первый шаг и слот 5, 10 или 15 минут, чтобы набросать черновик без оценки качества. Старт без тона. На середине на экране появится «Черновик — это нормально», в конце — двойной тон. Сам текст черновика остаётся в твоём редакторе: SomaReset сохраняет только название шага и заметку после практики."
  };

  const PREP_TIMELINES = {
    reset30: [
      { time: "0–4 сек", action: "Спокойный вдох через нос", signal: "Высокий тон · начало вдоха" },
      { time: "4–6 сек", action: "Небольшой плавный довдох без натуживания", signal: "Короткий сигнал довдоха" },
      { time: "6–14 сек", action: "Долгий мягкий выдох ртом", signal: "Низкий тон · начало выдоха" },
      { time: "14–16 сек", action: "Разомкни челюсть, расслабь кисти", signal: "Мягкий средний тон + вибрация, если поддерживается" },
      { time: "16–20 сек", action: "Спокойный вдох через нос", signal: "Высокий тон · начало вдоха" },
      { time: "20–22 сек", action: "Небольшой плавный довдох без натуживания", signal: "Короткий сигнал довдоха" },
      { time: "22–30 сек", action: "Выдох, опусти плечи, отпусти поясницу и стопы", signal: "Низкий тон · начало выдоха" },
      { time: "30 сек", action: "Завершение практики", signal: "Двойной финальный тон + вибрация, если поддерживается" }
    ],
    pause90: [
      { time: "0–15 сек", action: "Отведи взгляд от экрана вдаль (окно, небо, дальняя точка)", signal: "Короткий стартовый тон" },
      { time: "15–30 сек", action: "Смотри мягко, расфокусированно", signal: "Без отдельного сигнала" },
      { time: "30–45 сек", action: "Оставь взгляд мягким или прикрой глаза", signal: "Без отдельного сигнала" },
      { time: "45–60 сек", action: "Пройдись вниманием по телу: челюсть, шея, плечи, кисти, поясница, икры", signal: "Колокольчик + вибрация, если поддерживается" },
      { time: "60–75 сек", action: "Замечай напряжение или шум как есть, без борьбы", signal: "Без отдельного сигнала" },
      { time: "75–90 сек", action: "Спокойно дыши рядом с ощущением", signal: "Без отдельного сигнала" },
      { time: "90 сек", action: "Завершение практики", signal: "Двойной финальный тон + вибрация, если поддерживается" }
    ],
    draft15: [
      { time: "Старт", action: "Набросай первый шаг в своём редакторе без оценки качества", signal: "Без стартового тона; опционально фоновый шум" },
      { time: "Середина", action: "Напоминание на экране: «Черновик — это нормально»", signal: "Без отдельного сигнала" },
      { time: "Финал", action: "Завершение выбранного интервала (5, 10 или 15 мин)", signal: "Двойной финальный тон + вибрация, если поддерживается" }
    ]
  };

  const PRACTICE_HOWTO = {
    reset30: [
      "Сядь удобно, стопы на полу. За 30 секунд будет 2 спокойных цикла.",
      "Тоны отмечают начало каждого шага:",
      [
        "Высокий тон — спокойный вдох носом (4 сек).",
        "Короткий высокий сигнал — небольшой плавный довдох (2 сек), без форсирования.",
        "Низкий тон — мягкий выдох ртом (8 сек).",
        "Средний тон на 14-й секунде — разомкнуть челюсть и расслабить кисти. Двойной тон — финал."
      ],
      "Не нужно вдыхать максимально глубоко: комфорт важнее точного ритма."
    ],
    pause90: [
      "Отведи взгляд от экрана вдаль (в окно или на дальнюю стену). Смягчи взгляд, лоб и челюсть.",
      "Что происходит:",
      [
        "В начале — короткий сигнал старта.",
        "На 45-й секунде — мягкий колокольчик: пройдись вниманием по челюсти, шее, плечам, кистям, пояснице и икрам.",
        "Затем просто замечай ощущения и дыши как обычно. В конце — двойной сигнал."
      ],
      "Глаза можно прикрыть или оставить открыты мягким взглядом вдаль. Главное — не всматриваться в экран."
    ],
    draft15: [
      "Выбери длительность (начни с 5 минут) и впиши минимальный шаг, который реально набросать без перфекционизма.",
      "Работай над черновиком в своём редакторе. Таймер идёт без промежуточных звуков, а в конце прозвучит двойной сигнал.",
      "SomaReset не сохраняет сам черновик — оставь его в своём редакторе. На телефоне система может ограничивать звук вкладки в фоне."
    ]
  };

  const PRE_SAFETY = {
    reset30:
      "Дыши без натуживания и задержек. При головокружении, боли или усилении тревоги вернись к обычному дыханию и остановись.",
    pause90:
      "Глаза можно держать открыты, опора — на стопы. Если сосредоточение на теле усиливает тревогу или появляется боль — остановись."
  };

  const PRACTICES = {
    reset30: {
      id: "reset30",
      title: "Сброс зажима",
      subtitle: "30 секунд. Спокойное дыхание, снятие мышечного зажима и опора.",
      durationSec: 30,
      phases: [
        { start: 0, end: 4, text: "Спокойный вдох через нос", anim: "expand" },
        { start: 4, end: 6, text: "Небольшой плавный довдох", anim: "expand-more" },
        { start: 6, end: 14, text: "Долгий мягкий выдох ртом", anim: "shrink" },
        { start: 14, end: 16, text: "Разомкни челюсть. Расслабь кисти рук", anim: "release" },
        { start: 16, end: 20, text: "Спокойный вдох через нос", anim: "expand" },
        { start: 20, end: 22, text: "Небольшой плавный довдох", anim: "expand-more" },
        { start: 22, end: 30, text: "Выдох. Опусти плечи. Отпусти поясницу и почувствуй стопы", anim: "shrink" }
      ]
    },
    pause90: {
      id: "pause90",
      title: "Разгрузка фокуса",
      subtitle: "90 секунд. Мягкий взгляд в пространство и спокойное внимание к телу.",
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
      subtitle: "5–15 минут. Спокойный рабочий черновик в твоём редакторе, без перфекционизма.",
      durationSec: 300,
      phases: []
    }
  };

  const PRACTICE_LABELS = {
    reset30: "Сброс зажима",
    pause90: "Разгрузка фокуса",
    draft15: "Сдвинуть с мёртвой точки"
  };
  const DRAFT_ALLOWED = [300, 600, 900];
  const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

  let draftDurationSec = 300;
  let prepView = "none";
  let lastMainTab = "now";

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
  let midlineShown = false;
  let stressAfter = null;
  let completedNaturally = false;
  let sessionActualSec = 0;
  let wakeLock = null;
  let runToken = 0;
  let pendingCues = [];
  let cueTimers = [];
  let lastDialogFocus = null;
  let toastTimer = null;

  const el = {
    app: document.getElementById("app"),
    datetime: document.getElementById("datetime"),
    nowHeading: document.getElementById("now-heading"),
    viewNow: document.getElementById("view-now"),
    viewDynamics: document.getElementById("view-dynamics"),
    viewSettings: document.getElementById("view-settings"),
    bottomNav: document.querySelector(".bottom-nav"),
    summaryWeek: document.getElementById("summary-week"),
    summaryStopped: document.getElementById("summary-stopped"),
    summaryAvg: document.getElementById("summary-avg"),
    dynamicsStatus: document.getElementById("dynamics-status"),
    sessionList: document.getElementById("session-list"),
    emptyState: document.getElementById("empty-state"),
    btnEmptyStart: document.getElementById("btn-empty-start"),
    appVersion: document.getElementById("app-version"),
    btnExportData: document.getElementById("btn-export-data"),
    btnClearData: document.getElementById("btn-clear-data"),
    dataStatus: document.getElementById("data-status"),
    overlay: document.getElementById("overlay"),
    phasePre: document.getElementById("phase-pre"),
    phaseRun: document.getElementById("phase-run"),
    phaseComplete: document.getElementById("phase-complete"),
    preTitle: document.getElementById("pre-title"),
    preSub: document.getElementById("pre-sub"),
    prepInstruction: document.getElementById("prep-instruction"),
    prepAboutBlock: document.getElementById("prep-about-block"),
    prepAbout: document.getElementById("prep-about"),
    prepTimelineWrap: document.getElementById("prep-timeline-wrap"),
    prepTimelineBody: document.getElementById("prep-timeline-body"),
    draftTaskBlock: document.getElementById("draft-task-block"),
    microTask: document.getElementById("micro-task"),
    durationBtns: document.querySelectorAll("#duration-row .duration-btn"),
    stressBeforeLabel: document.getElementById("stress-before-label"),
    stressBeforeRow: document.getElementById("stress-before-row"),
    stressBeforeAnchors: document.getElementById("stress-before-anchors"),
    stressBeforeBtns: document.querySelectorAll("#stress-before-row .stress-btn"),
    preSafety: document.getElementById("pre-safety"),
    practiceHowto: document.getElementById("practice-howto"),
    practiceHowtoBody: document.getElementById("practice-howto-body"),
    prepActions: document.getElementById("prep-actions"),
    btnPrepBack: document.getElementById("btn-prep-back"),
    startPrepared: document.getElementById("start-without-rating"),
    runTitle: document.getElementById("run-title"),
    timerDisplay: document.getElementById("timer-display"),
    breathWrap: document.getElementById("breath-wrap"),
    breathCircle: document.getElementById("breath-circle"),
    practiceHint: document.getElementById("practice-hint"),
    runStatus: document.getElementById("run-status"),
    draftMidline: document.getElementById("draft-midline"),
    draftControls: document.getElementById("draft-controls"),
    brownNoiseToggle: document.getElementById("brown-noise-toggle"),
    btnPause: document.getElementById("btn-pause"),
    btnStopEarly: document.getElementById("btn-stop-early"),
    overlayStopRun: document.getElementById("overlay-stop-run"),
    overlayStopTop: document.getElementById("overlay-stop-top"),
    completeTitle: document.getElementById("complete-title"),
    completeMeta: document.getElementById("complete-meta"),
    stressAfterLabel: document.getElementById("stress-after-label"),
    stressAfterRow: document.getElementById("stress-after-row"),
    stressAfterAnchors: document.getElementById("stress-after-anchors"),
    stressAfterBtns: document.querySelectorAll("#stress-after-row .stress-btn"),
    sessionNote: document.getElementById("session-note"),
    saveStatus: document.getElementById("save-status"),
    btnSaveSession: document.getElementById("btn-save-session"),
    btnHowtoComplete: document.getElementById("btn-howto-complete"),
    completeHowtoBody: document.getElementById("complete-howto-body"),
    modalAbout: document.getElementById("modal-about"),
    aboutHeading: document.getElementById("about-heading"),
    modalBackdrop: document.getElementById("modal-backdrop"),
    modalClose: document.getElementById("modal-close"),
    btnAbout: document.getElementById("btn-about"),
    btnCheckUpdate: document.getElementById("btn-check-update"),
    updateStatus: document.getElementById("update-status"),
    toast: document.getElementById("toast"),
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
      if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();
    } catch {
      /* The visual timer remains usable when audio is unavailable. */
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
      /* Best-effort unlock on mobile browsers. */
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
      /* Audio must never break the timer. */
    }
  }

  async function playDoubleTone() {
    if (!audioCtx) return;
    await ensureAudioRunning();
    playTone(440, 0.16, 0.14, 0);
    playTone(587.33, 0.28, 0.14, 0.34);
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
      /* Ignore unavailable audio. */
    }
  }

  async function playSoundKind(kind) {
    if (!kind || kind === "none") return;
    try {
      await ensureAudioRunning();
      if (kind === "soft" || kind === "high") await playTone(528, 0.3, 0.11);
      else if (kind === "sip") await playTone(660, 0.16, 0.1);
      else if (kind === "release") await playTone(330, 0.22, 0.09);
      else if (kind === "start") await playTone(440, 0.3, 0.12);
      else if (kind === "low") await playTone(264, 0.4, 0.13);
      else if (kind === "bell") await playBell();
      else if (kind === "final") await playDoubleTone();
    } catch {
      /* Ignore unavailable audio. */
    }
  }

  function vibrate(pattern) {
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
    } catch {
      /* Vibration API is optional and unavailable in iOS Safari. */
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
        { atSec: 4, kind: "sip" },
        { atSec: 6, kind: "low" },
        { atSec: 14, kind: "release", vibrate: "short" },
        { atSec: 16, kind: "soft" },
        { atSec: 20, kind: "sip" },
        { atSec: 22, kind: "low" },
        { atSec: 30, kind: "final", vibrate: "final" }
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
    if (cue.vibrate === "short") vibrate(120);
    if (cue.vibrate === "final") vibrate([100, 60, 100]);
    if (cue.kind) await playSoundKind(cue.kind);
  }

  function scheduleCuesFromNow() {
    clearCueTimers();
    const elapsed = elapsedSec();
    const token = runToken;
    pendingCues.forEach((cue) => {
      if (cue._fired) return;
      const delayMs = (cue.atSec - elapsed) * 1000;
      if (delayMs <= 30) {
        if (delayMs >= -1200 || cue.kind === "final") fireCue(cue);
        else cue._fired = true;
        return;
      }
      const id = setTimeout(() => {
        if (token !== runToken || isPaused || el.phaseRun.hidden) return;
        fireCue(cue);
      }, delayMs);
      cueTimers.push(id);
    });
  }

  function getBrownBuffer() {
    if (brownBuffer || !audioCtx) return brownBuffer;
    // Build a loop plus a short tail, then crossfade the tail into the head.
    // The wrap data[N - 1] -> data[0] remains an ordinary adjacent noise step.
    const sampleRate = audioCtx.sampleRate;
    const loopFrames = 8 * sampleRate;
    const fadeFrames = Math.floor(sampleRate * 0.25);
    const raw = new Float32Array(loopFrames + fadeFrames);
    let last = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.98 + white * 0.02;
      raw[i] = last;
    }

    const buffer = audioCtx.createBuffer(1, loopFrames, sampleRate);
    const data = buffer.getChannelData(0);
    data.set(raw.subarray(0, loopFrames));
    for (let i = 0; i < fadeFrames; i++) {
      const mix = i / fadeFrames;
      data[i] = raw[loopFrames + i] * (1 - mix) + raw[i] * mix;
    }

    let peak = 0.0001;
    for (let i = 0; i < data.length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
    const scale = 0.85 / peak;
    for (let i = 0; i < data.length; i++) data[i] *= scale;
    brownBuffer = buffer;
    return brownBuffer;
  }

  function stopBrownSource(fadeSec) {
    const src = brownNoiseNode;
    brownNoiseNode = null;
    if (!src) return;
    const when = audioCtx ? audioCtx.currentTime + Math.max(0, fadeSec || 0) : 0;
    try {
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          /* Already disconnected. */
        }
      };
      src.stop(when);
    } catch {
      try {
        src.disconnect();
      } catch {
        /* Already stopped/disconnected. */
      }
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
          brownGain.gain.setValueAtTime(brownGain.gain.value || 0, tOff);
          brownGain.gain.linearRampToValueAtTime(0, tOff + 0.06);
        }
        stopBrownSource(0.07);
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
        src.onended = () => {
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
      stopBrownSource(0);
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

  function storageRemove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  function normalizeStress(value) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5) return null;
    return value;
  }

  function normalizeSession(raw, index) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const ts = Number(raw.ts);
    const practice = raw.practice;
    if (!Number.isFinite(ts) || ts <= 0 || !Object.prototype.hasOwnProperty.call(PRACTICE_LABELS, practice)) {
      return null;
    }

    const fallbackDuration = PRACTICES[practice].durationSec;
    const plannedCandidate = Number(raw.plannedDurationSec ?? raw.durationSec);
    const plannedDurationSec =
      Number.isFinite(plannedCandidate) && plannedCandidate > 0 && plannedCandidate <= 86400
        ? Math.round(plannedCandidate)
        : fallbackDuration;
    const completed = raw.status === "stopped" || raw.completed === false ? false : true;
    const actualCandidate = Number(raw.actualDurationSec ?? raw.elapsedSec);
    const actualDurationSec = completed
      ? plannedDurationSec
      : Number.isFinite(actualCandidate) && actualCandidate >= 0
        ? Math.min(plannedDurationSec, Math.round(actualCandidate))
        : 0;

    return {
      id:
        typeof raw.id === "string" && raw.id.trim()
          ? raw.id
          : `legacy-${Math.round(ts)}-${index}`,
      ts,
      practice,
      stressBefore: normalizeStress(raw.stressBefore),
      stressAfter: normalizeStress(raw.stressAfter),
      note: typeof raw.note === "string" ? raw.note.slice(0, 200) : "",
      microTask:
        practice === "draft15" && typeof raw.microTask === "string" ? raw.microTask.slice(0, 200) : "",
      // Kept for compatibility with v2.7.x exports; new code uses explicit fields below.
      durationSec: plannedDurationSec,
      plannedDurationSec,
      actualDurationSec,
      completed,
      status: completed ? "completed" : "stopped"
    };
  }

  function getSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item, index) => normalizeSession(item, index)).filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveSessions(sessions) {
    const normalized = sessions.map((item, index) => normalizeSession(item, index)).filter(Boolean);
    return storageSet(STORAGE_KEY, JSON.stringify(normalized));
  }

  function getRatingMode() {
    const value = storageGet(RATING_MODE_KEY);
    return value === "before_after" || value === "after_only" || value === "none" ? value : "after_only";
  }

  function setRatingMode(mode) {
    if (mode === "before_after" || mode === "after_only" || mode === "none") {
      storageSet(RATING_MODE_KEY, mode);
    }
  }

  function setStressSelection(buttons, value) {
    buttons.forEach((btn) => {
      const selected = value !== null && Number(btn.dataset.stress) === value;
      btn.classList.toggle("selected", selected);
      btn.setAttribute("aria-pressed", selected ? "true" : "false");
    });
  }

  function shouldShowBeforeScale() {
    return (
      getRatingMode() === "before_after" &&
      (prepView === "rating" || prepView === "first-run" || prepView === "draft-form")
    );
  }

  function applyStartRatingUi() {
    const showBefore = shouldShowBeforeScale();
    el.stressBeforeLabel.hidden = !showBefore;
    el.stressBeforeRow.hidden = !showBefore;
    el.stressBeforeAnchors.hidden = !showBefore;
    el.stressBeforeBtns.forEach((btn) => {
      btn.disabled = !showBefore || (currentPracticeId === "draft15" && !draftPreReady());
    });
  }

  function applyCompleteRatingUi() {
    const showScale = getRatingMode() !== "none";
    el.stressAfterLabel.hidden = !showScale;
    el.stressAfterRow.hidden = !showScale;
    el.stressAfterAnchors.hidden = !showScale;
  }

  function startOfWeek(d) {
    const copy = new Date(d);
    const day = copy.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    copy.setHours(0, 0, 0, 0);
    copy.setDate(copy.getDate() + diff);
    return copy.getTime();
  }

  function pluralRu(n, one, few, many) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
  }

  function formatPracticeCount(n) {
    return `${n} ${pluralRu(n, "практика", "практики", "практик")}`;
  }

  function formatDecimalRu(n) {
    return n.toFixed(1).replace(".", ",");
  }

  function formatSessionDate(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    const now = new Date();
    const year = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : "";
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${year} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function renderDynamics() {
    const sessions = getSessions().sort((a, b) => b.ts - a.ts);
    const now = Date.now();
    const weekStart = startOfWeek(new Date(now));
    const weekSessions = sessions.filter((s) => s.ts >= weekStart && s.ts <= now + 5 * 60 * 1000);
    const completedWeek = weekSessions.filter((s) => s.completed);
    const stoppedWeek = weekSessions.filter((s) => !s.completed);

    el.summaryWeek.textContent = `На этой неделе завершено: ${formatPracticeCount(completedWeek.length)}`;
    el.summaryStopped.hidden = stoppedWeek.length === 0;
    el.summaryStopped.textContent = stoppedWeek.length
      ? `Досрочно остановлено: ${formatPracticeCount(stoppedWeek.length)}`
      : "";

    const withBoth = completedWeek.filter((s) => s.stressBefore !== null && s.stressAfter !== null);
    if (withBoth.length) {
      const avgChange =
        withBoth.reduce((sum, s) => sum + (s.stressAfter - s.stressBefore), 0) / withBoth.length;
      if (Math.abs(avgChange) < 0.049) {
        el.summaryAvg.textContent = "Среднее изменение напряжения: 0,0 балла · без изменений";
      } else if (avgChange < 0) {
        el.summaryAvg.textContent = `Среднее изменение напряжения: −${formatDecimalRu(Math.abs(avgChange))} балла · стало легче`;
      } else {
        el.summaryAvg.textContent = `Среднее изменение напряжения: +${formatDecimalRu(avgChange)} балла · напряжение выросло`;
      }
    } else {
      el.summaryAvg.textContent = "Среднее изменение напряжения: пока нет пар «до → после»";
    }

    el.sessionList.innerHTML = "";
    el.emptyState.hidden = sessions.length > 0;

    sessions.forEach((s) => {
      const li = document.createElement("li");
      li.className = "session-item";

      const text = document.createElement("div");
      text.className = "session-text";
      const parts = [formatSessionDate(s.ts), PRACTICE_LABELS[s.practice]];
      if (s.stressBefore !== null && s.stressAfter !== null) {
        parts.push(`${s.stressBefore} → ${s.stressAfter}`);
      } else if (s.stressAfter !== null) {
        parts.push(`→ ${s.stressAfter}`);
      }
      if (!s.completed) {
        parts.push(`стоп на ${formatTimer(s.actualDurationSec)} из ${formatTimer(s.plannedDurationSec)}`);
      }
      if (s.note) parts.push(`«${s.note}»`);
      if (s.practice === "draft15" && s.microTask) {
        parts.push(`черновик ${Math.round(s.plannedDurationSec / 60)} мин · «${s.microTask}»`);
      }
      text.textContent = parts.filter(Boolean).join(" · ");

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "session-delete";
      removeBtn.dataset.sessionId = s.id;
      removeBtn.textContent = "Удалить";
      removeBtn.setAttribute("aria-label", `Удалить запись: ${PRACTICE_LABELS[s.practice]}, ${formatSessionDate(s.ts)}`);

      li.append(text, removeBtn);
      el.sessionList.appendChild(li);
    });
  }

  function isOverlayOpen() {
    return !el.overlay.hidden;
  }

  function isAboutOpen() {
    return !el.modalAbout.hidden;
  }

  function setBackgroundInert(inert) {
    el.app.inert = inert;
    el.bottomNav.inert = inert;
  }

  function restoreBodyScroll() {
    if (!isOverlayOpen() && !isAboutOpen()) document.body.style.overflow = "";
  }

  function focusSoon(target) {
    if (target && target.isConnected) target.focus({ preventScroll: true });
  }

  function rememberDialogFocus() {
    if (!isOverlayOpen() && !isAboutOpen()) lastDialogFocus = document.activeElement;
  }

  function restoreDialogFocus(fallback) {
    const target = lastDialogFocus;
    lastDialogFocus = null;
    setBackgroundInert(false);
    restoreBodyScroll();
    if (target && target.isConnected && target.getClientRects().length) {
      target.focus({ preventScroll: true });
    } else if (fallback) {
      fallback.focus({ preventScroll: true });
    }
  }

  function showMainViews(tab) {
    const target = tab === "dynamics" || tab === "settings" ? tab : "now";
    lastMainTab = target;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      const active = btn.dataset.tab === target;
      btn.classList.toggle("nav-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    el.viewNow.hidden = target !== "now";
    el.viewDynamics.hidden = target !== "dynamics";
    el.viewSettings.hidden = target !== "settings";
    el.bottomNav.hidden = false;
    if (target === "dynamics") renderDynamics();
    if (target === "settings") syncRatingModeInputs();
  }

  function switchTab(tab) {
    if (isOverlayOpen() && !requestCloseOverlay({ restoreFocus: false })) return;
    if (isAboutOpen()) closeAboutModal({ restoreFocus: false });
    showMainViews(tab);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    el.toast.hidden = true;
  }

  function showToast(message) {
    hideToast();
    el.toast.textContent = message;
    el.toast.hidden = false;
    toastTimer = setTimeout(hideToast, 4000);
  }

  function renderPrepTimeline(practiceId) {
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
    el.prepInstruction.hidden = !visible;
    if (visible) el.prepInstruction.textContent = PREP_INSTRUCTION[practiceId] || "";
    el.prepAboutBlock.hidden = !visible;
    if (visible) el.prepAbout.textContent = PREP_ABOUT[practiceId] || "";
    el.prepTimelineWrap.hidden = !visible;
    if (visible) renderPrepTimeline(practiceId);
  }

  function hasSeenHowto(practiceId) {
    const key = SEEN_KEYS[practiceId];
    return !key || storageGet(key) === "true";
  }

  function markHowtoSeen(practiceId) {
    const key = SEEN_KEYS[practiceId];
    if (key) storageSet(key, "true");
  }

  function renderHowtoInto(container, practiceId) {
    if (!container) return;
    container.innerHTML = "";
    (PRACTICE_HOWTO[practiceId] || []).forEach((block) => {
      if (Array.isArray(block)) {
        const ul = document.createElement("ul");
        ul.className = "howto-list";
        block.forEach((item) => {
          const li = document.createElement("li");
          li.textContent = item;
          ul.appendChild(li);
        });
        container.appendChild(ul);
      } else {
        const p = document.createElement("p");
        p.textContent = block;
        container.appendChild(p);
      }
    });
    const deviceNote = document.createElement("p");
    deviceNote.className = "howto-iphone";
    deviceNote.textContent =
      "На iPhone проверь громкость и боковой переключатель звука. Вибрация в Safari на iPhone недоступна, поэтому ключевые переходы обозначены тонами.";
    container.appendChild(deviceNote);
  }

  function fillPracticeHowto(practiceId, open) {
    renderHowtoInto(el.practiceHowtoBody, practiceId);
    el.practiceHowto.open = Boolean(open);
  }

  function placeHowtoBeforeActions(beforeActions) {
    if (beforeActions) {
      el.preSafety.parentNode.insertBefore(el.practiceHowto, el.preSafety);
    } else {
      el.prepTimelineWrap.parentNode.insertBefore(el.practiceHowto, el.prepTimelineWrap.nextSibling);
    }
  }

  function setPreSafety(practiceId, visible) {
    const text = visible ? PRE_SAFETY[practiceId] || "" : "";
    el.preSafety.textContent = text;
    el.preSafety.hidden = !text;
  }

  async function requestWakeLock(token) {
    try {
      if (!navigator.wakeLock || !navigator.wakeLock.request) return;
      const sent = await navigator.wakeLock.request("screen");
      if (token !== runToken || el.phaseRun.hidden || isPaused) {
        sent.release().catch(() => {});
        return;
      }
      wakeLock = sent;
    } catch {
      wakeLock = null;
    }
  }

  async function releaseWakeLock() {
    const current = wakeLock;
    wakeLock = null;
    if (!current) return;
    try {
      await current.release();
    } catch {
      /* Unsupported or already released. */
    }
  }

  function draftPreReady() {
    return el.microTask.value.trim().length >= 3;
  }

  function setPreActionButtons(showBack, showStart, startLabel) {
    el.prepActions.hidden = !showBack && !showStart;
    el.btnPrepBack.hidden = !showBack;
    el.startPrepared.hidden = !showStart;
    el.startPrepared.disabled = false;
    if (startLabel) el.startPrepared.textContent = startLabel;
  }

  function updateDraftPreButtons() {
    applyStartRatingUi();
    el.startPrepared.disabled = currentPracticeId === "draft15" && !draftPreReady();
  }

  function setOverlayPhase(phase, moveFocus) {
    const config =
      phase === "run"
        ? { labelledby: "run-title", closeLabel: "Завершить практику досрочно", heading: el.runTitle }
        : phase === "complete"
          ? { labelledby: "complete-title", closeLabel: "Закрыть без сохранения", heading: el.completeTitle }
          : { labelledby: "pre-title", closeLabel: "Закрыть", heading: el.preTitle };

    el.phasePre.hidden = phase !== "pre";
    el.phaseRun.hidden = phase !== "run";
    el.phaseComplete.hidden = phase !== "complete";
    el.overlay.setAttribute("aria-labelledby", config.labelledby);
    el.overlayStopTop.setAttribute("aria-label", config.closeLabel);
    if (moveFocus !== false) focusSoon(config.heading);
  }

  function showDraftForm(moveFocus) {
    prepView = "draft-form";
    setPrepTimelineVisible(false, "draft15");
    el.draftTaskBlock.hidden = false;
    placeHowtoBeforeActions(false);
    el.practiceHowto.hidden = false;
    fillPracticeHowto("draft15", false);
    setPreSafety("draft15", false);
    setPreActionButtons(true, true, "Старт");
    updateDraftPreButtons();
    setOverlayPhase("pre", moveFocus);
  }

  function showRatingBefore(practiceId, moveFocus) {
    prepView = "rating";
    setPrepTimelineVisible(false, practiceId);
    el.draftTaskBlock.hidden = true;
    placeHowtoBeforeActions(false);
    el.practiceHowto.hidden = false;
    fillPracticeHowto(practiceId, false);
    setPreSafety(practiceId, true);
    setPreActionButtons(true, true, "Начать практику");
    applyStartRatingUi();
    setOverlayPhase("pre", moveFocus);
  }

  function showFirstRun(practiceId, moveFocus) {
    prepView = "first-run";
    setPrepTimelineVisible(false, practiceId);
    el.draftTaskBlock.hidden = true;
    placeHowtoBeforeActions(true);
    el.practiceHowto.hidden = false;
    fillPracticeHowto(practiceId, true);
    setPreSafety(practiceId, true);
    setPreActionButtons(true, true, "Начать практику");
    applyStartRatingUi();
    setOverlayPhase("pre", moveFocus);
  }

  function prepareOverlay(practiceId) {
    if (!PRACTICES[practiceId]) return false;
    hideToast();
    rememberDialogFocus();
    runToken += 1;
    currentPracticeId = practiceId;
    stressBefore = null;
    microTaskText = "";
    stressAfter = null;
    completedNaturally = false;
    sessionActualSec = 0;
    lastPhaseKey = "";
    midlineShown = false;
    isPaused = false;
    pausedAccum = 0;
    pauseStarted = 0;

    const p = PRACTICES[practiceId];
    el.preTitle.textContent = p.title;
    el.preSub.textContent = p.subtitle;
    el.microTask.value = "";
    el.durationBtns.forEach((b) => {
      const selected = Number(b.dataset.sec) === draftDurationSec;
      b.classList.toggle("selected", selected);
      b.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    setStressSelection(el.stressBeforeBtns, null);
    setStressSelection(el.stressAfterBtns, null);
    el.saveStatus.hidden = true;
    el.saveStatus.textContent = "";
    el.overlay.scrollTop = 0;
    el.overlay.hidden = false;
    setBackgroundInert(true);
    document.body.style.overflow = "hidden";
    setOverlayPhase("pre", false);
    return true;
  }

  function openDescription(practiceId) {
    if (!prepareOverlay(practiceId)) return;
    prepView = "describe";
    setPrepTimelineVisible(true, practiceId);
    el.draftTaskBlock.hidden = true;
    placeHowtoBeforeActions(false);
    el.practiceHowto.hidden = false;
    fillPracticeHowto(practiceId, false);
    setPreSafety(practiceId, true);
    setPreActionButtons(true, true, "Начать практику");
    applyStartRatingUi();
    setOverlayPhase("pre", true);
  }

  function openOverlay(practiceId) {
    if (!prepareOverlay(practiceId)) return;
    if (practiceId === "draft15") {
      showDraftForm(true);
      return;
    }
    if (!hasSeenHowto(practiceId)) {
      showFirstRun(practiceId, true);
      return;
    }
    if (getRatingMode() === "before_after") {
      showRatingBefore(practiceId, true);
      return;
    }
    startRun();
  }

  function hasUnsavedDraft() {
    if (!isOverlayOpen()) return false;
    if (!el.phaseComplete.hidden) return stressAfter !== null || el.sessionNote.value.trim().length > 0;
    if (!el.phasePre.hidden && currentPracticeId === "draft15") return el.microTask.value.trim().length > 0;
    return false;
  }

  function requestCloseOverlay(options) {
    const opts = options || {};
    if (!isOverlayOpen()) return true;
    if (opts.confirmDiscard !== false && hasUnsavedDraft()) {
      const accepted = window.confirm("Закрыть без сохранения? Введённые оценка, шаг или заметка будут потеряны.");
      if (!accepted) return false;
    }
    closeOverlayCleanup(opts);
    return true;
  }

  function closeOverlayCleanup(options) {
    const opts = options || {};
    runToken += 1;
    stopTick();
    clearCueTimers();
    pendingCues = [];
    releaseWakeLock();
    setBrownNoise(false);
    el.brownNoiseToggle.checked = false;
    el.overlay.hidden = true;
    currentPracticeId = null;
    prepView = "none";
    isPaused = false;
    if (opts.restoreFocus !== false) restoreDialogFocus(el.nowHeading);
    else {
      lastDialogFocus = null;
      setBackgroundInert(false);
      restoreBodyScroll();
    }
  }

  function formatTimer(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function elapsedSec() {
    if (!runStartTs) return 0;
    let elapsed = Date.now() - runStartTs - pausedAccum;
    if (isPaused && pauseStarted) elapsed -= Date.now() - pauseStarted;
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
      if (t >= draftDurationSec / 2 && !midlineShown) {
        midlineShown = true;
        el.draftMidline.hidden = false;
      }
      return;
    }

    for (let i = 0; i < practice.phases.length; i++) {
      const ph = practice.phases[i];
      if (t >= ph.start && t < ph.end) {
        const key = `${i}-${ph.text}`;
        if (key !== lastPhaseKey) {
          lastPhaseKey = key;
          el.practiceHint.textContent = ph.text;
          applyBreathAnim(ph.anim || "static");
        }
        return;
      }
    }
  }

  function stopTick() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function startRun() {
    if (!currentPracticeId || !PRACTICES[currentPracticeId]) return;
    initAudio();
    const p = PRACTICES[currentPracticeId];
    const isDraft = currentPracticeId === "draft15";
    microTaskText = isDraft ? el.microTask.value.trim() : "";

    runToken += 1;
    const token = runToken;
    el.runTitle.textContent = p.title;
    el.phaseRun.classList.toggle("is-draft", isDraft);
    el.phaseRun.classList.remove("is-paused");
    el.draftMidline.hidden = true;
    el.draftControls.hidden = !isDraft;
    el.overlayStopRun.hidden = isDraft;
    el.breathWrap.hidden = isDraft;
    el.breathCircle.hidden = isDraft;
    el.practiceHint.textContent = isDraft ? "Черновик без перфекционизма. Просто набросай в своём редакторе." : "";
    el.practiceHint.classList.toggle("hint-emphasis", currentPracticeId === "pause90");
    el.runStatus.textContent = "";

    runStartTs = Date.now();
    pausedAccum = 0;
    pauseStarted = 0;
    isPaused = false;
    sessionActualSec = 0;
    completedNaturally = false;
    lastPhaseKey = "";
    midlineShown = false;
    el.btnPause.textContent = "Пауза";
    el.btnPause.setAttribute("aria-pressed", "false");

    stopTick();
    clearCueTimers();
    pendingCues = buildSoundCues(currentPracticeId);
    unlockAudio();
    setOverlayPhase("run", true);
    scheduleCuesFromNow();
    requestWakeLock(token);
    tickTimer = setInterval(tick, 100);
    tick();
  }

  function tick() {
    const p = PRACTICES[currentPracticeId];
    if (!p || isPaused || el.phaseRun.hidden) return;

    const t = elapsedSec();
    const duration = practiceDurationSec();
    const remaining = duration - t;

    if (remaining <= 0) {
      el.timerDisplay.textContent = "0:00";
      completedNaturally = true;
      showComplete(true);
      return;
    }

    handlePhaseEvents(p, t);
    el.timerDisplay.textContent = formatTimer(Math.ceil(remaining));
  }

  function showComplete(naturally) {
    if (!currentPracticeId || !el.phaseComplete.hidden) return;
    completedNaturally = Boolean(naturally);
    const planned = practiceDurationSec();
    sessionActualSec = completedNaturally
      ? planned
      : Math.min(planned, Math.max(0, Math.floor(elapsedSec())));

    runToken += 1;
    stopTick();
    if (completedNaturally) {
      pendingCues.forEach((cue) => {
        if (!cue._fired && cue.kind === "final") fireCue(cue);
      });
    }
    clearCueTimers();
    pendingCues = [];
    releaseWakeLock();
    setBrownNoise(false);
    el.brownNoiseToggle.checked = false;

    const isDraft = currentPracticeId === "draft15";
    if (isDraft) {
      el.completeTitle.textContent = completedNaturally
        ? "Время вышло. Оставь черновик в своём редакторе."
        : "Остановлено раньше конца. Черновик остаётся в редакторе.";
    } else {
      el.completeTitle.textContent = completedNaturally ? "Готово. Как сейчас?" : "Остановлено досрочно. Как сейчас?";
    }
    el.completeMeta.textContent = completedNaturally
      ? `Практика завершена полностью · ${formatTimer(planned)}.`
      : `Пройдено ${formatTimer(sessionActualSec)} из ${formatTimer(planned)} · будет сохранена как остановленная досрочно.`;

    setStressSelection(el.stressAfterBtns, null);
    el.sessionNote.value = "";
    stressAfter = null;
    el.saveStatus.hidden = true;
    el.saveStatus.textContent = "";
    applyCompleteRatingUi();
    el.btnSaveSession.disabled = false;
    el.completeHowtoBody.hidden = true;
    el.completeHowtoBody.innerHTML = "";
    el.btnHowtoComplete.setAttribute("aria-expanded", "false");
    setOverlayPhase("complete", true);
  }

  function beginFromPrepared() {
    if (!currentPracticeId) return;
    if (currentPracticeId === "draft15" && !draftPreReady()) return;

    if (prepView === "describe") {
      if (currentPracticeId === "draft15") {
        showDraftForm(false);
        el.microTask.focus();
      } else if (getRatingMode() === "before_after") {
        showRatingBefore(currentPracticeId, true);
      } else {
        beginPreparedRun();
      }
      return;
    }
    beginPreparedRun();
  }

  function beginPreparedRun() {
    unlockAudio();
    if (getRatingMode() !== "before_after") stressBefore = null;
    if (currentPracticeId) markHowtoSeen(currentPracticeId);
    startRun();
  }

  function stopPracticeEarly() {
    if (!isOverlayOpen()) return;
    if (!el.phaseRun.hidden) {
      showComplete(false);
      return;
    }
    requestCloseOverlay();
  }

  function togglePause() {
    if (currentPracticeId !== "draft15" || el.phaseRun.hidden) return;
    if (isPaused) {
      pausedAccum += Date.now() - pauseStarted;
      pauseStarted = 0;
      isPaused = false;
      el.btnPause.textContent = "Пауза";
      el.btnPause.setAttribute("aria-pressed", "false");
      el.phaseRun.classList.remove("is-paused");
      el.runStatus.textContent = "Таймер продолжен";
      stopTick();
      runToken += 1;
      scheduleCuesFromNow();
      requestWakeLock(runToken);
      tickTimer = setInterval(tick, 100);
      tick();
    } else {
      isPaused = true;
      pauseStarted = Date.now();
      el.btnPause.textContent = "Продолжить";
      el.btnPause.setAttribute("aria-pressed", "true");
      el.phaseRun.classList.add("is-paused");
      el.runStatus.textContent = "Пауза";
      runToken += 1;
      stopTick();
      clearCueTimers();
      releaseWakeLock();
    }
  }

  function saveSession() {
    if (!currentPracticeId || el.phaseComplete.hidden) return;
    const planned = practiceDurationSec();
    const session = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      ts: Date.now(),
      practice: currentPracticeId,
      stressBefore: getRatingMode() === "before_after" ? stressBefore : null,
      stressAfter: getRatingMode() === "none" ? null : stressAfter,
      note: el.sessionNote.value.trim(),
      microTask: currentPracticeId === "draft15" ? microTaskText : "",
      durationSec: planned,
      plannedDurationSec: planned,
      actualDurationSec: sessionActualSec,
      completed: completedNaturally,
      status: completedNaturally ? "completed" : "stopped"
    };
    const sessions = getSessions();
    sessions.push(session);
    if (!saveSessions(sessions)) {
      el.saveStatus.textContent =
        "Не удалось сохранить запись: хранилище браузера недоступно или переполнено. Заметка остаётся в поле — скопируй её или разреши хранение данных сайта.";
      el.saveStatus.hidden = false;
      return;
    }

    const message = completedNaturally
      ? "Сохранено в «Динамике»"
      : `Частичная практика (${formatTimer(sessionActualSec)}) сохранена в «Динамике»`;
    closeOverlayCleanup({ restoreFocus: false, confirmDiscard: false });
    showMainViews("now");
    el.nowHeading.focus({ preventScroll: true });
    showToast(message);
  }

  function deleteSession(sessionId) {
    const sessions = getSessions();
    const next = sessions.filter((s) => s.id !== sessionId);
    if (next.length === sessions.length) return;
    if (!saveSessions(next)) {
      el.dynamicsStatus.textContent = "Не удалось удалить запись: хранилище браузера недоступно.";
      return;
    }
    renderDynamics();
    el.dynamicsStatus.textContent = "Запись удалена";
    const nextButton = el.sessionList.querySelector(".session-delete");
    if (nextButton) nextButton.focus({ preventScroll: true });
    else document.getElementById("dynamics-heading").focus({ preventScroll: true });
  }

  function exportSessions() {
    try {
      const payload = {
        app: "SomaReset",
        version: APP_VERSION,
        exportedAt: new Date().toISOString(),
        sessions: getSessions()
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const day = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `somareset-export-${day}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      el.dataStatus.textContent = "Экспорт подготовлен.";
    } catch {
      el.dataStatus.textContent = "Не удалось подготовить экспорт в этом браузере.";
    }
  }

  function clearSessions() {
    if (!getSessions().length) {
      el.dataStatus.textContent = "История уже пуста.";
      return;
    }
    const accepted = window.confirm("Удалить все сохранённые практики и заметки в этом браузере? Это действие нельзя отменить.");
    if (!accepted) return;
    if (!storageRemove(STORAGE_KEY)) {
      el.dataStatus.textContent = "Не удалось очистить хранилище браузера.";
      return;
    }
    renderDynamics();
    el.dataStatus.textContent = "История и заметки удалены. Настройки режима сохранены.";
  }

  function switchAboutTab(tabId, focusTab) {
    if (!el.aboutPanels[tabId]) return;
    let activeButton = null;
    el.aboutTabs.forEach((btn) => {
      const active = btn.dataset.aboutTab === tabId;
      btn.classList.toggle("modal-tab-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.tabIndex = active ? 0 : -1;
      if (active) activeButton = btn;
    });
    Object.keys(el.aboutPanels).forEach((key) => {
      const panel = el.aboutPanels[key];
      const active = key === tabId;
      panel.classList.toggle("about-panel-active", active);
      panel.hidden = !active;
    });
    document.getElementById("about-modal-body").scrollTop = 0;
    if (focusTab && activeButton) activeButton.focus();
  }

  function openAboutModal() {
    if (isOverlayOpen()) return;
    if (isAboutOpen()) {
      closeAboutModal();
      return;
    }
    hideToast();
    rememberDialogFocus();
    switchAboutTab("method", false);
    el.modalAbout.hidden = false;
    setBackgroundInert(true);
    document.body.style.overflow = "hidden";
    focusSoon(el.aboutHeading);
  }

  function closeAboutModal(options) {
    const opts = options || {};
    if (!isAboutOpen()) return;
    el.modalAbout.hidden = true;
    if (opts.restoreFocus !== false) restoreDialogFocus(el.btnAbout);
    else {
      lastDialogFocus = null;
      setBackgroundInert(false);
      restoreBodyScroll();
    }
  }

  function syncRatingModeInputs() {
    const mode = getRatingMode();
    document.querySelectorAll('input[name="rating-mode"]').forEach((input) => {
      input.checked = input.value === mode;
    });
  }

  function getFocusable(container) {
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((node) => {
      if (node.closest("[hidden]") || node.disabled) return false;
      const style = window.getComputedStyle(node);
      return style.display !== "none" && style.visibility !== "hidden" && node.getClientRects().length > 0;
    });
  }

  function activeDialog() {
    if (isAboutOpen()) return el.modalAbout;
    if (isOverlayOpen()) return el.overlay;
    return null;
  }

  function handleDialogKeys(event) {
    const dialog = activeDialog();
    if (!dialog) return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (dialog === el.modalAbout) closeAboutModal();
      else stopPracticeEarly();
      return;
    }

    if (event.key !== "Tab") return;
    const items = getFocusable(dialog);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const current = document.activeElement;
    const index = items.indexOf(current);
    if (index === -1) {
      event.preventDefault();
      (event.shiftKey ? items[items.length - 1] : items[0]).focus();
    } else if (event.shiftKey && index === 0) {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (!event.shiftKey && index === items.length - 1) {
      event.preventDefault();
      items[0].focus();
    }
  }

  function isObsoleteSomaResetCache(name) {
    if (name === CURRENT_CACHE_NAME) return false;
    return LEGACY_CACHE_NAMES.indexOf(name) !== -1 || name.indexOf("somareset-v") === 0;
  }

  async function checkForUpdates() {
    if (navigator.onLine === false) {
      el.updateStatus.textContent = "Нет подключения к сети. Кэш и текущая версия не изменены.";
      return;
    }
    el.btnCheckUpdate.disabled = true;
    el.updateStatus.textContent = "Проверка обновлений…";
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const abortTimer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      // registration.update() alone can resolve without throwing while offline.
      // Probe the network past the precache first, so an offline attempt never
      // deletes old caches or reloads under a false success message.
      const probe = await fetch(`./index.html?update-check=${Date.now()}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller ? controller.signal : undefined
      });
      if (!probe.ok) throw new Error(`HTTP ${probe.status}`);

      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter(isObsoleteSomaResetCache).map((key) => caches.delete(key)));
      }
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && reg.update) await reg.update();
      }
      el.updateStatus.textContent = "Проверка завершена. Перезагрузка…";
      setTimeout(() => window.location.reload(), 300);
    } catch {
      el.btnCheckUpdate.disabled = false;
      el.updateStatus.textContent = "Не удалось проверить обновления. Проверь подключение и попробуй ещё раз.";
    } finally {
      if (abortTimer) clearTimeout(abortTimer);
    }
  }

  document.querySelectorAll(".card-main").forEach((btn) => {
    btn.addEventListener("click", () => {
      unlockAudio();
      openOverlay(btn.dataset.practice);
    });
  });

  document.querySelectorAll(".card-desc-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      unlockAudio();
      openDescription(btn.dataset.practice);
    });
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.btnEmptyStart.addEventListener("click", () => {
    showMainViews("now");
    const first = document.querySelector(".card-main");
    if (first) first.focus();
  });

  el.btnPrepBack.addEventListener("click", () => requestCloseOverlay());
  el.startPrepared.addEventListener("click", beginFromPrepared);
  el.microTask.addEventListener("input", updateDraftPreButtons);
  el.microTask.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !el.startPrepared.disabled) {
      event.preventDefault();
      beginFromPrepared();
    }
  });

  el.durationBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = Number(btn.dataset.sec);
      if (!DRAFT_ALLOWED.includes(next)) return;
      draftDurationSec = next;
      storageSet(DRAFT_DURATION_KEY, String(next));
      el.durationBtns.forEach((b) => {
        const selected = b === btn;
        b.classList.toggle("selected", selected);
        b.setAttribute("aria-pressed", selected ? "true" : "false");
      });
    });
  });

  el.stressBeforeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      stressBefore = normalizeStress(Number(btn.dataset.stress));
      setStressSelection(el.stressBeforeBtns, stressBefore);
    });
  });

  el.stressAfterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      stressAfter = normalizeStress(Number(btn.dataset.stress));
      setStressSelection(el.stressAfterBtns, stressAfter);
    });
  });

  el.btnSaveSession.addEventListener("click", saveSession);
  el.sessionNote.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveSession();
    }
  });

  el.btnHowtoComplete.addEventListener("click", () => {
    if (!currentPracticeId) return;
    const willOpen = el.completeHowtoBody.hidden;
    if (willOpen) renderHowtoInto(el.completeHowtoBody, currentPracticeId);
    el.completeHowtoBody.hidden = !willOpen;
    el.btnHowtoComplete.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });

  [el.overlayStopRun, el.btnStopEarly].forEach((btn) => {
    btn.addEventListener("click", () => showComplete(false));
  });
  el.overlayStopTop.addEventListener("click", stopPracticeEarly);
  el.btnPause.addEventListener("click", togglePause);
  el.brownNoiseToggle.addEventListener("change", () => {
    initAudio();
    setBrownNoise(el.brownNoiseToggle.checked);
  });

  el.sessionList.addEventListener("click", (event) => {
    const btn = event.target.closest(".session-delete");
    if (btn) deleteSession(btn.dataset.sessionId);
  });

  el.btnExportData.addEventListener("click", exportSessions);
  el.btnClearData.addEventListener("click", clearSessions);
  el.btnCheckUpdate.addEventListener("click", checkForUpdates);
  el.btnAbout.addEventListener("click", openAboutModal);
  el.modalClose.addEventListener("click", () => closeAboutModal());
  el.modalBackdrop.addEventListener("click", () => closeAboutModal());

  document.querySelectorAll('input[name="rating-mode"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) setRatingMode(input.value);
    });
  });

  el.aboutTabs.forEach((btn, index) => {
    btn.addEventListener("click", () => switchAboutTab(btn.dataset.aboutTab, false));
    btn.addEventListener("keydown", (event) => {
      let nextIndex = null;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % el.aboutTabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index - 1 + el.aboutTabs.length) % el.aboutTabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = el.aboutTabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      switchAboutTab(el.aboutTabs[nextIndex].dataset.aboutTab, true);
    });
  });

  document.addEventListener("keydown", handleDialogKeys);
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !isOverlayOpen() || el.phaseRun.hidden) return;
    await ensureAudioRunning();
    if (!isPaused) {
      requestWakeLock(runToken);
      scheduleCuesFromNow();
      tick();
    }
  });

  if (el.appVersion) el.appVersion.textContent = `v${APP_VERSION}-mvp`;
  updateDatetime();
  setInterval(updateDatetime, 30000);
  const savedDur = Number(storageGet(DRAFT_DURATION_KEY));
  if (DRAFT_ALLOWED.includes(savedDur)) draftDurationSec = savedDur;
  renderDynamics();
  showMainViews("now");
  syncRatingModeInputs();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
