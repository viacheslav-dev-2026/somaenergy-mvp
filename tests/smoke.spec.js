const fs = require("node:fs/promises");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;

const EXPECTED_VERSION = process.env.EXPECTED_APP_VERSION || "2.7.3";
const CACHE_NAME = `somareset-v${EXPECTED_VERSION}`;
const FIXED_NOW = new Date("2026-12-09T12:00:00+03:00");

function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function seedStorage(page, entries) {
  const data = await entries;
  await page.addInitScript((seed) => {
    try {
      if (!location.protocol.startsWith("http")) return;
      Object.entries(seed).forEach(([key, value]) => {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      });
    } catch {
      // Ignore non-origin frames such as about:blank.
    }
  }, data);
}

function seenReset(entries = {}) {
  return { somareset_seen_reset30: "true", ...entries };
}

async function installAudioProbe(page, { deterministicNoise = false } = {}) {
  await page.addInitScript(({ deterministic }) => {
    window.__tones = [];
    window.__vibrations = [];
    window.__brownBuffers = [];

    if (deterministic) {
      let state = 0x5eed273;
      Math.random = () => {
        state |= 0;
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    if (window.OscillatorNode) {
      const originalStart = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.__tones.push({ freq: Math.round(this.frequency.value * 100) / 100, at: Date.now() });
        return originalStart.apply(this, args);
      };
    }

    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value(pattern) {
        window.__vibrations.push({ pattern, at: Date.now() });
        return true;
      }
    });

    if (window.AudioContext) {
      const originalCreateBuffer = AudioContext.prototype.createBuffer;
      AudioContext.prototype.createBuffer = function (channels, length, sampleRate) {
        const buffer = originalCreateBuffer.call(this, channels, length, sampleRate);
        if (length >= sampleRate * 2) window.__brownBuffers.push(buffer);
        return buffer;
      };
    }
  }, { deterministic: deterministicNoise });
}

async function openWithPausedClock(page, url = "./") {
  await page.clock.install({ time: new Date(FIXED_NOW.getTime() - 1000) });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.clock.pauseAt(FIXED_NOW);
}

async function readStoredSessions(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("soma_sessions") || "[]"));
}

function appOriginCheck(baseURL) {
  return new URL(baseURL).origin;
}

function toneCounts(tones) {
  return tones.reduce((acc, item) => {
    acc[item.freq] = (acc[item.freq] || 0) + 1;
    return acc;
  }, {});
}

async function expectNoAxeViolations(page, label) {
  const result = await new AxeBuilder({ page }).analyze();
  const summary = result.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target)
  }));
  expect(summary, `${label}: axe-core должен пройти без нарушений`).toEqual([]);
}

test("home: версия/кэш синхронны, семантические карточки, нет внешних запросов и ошибок", async ({
  page,
  baseURL
}) => {
  const errors = watchErrors(page);
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));

  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page.locator("#app-version")).toHaveText(`v${EXPECTED_VERSION}-mvp`);
  await expect(page.locator("h1#now-heading")).toHaveText("Что сейчас мешает?");
  await expect(page.locator("#datetime")).not.toHaveAttribute("aria-live", /.*/);
  await expect(page.locator('.nav-item[data-tab="now"]')).toHaveAttribute("aria-current", "page");

  await expect(page.locator('.card[role="button"]')).toHaveCount(0);
  await expect(page.locator(".card-main")).toHaveCount(3);
  for (const link of await page.locator(".card-desc-link").all()) {
    const box = await link.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(24);
  }

  const sources = await page.evaluate(async () => {
    const [appJs, swJs, manifest] = await Promise.all([
      fetch("./app.js", { cache: "no-store" }).then((r) => r.text()),
      fetch("./sw.js", { cache: "no-store" }).then((r) => r.text()),
      fetch("./manifest.json", { cache: "no-store" }).then((r) => r.json())
    ]);
    const registration = await navigator.serviceWorker.ready;
    return { appJs, swJs, manifest, scope: registration.scope, caches: await caches.keys() };
  });

  if (!process.env.BASE_URL) {
    expect(new URL(sources.scope).pathname).toBe("/somaenergy-mvp/");
    const outsideSubpath = requests.filter((url) => {
      if (url.startsWith("data:") || url.startsWith("blob:")) return false;
      const parsed = new URL(url);
      return parsed.origin === appOriginCheck(baseURL) && !parsed.pathname.startsWith("/somaenergy-mvp/");
    });
    expect(outsideSubpath).toEqual([]);
  }

  expect(sources.appJs).toContain(`const APP_VERSION = "${EXPECTED_VERSION}"`);
  expect(sources.swJs).toContain(`const CACHE_NAME = "${CACHE_NAME}"`);
  expect(sources.caches).toContain(CACHE_NAME);
  // Совпадает с прежним неявным id (из start_url "./index.html"): обновление не создаёт второй PWA.
  expect(sources.manifest.id).toBe("./index.html");
  expect(sources.manifest.start_url).toBe("./index.html");
  expect(sources.manifest.scope).toBe("./");
  expect(sources.manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);

  const appOrigin = appOriginCheck(baseURL);
  const external = requests.filter((url) => {
    if (url.startsWith("data:") || url.startsWith("blob:")) return false;
    return new URL(url).origin !== appOrigin;
  });
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test("responsive: нет горизонтального overflow на 320–1440px, в landscape доступен Стоп", async ({
  page
}) => {
  await seedStorage(page, seenReset());
  await page.goto("./");

  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [768, 1024],
    [1440, 900]
  ]) {
    await page.setViewportSize({ width, height });
    const sizes = await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth
    }));
    expect(sizes.document, `document при ${width}x${height}`).toBeLessThanOrEqual(width);
    expect(sizes.body, `body при ${width}x${height}`).toBeLessThanOrEqual(width);

    if (width <= 390) {
      const footerClear = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const footer = document.querySelector(".main-footer").getBoundingClientRect();
        const nav = document.querySelector(".bottom-nav").getBoundingClientRect();
        return footer.bottom <= nav.top + 1;
      });
      expect(footerClear, `футер должен полностью подниматься над нижней навигацией при ${width}x${height}`).toBe(true);
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  }

  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('.card-main[data-practice="reset30"]').click();
  await expect(page.locator("#phase-run")).toBeVisible();
  const stopBox = await page.locator("#overlay-stop-run").boundingBox();
  expect(stopBox.y + stopBox.height).toBeLessThanOrEqual(390);
  expect(stopBox.height).toBeGreaterThanOrEqual(44);
});

test("первый запуск показывает краткую инструкцию и безопасность, повторный — старт в один клик", async ({
  page
}) => {
  const startCard = page.locator('.card-main[data-practice="reset30"]');
  await page.goto("./");
  await startCard.click();

  await expect(page.locator("#phase-pre")).toBeVisible();
  await expect(page.locator("#practice-howto")).toHaveJSProperty("open", true);
  await expect(page.locator("#pre-safety")).toContainText("головокружении");
  expect(await page.evaluate(() => Boolean(document.activeElement.closest("#overlay")))).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("somareset_seen_reset30"))).toBeNull();

  await page.locator("#start-without-rating").click();
  await expect(page.locator("#phase-run")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("somareset_seen_reset30"))).toBe("true");

  await page.locator("#overlay-stop-run").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay")).toBeHidden();
  await expect(startCard).toBeFocused();

  await startCard.click();
  await expect(page.locator("#phase-run")).toBeVisible();
  await expect(page.locator("#phase-pre")).toBeHidden();
});

test("описание: CTA доступен без длинной прокрутки и не пропускает оценку «до»", async ({ page }) => {
  await seedStorage(page, seenReset({ somareset_rating_mode: "before_after" }));
  await page.goto("./");
  const description = page.locator('.card-desc-link[data-practice="reset30"]');
  await description.focus();
  await description.click();

  const start = page.locator("#start-without-rating");
  await expect(start).toBeVisible();
  const box = await start.boundingBox();
  const viewportHeight = page.viewportSize().height;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewportHeight);
  await expect(page.locator("#stress-before-row")).toBeHidden();

  await start.click();
  await expect(page.locator("#phase-pre")).toBeVisible();
  await expect(page.locator("#stress-before-row")).toBeVisible();
  const before4 = page.locator('#stress-before-row [data-stress="4"]');
  await before4.click();
  await expect(before4).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#phase-pre")).toBeVisible();

  await start.click();
  await expect(page.locator("#phase-run")).toBeVisible();
});

test("«До и после»: полный цикл сохраняет пару 4 → 2 и показывает снижение напряжения", async ({
  page
}) => {
  const errors = watchErrors(page);
  await installAudioProbe(page);
  await seedStorage(page, seenReset());
  await openWithPausedClock(page);

  await page.locator('.nav-item[data-tab="settings"]').click();
  await page.locator('input[name="rating-mode"][value="before_after"]').check();
  await page.locator('.nav-item[data-tab="now"]').click();
  await page.locator('.card-main[data-practice="reset30"]').click();

  await expect(page.locator("#stress-before-row")).toBeVisible();
  await page.locator('#stress-before-row [data-stress="4"]').click();
  await page.locator("#start-without-rating").click();
  await expect(page.locator("#phase-run")).toBeVisible();
  await page.clock.runFor(30050);

  await expect(page.locator("#phase-complete")).toBeVisible();
  await expect(page.locator("#complete-title")).toHaveText("Готово. Как сейчас?");
  await expect(page.locator("#timer-display")).toHaveText("0:00");
  const after2 = page.locator('#stress-after-row [data-stress="2"]');
  await after2.click();
  await expect(after2).toHaveAttribute("aria-pressed", "true");
  await page.locator("#session-note").fill("плечи отпустило");
  await page.locator("#btn-save-session").click();

  await expect(page.locator("#overlay")).toBeHidden();
  await expect(page.locator("#toast")).toContainText("Сохранено в «Динамике»");
  await expect(page.locator("#now-heading")).toBeFocused();

  const sessions = await readStoredSessions(page);
  expect(sessions).toHaveLength(1);
  expect(sessions[0]).toMatchObject({
    practice: "reset30",
    stressBefore: 4,
    stressAfter: 2,
    note: "плечи отпустило",
    plannedDurationSec: 30,
    actualDurationSec: 30,
    completed: true,
    status: "completed"
  });

  await page.locator('.nav-item[data-tab="dynamics"]').click();
  await expect(page.locator("#summary-week")).toHaveText("На этой неделе завершено: 1 практика");
  await expect(page.locator("#summary-stopped")).toBeHidden();
  await expect(page.locator("#summary-avg")).toContainText("−2,0 балла · стало легче");
  await expect(page.locator(".session-text").first()).toContainText("9 дек");
  await expect(page.locator(".session-text").first()).toContainText("4 → 2");
  await expect(page.locator(".session-text").first()).toContainText("«плечи отпустило»");

  const counts = toneCounts(await page.evaluate(() => window.__tones));
  expect(counts[440]).toBe(1);
  expect(counts[587.33]).toBe(1);
  expect(errors).toEqual([]);
});

test("режимы «Только после» и «Без оценки» позволяют сохранить без шкалы", async ({ page }) => {
  await seedStorage(page, seenReset());
  await openWithPausedClock(page);

  await page.locator('.card-main[data-practice="reset30"]').click();
  await expect(page.locator("#phase-run")).toBeVisible();
  await page.clock.runFor(1200);
  await page.locator("#overlay-stop-run").click();
  await expect(page.locator("#stress-after-row")).toBeVisible();
  await page.locator("#btn-save-session").click();

  await page.locator('.nav-item[data-tab="settings"]').click();
  await page.locator('input[name="rating-mode"][value="none"]').check();
  await page.locator('.nav-item[data-tab="now"]').click();
  await page.locator('.card-main[data-practice="reset30"]').click();
  await page.locator("#overlay-stop-run").click();
  await expect(page.locator("#stress-after-row")).toBeHidden();
  await expect(page.locator("#stress-after-anchors")).toBeHidden();
  await page.locator("#btn-save-session").click();

  const sessions = await readStoredSessions(page);
  expect(sessions).toHaveLength(2);
  expect(sessions.every((s) => s.stressBefore === null && s.stressAfter === null)).toBe(true);
  expect(sessions[0].actualDurationSec).toBe(1);
});

test("досрочный Стоп сохраняет фактическое время, не считается завершением и не играет финал", async ({
  page
}) => {
  await installAudioProbe(page);
  await seedStorage(page, seenReset());
  await openWithPausedClock(page);

  await page.locator('.card-main[data-practice="reset30"]').click();
  await page.clock.runFor(1250);
  await page.locator("#overlay-stop-run").click();
  await expect(page.locator("#complete-meta")).toContainText("0:01 из 0:30");
  await page.locator("#btn-save-session").click();
  await page.clock.runFor(31000);

  const sessions = await readStoredSessions(page);
  expect(sessions[0]).toMatchObject({
    plannedDurationSec: 30,
    actualDurationSec: 1,
    completed: false,
    status: "stopped"
  });
  const counts = toneCounts(await page.evaluate(() => window.__tones));
  expect(counts[440] || 0).toBe(0);
  expect(counts[587.33] || 0).toBe(0);

  await page.locator('.nav-item[data-tab="dynamics"]').click();
  await expect(page.locator("#summary-week")).toHaveText("На этой неделе завершено: 0 практик");
  await expect(page.locator("#summary-stopped")).toHaveText("Досрочно остановлено: 1 практика");
  await expect(page.locator(".session-text")).toContainText("стоп на 0:01 из 0:30");
});

test("reset30: звуковые сигналы покрывают 4/14/20 сек без вибрации, финал — на 30 сек", async ({
  page
}) => {
  await installAudioProbe(page);
  await seedStorage(page, seenReset());
  await openWithPausedClock(page);

  const startedAt = await page.evaluate(() => Date.now());
  await page.locator('.card-main[data-practice="reset30"]').click();
  const getTones = () => page.evaluate(() => window.__tones);

  await page.clock.runFor(150);
  expect(toneCounts(await getTones())[528]).toBe(1);

  await page.clock.runFor(3900); // 4.05s
  expect(toneCounts(await getTones())[660]).toBe(1);

  await page.clock.runFor(2000); // 6.05s
  expect(toneCounts(await getTones())[264]).toBe(1);

  await page.clock.runFor(8000); // 14.05s
  expect(toneCounts(await getTones())[330]).toBe(1);
  expect(await page.evaluate(() => window.__vibrations.some((v) => v.pattern === 120))).toBe(true);

  await page.clock.runFor(6000); // 20.05s
  let counts = toneCounts(await getTones());
  expect(counts[528]).toBe(2);
  expect(counts[660]).toBe(2);

  await page.clock.runFor(2000); // 22.05s
  expect(toneCounts(await getTones())[264]).toBe(2);

  await page.clock.runFor(7000); // 29.05s: финал ещё не должен звучать
  counts = toneCounts(await getTones());
  expect(counts[440] || 0).toBe(0);
  expect(counts[587.33] || 0).toBe(0);
  await expect(page.locator("#phase-run")).toBeVisible();

  await page.clock.runFor(1100); // 30.15s
  await expect(page.locator("#phase-complete")).toBeVisible();
  const tones = await getTones();
  counts = toneCounts(tones);
  expect(counts[440]).toBe(1);
  expect(counts[587.33]).toBe(1);
  const firstFinal = tones.find((tone) => tone.freq === 440);
  expect(firstFinal.at - startedAt).toBeGreaterThanOrEqual(29950);
  expect(
    await page.evaluate(
      () => window.__vibrations.filter((v) => Array.isArray(v.pattern) && v.pattern.join() === "100,60,100").length
    )
  ).toBe(1);
});

test("reset30 на реальных часах (~4.5 с): стартовый тон, фаза и сигнал довдоха", async ({ page }) => {
  const errors = watchErrors(page);
  await installAudioProbe(page);
  await seedStorage(page, seenReset());
  await page.goto("./");

  await page.locator('.card-main[data-practice="reset30"]').click();
  await expect(page.locator("#phase-run")).toBeVisible();
  await page.waitForFunction(
    () => window.__tones.some((tone) => tone.freq === 528),
    null,
    { timeout: 2000 }
  );
  await page.waitForFunction(
    () => window.__tones.some((tone) => tone.freq === 660),
    null,
    { timeout: 6500 }
  );
  await expect(page.locator("#practice-hint")).toContainText("довдох");
  await expect(page.locator("#timer-display")).toHaveText(/^0:2[56]$/);
  await page.locator("#overlay-stop-run").click();
  await expect(page.locator("#complete-title")).toContainText("досрочно");
  expect(errors).toEqual([]);
});

test("pause90: старт, колокольчик на 45-й секунде и полное завершение за 90 секунд", async ({
  page
}) => {
  await installAudioProbe(page);
  await seedStorage(page, { somareset_seen_pause90: "true" });
  await openWithPausedClock(page);

  await page.locator('.card-main[data-practice="pause90"]').click();
  await expect(page.locator("#phase-run")).toBeVisible();
  await page.clock.runFor(150);
  expect(toneCounts(await page.evaluate(() => window.__tones))[440]).toBe(1);

  await page.clock.runFor(45050);
  const mid = toneCounts(await page.evaluate(() => window.__tones));
  expect(mid[659.25]).toBe(1);
  expect(mid[1318.5]).toBe(1);
  expect(mid[1977.75]).toBe(1);
  expect(mid[587.33] || 0).toBe(0);
  await expect(page.locator("#phase-run")).toBeVisible();
  await expect(page.locator("#practice-hint")).toContainText("челюсть");

  await page.clock.runFor(45100);
  await expect(page.locator("#phase-complete")).toBeVisible();
  await page.locator("#btn-save-session").click();
  const saved = (await readStoredSessions(page))[0];
  expect(saved).toMatchObject({
    practice: "pause90",
    plannedDurationSec: 90,
    actualDurationSec: 90,
    completed: true,
    status: "completed"
  });
  const finalCounts = toneCounts(await page.evaluate(() => window.__tones));
  expect(finalCounts[440]).toBe(2); // старт + первая нота финала
  expect(finalCounts[587.33]).toBe(1);
});

test("дыхательный круг использует фазовую 4s-анимацию transform и отключается при reduced motion", async ({
  page
}) => {
  await seedStorage(page, seenReset());
  await page.goto("./");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator('.card-main[data-practice="reset30"]').click();

  const circle = page.locator("#breath-circle");
  const initial = await circle.evaluate((node) => {
    const cs = getComputedStyle(node);
    return {
      width: node.getBoundingClientRect().width,
      name: cs.animationName,
      duration: cs.animationDuration,
      iterations: cs.animationIterationCount
    };
  });
  expect(initial.name).toBe("breath-expand");
  expect(initial.duration).toBe("4s");
  expect(initial.iterations).toBe("1");
  await page.waitForTimeout(550);
  const laterWidth = await circle.evaluate((node) => node.getBoundingClientRect().width);
  expect(laterWidth).toBeGreaterThan(initial.width + 2);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.locator('.card-main[data-practice="reset30"]').click();
  const reduced = await circle.evaluate((node) => ({
    matches: matchMedia("(prefers-reduced-motion: reduce)").matches,
    name: getComputedStyle(node).animationName,
    running: node.getAnimations().filter((animation) => animation.playState === "running").length
  }));
  expect(reduced).toEqual({ matches: true, name: "none", running: 0 });
});

test("draft15: подсказка валидации, один Стоп, пауза и бесшовный буфер Brown Noise", async ({
  page
}) => {
  await installAudioProbe(page, { deterministicNoise: true });
  await openWithPausedClock(page);
  await page.locator('.card-main[data-practice="draft15"]').click();

  const start = page.locator("#start-without-rating");
  await page.locator("#micro-task").fill("аб");
  await expect(start).toBeDisabled();
  await expect(page.locator("#micro-task-hint")).toContainText("3 символа");
  await page.locator("#micro-task").fill("3 тезиса");
  await expect(start).toBeEnabled();
  await start.click();

  await expect(page.locator("#overlay-stop-run")).toBeHidden();
  await expect(page.locator("#breath-wrap")).toBeHidden();
  expect(await page.locator("#breath-wrap").evaluate((node) => node.getBoundingClientRect().height)).toBe(0);
  await expect(page.locator('#phase-run button:visible:text-is("Стоп")')).toHaveCount(1);
  await expect(page.locator("#btn-stop-early")).toBeVisible();

  await page.locator("#brown-noise-toggle").check();
  await page.waitForFunction(() => window.__brownBuffers.length === 1);
  const seam = await page.evaluate(() => {
    const buffer = window.__brownBuffers[0];
    const data = buffer.getChannelData(0);
    const diffs = new Float32Array(data.length - 1);
    for (let i = 1; i < data.length; i++) diffs[i - 1] = Math.abs(data[i] - data[i - 1]);
    diffs.sort();
    return {
      duration: buffer.duration,
      jump: Math.abs(data[0] - data[data.length - 1]),
      p99: diffs[Math.floor(diffs.length * 0.99)]
    };
  });
  expect(seam.duration).toBeGreaterThanOrEqual(8);
  expect(seam.jump).toBeLessThanOrEqual(seam.p99 * 2.5);
  await page.locator("#brown-noise-toggle").uncheck();

  await page.clock.runFor(1500);
  await expect(page.locator("#timer-display")).toHaveText("4:59");
  await page.locator("#btn-pause").click();
  await expect(page.locator("#btn-pause")).toHaveAttribute("aria-pressed", "true");
  await page.clock.runFor(5000);
  await expect(page.locator("#timer-display")).toHaveText("4:59");
  await page.locator("#btn-pause").click();
  await page.clock.runFor(1600);
  await expect(page.locator("#timer-display")).toHaveText("4:57");

  await page.locator("#btn-stop-early").click();
  await expect(page.locator("#complete-title")).toContainText("редакторе");
  await page.locator("#btn-save-session").click();
  const saved = (await readStoredSessions(page))[0];
  expect(saved).toMatchObject({
    practice: "draft15",
    microTask: "3 тезиса",
    plannedDurationSec: 300,
    completed: false,
    status: "stopped"
  });
  expect(saved.actualDurationSec).toBeGreaterThanOrEqual(3);
  expect(saved.actualDurationSec).toBeLessThanOrEqual(5);
});

test("draft15: напоминание на середине и полное завершение 5 минут", async ({ page }) => {
  await installAudioProbe(page);
  await openWithPausedClock(page);
  await page.locator('.card-main[data-practice="draft15"]').click();
  await page.locator("#micro-task").fill("план письма");
  await page.locator("#start-without-rating").click();

  await expect(page.locator("#draft-midline")).toBeHidden();
  await page.clock.fastForward("02:31");
  await expect(page.locator("#draft-midline")).toBeVisible();
  await page.clock.fastForward("02:30");
  await expect(page.locator("#phase-complete")).toBeVisible();
  await page.locator("#btn-save-session").click();

  const saved = (await readStoredSessions(page))[0];
  expect(saved).toMatchObject({
    plannedDurationSec: 300,
    actualDurationSec: 300,
    completed: true,
    status: "completed"
  });
  const counts = toneCounts(await page.evaluate(() => window.__tones));
  expect(counts[440]).toBe(1);
  expect(counts[587.33]).toBe(1);
});

test("диалоги: focus trap, вкладки стрелками, Escape, возврат фокуса и защита несохранённой заметки", async ({
  page
}) => {
  await seedStorage(page, seenReset());
  await page.goto("./");

  await page.locator("#btn-about").focus();
  await page.locator("#btn-about").click();
  expect(await page.evaluate(() => Boolean(document.activeElement.closest("#modal-about")))).toBe(true);
  expect(await page.locator("#app").evaluate((node) => node.inert)).toBe(true);
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement.closest("#modal-about")))).toBe(true);
  }
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement.closest("#modal-about")))).toBe(true);
  }

  await page.locator("#tab-method").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#tab-map")).toBeFocused();
  await expect(page.locator("#tab-map")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tab-method")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator("#panel-map")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.locator("#tab-research")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(page.locator("#tab-method")).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Escape");
  await expect(page.locator("#modal-about")).toBeHidden();
  await expect(page.locator("#btn-about")).toBeFocused();
  expect(await page.locator("#app").evaluate((node) => node.inert)).toBe(false);

  const desc = page.locator('.card-desc-link[data-practice="reset30"]');
  await desc.click();
  expect(await page.evaluate(() => Boolean(document.activeElement.closest("#overlay")))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(desc).toBeFocused();

  await page.locator('.card-main[data-practice="reset30"]').click();
  await page.locator("#overlay-stop-run").click();
  await page.locator("#session-note").fill("не терять текст");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.keyboard.press("Escape");
  await expect(page.locator("#phase-complete")).toBeVisible();
  await expect(page.locator("#session-note")).toHaveValue("не терять текст");

  page.once("dialog", (dialog) => dialog.accept());
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay")).toBeHidden();
  expect(await readStoredSessions(page)).toEqual([]);
});

test("хранилище: фильтрация битых записей, склонения, рост напряжения, дата года, удаление, экспорт и очистка", async ({
  page
}) => {
  const errors = watchErrors(page);
  const now = FIXED_NOW.getTime();
  const seeded = [
    null,
    42,
    { foo: "bar" },
    { id: "s1", ts: now - 1000, practice: "reset30", stressBefore: null, stressAfter: 2, note: "одна" },
    {
      id: "s2",
      ts: now - 2000,
      practice: "pause90",
      stressBefore: 2,
      stressAfter: 4,
      note: "стало хуже",
      durationSec: 90,
      completed: true
    },
    {
      id: "s3",
      ts: now - 3000,
      practice: "draft15",
      microTask: "3 тезиса",
      plannedDurationSec: 300,
      actualDurationSec: 300,
      completed: true
    },
    {
      id: "old",
      ts: new Date("2025-11-20T10:15:00+03:00").getTime(),
      practice: "reset30",
      stressAfter: 3,
      durationSec: 30,
      completed: true
    }
  ];
  await seedStorage(page, {
    soma_sessions: seeded,
    somareset_rating_mode: "before_after"
  });
  await page.goto("./", { waitUntil: "networkidle" });
  await page.evaluate(() => navigator.serviceWorker.ready);

  await page.locator('.nav-item[data-tab="dynamics"]').click();
  await expect(page.locator("#summary-week")).toHaveText("На этой неделе завершено: 3 практики");
  await expect(page.locator("#summary-avg")).toContainText("+2,0 балла · напряжение выросло");
  await expect(page.locator(".session-item")).toHaveCount(4);
  await expect(page.locator(".session-text").last()).toContainText("2025");

  await page.locator('.session-delete[data-session-id="s1"]').click();
  await expect(page.locator("#summary-week")).toHaveText("На этой неделе завершено: 2 практики");
  await page.locator('.session-delete[data-session-id="s2"]').click();
  await expect(page.locator("#summary-week")).toHaveText("На этой неделе завершено: 1 практика");
  await expect(page.locator("#summary-avg")).toContainText("пока нет пар");

  await page.locator('.nav-item[data-tab="settings"]').click();
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#btn-export-data").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^somareset-export-\d{4}-\d{2}-\d{2}\.json$/);
  const exported = JSON.parse(await fs.readFile(await download.path(), "utf8"));
  expect(exported.version).toBe(EXPECTED_VERSION);
  expect(exported.sessions.map((s) => s.id).sort()).toEqual(["old", "s3"]);

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#btn-clear-data").click();
  await expect(page.locator("#data-status")).toContainText("удалены");
  expect(await page.evaluate(() => localStorage.getItem("soma_sessions"))).toBeNull();
  await expect(page.locator('input[value="before_after"]')).toBeChecked();

  await page.locator('.nav-item[data-tab="dynamics"]').click();
  await expect(page.locator("#empty-state")).toBeVisible();
  await page.locator("#btn-empty-start").click();
  await expect(page.locator('.card-main[data-practice="reset30"]')).toBeFocused();
  expect(errors).toEqual([]);
});

for (const [label, payload] of [
  ["[null]", "[null]"],
  ["невалидный JSON", "{broken json"],
  ["объект вместо массива", '{"sessions":[]}'],
  ["null вместо массива", "null"],
  ["строка вместо массива", '"текст"'],
  ["массив мусорных значений", "[{},0,false]"]
]) {
  test(`повреждённый localStorage (${label}) не ломает запуск и новую запись`, async ({ page }) => {
    const errors = watchErrors(page);
    await seedStorage(page, {
      soma_sessions: payload,
      somareset_rating_mode: "unknown-mode",
      soma_draft_duration: "not-a-number",
      somareset_seen_reset30: "true"
    });
    await page.goto("./");
    await expect(page.locator("#now-heading")).toBeVisible();
    await page.locator('.nav-item[data-tab="dynamics"]').click();
    await expect(page.locator("#summary-week")).toHaveText("На этой неделе завершено: 0 практик");
    await expect(page.locator("#empty-state")).toBeVisible();

    await page.locator('.nav-item[data-tab="now"]').click();
    await page.locator('.card-main[data-practice="reset30"]').click();
    await expect(page.locator("#phase-run")).toBeVisible();
    await page.locator("#overlay-stop-run").click();
    await page.locator("#btn-save-session").click();
    const sessions = await readStoredSessions(page);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].status).toBe("stopped");
    expect(errors).toEqual([]);
  });
}

test("ошибка записи localStorage не закрывает экран и не стирает заметку", async ({ page }) => {
  await seedStorage(page, seenReset());
  await page.goto("./");
  await page.locator('.card-main[data-practice="reset30"]').click();
  await page.locator("#overlay-stop-run").click();
  await page.locator("#session-note").fill("сохранить вручную");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "soma_sessions") throw new DOMException("Quota exceeded", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });

  await page.locator("#btn-save-session").click();
  await expect(page.locator("#save-status")).toBeVisible();
  await expect(page.locator("#save-status")).toContainText("Не удалось сохранить");
  await expect(page.locator("#phase-complete")).toBeVisible();
  await expect(page.locator("#session-note")).toHaveValue("сохранить вручную");
});

test("PWA: offline-оболочка работает, missing.png не возвращает HTML, обновление не снимает SW", async ({
  page,
  context
}) => {
  const now = FIXED_NOW.getTime();
  await seedStorage(page, {
    soma_sessions: [{ id: "keep", ts: now, practice: "reset30", stressAfter: 2, completed: true }]
  });
  await page.goto("./", { waitUntil: "networkidle" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: "networkidle" });
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  const offlineResponse = await page.reload({ waitUntil: "domcontentloaded" });
  expect(offlineResponse.status()).toBe(200);
  await expect(page.locator("#now-heading")).toBeVisible();
  const missing = await page.evaluate(() =>
    fetch("./missing.png")
      .then(async (response) => ({
        rejected: false,
        status: response.status,
        contentType: response.headers.get("content-type") || ""
      }))
      .catch(() => ({ rejected: true }))
  );
  expect(missing.rejected || !missing.contentType.includes("text/html")).toBe(true);

  await page.evaluate(() => caches.open("other-project-cache").then((cache) => cache.put("/other", new Response("keep"))));
  await page.locator('.nav-item[data-tab="settings"]').click();
  await page.locator("#btn-check-update").click();
  await expect(page.locator("#update-status")).toContainText(/Нет подключения|Не удалось проверить обновления/);
  await expect(page.locator("#btn-check-update")).toBeEnabled();
  await expect(page.locator("#view-settings")).toBeVisible();

  // navigator.onLine сообщает «онлайн», но сеть реально недоступна:
  // кэш не удаляется, reload не выполняется, кнопка разблокируется.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
  });
  await page.locator("#btn-check-update").click();
  await expect(page.locator("#update-status")).toContainText("Не удалось проверить обновления");
  await expect(page.locator("#btn-check-update")).toBeEnabled();
  expect(await page.evaluate(() => caches.keys())).toContain(CACHE_NAME);

  await context.setOffline(false);
  const navigated = page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame());
  await page.locator("#btn-check-update").click();
  await navigated;
  await page.waitForLoadState("networkidle");
  expect(page.url()).toContain("/somaenergy-mvp/");
  const state = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return {
      registered: Boolean(registration && registration.active),
      caches: await caches.keys(),
      sessions: JSON.parse(localStorage.getItem("soma_sessions") || "[]")
    };
  });
  expect(state.registered).toBe(true);
  expect(state.caches).toContain(CACHE_NAME);
  expect(state.caches).toContain("other-project-cache");
  expect(state.sessions.map((s) => s.id)).toEqual(["keep"]);
});

test("a11y smoke: axe-core проходит основные экраны и состояния без нарушений", async ({ page }) => {
  await seedStorage(page, {
    somareset_seen_reset30: "true",
    soma_sessions: [
      {
        id: "a11y",
        ts: FIXED_NOW.getTime(),
        practice: "reset30",
        stressBefore: 4,
        stressAfter: 2,
        note: "легче",
        plannedDurationSec: 30,
        actualDurationSec: 30,
        completed: true
      }
    ]
  });
  await page.goto("./");
  await expectNoAxeViolations(page, "Главная");

  await page.locator('.card-desc-link[data-practice="reset30"]').click();
  await expectNoAxeViolations(page, "Описание reset30");
  await page.keyboard.press("Escape");

  await page.locator('.card-main[data-practice="pause90"]').click();
  await expectNoAxeViolations(page, "Первый запуск pause90");
  await page.locator("#start-without-rating").click();
  await expectNoAxeViolations(page, "Таймер pause90");
  await page.locator("#overlay-stop-run").click();
  await expectNoAxeViolations(page, "Завершение");
  await page.locator("#btn-save-session").click();

  await page.locator('.nav-item[data-tab="dynamics"]').click();
  await expectNoAxeViolations(page, "Динамика");
  await page.locator('.nav-item[data-tab="settings"]').click();
  await expectNoAxeViolations(page, "Настройки");

  await page.locator("#btn-about").click();
  await expectNoAxeViolations(page, "О методе");
  await page.locator("#tab-map").click();
  await expectNoAxeViolations(page, "Соматическая карта");
  await page.locator("#tab-research").click();
  await expectNoAxeViolations(page, "Исследования");
  await page.keyboard.press("Escape");

  await page.locator('.nav-item[data-tab="now"]').click();
  await page.locator('.card-main[data-practice="draft15"]').click();
  await expectNoAxeViolations(page, "Форма черновика");
  await page.locator("#micro-task").fill("3 тезиса");
  await page.locator("#start-without-rating").click();
  await expectNoAxeViolations(page, "Таймер черновика");
});
