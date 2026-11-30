import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * QA-V-079 regression pin (2026-11-30): the menu root is ONE element
 * ("screen hero v1 lo-controls"), so hero styling must use the same-element
 * scope (.v1.hero …). The previous descendant selectors (.v1 .hero …) never
 * matched anything: the Brand013 wordmark rendered at intrinsic 2172×724 and
 * the layout broke. This pin keeps the dead-scope pattern out of v1.css; the
 * rendered geometry itself is asserted by the Playwright browser suite
 * (`npm run e2e`, e2e/menu.spec.ts).
 */
const css = readFileSync(new URL('../v1.css', import.meta.url), 'utf8');

describe('v1.css hero scope (QA-V-079 pin)', () => {
  it('contains no dead .v1-descendant hero selectors', () => {
    // Legit descendants (.hero-main / .hero-copy) don't match this pattern.
    expect(css).not.toMatch(/\.v1 \.hero(\s+h1|\s+\.|::)/);
  });

  it('keeps the same-element rules that scope the wordmark and plate', () => {
    expect(css).toContain('.v1.hero h1.hero-title img');
    expect(css).toContain('.v1.hero .hero-copy');
    expect(css).toContain('.v1.hero::before');
  });

  it('keeps the wordmark containment contract (200px cap, 135px short-desktop cap)', () => {
    expect(css).toMatch(
      /\.v1\.hero h1\.hero-title img \{ display: block; width: 100%; height: auto; object-fit: contain; object-position: left center; max-height: 200px; \}/,
    );
    expect(css).toMatch(/\.v1\.hero h1\.hero-title img \{ max-height: 135px; \}/);
  });
});
