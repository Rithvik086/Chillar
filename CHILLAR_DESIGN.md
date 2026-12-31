# Chillar — UI/UX & Visual Identity Specification

**Version:** 1.0 · **Status:** Proposed design direction · **Audience:** Claude Code / frontend engineers / visual designers

## 0. Read this first

Build an original, exceptionally well-art-directed Indian personal-finance experience. Chillar should feel like a contemporary digital product born in India, not a generic banking dashboard with a rupee symbol added at the end.

The visual inspiration is the intersection of **Grass's expressive art direction**, **vintage Indian matchbox labels**, **currency engravings**, and **Indian street-sign typography**. Use these as principles, not as layouts or assets to copy. The result must have its own recognizable identity.

**Working product assumption:** Chillar helps individuals track everyday spending, understand where money goes, and manage monthly budgets. This is a proposed UI scope, not a confirmed product requirements document. Before implementing, inspect the repository and actual feature set. If Chillar has different functionality, preserve this visual system and adapt navigation, copy and screens to the actual product. Do not invent functionality, banking relationships, automatic SMS reading, security guarantees, payment integrations, or financial outcomes.

**Priority:** A memorable, illustration-driven marketing site first; a restrained, useful application second. If only one surface exists in the repository, do not create a new unrelated application.

---

# PART I — ART DIRECTION

## 1. Brand concept

### 1.1 Creative thesis: The everyday rupee

Chillar is a familiar word for small change. Elevate ordinary financial decisions into something worth noticing, with a design language inspired by familiar Indian printed objects: coin wrappers, kirana shop notebooks, matchbox labels, receipts and old printed advertisements.

The feeling: **nostalgic but not dated; Indian but not clichéd; playful but financially credible; editorial but usable.**

Visual contrast is essential. Use disciplined, generous modern layouts underneath handmade, expressive focal illustrations. The artwork provides warmth; the grid provides trust.

| Attribute   | Aim                                              | Avoid                                            |
| ----------- | ------------------------------------------------ | ------------------------------------------------ |
| Personality | Witty, practical, quietly confident              | Meme-heavy, infantilizing, preachy               |
| Heritage    | Indian vernacular print culture                  | Generic festival imagery or cultural stereotypes |
| Typography  | Strong display hierarchy, precise numeric values | Decorative fonts everywhere                      |
| Product     | Honest, clear, accessible                        | Wealth promises, shaming, artificial urgency     |
| Motion      | Crafted, subtle, narrative                       | Constant bouncing, scroll trapping               |
| Layout      | Editorial composition with contrast              | Repeating grid of identical rounded SaaS cards   |

### 1.2 Three visual pillars

1. **Printed matter:** Slight ink imperfections, stippling, a small set of ornamental borders, halftone shading, paper grain, and strong flat-color blocks.
2. **Everyday India:** Illustrated coins, wallets, receipts, chai glasses, transit tickets, a kirana ledger and other contextually relevant objects. Use recognizable objects as storytelling, not as scattered decorations.
3. **Modern information design:** High-contrast text, excellent currency alignment, precise charts, obvious navigation, responsive structure, and visible interaction states.

### 1.3 Brand voice

- Short, conversational, human, non-judgmental.
- Prefer concrete actions: "Track spending," "Set a monthly limit," "See where it went."
- Use English as the default interface language, with occasional Hindi/Hinglish flavor where it adds actual personality. Do not assume all Indian users speak Hindi.
- Use ₹ and Indian number grouping by default; never hard-code the symbol into reusable amount components.
- Do not equate spending with irresponsibility.
- Do not make the site look like a bank or imply that Chillar is one.

Suggested brand lines (choose one hero headline, not all):

- **Every rupee has a story.** (Primary)
- Small change. Big picture.
- Know where your money goes.
- Chhoti rakam. Badi baat. (Optional localized campaign tagline, not required UI text.)

### 1.4 Wordmark

Use a custom-feeling lowercase **chillar** wordmark or a deliberately typeset title-case Chillar. Prefer heavy, slightly condensed lettering with a compact silhouette and subtly rounded ink-like corners. Keep the letterforms legible; one intentional modification (for example, a coin-like dot over the i) is sufficient.

Create a clean monochrome variant and a compact icon (a stylized coin with an abstract C or a bespoke coin stack). Do not reproduce real currency seals, government emblems, protected imagery, or a third-party logo. Do not add ® or ™ unless legally appropriate. Do not use the rupee sign as a replacement for every logo letter.

Logo clear space: at least one coin-dot diameter on all sides. Wordmark height: ~28–34 px in desktop navigation, ~24–28 px mobile. App icon: legible at 24 px and 48 px.

## 2. Color system

### 2.1 Core palette

The palette evokes aged paper, vegetable-dye ink, deep green signage, and warm metal.

| Token       | Hex     | Intended use                                     |
| ----------- | ------- | ------------------------------------------------ |
| paper       | #F5EBD7 | Warm marketing background, large editorial areas |
| canvas      | #FBF7EE | App background, light negative space             |
| surface     | #FFFDF8 | Elevated panels and form surfaces                |
| ink         | #24231F | Primary text, outlines and strong dividers       |
| forest      | #244B35 | Primary CTA, wordmark, key brand panels          |
| leaf        | #35664A | Secondary green, supporting illustrations        |
| vermilion   | #BC4935 | Accent artwork, meaningful attention cues        |
| brass       | #E5B849 | Coins, selected artwork, highlights              |
| muted       | #605B50 | Secondary copy, chart labels                     |
| line        | #D8CEBB | Subtle borders and separators                    |
| success     | #25633E | Positive status on light surfaces                |
| danger      | #9E3029 | Destructive action and overspent status          |
| warning-bg  | #F8E8BC | Warning background                               |
| warning-ink | #704B12 | Warning text                                     |
| focus       | #205B91 | Visible keyboard focus indication                |

Color balance: ~70% paper/canvas/surface, ~20% ink and forest, ~10% accent. Reserve saturated red/gold primarily for focal artwork, semantic warnings, selected highlights, or intentional section backgrounds. Do not create a rainbow dashboard. Do not use gold as small text on cream. Check contrast rather than assuming any two brand colors work together.

CTA: paper or white text on forest. On red/gold artwork panels, use dark ink or another verified high-contrast pair. In the product, data semantics override art colors: a warning is not just decorative red, and green always has an accompanying textual meaning.

### 2.2 Implementation starter tokens

Adapt to the existing styling stack; this is a framework-neutral base.

```css
:root {
  --color-paper: #f5ebd7;
  --color-canvas: #fbf7ee;
  --color-surface: #fffdf8;
  --color-ink: #24231f;
  --color-primary: #244b35;
  --color-leaf: #35664a;
  --color-accent: #bc4935;
  --color-brass: #e5b849;
  --color-muted: #605b50;
  --color-border: #d8cebb;
  --color-success: #25633e;
  --color-danger: #9e3029;
  --color-warning-bg: #f8e8bc;
  --color-warning-ink: #704b12;
  --color-focus: #205b91;
  --radius-control: 6px;
  --radius-panel: 10px;
  --radius-pill: 999px;
  --shadow-panel: 0 2px 8px rgb(36 35 31 / 5%);
  --shadow-print: 3px 3px 0 #24231f;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;
  --space-8: 64px;
  --space-9: 96px;
  --space-10: 128px;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
}
```

No dark mode required for v1 unless already supported. If added, design an actual dark ink-and-paper variant; never merely invert illustrations.

## 3. Typography

Display typography should echo confident Indian print lettering without borrowing a specific existing type treatment. Use no more than two font families in the default Latin interface.

- **Display proposal:** Bricolage Grotesque, 700–800. Expressive, compact, modern lettering. Alternative: Fraunces, 700, for a more editorial engraved aesthetic; do not use both display fonts.
- **UI/body proposal:** Manrope, 400–700, with system sans-serif fallback. If the existing app already has a high-quality UI face, retain it where compatible.
- **Optional Devanagari:** Noto Sans Devanagari when actual Hindi text is present. Verify glyph shaping, punctuation, baseline and line height. Latin fonts may not include ₹; check the fallback.

Use locally bundled/licensed fonts or the project's established font loader. Avoid multiple network font imports and unnecessary weights.

| Role                 | Desktop size / line-height | Mobile size / line-height | Weight  |
| -------------------- | -------------------------- | ------------------------- | ------- |
| Marketing display H1 | 80–96 px / 0.98–1.06       | 42–52 px / 1.04–1.12      | 800     |
| Marketing section H2 | 50–64 / 1.06               | 31–40 / 1.12              | 700–800 |
| Marketing H3         | 24–32 / 1.2                | 22–26 / 1.25              | 700     |
| Hero lede            | 18–20 / 1.6                | 16–18 / 1.55              | 400–500 |
| UI page title        | 30–36 / 1.2                | 26–30 / 1.2               | 700     |
| UI card title        | 16–18 / 1.4                | 16–18 / 1.4               | 600–700 |
| UI amount (primary)  | 36–44 / 1.1                | 30–36 / 1.15              | 700–800 |
| Body                 | 16 / 1.6                   | 16 / 1.55                 | 400–500 |
| Label / table        | 14 / 1.4                   | 14 / 1.4                  | 500–600 |
| Caption              | 12–13 / 1.45               | 12–13 / 1.45              | 400–500 |

Use fluid clamp() sizing between breakpoints, measure with actual fonts, and allow wrapping for translated or longer text. Tighten display tracking moderately (-0.04em to -0.06em); UI labels remain normal. Do not uppercase long text. Currency figures use tabular lining numerals where available. Right-align comparable values; preserve consistent decimal precision.

## 4. Layout and graphic motifs

- Desktop marketing content max-width: 1280 px; outer gutters: clamp(24px, 5vw, 80px).
- Editorial 12-column desktop grid, 24–32 px gutters; 8-column tablet; 4-column mobile.
- Marketing vertical rhythm: 96–128 px section padding desktop, 64–80 px tablet, 48–64 px mobile.
- App content max-width: 1440 px with 24–32 px desktop padding, 16 px mobile.
- Use 1 px borders for UI; 1.5–2 px dark outlines in illustrated print compositions. The print-style offset shadow belongs only to selected landing-page features or the primary hero CTA, not every box.
- Rounded rectangles should be modest: 6 px controls, 10 px panels. Use pills only for filters, true status chips, or compact selections.
- Use occasional thin double borders, clipped stamp corners or circular illustrated seals as original artwork. Never turn every container into an ornamental badge.
- Paper texture: subtle monochrome grain on marketing backgrounds and within artwork only. Keep opacity low and avoid noise under important text. Prefer a lightweight repeatable raster texture with a CSS color fallback. No heavy full-page canvas effect.
- Allow some sections to breathe. Avoid filling every gap with icons, labels, decorative numbering, text, or patterns.

## 5. Illustration system — signature visual asset

### 5.1 Hero concept: The Chillar bazaar

Create an original illustration of a large, imagined coin-like medallion surrounded by a few everyday objects: a folded ledger, chai glass, receipt strip, and wallet. The image is a stylized still life, arranged with an oversized central coin stack as a focal point. Think vintage commercial printing: flat warm colors, hand-drawn ink outlines, fine engraving strokes, halftone shading, subtle paper grain and deliberately imperfect edges. Compose diagonally from lower left to upper right so objects lead the eye back toward the headline.

- No photorealistic coins or exact currency replication; use abstract coin faces with a simple ₹ or C motif.
- No generic fintech floating 3D spheres, robot heads, corporate people blobs, stock photos of cash, or random vectors.
- No real brands, merchant logos, political/religious iconography, ornamental stereotypes or imitation banknotes.
- Major objects should remain readable at mobile widths. Keep lettering out of the generated artwork so headings, labels, and figures remain editable HTML.
- Hero image format: transparent WebP / AVIF if supported, with a crisp edge and an artwork background layer when needed; target 1600 × 1200 source for responsive variants. Define an intrinsic width and height.
- Optional layered version: background pattern, coin stack, ledger, ticket and foreground accent exported separately for subtle independent motion.

### 5.2 Art asset manifest

| File (proposed)                    | Use                      | Composition                                                                  |
| ---------------------------------- | ------------------------ | ---------------------------------------------------------------------------- |
| hero-bazaar.webp                   | Landing hero             | Oversized original coin stack, wallet, ledger and receipt; strong silhouette |
| feature-ledger.webp                | Spending story           | Open illustrated ledger, three graphic tally lines, one ticket               |
| feature-budget.webp                | Limits story             | A small stack divided into budget compartments, one stamped mark             |
| feature-insights.webp              | Insights story           | A magnifying glass over an abstract receipt and bar marks                    |
| empty-wallet.webp                  | Empty transactions state | Small folded wallet and a lone coin                                          |
| coin-mark.svg or equivalent vector | Logo / favicon only      | Original simple monoline/solid brand mark                                    |
| paper-grain.webp                   | Marketing texture        | Seamless, very low-contrast paper grain                                      |

Use licensed original assets, an available image-generation workflow, or designer-provided artwork. Do not download an existing brand's illustration and recolor it. If high-quality assets cannot be produced, build a restrained composition with typography and a single clearly labeled temporary placeholder during development; request assets rather than shipping placeholders or substitute emoji art.

### 5.3 Ready-to-use image creation brief

**Prompt:** Original high-end editorial illustration for Chillar, a modern India-focused personal-finance brand. An oversized fictional brass-colored coin medallion and stacked coins, a small folded kirana ledger, unbranded wallet, tiny chai glass, and curved receipt paper, arranged as a balanced graphic still life. Inspired by vintage Indian matchbox print ephemera and engraved currency textures, but entirely newly invented forms; flat five-color screen printing, thick dark ink contours, delicate crosshatching and stippled shadows, warm ivory paper, forest green, vermilion and brass palette. Strong silhouette and generous visual breathing room; contemporary editorial composition, slightly tactile and imperfect but polished. No words, no exact currency designs, no logos, no seals, no 3D gradient rendering, no decorative clutter. Landscape 4:3 artwork, suitable for web hero, clean separation between subject and background.

For each feature artwork, keep the same style, line thickness, texture and palette; change only the illustrated metaphor. Generate together or review as a set for stylistic consistency.

---

# PART II — MARKETING WEBSITE

## 6. Information architecture

Use only routes and actions backed by the product. Proposed marketing navigation: Chillar logo → Home, How it works, Features, FAQ if needed, and primary CTA. A separate Sign in link only if auth exists. No fake testimonials, user counts, pricing plans or partner logos. If CTA leads to a waitlist, label it honestly ("Join the waitlist").

Recommended landing order:

1. Header & hero
2. A real-life spending problem / story
3. Actual product preview
4. How Chillar helps (three feature narratives)
5. A concise explanation of the workflow
6. FAQ (only real questions with accurate answers)
7. Final CTA & footer

If the entire product is not available, build only the applicable sections rather than padding the page.

## 7. Desktop landing page composition

### 7.1 Header

Warm paper background, wordmark left, compact text nav right or centered-right, primary forest CTA. Content aligned with hero. Header 76–88 px high. A thin bottom rule is optional. No boxed floating glass nav, unnecessary drop shadow or gradient.

At mobile, leave logo and a clearly labeled menu button visible; expanded menu uses a paper-colored anchored panel or drawer with focus management and escape-to-close.

### 7.2 Hero — make this the visual masterpiece

Use a side-by-side editorial composition on a warm paper field. Desktop 12-column grid: headline and copy span 5–6 columns, artwork spans remaining columns. Target hero content height ~560–680 px at 1440 px viewport, adjusted to fit actual content. Hero should visually stand alone above the fold without requiring scrolling to understand the product.

Left:

- H1: "Every rupee has a story." Use a natural 2–3 line wrap, not hard-coded line breaks at all viewports.
- Lede: "Understand where your money goes, set spending limits, and make everyday spending easier to manage." Only retain capabilities that actually exist.
- Primary action: "Get started" (or the correct product action).
- Secondary link: "See how it works" with a small directional arrow; anchor to the relevant section.
- No fabricated proof points, promotional badges or tiny uppercase eyebrow.

Right:

- Large original Chillar bazaar artwork; visually weight it toward the center-right.
- Let the illustrated paper or object contours overlap one adjacent grid boundary within safe bounds for organic composition, not the readable text.
- Background may include a restrained circular engraving pattern behind the subject, faded at the edges. Use it as part of artwork rather than a separate interactive element.

Wireframe (desktop concept):

```text
+------------------------------------------------------------------+
| chillar             How it works   Features    [ Get started ]  |
|                                                                  |
| EVERY RUPEE                   +-------------------------------+  |
| HAS A STORY.                  |     ORIGINAL ILLUSTRATION     |  |
|                               |      big brass coin stack     |  |
| Understand everyday spending  |    ledger + receipt + wallet  |  |
| and see the bigger picture.   |    subtle engraved textures   |  |
|                               +-------------------------------+  |
| [ Get started ]  See how it works                                |
+------------------------------------------------------------------+
```

Mobile: headline, lede, CTA, then artwork. Art should be ~280–360 px high at common phone widths; use a crop-safe mobile equivalent. Keep action visible early. No overlap; wrap CTA labels if necessary.

### 7.3 Everyday spending narrative

Purpose: make the problem tangible, not create another feature grid.

Use an editorial ledger/receipt section with one large heading, a short contextual sentence and an illustrated list of small daily expenses, e.g. chai ₹20, commute ₹60, lunch ₹120. A clear total ₹200 visually shows how small transactions add up. Values are illustrative, explicitly identify them as an example if there is any chance of confusing them with user's data.

Desktop: two uneven columns, one large heading and one receipt-like print composition. Use restrained textured crimson or forest background on the artwork region, not red body copy. Mobile: stack.

### 7.4 Product preview

Place a realistic product screenshot or rendered app preview within a cream editorial frame. Show a real UI, be clear about any sample data, and don't mock unavailable features.

Suggested preview: monthly ₹8,450 spent, ₹12,000 budget, ₹3,550 remaining, progress bar, compact transaction list. Display these exact relationships consistently in all sample visuals. Keep the mockup readable; avoid tilted screens at impossible perspective. Allow the actual UI to demonstrate product value.

Use one larger preview instead of numerous small overlapping mockups. Do not add browser chrome that implies the preview is interactive unless it really is. CTA should link to the actual product or demo.

### 7.5 Feature storytelling

Avoid three identical feature cards with generic line icons. Instead build a rhythmic sequence of 2–3 editorial bands, alternating artwork/copy placement:

- **See where it went.** Ledger artwork, transaction categorization if available.
- **Make room for what matters.** Budget compartment artwork, limits/budget functionality if available.
- **Spot your spending patterns.** Magnifying glass artwork, analytics if available.

Each: H2 or H3, one 1–2 sentence explanation, relevant optional product link, 40–60% artwork width. Different compositions share the same illustration language. Accent panels can alternate paper, forest, and muted brass; avoid harsh transitions in every section. Shortened page option: combine the narratives into a single asymmetric layout with a dominant visual and two smaller feature rows.

### 7.6 How it works / FAQ

Only include the real onboarding workflow. For example, if manually tracking: add a transaction → choose a category → review or set a budget. Each step has a helpful visual and plain-language explanatory copy; labels must not suggest nonexistent bank automation.

FAQ uses accessible accordion buttons; native details/summary is acceptable if styling and keyboard behavior fit. Use only true questions with verified product answers. Keep 3–5 max. No marketing filler.

### 7.7 Final CTA

Strong forest or warm paper panel, heading "Small change. Big picture.", a correct next action, and one small original coin motif. This should feel like the final frame of a printed campaign, not a second hero.

### 7.8 Footer

Wordmark, useful product navigation, actual contact/support, privacy/terms links only where implemented, appropriate copyright text. No invented social media links. A restrained printed rule or small coin mark may close the composition.

---

# PART III — APPLICATION EXPERIENCE

## 8. Product design principles

The marketing site is where the folk-print identity is loud. The actual product is **an elegant, modern digital ledger**: warm canvas, forest navigation highlights, compact dark text, strong numbers, simple charts and occasional small illustrations in meaningful empty states. Never sacrifice scanning speed for decoration.

Defaults below assume a web app. If the repo is native mobile, carry visual tokens and interaction principles into native controls and respect existing navigation conventions. Preserve actual data contracts and routes.

## 9. Shell and navigation

Proposed routes, only if product supports them:

- Overview or Home
- Transactions
- Budgets
- Insights
- Settings

Desktop: persistent left side navigation ~224–248 px wide; wordmark top, vertical navigation, account/settings near bottom; active row uses soft green tint, icon + text, distinct focus ring. Main canvas with page header, filters and content. Sidebar should not consume space on narrow layouts.

Tablet: collapse to narrower rail only if labels are available through accessible names, or use drawer. Mobile: native-like bottom nav for up to four primary destinations or compact menu; keep settings accessible. Ensure spacing for OS safe areas, and never cover content or the primary action.

No duplicate top and side navigation of the same destinations. No fake notification bell or search box if nonfunctional.

## 10. Overview screen

Primary question: **How much have I spent and how much of my budget is left?**

Example at 1440 px desktop:

```text
SIDEBAR | Overview                         [ December 2026 v ]  [+ Add]
        | Monthly spending
        | +----------------------------------------------------------+
        | | ₹8,450 spent                   ₹3,550 remaining          |
        | | [============================-----------] 70.4% of budget|
        | | Monthly budget ₹12,000                                    |
        | +----------------------------------------------------------+
        | +-----------------------------+ +--------------------------+
        | | Spending by category        | | Recent transactions      |
        | | Food          ₹3,200  ----- | | Chai            -₹20     |
        | | Travel        ₹1,450  ---   | | Groceries      -₹850     |
        | | Shopping      ₹1,800  ----  | | Bus fare        -₹60     |
        | | Other         ₹2,000  ----  | | View all                 |
        | +-----------------------------+ +--------------------------+
        | [ Spending over time — chart, if supported                 ]
```

Use the same internally consistent totals for mock data: ₹3,200 + ₹1,450 + ₹1,800 + ₹2,000 = ₹8,450; remaining ₹3,550; exact ratio ~70.4%.

- Give spending and remaining budget clear labels; avoid mixing them into a single ambiguous figure.
- Use semantic text ("₹3,550 left") alongside progress bars; if overspent, display amount over limit and cap bar fill at 100% or use a clearly labeled over-limit segment.
- If no budget exists, show "Set a monthly budget" rather than 0/0 or a fabricated progress bar.
- Show category bars with values; chart is optional if there is insufficient data. No redundant numbers across five KPI cards.
- Recent transactions show merchant or description, category/date if useful, amount and direction. Include view-all if applicable.
- Mobile stacking: budget summary → recent transactions or primary urgent task → categories → trends. Reorder based on actual use cases, not simply shrinking desktop.

## 11. Transactions screen

Header "Transactions", date range, category filter, search when supported, and primary add button. Display transaction rows with:

- Date/time or date grouping
- Description/merchant
- Category
- Amount, right aligned with explicit income/expense sign or label
- Edit/delete action menu when supported

Desktop: semantic table with pagination or accessible paginated list. Mobile: compact list, description/date left and amount right, category secondary. Avoid forcing a 900 px table into phone view. Filters may collapse into a drawer with Apply/Clear buttons; display active filters and result count.

Add/edit transaction form:

- amount (decimal input, currency clearly labeled)
- type if income is supported
- category, date, description
- save and cancel
- errors adjacent to fields, persist entered values on unsuccessful save
- prevent duplicate submissions and reflect pending state

Use existing decimal/money model; never change financial arithmetic for aesthetic reasons. Format values with the existing locale or Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}). Handle zero, negative, large values and decimals.

## 12. Budget screen

Month selector, total budget, spent and remaining summary. Proposed category limits only if supported. Show an appropriate semantic progress state; thresholds in demo: normal under 80%, approaching 80–99%, at limit/over at 100%+. These thresholds are design proposals, not business rules. Do not hide over-limit amounts or shame the user.

Allow setting/editing real limits with a clear confirmation; don't imply that external payments are blocked unless the product actually enforces that behavior. If budget is informational, say "Spending limit" or "Budget" without making enforcement claims.

## 13. Insights screen

Show actual trends without fake precision. Primary visuals:

- Spending over time: line or bar chart with visible axes/units, appropriate time interval and labeled totals.
- Category breakdown: horizontal bars ranked by amount; prefer this over a many-slice donut for readability.
- Comparison between periods, only if data exists, with clear date range and calculation.

Charts use restrained semantic palette, low-contrast gridlines, readable labels and hover/focus/accessible alternatives. Avoid decorative sparkline grids, 3D pie charts, animations that obscure data, and red/green as the sole meaning. If values are estimated, label as such. If only one period exists, do not invent comparisons.

## 14. Settings and onboarding

Use focused forms with titled groups, conventional input patterns and no large ornamental panels. Include privacy options only if implemented; describe access/storage facts accurately.

Onboarding, if needed: a compact sequence leading to first useful state, e.g. set currency/preferences, set budget if desired, record first transaction. Allow skip where sensible. Avoid requesting permissions until necessary and make purpose clear. Do not make sign up/onboarding a five-step decorative slideshow.

## 15. States and feedback

Every real data surface should account for:

- Loading: quiet skeletons approximating actual layout with accessible status; no indefinite fake loading.
- First use: one small illustration plus a concrete next step.
- Empty search/filter: clear filters, no result claim until loaded.
- Error: concise explanation and retry; keep existing data/inputs where possible.
- Offline/unavailable: honest status when applicable; do not pretend operations succeeded.
- Destructive action: clear consequence, confirmation or undo where technically safe.
- Success: inline update or concise toast; do not rely on toast alone for essential information.
- Long strings, large amounts, zero budgets, missing categories, partial data and over-budget state.

Sample empty state: "No transactions yet" / "Add your first transaction to start seeing where your money goes." / Add transaction.

---

# PART IV — COMPONENT SYSTEM & MOTION

## 16. Components

| Component           | Specification                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primary button      | Forest bg, paper/white text, 44–48 px minimum height, 16–20 px horizontal padding, 6 px radius; hover darkens, active compresses subtly; visible focus |
| Secondary button    | Transparent or surface bg, 1 px ink/line border, ink text; same height                                                                                 |
| Text link           | Underline on hover or persistent for meaningful inline links; no invisible interaction                                                                 |
| Destructive button  | danger color, descriptive text; explicit confirmation when needed                                                                                      |
| Input               | Surface bg, 1 px border, 44–48 px min height, label above, helper/error text below; focus ring                                                         |
| Panel               | Surface bg, modest radius, 1 px subtle border, padding 16–24 px; minimal shadows                                                                       |
| App navigation item | Icon plus text, 44 px target, active state distinct in color/shape and aria-current                                                                    |
| Filter chip         | 32–40 px visual height with adequate hit area; selected style and accessible pressed state                                                             |
| Status chip         | Use for genuine semantic status only; text and color, not decorative badges                                                                            |
| Progress bar        | 8–12 px high, labeled value, semantic color, rounded edges, sensible overflow behavior                                                                 |
| Receipt panel       | Marketing-only, paper-like graphic with simple rules, subtotal/total and accessible text                                                               |
| Dialog/drawer       | Escape close, focus trap and return, scroll-safe, title/description, visible close button                                                              |
| Icon                | Consistent line icon family e.g. Lucide where available, 18–24 px; custom brand art separate                                                           |
| Table/list          | Readable header, 12–16 px cell padding, row separators, numeric alignment; keyboard-accessible controls                                                |

Interactive states: base, hover, focus-visible, active, disabled, pending, error, selected. Use HTML buttons/links and correct semantics; never make clickable divs behave as unlabelled pseudo-controls. Keep button styles consistent across application.

## 17. Motion design

Motion is a supporting layer, not the product itself.

| Interaction         | Duration         | Behavior                                                                          |
| ------------------- | ---------------- | --------------------------------------------------------------------------------- |
| Button hover/active | 120–180 ms       | Color and subtle 1–2 px shift; only selected landing CTA can depress print shadow |
| Links/filters       | 120–180 ms       | Color, underline, selection transition                                            |
| Dialog/menu         | 180–240 ms       | Opacity + small transform; no overshoot                                           |
| Landing entry       | 400–650 ms       | One-time fade + 8–16 px rise, stagger only related elements                       |
| Hero art            | 6–10 s, optional | Very gentle single-layer float or rotation; never prevent reading or interaction  |
| Section art reveal  | 350–500 ms       | Reveal as viewport enters; remain visible afterward                               |
| Budget progress     | 300–500 ms       | Animate from existing value to updated value                                      |
| Charts              | 250–400 ms       | Minimal transition, don't replay each time user scrolls                           |

Use CSS transitions/keyframes for basic effects. If the repository already uses an animation library, reuse it; otherwise add one only for meaningful complex choreography. Avoid scroll hijacking, custom cursor replacement, excessive parallax, autoplay video, expensive full-screen particles, layout-shifting animations. Main text and controls must work without animation JavaScript. Under prefers-reduced-motion, remove nonessential animation, scroll choreography and background effects; show final content immediately.

## 18. Responsive behavior

Test at widths 320, 390, 768, 1024, 1280 and 1440 px (and 1920 if feasible). Breakpoints are proposals; adapt to content first:

- <640 px: 4-column grid, 16 px app / 20 px marketing gutter, stack hero and editorial bands; mobile nav; card content wraps; minimum 44 px touch targets.
- 640–1023 px: 8 columns and 24 px gutters; show only side-by-side compositions that maintain legibility; adapt sidebar.
- ≥1024 px: 12 columns, 32+ px gutters, desktop shell, larger hero art.
- ≥1440 px: cap content width; let paper field extend, not text line lengths.

Never assume viewport height is fixed. Avoid horizontal document overflow. Use aspect ratios, intrinsic dimensions and responsive image sources. Test long words, device safe areas, landscape orientation, touch and keyboard. Avoid scaling whole interfaces with transform.

## 19. Accessibility and performance

- Target WCAG 2.2 AA for relevant criteria; minimum 4.5:1 contrast normal text, 3:1 large text and interactive boundaries where applicable. Verify final pairs.
- Maintain clear heading order, landmarks, skip link, visible keyboard focus, proper element labels, form errors and screen-reader text for charts.
- Meaningful artwork receives concise alt text; decorative texture and duplicate art use empty alt or aria-hidden. Never put essential product information solely in an image.
- Don't rely on color, hover, animation, or visual position alone to communicate status.
- Verify text zoom to 200% and reduced-motion settings.
- Prefer static optimized artwork over JS-driven canvas for hero. Lazy-load below-fold illustrations. Preload at most essential hero/critical font assets; size assets appropriately and reserve dimensions.
- Targets for deployed real-user performance: LCP ≤2.5 s, CLS ≤0.1, INP ≤200 ms at p75 where measurable. Development builds and test hardware vary; report measurements honestly rather than claiming these targets were achieved.
- Limit client-side JS and bundle additions. Ensure the view is usable on moderate mobile devices and slower connections.

---

# PART V — IMPLEMENTATION CONTRACT FOR CLAUDE

## 20. Start with repository inspection

1. Identify existing framework, styling solution, routing, dependencies, components, design tokens, feature scope and conventions.
2. Identify real product mechanics, data contracts, mocked data, auth and API integration. Never modify the backend or storage semantics merely to achieve a UI look.
3. Map the actual screens to this spec, identifying any proposed features that should be omitted.
4. Reuse sound existing components and dependencies. Do not migrate framework or install unnecessary packages. If greenfield web build, recommended stack is React/TypeScript (Next.js if already selected), CSS variables + CSS/Tailwind as appropriate, Lucide for UI icons, an accessible chart library only if necessary.
5. Present a concise implementation plan if broad changes are required; then implement coherent slices rather than dumping disconnected screens.

### 20.1 Example project structure (adapt, do not force)

```text
src/
  app/               # existing route structure
  components/
    brand/           # Wordmark, HeroArtwork, ReceiptStory
    marketing/       # Header, Hero, FeatureStory, ProductPreview, Footer
    ui/              # Button, Input, Dialog, Panel, FilterChip
    finance/         # CurrencyAmount, BudgetProgress, TransactionList
    charts/          # reusable accessible chart wrappers if needed
  styles/            # design tokens, global type, grain/motion utilities
  lib/               # existing locale/format helpers, utilities
public/
  brand/             # original optimized illustration assets
  fonts/             # only required local licensed fonts if appropriate
```

Keep business data separate from art and UI. Typed components, semantic HTML, responsive CSS, reusable tokens, no repeated hard-coded colors. Keep visual theme in tokens rather than Tailwind arbitrary classes scattered indiscriminately. Preserve established accessibility patterns.

### 20.2 Build sequence and deliverables

**Phase A — signature art direction:** establish tokens, typography, logo treatment, original hero artwork assets, hero and header. Verify desktop/mobile hero composition before multiplying components.

**Phase B — landing story:** build the receipt narrative, real product preview, feature narratives, applicable FAQ and footer. Ensure every actionable CTA and nav link works or honestly reflects available routes.

**Phase C — app:** apply shell, components, first screen and actual applicable product flows. Build all meaningful data states, not just a happy-path static mockup.

**Phase D — quality pass:** keyboard and screen-reader checks, layout at breakpoint widths, reduced motion, real data cases, links/forms, assets/contrast/performance. Run repo's existing build, lint and tests. Add focused tests where suitable and report failures truthfully.

### 20.3 Do not do these

- No generic AI-generated SaaS layout with gradient blobs, purple glassmorphism, excessive shadows, or a sea of interchangeable Bento cards.
- No black-and-gold luxury bank aesthetic; no casino or crypto trading look.
- No overdecorated Indian festival theme, stereotype, ornamental heading on every card, arbitrary symbols or copied currency art.
- Do not copy Grass, Sentry, CRED, Paper Boat or any existing site pixel-for-pixel, reuse their visual assets, or mimic their exact hero composition.
- No stock financial hero photo when a strong original illustration is appropriate.
- No placeholder text, decorative microcopy, fake scores, fake user counts, fake product claim, empty links, unimplemented interactions or fabricated API data presented as real.
- No needless dependency, new framework, backend change, fabricated bank connection, financial recommendation or automatic payment blocking implication.
- Do not indiscriminately make the landing page look like an application screen or the application screen look like a vintage poster.

## 21. Definition of done

Review the actual rendered UI, not merely the source code.

- [ ] An original, recognizable Indian print-inspired identity is visible in a single desktop and mobile screenshot.
- [ ] Hero has one focal illustration, legible product promise, clear CTA and generous negative space.
- [ ] Wordmark, palette and typography have consistent hierarchy; no unrelated graphic styles.
- [ ] Content describes only actual product capabilities and the correct action.
- [ ] No copied assets, recognizable existing brand layouts, legal marks or invented endorsements.
- [ ] Marketing artwork has coherent motifs, ink weight, palette, grain and optimized files.
- [ ] App reads as a modern ledger with fast scanning, meaningful transaction/budget states and accurate formatting.
- [ ] Actual forms, links, navigation, filters and dialogs behave correctly; no inert demo controls presented as real.
- [ ] Data-dependent states and demo-vs-real labeling are accurate.
- [ ] Screen widths 320, 390, 768, 1024, 1280 and 1440 tested; no unintended overflow, overlap or clipping.
- [ ] 200% zoom, keyboard/focus, touch, contrast, and reduced motion tested.
- [ ] Build/lint/tests run; outstanding problems documented rather than hidden.
- [ ] Final response includes changed files, what was built, verification results and remaining visual/product assumptions.

## 22. Final taste check

If someone removed the Chillar wordmark, would the site still look like it came from a distinct brand? Does it feel like original Indian visual storytelling rather than a color theme? Can a first-time visitor understand what the product does in five seconds? Can someone who uses it daily read their spending in two seconds?

If not, simplify the UI, strengthen the main illustration, improve typography, and remove decorative elements that do not serve the experience. Do not add more design tricks.

**Design benchmark: a crafted Indian print campaign on the outside; a precise digital ledger on the inside.**
