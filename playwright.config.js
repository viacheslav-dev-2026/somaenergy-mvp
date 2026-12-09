// Zero-build test setup: the app itself stays plain HTML/CSS/JS.
const { defineConfig } = require("@playwright/test");

const externalBaseURL = process.env.BASE_URL
  ? process.env.BASE_URL.replace(/\/?$/, "/")
  : null;
const localBaseURL = "http://127.0.0.1:4173/somaenergy-mvp/";

module.exports = defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 30000,
  expect: { timeout: 5000 },
  reporter: process.env.CI
    ? [["line"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: externalBaseURL || localBaseURL,
    locale: "ru-RU",
    timezoneId: "Europe/Moscow",
    serviceWorkers: "allow",
    acceptDownloads: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "chromium-desktop",
      use: { browserName: "chromium", viewport: { width: 1280, height: 800 } }
    },
    {
      name: "chromium-mobile",
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true
      }
    }
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: "node tests/static-server.mjs",
        url: localBaseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 10000
      }
});
