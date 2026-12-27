# KLEAD — UI Review

**Audited:** 2026-06-18
**Baseline:** Abstract 6-pillar standards (no UI-SPEC.md present)
**Screenshots:** Not captured — no dev server detected at localhost:3000 or :5173
**Registry audit:** No shadcn (components.json absent) — skipped

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | CTAs are Portuguese and action-specific; destructive flows use browser `confirm()` with raw technical strings |
| 2. Visuals | 2/4 | Severe theme collision — dark panels (`#0E0E18`, `#3D0A00`) injected into a light warm cream UI; no nav header on home page; icon-only delete button missing visible label |
| 3. Color | 2/4 | 1,596 hardcoded hex literals, zero Tailwind tokens; rogue accent colors (`#A78BFA`, `#1A237E`, `#252535`, `#1ea855`) outside declared palette; `#CC3300` used on 95 background instances alone |
| 4. Typography | 3/4 | 7 distinct size steps in use (xs through 3xl); arbitrary pixel sizes `text-[9px]`, `text-[10px]`, `text-[11px]`, `text-[12px]` create an uncontrolled micro-type tier |
| 5. Spacing | 3/4 | Standard Tailwind scale is generally followed; arbitrary bracket values appear in CRM/assignments pages; no critical breakdowns in the core audited files |
| 6. Experience Design | 2/4 | All destructive actions use `window.confirm()` (unstyled browser modal); zero `aria-label` attributes found across all TSX files; no `ErrorBoundary` component; loading covered; empty states partially covered |

**Overall: 15/24**

---

## Top 3 Priority Fixes

1. **BLOCKER — Rogue hover color on credentials modal close button** (`app/instances/[id]/page.tsx:365`) — `hover:bg-[#1ea855]` (WhatsApp green variant) on a primary red `bg-[#CC3300]` button. On hover the button turns green, breaking the red brand identity and confusing users about whether clicking closes or activates something. Fix: change to `hover:bg-[#991F00]`.

2. **WARNING — Dark card panels inside a light-mode shell** — Multiple sections inject dark backgrounds (`bg-[#0E0E18]`, `bg-[#3D0A00]`, `bg-[#2D0A0A]`) directly into what is declared as a warm cream UI (`bg-[#F0EDE8]`). The EvolutionInstanceCard on `page.tsx:188,197,207` wraps light inputs inside a dark `bg-[#0E0E18]` container with no transition. The credential modal and tooltip `HelpField` at `page.tsx:109` similarly use dark deep-red (`#3D0A00`) that conflicts with the surrounding card color. The app reads as two half-finished themes rather than one intentional design. Fix: decide on one mode (light warm OR dark) and eliminate the stranded opposite-mode panels, OR use a documented "code block" surface token that makes dark panels a deliberate role, not a spillover.

3. **WARNING — Zero ARIA attributes across all components** — `grep -rn "aria-label"` returns 0 matches in all TSX files. Icon-only buttons (delete instance `✕` on `page.tsx:480`, close modal `✕` on `page.tsx:308`, mic toggle) have no `title` backup that works with screen readers (the `title` attribute on the delete button at line 484 is correct but not aria-compliant). All tab buttons in the instance dashboard lack `role="tab"` and `aria-selected`. Fix: add `aria-label` to every icon-only interactive element; add `role="tablist"` / `role="tab"` / `aria-selected` to the tab strip.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

**Passing:** All primary CTAs are Portuguese and contextual — "Aprovar e iniciar", "Salvar e validar Evolution", "Abrir disparador", "Criar primeira instância". No raw "Submit" or "OK" buttons found in the main UI. Error messages are specific and user-friendly ("Não foi possível carregar as credenciais da Evolution.").

**Issues:**

- **WARNING** `page.tsx:329` (home) and `inbox/page.tsx:145,159`, `instances/[id]/page.tsx:1264,1387,2365`: All destructive confirmations use `window.confirm()` with technical strings visible in the raw browser chrome. Example: `"Limpar contatos, logs, fila, progresso e conversas do SDR Inbox?\n\nOs prompts e contexto da campanha serão mantidos."` This is functionally adequate but visually inconsistent — the browser dialog uses system fonts and has no brand styling. Recommendation: replace with a lightweight in-page confirmation component.

- **WARNING** `instances/[id]/page.tsx:811`: Default tab on load is `"contexto"` but the CLAUDE.md spec says the default tab is Teste (`① Teste`). The tab variable initializes to `"contexto"`, not `"teste"`. This means returning users land on Contexto, not the declared primary tab.

- **MINOR** `page.tsx:468,469` (WhatsApp status): `"WA ?"` displayed when state is unknown — unclear to non-technical users. Suggest "WA Verificando" or "WA Desconectado".

### Pillar 2: Visuals (2/4)

**Issues:**

- **BLOCKER (visual)** Theme collision: The application shell is declared as a warm cream light theme (`bg-[#F0EDE8]`, `bg-[#E8E4DF]`). However, multiple components inject dark-mode surfaces inline:
  - `EvolutionInstanceCard` (home `page.tsx:188,197,207`): three input wrapper divs use `bg-[#0E0E18]` (near-black) to wrap cream inputs — the inputs appear suspended in dark boxes.
  - `HelpField` tooltip (`instances/[id]/page.tsx:109`): `bg-[#3D0A00]` tooltip background is correct contextually (dark popup), but the surrounding card context is light, making the toggle jarring.
  - `STATUS_COLOR` in the instance page uses dark tinted backgrounds (`bg-[#3D0A00]`, `bg-[#2D0A0A]`) while the home page uses light tinted equivalents (`bg-[#FDE8E4]`, `bg-[#FEE2E2]`) for the same status values — two different visual languages for the same data.

- **WARNING** Home page has no top navigation header. The instance dashboard uses `PageHeaderShell` (breadcrumb + instance name), but `page.tsx` renders `<main>` directly inside a `<div className="min-h-screen bg-[#F0EDE8]">` with no persistent navigation. Users have no app-level wayfinding on the homepage.

- **WARNING** Delete instance button (`page.tsx:480`): the `✕` character button has no label in context — it appears flush with the card header with no visual affordance that it is destructive. The `title` tooltip is the only hint. Compare with the inbox delete which at least has a hover color change to `text-[#F87171]`.

- **WARNING** WhatsApp bubble in `CampaignPreviewModal` (`instances/[id]/page.tsx:723`): bubble uses `bg-[#DCF8C6]` (WhatsApp green) but then applies `text-[#F0EDE8]` (cream) to the text inside it. White/cream text on a light green bubble fails contrast — this is a readability defect for any user reviewing message previews.

- **MINOR** The `ProgressBar` and `CountdownBar` components are well-executed with animated transitions and contextual color coding. The global stats grid on the home page has clear visual hierarchy.

### Pillar 3: Color (2/4)

**Declared palette:** `#CC3300`, `#1A1410`, `#F0EDE8`, `#E8E4DF`, `#D4CFC9`, `#6B5E55`, `#25D366`

**Audit results:**

- **BLOCKER** 1,596 hardcoded hex color literals across TSX files. Zero Tailwind CSS custom properties or token references (`text-primary`, `bg-surface`, etc.) found. Every color is a magic string. Design changes require global search-and-replace with no guarantee of consistency.

- **BLOCKER** Rogue colors outside the declared palette:
  - `#A78BFA` (purple/violet) — used 9 times for `<code>` blocks in webhook URL cards (`instances/[id]/page.tsx:545,547,556,558,2394,2401,2477,2493,2540`). No purple is in the declared palette.
  - `#1A237E` (dark navy) — used for `bg-[#1A237E]` (found in bg audit). Not in palette.
  - `#252535` (dark cool slate) — used 5 times. Not in palette.
  - `#1ea855` (green) — appears as a hover state on the credentials modal close button (`instances/[id]/page.tsx:365`). This is the most egregious rogue color — it appears to be a leftover from a different product or a copy-paste error.
  - `#58A6FF`, `#3B82F6` — blue variants used for "Lead Ads" label and "Ver CRM" button. `#60A5FA` is the declared blue accent, but these are distinct hex values used interchangeably.

- **WARNING** `#CC3300` applied to 95 background instances (`bg-[#CC3300]`). The red accent is used heavily as a primary button color, status chip background, and progress bar fill across all pages. This concentration is by design for a branded SaaS but the sheer volume means the accent loses its ability to signal priority or focus.

- **WARNING** The `60/30/10` distribution is structurally present (cream base, dark text, red accent) but the dark-mode panels break the 60% base by introducing a third major "surface" color class that is neither base nor accent.

### Pillar 4: Typography (3/4)

**Font sizes in use:** `text-xs` (408 uses), `text-sm` (350), `text-base` (15), `text-lg` (32), `text-xl` (10), `text-2xl` (19), `text-3xl` (3) — 7 named Tailwind steps.

**Additional arbitrary sizes:** `text-[9px]`, `text-[10px]`, `text-[11px]`, `text-[12px]` (found across crm, assignments, instances pages) — a hidden micro-typography tier that bypasses the type scale.

**Font weights:** `font-bold` (184), `font-semibold` (277), `font-medium` (57), `font-normal` (9), `font-extrabold` (8) — 5 weights in use.

**Issues:**

- **WARNING** Arbitrary pixel sizes (`text-[9px]` through `text-[12px]`) are used extensively in the CRM and assignments pages to fit dense data into cards. This creates a de facto 5th and 6th micro-size below `text-xs`. While the density may be intentional for a data-heavy B2B tool, the arbitrary values mean these sizes are invisible to any systematic type scale enforcement.

- **WARNING** `font-extrabold` (8 uses) appears alongside `font-bold` and `font-semibold` without a clear hierarchy role. In components like the instance dashboard, all three weights appear in adjacent elements.

- **MINOR** `text-[10px] uppercase tracking-wide` is used as a label pattern in forms — this is a consistent and readable micro-label pattern, and its consistency is a positive signal.

- **PASSING** The general heading/body distinction is clear: `font-bold text-base` or `font-bold text-lg` for headings, `text-sm text-[#6B5E55]` for body/supporting text, `text-xs` for labels. The pattern reads with reasonable hierarchy in the core pages.

### Pillar 5: Spacing (3/4)

**Assessment:** The core files (`page.tsx`, `instances/[id]/page.tsx`, `new/page.tsx`, `inbox/page.tsx`) use the standard Tailwind spacing scale consistently. Card padding is `p-4` or `p-5`, gaps are `gap-2`, `gap-3`, `gap-4`. Section separators use `mb-4`, `mb-5`, `mb-6`.

**Issues:**

- **WARNING** Arbitrary spacing brackets appear in peripheral pages — `md:w-[330px]` in assignments (`app/assignments/page.tsx:531`). These are outside the audited core files but indicate a pattern of pixel overrides in denser views.

- **WARNING** `PageHeaderShell` uses `px-6 pt-6` for outer padding and `px-5 py-4` for inner, which is consistent. However, the home page `<main>` uses `px-4 sm:px-6 py-6` — a different padding rhythm than the instance dashboard which wraps in `PageHeaderShell`. This creates subtle layout width inconsistency between pages.

- **MINOR** `max-h-72` and `max-h-64` are used for scrollable alert and CAPI log panels — these are Tailwind standard values and the usage is appropriate.

- **PASSING** Grid gaps and card spacing are uniform across the home page instance cards and the stats bar. No erratic spacing patterns found in core navigation elements.

### Pillar 6: Experience Design (2/4)

**Loading states:** Present and adequate — "Carregando...", `animate-spin` spinner in campaign preview modal, `setLoading(true)/false` patterns across all async operations (74 loading-related references found). Score: Good.

**Empty states:** Partially covered — the home page has a well-designed empty state with a WhatsApp icon, heading, copy, and a primary CTA (`page.tsx:421-437`). The inbox page does not show a custom empty state when no conversation is selected (the right panel is simply blank). The contacts list has no dedicated empty state copy. Score: Partial.

**Error states:** 43 error-related references found. Individual field errors are displayed inline. However, there is no global `ErrorBoundary` component in the codebase — an unhandled JavaScript error in any component will crash the entire page with the Next.js error overlay in production. Score: Missing critical safety net.

**Issues:**

- **BLOCKER** Zero `aria-label` or `aria-describedby` attributes in any TSX file (0 matches). Icon-only interactive elements — delete button (`✕`), modal close (`✕`), mic toggle, expand/collapse arrows (`▲`/`▼`) — are completely invisible to screen readers and keyboard-only users who rely on accessible names. This is not just an accessibility defect; it also means automated testing tools cannot target these elements by purpose.

- **WARNING** All destructive confirmations (`deleteInstance`, `deleteConversation`, `clearConversations`, `resetInstance`, `clearContacts`, `disconnectWhatsapp`) use `window.confirm()`. These are synchronous browser modals that cannot be styled, cannot be cancelled with Escape reliably cross-browser, and are blocked by default in some embedded webviews. A minimum-viable inline confirmation (e.g., a two-step "click once to arm, click again to confirm" pattern) would eliminate this dependency.

- **WARNING** Tab navigation in the instance dashboard (`instances/[id]/page.tsx`) is implemented as a series of `<button>` elements with conditional rendering, but with no `role="tablist"`, `role="tab"`, or `aria-selected` attributes. Keyboard navigation between tabs requires tabbing through all buttons in sequence rather than using arrow keys as expected in a tab interface.

- **WARNING** The default tab on the instance page initializes to `"contexto"` (`page.tsx:811`) but the CLAUDE.md spec and tab order documentation declares `Teste` as `① Teste` (the primary/default tab). This is a spec deviation that sends users to a configuration screen instead of the action screen on first load.

- **MINOR** The `handleSend` in inbox uses `alert(msg)` on error (`inbox/page.tsx:139`) — a browser-native modal that breaks the styled UI in the same way as `confirm()`.

---

## Files Audited

- `E:\APPS\klead\dashboard\frontend\app\page.tsx` (home — instance list, 589 lines)
- `E:\APPS\klead\dashboard\frontend\app\instances\[id]\page.tsx` (instance dashboard, 3060 lines — read first 1179)
- `E:\APPS\klead\dashboard\frontend\app\instances\[id]\inbox\page.tsx` (inbox SDR, 200 lines sampled)
- `E:\APPS\klead\dashboard\frontend\app\instances\new\page.tsx` (new instance wizard, 150 lines sampled)
- `E:\APPS\klead\dashboard\frontend\components\PageHeaderShell.tsx`
- Grep corpus: all `app/**/*.tsx` files for class usage statistics
