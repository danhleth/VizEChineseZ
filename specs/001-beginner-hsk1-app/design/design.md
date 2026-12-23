# EChineseZ design specification: "Copybook"

**Feature**: `001-beginner-hsk1-app` · **Owner**: Product Designer · **Date**: 2026-12-22
**Files**: `design.md` (this), `tokens.css` (copy into the app unchanged), `prototype.html`
(open in any browser, no network needed; the bar above the phone frame switches screen, theme,
interface language, gloss language and width).

Inputs: `spec.md` (US1–US5), `contracts/ui-routes.md`, `data-model.md`, constitution
principles II (learner-first pedagogy) and V (accessible, responsive, mobile-first, distinctive).

---

## 1. Direction

EChineseZ looks like a **Chinese school copybook (字帖)**: cool celadon-grey paper, indigo-black
ink, and every character you study sitting in its own **tianzige square (田字格)**, the
dashed-cross practice grid every Chinese child writes in. The characters, drawn in a brush-style
**Kai (楷)** form, are always the largest and darkest thing on the screen. Everything else is
quiet: two plain Latin typefaces, flat paper with one level of raised sheet, and colour that
carries meaning only. Colour shows a **tone**, a **state** (right, wrong, due, new) or the
**seal**. The seal is a cinnabar chop mark (印章) used for the streak and for completed lessons.
It is the one warm accent, and it appears only where the learner earned it.

What makes it distinctive:

- **The grid is the system.** One square motif runs through everything. Word cards show
  characters in joined tianzige cells. The Today screen previews due words as small cells.
  Progress is a 150-cell sheet that fills with ink as words are learned. Status glyphs are
  squares that fill up (empty, half, full). The writing area is the same square with diagonals
  added (米字格). Even the navigation icons are characters in cells: 今 Today, 学 Learn, 词
  Words, 进 Progress, 设 Settings. The learner sees five useful characters every day.
- **Three voices for three layers of a word.** Hanzi uses a brush Kai drawn from stroke data.
  Pinyin uses **Andika**, a literacy sans with the single-storey ɑ and ɡ that Chinese textbooks
  use for pinyin. Meaning uses **Charis SIL**, a book serif. A learner can tell sound, script
  and meaning apart at a glance.
- **Vietnamese is a first-class language.** The fonts render Vietnamese stacked diacritics
  natively, leading never gets tight enough to clip them, and every layout was checked with
  Vietnamese strings at 360 px.

What I deliberately avoided: red-and-gold "Chinese restaurant" chinoiserie and lanterns; the
gamified mascot/XP look of mainstream language apps; the warm cream + terracotta palette and
the dark + neon palette; identical rounded cards with the same grey shadow; all-caps eyebrow
labels; and a gradient anywhere.

---

## 2. Typography

### 2.1 Latin families (self-hosted, OFL 1.1)

| Role | Family | Package | Weights |
|---|---|---|---|
| Interface (buttons, labels, nav, numbers in UI) **and pinyin** | **Andika** (SIL) | `@fontsource/andika` | 400, 700 |
| Meanings (glosses), example translations, screen and section titles, big stat numbers | **Charis SIL** (SIL) | `@fontsource/charis-sil` | 400, 700 |

Import in the app entry, before `tokens.css`:

```ts
import '@fontsource/andika/400.css'; import '@fontsource/andika/700.css';
import '@fontsource/charis-sil/400.css'; import '@fontsource/charis-sil/700.css';
```

These CSS files declare the `latin`, `latin-ext`, `vietnamese` (and Cyrillic/Greek) subsets
with `unicode-range`. The browser fetches only the subsets a page uses, and every page with
pinyin uses `latin-ext`. Add the `latin`, `latin-ext` and `vietnamese` woff2 files of both
families to the Workbox precache: about **436 KB** for 2 families × 2 weights. *Optional
optimisation*: replace the 80 KB `latin-ext` files with a pinyin-only subset
(`U+0100-017F,U+01A0-01B0,U+01CD-01DC`). The prototype does this and gets about 12 KB per
face, made with `pyftsubset`.

**Why these two and not the obvious Vietnamese choices — verified, not assumed.** I installed
the woff2 files from npm and read each font's `cmap` with fontTools. I took the union of the
`latin`, `latin-ext` and `vietnamese` subset files. The test set had 225 characters: every
pinyin vowel with all four tone marks in both cases (ā á ǎ à … ǖ ǘ ǚ ǜ ü, plus ń ň ǹ ḿ), the
full Vietnamese alphabet with every tone mark in both cases (ạ ặ ậ ệ ộ ợ ự ữ ỹ đ ơ ư …), the
combining marks U+0300/0301/0304/030C/0308, and the typographic quotes and dashes we use.

| Font (fontsource) | Missing from the 225 |
|---|---|
| **Andika** | only combining caron U+030C (precomposed ǎ ǐ ǒ ǔ ǚ all present) |
| **Charis SIL** | only combining caron U+030C |
| Noto Sans, Inter, Source Sans 3, Source Serif 4, Onest | only U+030C |
| Be Vietnam Pro | **all caron vowels** ǎ ǐ ǒ ǔ ǖ–ǜ (19 glyphs) |
| Lexend | ǖ ǘ ǚ ǜ and capitals, ǹ ḿ |
| Plus Jakarta Sans, Commissioner, Newsreader | all caron vowels |
| Fraunces, Lora, Bricolage Grotesque, Nunito Sans | several caron vowels |
| Figtree, Sora, Spline Sans, Instrument Sans, Atkinson Hyperlegible Next | most Vietnamese |

The fontsource `unicode-range` for `latin-ext` covers U+0100–02BA, so U+01CD–01DC (the caron
vowels) will load. Rendering was confirmed in Chromium: the prototype embeds these fonts, all
12 faces report `loaded`, and the screenshots show ǐ ǎ ǚ and Vietnamese ệ ữ ặ ố drawn
correctly (screens: Settings in Vietnamese, Words "học", Review "xuéxí").

**Content rule that follows from this:** the content pipeline MUST NFC-normalise all pinyin and
Vietnamese strings (`s.normalize('NFC')`). Neither font has a combining caron, so a decomposed
`a + U+030C` would fall back to another font.

### 2.2 Chinese: system fonts only (no CJK webfont)

```css
/* small and medium sizes: lists, options, sentences, nav glyphs */
--font-hanzi: "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Noto Sans SC",
  "Source Han Sans SC", "Microsoft YaHei", "WenQuanYi Micro Hei", "Heiti SC", sans-serif;
/* large display fallback (when stroke data is missing), seals, character header */
--font-hanzi-kai: "Kaiti SC", "STKaiti", "KaiTi", "楷体", "AR PL UKai CN", "LXGW WenKai",
  "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", sans-serif;
```

Rules:

1. Every element containing hanzi gets `lang="zh-Hans"`, and **only** that element. If a
   Vietnamese/English string inherits the CJK stack, it renders badly. I saw this in the
   prototype: inside a `zh-Hans` container, "từ nữa" fell back to PingFang and came out as
   "tư`nưã". Pinyin elements get `lang="zh-Latn-pinyin"`, glosses `lang="en"` / `lang="vi"`.
   `lang` also makes Android choose Simplified glyph forms from Noto CJK. Without it, a
   phone set to a Japanese or Chinese (Traditional) locale shows the wrong forms.
2. Inline hanzi inside Latin text: `font-size: var(--hz-inline)` (1.15em) so the hanzi look as
   large as the Latin x-height.

### 2.3 Hero characters: drawn from the stroke data we already ship

Android has no Kai font, and iOS and macOS only download one on demand. A Kai stack alone would
show the hero character in Kai on a Windows laptop and in Hei on the learner's phone. Instead,
**large characters (word card, review prompt, quiz prompt, Today first-run) are drawn as SVG from
the Hanzi Writer character data** (`hanzi-writer-data`, derived from Make Me a Hanzi / Arphic Kai
outlines). That data is already precached for writing practice, so the hero is a consistent brush
Kai on every device at **zero extra bytes**, and it matches what the learner traces in
writing practice exactly.

```html
<div class="cell" role="img" lang="zh-Hans" aria-label="谢">
  <svg viewBox="0 0 1024 1024" aria-hidden="true">
    <g transform="translate(0 900) scale(1 -1)" fill="currentColor">
      <!-- one <path d="…"> per entry of charData.strokes -->
    </g>
  </svg>
</div>
```

This is plain SVG built from the JSON, with no `HanziWriter` instance needed. The prototype does
exactly this for 你 好 谢 学 习 再 见 (verified visually). If `strokeData` is `null`, render the
character as text with `--font-hanzi-kai` at `calc(var(--cell) * 0.78)`.

### 2.4 Scale

This is Bringhurst's classic scale in rem (16 px base): **12 · 14 · 16 · 18 · 21 · 24 · 36 · 48 · 72**
(`--text-xs` … `--text-5xl`).

| Use | Family | Size / weight / leading |
|---|---|---|
| Nav labels, key hints, lang tags | Andika | 12 / 400 (700 active) / 1.25 |
| Secondary UI, row meta, grade interval, help text | Andika | 14 / 400 / 1.4 |
| Body UI, buttons | Andika | 16 / 700 for buttons, 400 otherwise / 1.4 |
| Gloss in rows and options; example translations | Charis | 16–18 / 400 / 1.4–1.55 |
| Gloss on word / review card | Charis | 21 / 400 / 1.55 |
| Section titles, quiz prompt, "18 words to review" | Charis | 21 / 700 / 1.25 |
| Screen titles | Charis | 24 / 700 / 1.25 |
| Pinyin under cells | Andika | 24 (21 in quiz) / 400 / 1.6 |
| Tones view pinyin, stat numbers, HSK % | Andika / Charis | 36 / 400 / 700 |
| Hanzi in list rows | system CJK | 30 |
| Hanzi in quiz options | system CJK | 40 |
| Tianzige cell (hero) | stroke SVG | 1 char 168 px, 2 chars 136, 3 chars 100, 4 chars 76; quiz 96; mini 36 |

Hard rule: **never set Latin leading below 1.25**, and never use all caps. Vietnamese
stacks two marks (ệ, ặ, Ễ), and tight leading or capitals clip them.

### 2.5 Hanzi Writer look (stroke order and practice)

The writing area is a square up to `min(100%, 20rem)`. It has a 2 px `--c-grid-strong` frame
and dashed `--c-grid` guides: horizontal, vertical **and both diagonals (米字格)**. Display
cells use only the cross (田字格), so the diagonals tell the learner "this square is for
writing".

```ts
const v = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
HanziWriter.create(el, char, {
  width: size, height: size, padding: Math.round(size * 0.06),
  strokeColor: v('--hw-stroke'),      // ink
  outlineColor: v('--hw-outline'),    // ghost of the character
  drawingColor: v('--hw-drawing'),    // learner's pen (focus blue)
  highlightColor: v('--hw-highlight'),// hint stroke (seal cinnabar)
  radicalColor: v('--hw-radical'),
  drawingWidth: 22, showHintAfterMisses: 3, highlightOnComplete: true,
  strokeAnimationSpeed: 1, delayBetweenStrokes: 250,
  charDataLoader: localLoader,        // never the CDN
});
```

Re-create the writer when `prefers-color-scheme` changes. Under `prefers-reduced-motion`,
the stroke animation still plays because it is the content and the learner asks for it, but
set `strokeAnimationSpeed: 0.6` and `highlightOnComplete: false` (no flash).

---

## 3. Colour

### 3.1 Roles

Every value lives in `tokens.css`. Light mode is called "paper" and dark mode "inkstone". The
theme follows the OS. v1 has no theme setting (simplicity), and `[data-theme]` forces a theme
for tests and the prototype.

| Role | Light | Dark | Used for |
|---|---|---|---|
| `--c-paper` | `#E8EFEA` | `#131924` | app background |
| `--c-sheet` | `#F9FBF8` | `#1B2230` | raised sheet, cells, rows, options |
| `--c-sunk` | `#DFE7E1` | `#0E131B` | wells: segmented track, contour diagram, empty bars |
| `--c-rule` | `#CBD5CD` | `#2B3445` | decorative hairlines |
| `--c-rule-strong` | `#738078` | `#6A758C` | control borders (≥ 3:1) |
| `--c-grid` / `--c-grid-strong` | `#B4CABC` / `#8DAD99` | `#2E4A3F` / `#43695A` | tianzige guides / frame (decorative) |
| `--c-ink` | `#1A2238` | `#E6EAF0` | text, hanzi, **primary button fill** |
| `--c-ink-2` | `#47516A` | `#B2BACA` | secondary text, sentence pinyin |
| `--c-ink-3` | `#5B6578` | `#8F99AC` | tertiary text, placeholders, MT marker |
| `--c-on-ink` | `#F9FBF8` | `#131924` | text on ink fill |
| `--c-focus` | `#2A3FB8` | `#8FA8FF` | focus ring, learner's pen |
| `--c-seal` / `--c-seal-ink` / `--c-on-seal` | `#A8361F` / `#A8361F` / `#FFF7F2` | `#C2452D` / `#F07A62` / `#FFFFFF` | streak and completion seal fill / seal as text or outline / text on seal |

The primary action is **solid ink**, not a brand hue. That keeps colour free to mean tone or
state. In dark mode the ink fill inverts to a pale button with dark text.

### 3.2 Tones: colour plus three non-colour signals

| Tone | Light | Dark | Mark | Pitch shape (Chao 5-level) | Words |
|---|---|---|---|---|---|
| 1 high level | `#B42318` red | `#FF8A7A` | ā | 55, flat line at top | Tone 1 |
| 2 rising | `#8A4F00` ochre | `#EDB25A` | á | 35, line up | Tone 2 |
| 3 dipping | `#136E45` green | `#62C98F` | ǎ | 214, dip then rise | Tone 3 |
| 4 falling | `#2B4FC0` blue | `#93A9FF` | à | 51, line down | Tone 4 |
| neutral | `#5B6374` slate | `#9EA7B7` | none | short dot | Neutral |

This follows the red, orange, green, blue convention common in Chinese dictionaries, so learners
who use other tools see familiar colours. Colour is **never the only carrier**:

1. The tone mark is always in the pinyin. Tone colour only ever tints pinyin, never hanzi.
2. The pitch-shape diagram appears wherever a tone is the subject: tones view, tone drill
   options, tone feedback. It is a 56 px square on `--c-sunk` with five dashed level lines and
   a 5 px round-capped contour.
3. The screen-reader name carries the number, e.g. `aria-label="xiè, tone 4"` on the pinyin
   group of a word card.

Where tone colours apply:

- Pinyin of a **word** (cards, rows, options, feedback) is tone-coloured per syllable.
- Pinyin of a **sentence** is plain `--c-ink-2`, to keep sentences calm.
- On a **state surface** (correct or wrong option, feedback sheet), pinyin takes the state's
  text colour. The `.on-state` rule handles this.

Every tone colour meets 4.5:1 on paper, sheet and sunk in both themes. The red/green pair stays
distinguishable for colour-blind learners because of the marks and shapes.

### 3.3 States

| State | Light fg / bg / border | Dark fg / bg / border | Always paired with |
|---|---|---|---|
| Correct | `#1D6A36` / `#DCEFE2` / `#2F8A4C` | `#7AD39E` / `#173020` / `#3F9A63` | ✓ icon + "Correct" text, 2 px border |
| Incorrect | `#A3262E` / `#F8E2E2` / `#C2414A` | `#FF9C9C` / `#3B1D22` / `#C85A62` | ✕ icon + "Your answer" / "Not quite" |
| Due | `#984509` / `#F6E5D5` | `#F2A86C` / `#392617` | the count is written out ("18 words to review") |
| New | `#33489E` / `#E1E6F6` | `#AEBBFF` / `#1F2748` | text chip "New" |
| Learning | `#735400` / `#F2EACF` | `#E8C66C` / `#33290F` | half-filled square glyph ◩ |
| Learned / well known | correct family | correct family | full square glyph ■ |
| Machine-translated | `--c-ink-3`, never a hue | same | **≈** in a 20 px dashed circle after the text, `role="img"`, accessible name "Machine-translated" / "Dịch máy"; tap or hover opens a one-line explanation |

Status glyphs (word list, Learn path, Progress sheet) use only **fill amount**: empty □, half
◩, full ■, in ink. Colour chips appear only in Word detail, next to the text.

### 3.4 Contrast: verified numerically

`tokens.css` was parsed by a script that computed WCAG 2.1 contrast for **66 pairings per
theme**. The text checks (≥ 4.5:1) cover every text role (ink, ink-2, ink-3, five tones, five
state colours, seal-ink) on paper, sheet and sunk, plus each fg on its state bg, ink/ink-2 on
state bgs, on-ink on ink, and on-seal on seal. The non-text checks (≥ 3:1) cover control
borders, state borders, focus ring and seal fill. **All pass in both themes.** The lowest text
pairs are 4.66:1 (light ink-3 on sunk) and 5.02:1 (dark on-seal on seal). Selected values:

| Pair | Light | Dark |
|---|---|---|
| ink on paper / sheet | 13.51 / 15.18 | 14.59 / 13.19 |
| ink-2 on paper | 6.77 | 9.03 |
| ink-3 on paper / sunk | 5.02 / 4.66 | 6.14 / 6.49 |
| on-ink on ink (primary button) | 15.18 | 14.59 |
| tone 1 / 2 / 3 / 4 / 5 on sheet | 6.32 / 6.31 / 6.04 / 6.77 / 5.80 | 6.96 / 8.43 / 7.79 / 7.10 / 6.57 |
| correct on correct-bg | 5.52 | 7.86 |
| wrong on wrong-bg | 5.90 | 7.57 |
| on-seal on seal | 6.18 | 5.02 |
| rule-strong (control border) on paper / sheet / sunk | 3.53 / 3.97 / 3.27 | 3.80 / 3.44 / 4.02 |

Two of the first-draft values failed this check and were fixed before delivery. Tone 3 on sunk
was 4.47 and is now 4.98. In dark mode the seal used as text was 3.51, so a separate
`--c-seal-ink` was added.

---

## 4. Space, shape, elevation, motion, touch

- **Spacing**: 4 px base, `--space-1…8` = 4, 8, 12, 16, 24, 32, 48, 64. The phone gutter is
  16, the wide gutter 32. Inside a sheet, padding is 24 vertical by 16 horizontal. Related items
  are 8–12 apart and sections 24–32 apart.
- **Radii follow hierarchy**:
  - `--radius-cell` 2 px: tianzige cells, progress cells, status squares. Paper is crisp.
  - `--radius-seal` 5 px.
  - `--radius-control` 12 px: buttons, options, grades, inputs, stat tiles.
  - `--radius-sheet` 20 px: word card, review card, dialogs, bottom sheets.
  - `--radius-pill`: audio button, chips, switch.
- **Elevation**: three levels only.
  - 0: paper, flat.
  - 1 (`--shadow-1`): the one sheet that holds the current task (word card, review card, Today's
    primary task). Everything else sits flat on paper or is separated by hairlines. The next
    lesson on Today is deliberately not a card.
  - 2 (`--shadow-2`): feedback sheet, dialogs, toasts.
  - In dark mode, shadow-1 is replaced by the sheet colour and a 1 px rule.
- **Motion** (`--dur-*`, `--ease-*`):
  - Press feedback 90 ms, scale 0.98.
  - Option state, switch, segmented: 160 ms, standard easing.
  - Answer reveal and feedback sheet: 240 ms, enter easing, 24 px slide plus fade.
  - Screen change inside a flow: 360 ms cross-fade plus 24 px slide, in the direction of travel.
  - **The one orchestrated moment** is the seal stamping onto the lesson-summary screen:
    520 ms, `--ease-stamp` overshoot, scale 1.25 → 1 and rotate −8° → −3°.
  - The audio-playing bars loop only while audio plays.
  - Nothing else moves on its own: no entrance animations on lists or cards.
- **`prefers-reduced-motion: reduce`** sets these through the tokens:
  - All slides drop to 0 px.
  - Durations collapse to 120 ms cross-fades.
  - The seal appears without the stamp.
  - The audio bars freeze at a static height, so the "playing" state is still shown by the
    inverted button and its label.
  - The Hanzi Writer animation still runs when the learner presses Watch (see §2.5).
- **Touch targets**: minimum **48 × 48** for everything tappable (`--target-min`). Primary
  buttons, quiz options and grade buttons are **≥ 56 px** tall; grades are 64. The audio
  button is 56 px; inline audio is 44 px visual with a 48 px hit area. Filter chips are 44 px
  visual with a pseudo-element extending the hit area to 48 px. Primary actions sit in the
  bottom 30 % of the screen in every flow (thumb zone), and nav is at the bottom on phones.
- **Breakpoints**:
  - < 840 px: one column, bottom bar.
  - ≥ 840 px: 96 px side rail; study flows centred at max 640 px (`--content-max`); tab screens
    max 72 rem.
  - Keyboard hints (1–4, Space, Enter) appear only on `(hover: hover) and (pointer: fine)`.
  - Respect `env(safe-area-inset-*)` in the bottom bar and flow footers (installed PWA on iOS).

---

## 5. Components (with states)

All class names below match the prototype. Engineers can port the CSS from `prototype.html`
(the section after "App base").

**Navigation (`.nav`).** Five destinations. Each is a 32 px character cell plus a 12 px label:
今 Today / Hôm nay, 学 Learn / Học, 词 Words / Từ vựng, 进 Progress / Tiến độ, 设 Settings /
Cài đặt. The cell glyph is `aria-hidden` and the label is the accessible name.
- Phone: bottom bar, 64 px tall plus the safe area, on the `--c-sheet` surface with a top hairline.
- Wide: 96 px left rail, 80 px items, 40 px cells.
- States: default ink-2; **current** = ink-filled cell with paper glyph, bold label,
  `aria-current="page"`; focus ring; pressed scale.
- Hidden during lesson, review, drill and writing flows. Those use their own top bar with an
  explicit exit.

**Tianzige cell (`.cell`).** A square with a 1.5 px `--c-grid-strong` frame and a dashed
`--c-grid` cross, drawn with CSS gradients. Neighbouring cells share a border, so a word reads
as one strip. Sizes are in §2.4. The `mini` variant is 36 px, uses system hanzi, and has a
1 px frame. Each cell has `role="img"`, `lang="zh-Hans"` and an `aria-label` of the character.

**Word card (`.word-card`, sheet level 1).** Contents, in order:
1. Cells, centred.
2. Pinyin under each cell, tone-coloured. Syllables align with characters using
   `pinyinNumeric`; see the alignment rule below.
3. The audio button (56 px).
4. Gloss block.
5. Hairline, then **Example**: sentence with the target word underlined, a 44 px audio
   button, plain pinyin, translations.
6. Hairline, then a **character link** row per unique character (mini cell, "Watch and write
   谢", "12 strokes", chevron). It goes to `/character/:char`.
7. An optional lesson note: Charis on a 3 px grid-green left rule.

States: pinyin shown / hidden (`showPinyin=false` replaces the pinyin row with a "Show pinyin"
quiet button of the same height, so nothing jumps). Missing example: the section is absent.
Missing stroke data: Kai-stack text in the cell, and the character link says "Stroke order not
available".

*Alignment rule:* split `pinyinNumeric` on spaces. If the syllable count equals `chars.length`,
render one syllable under each cell; take the tone from the digit and the display form from the
toned syllable. Otherwise, for erhua words like 哪儿 nǎr, render the whole `pinyin` string
centred under the strip, coloured by the first syllable's tone.

**Gloss block (`.gloss`).** One line per visible language, English first then Vietnamese.
Lines are always stacked, never side by side, so long Vietnamese never squeezes. Each line is
Charis at the context size, with senses joined by "; ". When **both** languages show, a 12 px
`en` / `vi` tag in ink-3 leads each line; with a single language the tag is hidden. A
machine-translated gloss ends with the ≈ marker (§3.3). `lang` goes on each line.

**Audio button (`.audio`).** A 56 px circle with a 1.5 px ink border.
- **Idle**: speaker icon.
- **Playing**: ink fill and three animated bars (static under reduced motion),
  `aria-pressed="true"`. Tapping again restarts playback from the beginning.
- **Unavailable**: dashed `--c-rule-strong` border, speaker with a slash, and 14 px text
  beside it: "No audio on this device" / "Thiết bị không phát được âm thanh". It is still
  focusable, and tapping it explains how to fix it (unmute, install a Chinese voice).
- Accessible name: "Play 谢谢". Speed comes from Settings; there is no per-button speed control.

**Quiz option (`.option`).** Full width, at least 56 px, 1.5 px rule-strong border, sheet fill,
text left. Content is a gloss block (meaning questions), 40 px hanzi (character recognition)
or 28 px pinyin (tone recall); a key badge 1–4 shows on fine pointers.
- **Default**: as above.
- **Hover**: ink border.
- **Focus**: 3 px focus ring.
- **Selected** (before submit, only if a confirm step is ever added): 2 px ink border.
- **Correct**: correct-bg, 2 px correct border, "✓ Correct" right-aligned.
- **Wrong**: wrong-bg, 2 px wrong border, "✕ Your answer".
- **The rest** after answering: ink-2 text, disabled.

Answering is immediate on tap. There is no separate "Check" button, which saves a tap per
question across 10+ questions a day.

**Answer feedback (`.feedback`, `data-testid="quiz-feedback"`).** A bottom sheet (level 2)
with a 3 px top border in the state colour.
- Heading: "✕ Not quite" or "✓ Correct".
- One line restating the answer: "再见 zàijiàn means goodbye; see you / tạm biệt; hẹn gặp lại".
- When wrong: "You'll get this one again before the lesson ends."
- A full-width **Continue** button (Enter).
- Correct answers auto-advance after 900 ms and show only a compact "✓ Correct" bar. Under
  reduced motion they don't auto-advance; Continue is shown instead.
- `role="status"`.
- On wide screens it sits inline below the options instead of overlaying them.

**Review card + grade buttons.**
- The card (level 1) shows a direction line with an icon: "Recall the meaning", "Listen and
  recall", "Recall the characters". Then the prompt, then a dashed divider and a reveal zone.
- **Before reveal**, the footer holds one primary button, "Show answer" (Space),
  `data-testid="review-reveal"`.
- **After reveal**, the footer holds the question "How well did you remember?" and **four
  equal grade buttons** in one row (4 columns with 8 px gaps, so each is about 76 px at 360).
  Each is 64 px tall with the label (16 bold) over the next interval (14 regular):
  - **Again** / **Quên**: wrong-colour label and border.
  - **Hard** / **Khó**: neutral.
  - **Good** / **Nhớ**: ink-filled, the default, Enter.
  - **Easy** / **Dễ**: neutral.
- Intervals come from the scheduler's preview (`<1 min`, `10 min`, `2 days`, `3 wk`, `4 mo`)
  and are localised.
- On a fine pointer, the key numbers 1–4 sit in the top-right corner.
- `data-testid="review-grade-1…4"`.

**Progress indicators.**
- *Lesson steps*: one 8 px segment per word (done = ink, current = ink-3, upcoming = sunk with
  rule) and the text "Word 3 of 6".
- *Quiz and review bar*: a continuous 8 px bar plus "5 of 13" / "12 of 30".
- Review also shows "2 to repeat" when there are again-cards.
- The text is always present, because the bars are decorative.

**Streak (`.streak` + `.seal`).** A 48 px cinnabar square rotated −3°, with an inner
hairline like a carved chop and the day count in Charis 700.
- **Active today**: filled seal. Text: "6-day streak" / "You studied today".
- **Pending**: outline seal in `--c-seal-ink`. Text: "6-day streak" / "Study today to keep it
  going".
- **Zero**: dashed grey outline, no rotation. Text: "Welcome" / "Study today to start a
  streak".
- Broken (yesterday missed): zero state. The copy is "Start a new streak today"; it never
  scolds.
- `data-testid="today-streak"`.

**Sound grid (initials / finals).**
- Tiles sit in a 4-column grid at 360 px and 6 columns on wide screens, grouped by
  place of articulation (b p m f / d t n l / g k h / j q x / zh ch sh r / z c s) or final
  family (a o e…, i-, u-, ü-). Each group has a 14 px group title.
- Tile: 72 px tall sheet, pinyin label in Andika 24, a small example syllable in ink-2.
- States: default; **playing** (ink fill, on-ink text, bars); **heard** (a 6 px ink dot in the
  corner); unavailable (dashed).
- The hint for the last-tapped sound shows in a fixed panel under the grid, in the selected
  language(s), with `aria-live="polite"`.

**Tone pitch-shape diagram (`.contour`).** See §3.2. It is used:
- in the tones view as a 56 px row diagram;
- in drill options at 40 px;
- in drill feedback at 56 px.

Paths, in a 60 × 60 box with levels y = 10…50: T1 `M12 10H48`; T2 `M12 30L48 10`; T3
`M12 40Q22 52 30 50T48 20`; T4 `M12 10L48 50`; neutral is a dot at (30, 40).

**Writing practice area (`.writer`).** See §2.5.
- Below the square: a live status line ("Stroke 8 of 12: follow the highlighted stroke", with
  the mistake count) and three equal buttons: **Watch** (animate), **Write** (quiz; ink-filled
  while active), **Restart**.
- Completion state: the character draws in full ink, then a level-2 toast "Done: 3 mistakes"
  and the per-character practice count updates.
- `touch-action: none` on the area, so writing never scrolls the page.
- `data-testid="writer-target"`.

**Search field (`.search`).** 52 px tall, 1.5 px rule-strong border, sheet fill, search icon,
18 px input text, and a clear button (48 px) when it has a value.
- Focus: ink border plus the focus ring.
- Placeholder: "Search hanzi, pinyin or meaning" / "Tìm chữ Hán, pinyin hoặc nghĩa".
- Matching ignores case, tones and spaces. Matched substrings in glosses get a `--c-learning-bg`
  highlight (`<mark>`).
- **Filter chips** below wrap onto two lines rather than scrolling sideways: All / Not started □
  / Learning ◩ / Well known ■. Selected = ink fill, `aria-pressed`.

**List row (`.row`).** At least 64 px: hanzi (30 px) | pinyin (tone-coloured, 16) above the gloss
lines (Charis 16; en and vi on separate lines when both are shown) | status square, or a
chevron in navigation lists. 1 px hairlines between rows, no cards. `data-testid="words-row"`.

**Stat tile (`.stat`).** Flat sheet, 12 px radius, hairline. Number in Charis 700, 36 px, with
a 14 px label underneath. The streak tile uses the seal itself as its number. The layout is a
2 × 2 grid on phone and 4 across on wide screens. Tiles have no icons and no trend arrows.

**Settings rows.**
- Label in 16 bold, optional 14 help text, control below (segmented) or on the right (stepper,
  switch).
- *Segmented*: sunk track and 42 px segments; selected = ink fill. Used for meanings
  (English / Vietnamese / Both), app language and audio speed (0.5× 0.75× 1× 1.25×).
- *Stepper*: 48 px round − and + with the value in the middle. Used for new words per day
  (1–50) and reviews per session (10–100).
- *Switch*: 52 × 32, `role="switch"`. Used for Show pinyin.
- *Actions*: full-width secondary buttons.
- Language options are always written in their own language (English / Tiếng Việt).

**Dialogs (`role="dialog"`, level 2, 20 px radius, scrim `--c-scrim`).**
- Phone: bottom sheet. Wide: centred, max 28 rem.
- Content: title (Charis 21 bold), body, then actions stacked full width on phone; the safe
  action comes last and is closest to the thumb.
- **Import confirm**: "Replace your progress?"
  - Body: "Restoring this file replaces everything on this device: 46 words learned, a 6-day
    streak, your settings. Save your current progress first if you might want it back."
  - Buttons: **Replace progress** (`--c-wrong` fill with `--c-on-ink` text: 7.02:1 light, 8.8:1 dark) and **Cancel**.
- **Import error**: "This file can't be restored." Body: "It isn't an EChineseZ backup, or it's
  damaged. Your progress hasn't changed." Button: **OK**.
- **Dropped ids** after import: "Restored. 2 items from an older version were skipped."
- Exiting a lesson or review needs **no** confirmation, because answers are already saved.
  Show the toast "Saved. Pick up from Today." instead.

**Toast.** Level 2, ink fill, on-ink text, bottom, above the nav. Stays 4 s, or until
dismissed when it contains an action.

**Empty, first-run and not-found states.** These always say what happens next and offer one
action; see each screen. Not found: a 168 px cell holding 无 (wú, "none"), "This page doesn't
exist", and a **Go to Today** button.

---

## 6. Screens

Phone layouts are designed at 360–430 px and wide layouts at 840 px and up. "Primary" means the
single ink-filled button.

### `/` Today (used every day)

Hierarchy:
1. A date line (14 px ink-2): "Today, Tuesday 22 December".
2. The streak line: seal plus "6-day streak" in Charis 21 and the state sentence.
3. **The current task** (the only level-1 sheet).
4. The next lesson, flat on paper.
5. The daily new-word meter.

| State | Task sheet | Primary action (`today-primary-action`) |
|---|---|---|
| **First run** (nothing learned) | Hero 你好 in two 120 px cells with pinyin, audio and gloss. Copy: "This is your first word. Start by hearing how Mandarin sounds — its tones change what a word means. Then learn 你好 and five more words in Lesson 1." | **Start with sounds and tones** (first foundation unit). Quiet link: "Or go straight to Lesson 1: Greetings". Below: "No reviews yet. Words you learn come back here…" and "Your progress is saved on this device only. *Restore from a backup file*". |
| **Reviews due** | "**18** words to review" (count in `--c-due`, `today-due-count`), "About 6 minutes in all today" (everything due today, at the learner's own measured pace; 12 s per card until there is history), mini-cell strip of the first due words (as many whole words as fit on one line) plus "+15 more" | **Start review** |
| **Backlog** (due > session size) | "**142** words to review", "Review in sessions of 30. Do one now, more later." | **Review 30 now** |
| **Nothing due, lesson available** | Next lesson becomes the task sheet | **Start Lesson 4: Family** |
| **Nothing due, daily limit reached** | "Done for today" with a filled seal; "You've learned 10 new words today. Next reviews: tomorrow, 08:40 (5 words)." | *(none filled; see §8 Q1)*. Secondary: "Learn anyway". |
| **All reviews done today** | Reviews line becomes "Reviews done. Next: tomorrow, 08:40" | the next lesson, if any |
| **All HSK 1 lessons complete** | A large seal holding 一 and "You've finished every HSK 1 lesson." Reviews continue | Start review (when due) |
| **Foundation not finished** | Next-lesson block adds one quiet line: "Recommended first: Tones". Nothing is locked | unchanged |

The next-lesson block (flat) shows "Next lesson", the title in Charis 21, "6 new words", a mini-cell
preview, a secondary **Start lesson** button, then "New words today: 6 of 10" with ten 14 px
squares filling in ink.

Wide layout: a two-column grid (task 1.4fr, next lesson 1fr), max width 72 rem.

### `/learn` Path overview
- The title "Learn" and two stages: **Sounds of Mandarin** (foundation units) and **HSK 1**
  (lessons in order).
- Each row:
  - Status: a seal holding the lesson's first character when completed, ◩ when started, □ when
    not started.
  - Title: "Lesson 4: Family" / "Bài 4: Gia đình".
  - A hanzi preview line of the lesson's words.
  - A chevron.
- The recommended next row has a 3 px ink left rule and the line "Next". Nothing is ever locked.
- First run: Initials shows "Start here".
- Wide: a single column at max 640 px, because the list is a sequence.

### `/learn/lesson/:lessonId` Lesson flow (used every day)
1. **Intro**: lesson title, a mini-cell preview of all the words, the optional note (Charis on a
   grid-green rule), and the primary **Start**.
2. **Word cards**, one at a time (component above). Top bar: × exit, step segments, "Word 3 of
   6". Footer: a 56 px secondary ‹ (previous) and the primary **Next word** (`lesson-next`).
   The last card's button reads **Start quiz**. Audio auto-plays once when a card appears if the
   browser allows it; otherwise the learner taps.
3. **Quiz**: top bar with a continuous bar and "5 of 13". The prompt is Charis 21 bold
   ("What does this mean?" / "Từ này nghĩa là gì?"). Prompt cells are 96 px with tone-coloured
   pinyin, then four options. Question types:
   - *Meaning*: hanzi → gloss options.
   - *Listening*: 88 px play button → hanzi + pinyin options; a "Can't listen now — skip" quiet
     button skips without penalty.
   - *Tone / pinyin recall*: hanzi → pinyin options that differ only in tone. These options are
     **not** tone-coloured, so the colour can't give the answer away.
   - *Character*: gloss → hanzi options at 40 px.

   Wrong answers re-queue at the end.
4. **Summary**: the seal stamps the lesson's first character (the one orchestrated motion);
   "Lesson 4 complete"; "11 of 13 right first time"; the list of words learned; "These come back
   for review from tomorrow." Primary: **Back to Today**. Secondary: **Next lesson**.

Exit from any step goes to Today with the toast "Saved. Pick up from Today."

### `/review` Review session (used every day)
- Top bar: × "End review" (accessible name says grades are saved), progress bar, "12 of 30",
  and "2 to repeat" when there are again-cards.
- The card (level 1) shows the direction line and the prompt:
  - *Recognition*: 136 px cells; pinyin hidden only if `showPinyin` is off, with a
    "Show pinyin" quiet button.
  - *Listening*: an 88 px audio button; "Play again" can be tapped repeatedly.
  - *Production*: the gloss block at 21 px; the answer shows the cells.
- The reveal zone shows pinyin, audio, glosses and one example line.
- Footer: Show answer, then the four grades (component above).
- End summary: "30 reviewed, 26 recalled", "Next review: tomorrow, 08:40", primary **Back to
  Today**. If more are due: secondary "Review 30 more".
- Empty (nothing due, reached directly): "Nothing to review right now. Next review: tomorrow,
  08:40." with **Back to Today**.
- Keyboard: Space reveals, 1–4 grade, Enter = Good, Esc = end.

### `/learn/foundation/:unitId` Foundation unit
- Back link "‹ Learn", title, an intro paragraph (Charis 18, ink-2, max 34 em), then the body.
- *Initials / finals*: the sound grid with its hint panel.
- *Tones*: five rows (contour diagram | 36 px tone-coloured pinyin | "Tone 1" plus a
  description plus an example hanzi and gloss). Tap plays; the playing row gets a 2 px ink
  border.
- The footer button is **Practise: hear and pick the tone**, which goes to the drill.
- The bottom nav stays visible: this is browsing, not a session.
- First run is the normal state.

### `/learn/foundation/:unitId/drill` Tone / syllable drill
- A flow with a top bar (× and "3 of 10").
- Prompt: "Which tone did you hear?" / "Bạn nghe thấy thanh nào?". An 88 px play button,
  auto-played once, with "Play again" below it.
- Options in a 2 × 2 grid, at least 96 px tall:
  - tone drill: contour, toned pinyin and "Tone 2";
  - syllable drill: four look-alike spellings in Andika 28 (zhī / chī / shī / zī).
- Feedback works like the quiz (`drill-option`).
- End: "8 of 10" in Charis 36, a list of the misses with play buttons, primary **Back to
  sounds**, secondary **Try again**.
- If audio is unavailable, the drill can't run. Show the unavailable audio state and a
  "Skip drill" quiet button.

### `/character/:char` Character
- Top bar ‹. Header: the character at 48 px in Kai, pinyin (tone-coloured), "12 strokes".
- The writing area, the status line, and Watch / Write / Restart.
- **Built from**: chips with the radical and components and their meanings (radical marked).
  The section is absent when there is no data.
- **Words with 谢**: rows.
- Practice count: "Practised 3 times, best: 1 mistake".
- First visit: Watch auto-runs once, then Write is suggested.

### `/words` Word list
- Title "Words" with "150 in HSK 1" on the right.
- The search field (sticky on scroll), the filter chips, and a result line ("4 words match
  'học'", `aria-live`). Then rows, in course order when there is no query and by relevance
  otherwise.
- No results: "No words match 'xyz'. Try pinyin without tones, like *xuexi*, or a meaning in
  English or Vietnamese."
- Empty filter (e.g. Well known on day 1): "No well-known words yet. A word becomes well known
  after about three weeks of good reviews."
- Wide: list (max 28 rem) and word detail side by side.

### `/words/:wordId` Word detail
- The full word card (as in a lesson).
- Then **Review status**: one row per direction (Recognition, Listening, Writing from
  meaning) with a state chip:
  - "Due today" (due);
  - "Next: 4 Jan" (learning / known);
  - "Not started — unlocks after Recognition" (plain ink-3 text).
- Then the character links.
- If not started: "Not learned yet — it's in Lesson 7" with a secondary **Open Lesson 7**.

### `/progress` Progress
- **HSK sheet**: "31% of HSK 1" (Charis 36), then "46 of 150 words learned, 20 of them well
  known". Below that is a **150-cell sheet**: 15 columns on phone, 30 on wide, in course order.
  It has `role="img"` with a summary label. A legend follows.
- **Stat tiles**: Current streak (as a seal), Best streak, Review accuracy ("88%" plus "214
  reviews"), Characters practised.
- First run: an empty sheet, "Finish Lesson 1 to start filling this sheet." Accuracy reads "—"
  with "after your first reviews". Streaks read 0.

### `/settings` Settings
Groups:
- **Language**: Show meanings in (`settings-gloss-language`), App language
  (`settings-ui-language`).
- **Study**: New words per day, Reviews per session, Show pinyin, Audio speed.
- **Your data**:
  - Explanatory line: "Everything stays on this device…".
  - **Save progress to a file** (`settings-export`). Afterwards: toast "Saved
    echinesez-2026-12-22.json" and the line "Last saved: today".
  - **Restore from a file** (`settings-import`), which opens the confirm dialog.
  - "✓ Ready to use offline" (or "Preparing offline use… 60%").
- **Credits and licences** row.

Every change applies immediately; there is no Save button.

### `/credits` Credits
A back link, the title, and an intro sentence. Then one block per source:
- name (bold);
- what it's used for ("Word list", "Vietnamese meanings", "Stroke order");
- the licence as a link;
- the attribution line;
- "Modified" when relevant.

A final note explains the ≈ marker and that lesson notes and foundation text were written for
this app. Plain text, no cards.

---

## 7. Bilingual text behaviour

Vietnamese UI strings run about 20–40 % longer than English (e.g. "Start review" → "Bắt đầu ôn
tập"). Glosses vary both ways.

- **Nothing has a fixed width that holds text.** Buttons are `min-height` plus padding and wrap
  to a second line if needed; primary buttons are full width on phone.
- **Labels stack above controls** (segmented controls, quiz prompts) instead of sitting beside
  them. Settings rows with a stepper or switch keep the control on the right and let the label
  and help wrap.
- **Grade buttons** use one-word labels in both languages (Again/Quên, Hard/Khó, Good/Nhớ,
  Easy/Dễ) and short intervals ("10 phút", "4 ngày"). Each fits at 76 px.
- **Nav labels** are at most 8 characters in both languages (Hôm nay, Từ vựng, Tiến độ, Cài đặt)
  and fit in 72 px columns at 360.
- **Gloss blocks** stack language lines vertically and wrap freely (`overflow-wrap: break-word`).
  Vietnamese breaks naturally at spaces between syllables, so never hyphenate. Pinyin never
  breaks inside a word: use `white-space: nowrap` on each syllable group.
- **Counts and dates** are formatted with `Intl` in the UI language ("Thứ Ba 22 tháng 12",
  "5/13" vs "5 of 13").
- **Interface language** is set on `<html lang>`. Every gloss and translation carries its own
  `lang`, so screen readers switch voices.
- **Verified**: in Chromium, every prototype screen was checked at 360, 390 and 430 px and at
  wide width, in light and dark, with both interface languages and meanings shown in both languages, the longest case. A script found
  no element extending past the frame and no clipped text in all 176 combinations.

---

## 8. Spec and contract issues I had to interpret (for the product owner)

1. **Today "one primary action" vs the daily-limit state.** When nothing is due and the daily
   limit is reached, the honest next step is to stop. I show a "Done for today" state with *no*
   filled button and a secondary "Learn anyway". *Decision needed:* accept that this state has
   no primary action, or name one.
2. **Hide-pinyin during first introduction.** `showPinyin=false` hides pinyin "in review"
   (US5-3), and the cross-screen obligation applies it everywhere. Hiding pinyin on the *first
   presentation* of a new word harms a beginner. I recommend that lesson word cards always show
   pinyin, and that the setting apply to review, quiz prompts and lists. *Decision needed.*
3. **Pinyin-to-character alignment** needs syllables per character. `pinyin` is unsegmented
   ("xièxie"), so I use `pinyinNumeric`, which breaks for erhua (哪儿 nǎr: 2 characters,
   1 syllable). There is a fallback (§5), but the data team should confirm that `pinyinNumeric`
   is always space-separated and that tone-sandhi display (bú kèqi) uses the same syllable
   count.
4. **Tone recall vs tone colours.** Options that differ only by tone must not be tone-coloured.
   I've specified this; the quiz implementation must honour it.
5. **`sessionSize`** exists in the data model but not in the Settings contract. I added
   "Reviews per session" (10–100), because the backlog edge case depends on it.
6. **Theme** has no setting; the app follows the OS. Add a setting only if requested.
7. **Credits** has no nav entry; it is reached from Settings, and from a link in the footer of
   the first-run Today and of Learn.
8. **Lesson and review summaries** aren't separate routes. They are the final step of each flow;
   refreshing on a summary returns to Today.
9. **"Review accuracy"** counts reviews graded ≥ Hard among cards in Review state. Learners will
   read it as "how often I remembered". I label it "Review accuracy" with the review count
   underneath. A tooltip could explain what's included.
10. **Foundation content** (tone descriptions, sound hints) is authored. The prototype's tone
    texts are placeholders and need the content writer's review. A Vietnamese learner would
    benefit from comparisons to Vietnamese tones (e.g. tone 2 ≈ dấu sắc), but only if a
    qualified reviewer confirms them (constitution IV).

---

## 9. Accessibility checklist (all components)

- Focus is visible everywhere: a 3 px `--c-focus` ring, 2 px offset. Never remove outlines.
- Everything works by keyboard: tab order follows reading order; the review and quiz shortcuts
  are in §6; Esc closes dialogs and ends sessions.
- Live regions: quiz and drill feedback (`role="status"`), the review reveal zone, search result
  counts, the writing status line.
- Hanzi cells have `role="img"` plus the character name. The pinyin group carries the tone
  numbers in its accessible name. Decorative grids and nav glyphs are `aria-hidden`.
- Text resizes to 200 % without loss. The type is all rem; cells scale with rem except the hero
  cells, which cap at `min(var(--cell), 42vw)`.
- Colour is never the only signal: tone has mark, shape and name; state has icon and text; status
  has fill amount.

---

## 10. Verification log

- Fonts: fontTools `cmap` check of the woff2 subset files from npm (§2.1), plus rendering in
  Chromium (Playwright) with all 12 embedded faces loaded.
- Contrast: a script parsed `tokens.css` and computed WCAG ratios for 66 pairs per theme; all
  pass (§3.4).
- Prototype:
  - Rendered in headless Chromium 
    - at 360, 390 and 430 px and at a 1100 px wide frame,
    - light and dark,
    - English and Vietnamese UI,
    - 11 screens,
    giving 176 screenshots.
  - Automated overflow check found no element past the frame edge and no horizontally clipped
    text.
  - No console errors and no network requests other than `file:` and `data:`.
  - I looked at the screenshots myself.
- **Not verified:**
  - Real iOS Safari or Android Chrome rendering. On Android the hanzi in lists will use Noto
    Sans CJK SC; the hero cells are SVG and will match.
  - A screen reader pass.
  - Hanzi Writer itself. The prototype draws a static frame of the writing quiz from the real
    stroke data but does not run the library.
