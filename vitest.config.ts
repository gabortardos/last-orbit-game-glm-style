import { defineConfig } from 'vitest/config';

// The Playwright browser suite (e2e/*.spec.ts) runs via `npm run e2e` — keep it
// out of the vitest unit run (`npm test`), which stays engine/UI-unit scoped.
export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**', 'e2e/**', 'tools/**'],
  },
});
