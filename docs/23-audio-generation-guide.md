# 23 — Background music: Suno AI generation guide + integration contract (2026-11-29)

Owner-facing guide: how to generate LAST ORBIT's background music with **Suno AI** (suno.com) from zero, and the exact contract for handing the files to GAME for integration. Written after verifying Suno's live pricing (2026-11-29) and the repo's existing audio plumbing (`apps/hotseat/src/audio.ts`).

> If "somia" was a different tool (Sonauto / Udio / Stable Audio / …), everything below still applies — the prompts and the delivery contract are tool-agnostic; only the button walkthrough is Suno-specific.

## 1. The plan you need (rights matter — this repo is public)

| Plan | Price | Credits | Downloads/mo | Commercial rights |
|---|---|---|---|---|
| Free | $0 | 50/day (10 songs) | — | **NO** — unusable for the game |
| **Pro** | **$10/mo** ($8 annual) | 2,500/mo | **20** | **YES** |
| Premier | $30/mo ($24 annual) | 10,000/mo | 60 | YES |

- **Pro is sufficient** for the 5-track starter set below. 2,500 credits ≈ hundreds of song candidates; the **20-download cap** means: *listen in Suno, download only the chosen finalists* (plus 1–2 spares).
- **Rule (repo protocol, mirrors D-042/D-045):** no audio enters the repo without (a) a plan tier that grants commercial/public use (Pro+), (b) your explicit owner clearance for public distribution, (c) an import-log entry with hashes. Free-tier songs are never imported — not even for testing in the game build.
- Keep for the license record: your Suno **song page URLs** (each song has an ID) + a note of your subscription date/plan. I'll record them in the import log.

## 2. Account + first song (zero-knowledge walkthrough)

1. Open **suno.com** → *Create* → sign in with Google (free account first; upgrade when you want to download — see §1).
2. Toggle **Custom** mode (under the prompt box).
3. **Style of Music** box → paste one of the prompts from §3 (keep *Lyrics* empty).
4. Switch **Instrumental ON** (the lyrics/music toggle — must be on, or Suno sings).
5. Title: the asset name, e.g. `LO-AUDIO-MENU-001`.
6. Press **Create**. Each Create = **2 candidate songs** (~10 credits). Listen to both; repeat with Create until you love one (cheap on credits — this is the right way to spend them).
7. Model: pick the best available (**v6**) in the model selector if shown; leave everything else default.
8. **Download finalists only:** click the ⋯ menu on a song → **Download → WAV** (highest quality; if WAV isn't offered, MP3 is fine — I transcode and normalize regardless).

Quality tips that actually matter:
- Generate **3–5 candidates per track** and pick by ear; quality varies per roll.
- If a track is *almost* right: ⋯ → **Remaster** or **Replace Section / Crop-Fade** (Pro editing) before downloading.
- For the gameplay bed (track 2), prefer the **longest** generation (2–4 min) — more variety before the loop repeats.
- Don't worry about loudness/level matching — I normalize on integration.

## 3. Ready-to-paste prompts (one per game surface)

Tone anchors from the repo: *rude, not grim* · warm navy/gold · retro-futuristic · "The Grand Solar Rally" · the existing in-game synth ambience is a warm solar-wind bed, so the music sits on top, not underneath in the same register.

**1 · Menu hero — `LO-AUDIO-MENU`** (grand, golden, invites you in)
```text
warm space anthem, analog synth arpeggios, noble brass swells, sparkling celesta, steady hopeful rhythm, retro-futuristic wonder, golden and radiant, playful not dark, orchestral electronic, no vocals
```

**2 · Gameplay bed — `LO-AUDIO-GAME`** (calm focus; must loop; must never fight the UI)
```text
minimal ambient space music, warm analog pads, gentle synth pulse, sparse piano notes, deep soft drone, calm and focused, seamless loop, no melody hooks, no drums, unobtrusive background, no vocals
```

**3 · Reaction window — `LO-AUDIO-REACT`** (optional; light suspense during responses)
```text
subtle tension loop, soft ticking pulse, muted plucked synth, low string swell, curious not scary, minimal, seamless loop, no vocals
```

**4 · Victory ceremony — `LO-AUDIO-WIN`** (the rally won)
```text
triumphant orchestral fanfare, warm brass, soaring strings, golden chimes, celebratory lift, bright radiant ending, short sting, no vocals
```

**5 · Defeat — `LO-AUDIO-LOSE`** (muted, wistful — never grim)
```text
wistful muted theme, gentle piano, soft strings, warm melancholy, graceful and calm, slow tempo, short sting, no vocals
```

## 4. Delivery to GAME (what to send me)

Put the downloaded files in **`~/Desktop/last-orbit-audio/`** named exactly:

```
LO-AUDIO-MENU-001.wav   (or .mp3)
LO-AUDIO-GAME-001.wav
LO-AUDIO-REACT-001.wav  (optional)
LO-AUDIO-WIN-001.wav
LO-AUDIO-LOSE-001.wav
```

Then tell me: **"audio files are ready"** + the **Suno song page URLs** for each + your plan/date. Nothing else needed.

## 5. Integration contract (what GAME does on receipt)

1. **Hash gate first:** SHA-256 + byte-size every file, record in `docs/visual-studio/import-log.md` (new AUDIO import section) + a decision-log row for the audio rights gate (owner clearance, Suno Pro terms). WAV masters stay out of the repo (too large) — archived by you, hashes pinned; the game gets transcoded OGG/M4A (documented, like the WebP lane).
2. **Wire into the existing `audio.ts`** (no new plumbing): a music layer decoded and looped through the **existing master GainNode and mute state** — the header sound button stays the single control (QA-G-016 guardrail: no invented audio toggles, especially in the online lobby).
3. **Surfaces:** menu theme on the hero screen, game bed from "Begin the Rally", react loop during reaction/choice windows (if generated), win/lose stings on the ceremony. Crossfade on screen transitions.
4. **Seamless loops:** exact loop points (WebAudio loopStart/loopEnd or trimmed transcodes) — no audible seam on the bed track.
5. **Verification:** typecheck ×3, tests extended (music start/stop/mute), build green; you listen at the local check.

## 6. Cost summary

Starter set = Pro **one month ($10)**: ~15–25 Creates for 5 tracks (well inside 2,500 credits) + ~7 downloads (inside the 20/month cap). You can cancel right after; downloaded files keep their rights per Suno's terms.

