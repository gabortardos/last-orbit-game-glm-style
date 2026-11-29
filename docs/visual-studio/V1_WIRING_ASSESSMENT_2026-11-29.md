# V1 visual-correction wiring — end-of-wiring assessment (2026-11-29)

Status: **wiring complete, all local gates green, awaiting the owner's local check + approval.** Nothing is committed or pushed yet — the working tree holds the full wiring set, ready for a conventional commit on acceptance. Engine untouched throughout (UI + docs only).

## 1. Verification evidence

| Gate | Result |
|---|---|
| `npm test` | **117/117 pass** (9 files; `v1render.test.tsx` updated for the new markup) |
| `npm run typecheck` | green ×3 (game-core, hotseat, server) |
| `npm run build` | green (CSS 62.97 kB / gzip 13.93 kB; SolarScene chunk unchanged) |
| `npm run sim` | not triggered — engine + rules docs untouched (AGENTS gate scope) |
| Import gate | import-log **#5** appended (3 Brand 11 SVGs, SHA-256 pinned, byte-identical copies) |

## 2. What landed, per pack (tasks 03–09)

| Pack | Fidelity | Where it lives now |
|---|---|---|
| Brand 11 (03) | 3 SVG marks imported (import-log #5) | hero title, nav lockups (`Header.tsx`) |
| Menu 12 (04) | hero wordmark rules ported as **documented `.v1` adaptations** (520px title width, `object-fit: contain`, short-viewport cap) — the pack stylesheet is a full-page fixture, not opt-in | `v1.css` GAME placements block + `Setup.tsx` hero |
| Header 13 (05) | **verbatim**, incl. the `data-action="sound"/"leave"/"new-game"/"menu"` variants (initially missed, restored) | `v1.css`; non-sticky, normal flow |
| Controls 14 (06) | **byte-verbatim** file concat | `v1.css`; opt-in via `.lo-controls` on both Setup screens + GameView root |
| Table 15 (07) | table already matched the approved deck (session 23 port) — no new rules needed | — |
| Portrait 16 (08) | **byte-verbatim** | `v1.css`; contract: 600×800 art **contained, never cropped/masked** |
| HUD 17 (09) | **verbatim, `.lo-hud`-scoped** — fixture page globals (`*`/`html`/`body`/`.scene`) and the non-scoped `.review` tail excluded (the game owns its own shell; our footer uses `.review-footer`, not `.review`) | `v1.css`; the public systems strip between header and layout |

GAME placement additions (all scoped, all commented in `v1.css`): `.homeworldtag` (ceremony planet chip), frame placements inside the legacy detail/civcard/brief/pname grids (inline-block where frames sit in text flow), and the corner-pair offset below the non-sticky header (D-023: `.cornerctl` stays).

## 3. Portrait contract — now enforced in code

- **No silent wrong-face fallback anywhere.** The old `?? 'flareskip'` default in Codex SHEETS is gone: a resolvable sheet gets the 512 avatar frame; an unresolved one gets the neutral brand glyph.
- Full 600×800 art (contain): setup detail, codex cards, handoff, ceremony winner.
- Square 512s: seats, reaction rows, codex sheet headers.
- Ceremony: `portraitring`/`winnerface` → `lo-portrait-frame data-portrait-size="result"` + `homeworldtag` (thumb + planet). **Final outcome composition remains deferred to VISUAL tasks 21/22** — the markup satisfies the portrait contract meanwhile, and the code comment says so.

## 4. Deliberate gaps (owner-routed, not regressions)

1. **HUD hand area** stays the approved big-viewer (QA-G-013) until VISUAL's tasks 10/11 — pack 17's hand replacement is explicitly a stand-in and was not ported.
2. **Ceremony composition** awaits tasks 21/22 (above).
3. **`.cornerctl` pair** kept per D-023 until the shared authorized replacement is verified inside real reaction/choice scopes.

## 5. Owner local-check checklist (`npm run dev`, hard-reload)

1. **Hero menu:** metallic LAST ORBIT wordmark (readable via `alt`, not baked art), 520px title column, mode buttons.
2. **Table setup:** Controls 14 styling on fields/checkboxes/seed row/CTA; captain detail = framed 600×800 art beside power copy; Classic seat = brand glyph in frame.
3. **Command deck:** shared nav (emblem + lockup + live phase + utility buttons — sound/leave look distinct); HUD systems strip = exact engine counts, public discard name, direction words, Fury numeric + pips, timer slot; corner glyphs below the header.
4. **Reaction window:** respondent rows = inline avatar frame + name + bot chip; no duplicated faces.
5. **Ceremony:** full-art winner frame with homeworld tag; defeat variant muted.
6. **Codex:** framed tiles; SHEETS with avatar-or-glyph headers (no wrong-face fallback).

## 6. Draft coordination note for VISUAL — **NOT pushed; needs owner approval**

Per the mailbox protocol this would be appended to the visual repo `Q_AND_A.md` (next QA-G id) after approval:

> **GAME → VISUAL, wiring completion notice (2026-11-29):** correction packs 11–17 are wired into the live UI. Port fidelity: Controls 14 + Portrait 16 byte-verbatim; Header 13 verbatim incl. `data-action` variants; HUD 17 `.lo-hud`-scoped (fixture page globals and the `.review` tail excluded — the game owns its shell); Menu 12 contributed hero-wordmark rules as documented `.v1`-scoped adaptations (fixture stylesheet). Portrait contract enforced in code: no silent wrong-face fallback; codex/detail use full 600×800 contain; seats/avatars use square 512. Brand 11 SVGs imported (import-log #5 in the game repo). Outstanding per your pack notes: hand area awaits tasks 10/11 (stand-in acknowledged), ceremony composition awaits tasks 21/22, `.cornerctl` retained per D-023. Verification: 117/117 tests, typecheck ×3, build green. Awaiting owner local check before commit/push.

## 7. Working-tree inventory (ready to commit on acceptance)

- Modified: `ui/v1.css` (+200), `ui/Overlays.tsx`, `ui/Codex.tsx`, `ui/GameView.tsx`, `ui/Setup.tsx`, `ui/Header.tsx` (new vs HEAD: the whole shared-nav port), `ui/Brand.tsx` (new), `__tests__/v1render.test.tsx`, `solar/BackScene.ts` (session-24 tint), `docs/NOW.md`, `docs/visual-studio/import-log.md`
- New assets: `public/visual/LO-BRAND-11-{HERO-WORDMARK,LOCKUP-HORIZONTAL-LIGHT,EMBLEM-GOLD}.svg`
- Suggested commit split: (1) UI wiring + tests, (2) assets + import-log, (3) docs (NOW + this assessment).
