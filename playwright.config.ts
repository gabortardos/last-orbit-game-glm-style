import { defineConfig } from '@playwright/test';

/**
 * QA-V-079 browser-level regression harness (2026-11-30).
 *
 * Runs the PRODUCTION build (`vite build` → `vite preview`, port 4173) in the
 * system Google Chrome (`channel: 'chrome'` — no browser download needed) and
 * asserts real rendered geometry: contained wordmark, full-width plate/header,
 * no horizontal overflow, working controls — at 320/390/540/880/1440 CSS px
 * plus short-height landscape. Screenshots land in `e2e/.evidence/`
 * (gitignored — private evidence per the visual protocol).
 *
 * Run: `npm run e2e` (build + preview + real-browser assertions).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  timeout: 45_000,
  use: {
    channel: 'chrome',
    headless: true,
    baseURL: 'http://127.0.0.1:4173',
    screenshot: 'only-on-failure',
    trace: 'off',
  },
  webServer: {
    // VITE_TEST_FIXTURES=1 arms the test-only ?logstress fixture (R1-A03
    // single-container log stress); plain builds never include it. `npm run e2e`
    // runs the production build of the REAL app otherwise.
    command: 'VITE_TEST_FIXTURES=1 npm run build -w apps/hotseat && npm run preview -w apps/hotseat -- --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  outputDir: './e2e/.evidence/.artifacts',
});
