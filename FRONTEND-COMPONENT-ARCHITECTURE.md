# Frontend component architecture — the Nuxt UI v4 migration playbook

**Purpose.** This is the working playbook for migrating any backoffice (or frontoffice)
screen onto **Nuxt UI v4**. Everything below is decided — a migrating agent should not
re-open any of it. Follow the mapping table, the four conventions, and the keep-list;
where a mapping is marked *documented-only*, expect to be the first to prove it (and update
this doc's "proven" column when you do).

The foundation is already in the repo:

- **Nuxt UI v4 runs in both Vite + Vue SPAs** (`apps/backoffice`, `apps/app`) — no Nuxt
  runtime. Four wiring points per app (Vite plugin · CSS entry · vue-plugin · `<UApp>`).
- **The brand is themed into it** — `packages/ui/src/nuxt-ui-theme.css` maps our
  warm-neutral + herb-green `tokens.css` onto Nuxt UI's `--ui-*` vars, light + dark.
- **Icons are one system** — `UIcon` over bundled Iconify (`i-ri-*` + `i-lucide-*`).
- **Two reference screens are built** on all of the above — the **app shell** (`AdminShell`)
  and **`ProductSheet`** — checked in both themes. They are the proof this doc generalises
  from.

> **Scope.** This doc is the *how* of a screen migration. Which screens remain, and the
> order, is the follow-on migration effort. This is a
> re-platform onto the **same** validated brand and layout: **if a migrated screen looks
> different, that's a bug, not a redesign.**

---

## 1. The mapping table — hand-rolled → `U*`

Every standard UI element has a Nuxt UI replacement. Stop hand-rolling them. The
**Proven** column says whether a real, signed-off screen already exercises the mapping
(safe to copy) or whether it is documented-only (you're the first — prove it, then flip the
column).

| Hand-rolled thing (where it lives today) | → Nuxt UI | Proven by |
|---|---|---|
| `Button` / `.btn .btn-primary` (everywhere) | `UButton` | ✅ shell + ProductSheet |
| text input, `.cell-input` | `UInput` | ✅ ProductSheet |
| euro input `.input-euro` | `UInput` + `#leading` `€` slot | ✅ ProductSheet |
| numeric stepper `−/＋` | `UInputNumber` | ✅ ProductSheet |
| `Textarea` | `UTextarea` | ⬜ documented |
| `Select`, native `<select>` | `USelect` | ✅ ProductSheet |
| category autocomplete, zone-select combobox | `UInputMenu` / `USelectMenu` | ⬜ documented — **first target** |
| `ToggleRow`, all `role="switch"` | `USwitch` | ✅ ProductSheet |
| checkboxes `.head-check` / `.row-check` | `UCheckbox` | ⬜ documented |
| `SegControl`, CollectionDetail tabs | `UTabs` (`variant="link"`) | ⬜ documented |
| `SchemaFieldRow` collapsible | `UAccordion` / `UCollapsible` | ⬜ documented |
| row context menu, all `⋯` menus | `UDropdownMenu` / `UContextMenu` | ⬜ documented — **first target** |
| status pills, filter chips, `stateBadge()` | `UBadge` / `UChip` | ✅ ProductSheet (`UBadge`) |
| `.card` / `.preview-card` | `UCard` | ✅ ProductSheet |
| `DataTable`, products-grid chrome | `UTable` (↔ TanStack Table) | ⬜ documented — **first target** |
| `.flash` / `.toast` (3 hand-rolled copies) | `useToast()` | ✅ ProductSheet + shell |
| native `title=` tooltips | `UTooltip` | ⬜ documented (kbd tooltips live via `<UApp>`) |
| topbar breadcrumb | `UBreadcrumb` | ⬜ documented (shell uses a plain title today) |
| `.save-error` banner | `UAlert` | ✅ ProductSheet |
| `FormField` + `RecordForm` | `UFormField` + `UForm` | ✅ ProductSheet |
| product colour-swatch picker | **stays bespoke** (see keep-list) — *not* `UColorPicker` | ✅ ProductSheet |
| bulk-action bar, floor toolbar | `UButtonGroup` + layout | ⬜ documented |
| background-image upload | `UFileUpload` | ⬜ documented |
| **AdminShell** sidebar + topbar | `UDashboardGroup/Sidebar/Panel/Navbar` | ✅ shell |
| topbar search box | `UDashboardSearch` / `UCommandPalette` | ✅ shell |
| grouped nav | `UNavigationMenu` (one per nav group) | ✅ shell |

**Guiding rule:** reach for a `U*` component before hand-rolling **anything**,
including the ex-Pro catalog (`UPage*`, `UForm`, `UTable`, `UStepper`, `USlideover`,
`UContextMenu`, `UCommandPalette`). Hand-roll only the bespoke domain widgets in §6.

---

## 2. Convention — `@repo/ui` boundary: **direct-consume**

`@repo/ui` is the shared **design system**, *not* a
component API. There is **no wrapper layer** (`<PButton>` → `<UButton>` was rejected — pure
indirection over a library we chose to adopt fully).

**The rule:**

> **Import `U*` directly. Reach into `@repo/ui` only for the theme, shared presets, and
> bespoke composites (§6).**

`U*` components are **auto-imported** by the Nuxt UI Vite plugin — no import line at all:

```vue
<script setup lang="ts">
// No import for UButton/UInput/UForm/… — the Nuxt UI Vite plugin auto-imports them,
// and generates components.d.ts / auto-imports.d.ts so vue-tsc sees the types.
import { useProductSheet } from "./view-models/useProductSheet";
</script>

<template>
  <UForm :state="draft" @submit="onSave">
    <UFormField label="Nombre"><UInput v-model="draft.name" class="w-full" /></UFormField>
    <UButton type="submit" :loading="saving">Guardar</UButton>
  </UForm>
</template>
```

What `@repo/ui` *does* own:

- **Theme** — `@repo/ui/tokens.css` + `@repo/ui/nuxt-ui-theme.css` (both imported in `main.ts`).
- **Shared brand presets** — component defaults every app inherits (e.g. tabs = `link`
  variant). Wire via Nuxt UI `app.config`/`ui`, as a shared `@repo/ui` config module, when a
  screen first needs an app-wide default (not yet built — see §4).
- **Bespoke composites** — the keep-list widgets (§6) with no `U*` equivalent. Default home
  is `@repo/ui` so both SPAs share one copy; truly app-only widgets may stay local.
- **NOT** standard-component wrappers.

> The 10 old hand-rolled primitives in `packages/ui` are **dead code**
> (to be deleted). Do not import or revive them.

---

## 3. Convention — theming: brand via tokens, not `ui` props

A component gets the Posvale brand **automatically** — you write
plain `U*` and it renders warm-neutral + herb-green in the active theme.

**How it works (don't fight it):**

- `nuxt-ui-theme.css` re-points Nuxt UI's colour ramps (`--ui-color-primary-*` → herb-green,
  `--ui-color-neutral-*` → warm neutrals) and the semantic surface/text/border vars
  (`--ui-*`) to the exact `tokens.css` values, **per theme**.
- **Light/dark rides the existing `[data-theme]` mechanism** — the same toggle as
  `tokens.css`, **not** Nuxt UI's `.dark` class. `lib/theme.ts` is untouched. (Safe because
  Nuxt UI v4 reads colour only from `--ui-*`; its only `dark:` utilities are visibility.)

**The rules:**

- ✅ **Do nothing** for brand colour — it's inherited. Use semantic `color` props
  (`color="primary" | "neutral" | "error" | "warning"`) and variants
  (`solid | soft | subtle | outline | ghost | link`); they resolve to the brand.
- ✅ Use `color="error"` for destructive/86 controls, `color="warning"` for warnings —
  those map to `--danger` / `--warn`. (`success` / `info` / `secondary` are still Nuxt
  defaults; no brand token exists yet — flag if a screen needs one.)
- 🚫 **Do not** hardcode hex, and **do not** reach for per-component `:ui` overrides to
  restyle — if a component looks wrong, the fix is a token mapping in `nuxt-ui-theme.css`
  (shared, one place), not a local override.
- ⚠️ `:ui` prop is for **structural** one-offs only (e.g. the shell tints its sidebar to
  `--sidebar` via `:ui.root`, sizes the navbar). Not for colour/brand.
- **Radius stays Nuxt default** (0.25rem), the less rounded look. Don't override
  `--ui-radius`.
- An app-wide component default (like tabs = `link`) belongs in the shared `app.config`
  presets layer (§2), **not** repeated per-screen or as a CSS hack.

---

## 4. Convention — icons: one system, `UIcon` over Iconify

The three old systems (Remix **font** `<i class="ri-*">` · emoji ·
inline `<svg>`) collapse to **one**: `UIcon` / any component's `icon` prop, over Iconify,
**bundled offline**.

**The rules:**

- Every icon is an Iconify name `i-<collection>-<name>`, rendered by
  `<UIcon name="i-lucide-check" />` or a component's `icon` / `leading-icon` /
  `trailing-icon` / `useToast({ icon })` prop. **No** `<i class="ri-*">`, **no** emoji-as-icon,
  **no** one-off inline `<svg>` for standard glyphs.
- **Collections: `ri` + `lucide`** (both installed, both bundled):
  - **`lucide`** for **chrome / nav / component defaults** — Nuxt UI's own 44 defaults are
    `i-lucide-*`, so this keeps built-ins consistent. Prefer lucide for close/check/chevron
    (`i-lucide-x`, `i-lucide-check`, `i-lucide-chevron-*`).
  - **`ri`** (Remix) for the existing domain icons — `ri-X` → `i-ri-X` is a pure prefix
    change. The schema editor's field-type icons stay Remix.
- **Bundling is automatic.** `ui({ icon: { clientBundle: { scan: true } } })` in each
  `vite.config.ts` scans source for `i-*` usages and inlines the SVG bodies offline — no
  runtime fetch. As you migrate a screen its icons bundle themselves.
- **Guardrail:** an `i-*` name from an **un-installed** collection **fails the build**. Need
  a third collection? `pnpm --filter <app> add -D @iconify-json/<set>` first.

**Migration mechanics:**

- **Remix font** — `<i class="ri-X">` → `<UIcon name="i-ri-X" />` (near-1:1; the schema
  editor's `FieldTypeMeta.ri` values become `i-ri-*`).
- **Emoji nav** (`lib/nav.ts`) — already swapped to `i-lucide-*` (done in the shell build).
- **Inline SVG / stray emoji** — e.g. `EyeIcon.vue` → delete the component, use
  `<UIcon :name="off ? 'i-lucide-eye-off' : 'i-lucide-eye'" />`; `✓`→`i-lucide-check`,
  `✕`→`i-lucide-x`, `⚠`→`i-lucide-triangle-alert`, `🗑`→`i-lucide-trash-2`.
- **Payoff:** once the schema editor drops its `ri-*` font usages, remove `remixicon` (the
  dep + its `main.ts` import) — today it ships ~1.3 MB fonts + a 3 MB sprite for icons the
  bundler now inlines individually.

**Not icons — stay bespoke SVG:** transform handles / resize dots / rotate handle / marquee
on the Designer + ScreenDesigner canvases, and `ZoneRegion` outlines. Those are geometry,
not glyphs — they re-skin on tokens (§6), they don't become `UIcon`.

---

## 5. Convention — Tailwind utilities vs `<style scoped>`

Tailwind v4 arrived with Nuxt UI; both apps have utilities available.

**The rule — draw the line at the component boundary:**

| Use | For |
|---|---|
| **Tailwind utility classes** (inline `class="…"`) | Layout & spacing **glue around `U*` components** — widths, gaps, grid/flex, alignment. This is the idiomatic Nuxt UI style; the reference screens use it (`class="w-full"`, `class="span"`, `class="gap-3"`). Keep it inline; don't invent scoped classes for one-off spacing. |
| **`<style scoped>` on `tokens.css` / `--ui-*` vars** | The **bespoke domain widgets** (§6) and genuinely custom chrome (e.g. the shell's group-heading, `.topbar-extra`, the `€` `.lead-sym`). These re-skin by referencing the shared CSS vars — that's *how* a keep-list widget stays on-brand without a `U*`. |

**Rules of thumb:**

- Migrating a standard screen → you should be writing almost no CSS: `U*` + utility glue.
- A bespoke widget's `<style scoped>` must reference `tokens.css` / `--ui-*` vars, **never
  hardcode colour** — that's what keeps it re-skinning with the theme.
- Don't reach for arbitrary-value utilities to override a `U*` component's internals; if the
  look is wrong, fix the token map (§3) or accept the default.

---

## 6. The bespoke keep-list — widgets that stay custom

These have **no `U*` equivalent**. They **compose `U*` controls inside** but keep their
bespoke shell, and re-skin on the shared tokens (§5). Do **not** try to replace them.

- **Floor `Designer`** — canvas + transform handles + marquee + align/distribute toolbars.
- **`ScreenDesigner`** — canvas + zone previews (`TopBarZone` / `CategoryRailZone` /
  `ProductGridZone` / `OrderPanelZone`) + `ZoneRegion` + `ActionSlotButtons`.
- **`ZoneTree`** and property **`Inspector`** panels.
- **Modifier-group / portion builder** (ProductSheet) — the builder *shell* is bespoke; its
  controls are `U*`.
- **Live TPV tile preview** (ProductSheet) — renders the product exactly as the POS button.
- **Spreadsheet inline-edit product grid** (ProductsList) — the grid *chrome* around the
  cells is bespoke; individual cell editors are `U*` (and the table itself may sit on
  `UTable` — see §7).
- **`CrudScreen` / `CrudFields`** generic renderer and **`DefaultValueInput`** — they render
  `U*` per field type but the generic engine is bespoke.

**Keep-list rule — fixed-palette pickers stay bespoke.** The product colour picker offers a
**fixed 6-colour brand palette + "sin color"**, so it is **not** `UColorPicker` (which is
free-form colour — converting it would change behaviour, and "any redesign is a bug").
Generalise: any fixed-choice picker with a bounded set stays a bespoke
swatch/radio composite, not the free-form `U*`.

---

## 7. Proven vs documented-only — where to start the follow-on migration

**Proven** — built on a real, signed-off screen; copy the pattern with confidence:

- **Shell substrate (05):** `UDashboardGroup` (`unit="px"`) · `UDashboardSidebar`
  (pinned 236px, collapsible to a 64px icon rail) · `UDashboardPanel` / `UDashboardNavbar` ·
  `UNavigationMenu` (one per nav group, `auto` badges, vue-router active) ·
  `UDashboardSearch` ⌘K command palette · `<UApp>` at root · lucide nav chrome. Preserved
  seams: theme toggle, breadcrumb, `#topbar-extra` teleport, the kept compact filter box.
- **Form screen (06 — ProductSheet):** `UForm` (`:state` + `@submit`) · `UFormField`
  (`label`, `help`) · `UInput` (+ `#leading` `€` slot) · `UInputNumber` · `USelect` ·
  `USwitch` (`color="error"` for 86) · `UButton` (submit, square-ghost reorder, allergen
  toggles) · `UCard` (section frames) · `UBadge` · `UAlert` (`variant="subtle"`) ·
  `useToast()` · `i-lucide-*` icons. Kept bespoke: TPV tile preview, modifier-group builder
  shell, fixed-palette swatch picker.

**Documented-only** — mapped here but not yet built. These are the **first targets** of the
follow-on migration (each will *prove* its mapping — then flip its row in §1 to ✅):

1. **`UTable`** — the ProductsList spreadsheet grid. The biggest unknown: reconcile `UTable`
   with the **TanStack Table / Query** data stack (Nuxt UI bundles `@tanstack/vue-table`).
   Resolve this one first.
2. **`UContextMenu`** — the ProductsList row `⋯` menu.
3. **`UInputMenu` / `USelectMenu`** — the category autocomplete and the floor zone combobox.
4. **`UTabs`** (`variant="link"`) — CollectionDetail / `SegControl` in the schema editor.
5. **`UAccordion` / `UCollapsible`** — `SchemaFieldRow`.
6. **`UCheckbox`, `UDropdownMenu`, `UTextarea`, `UBreadcrumb`, `UButtonGroup`,
   `UFileUpload`, `UTooltip`** — appear across ProductsList, the schema editor, and Designer
   chrome; low-risk, prove opportunistically as their screens migrate.

> **No silent gaps.** Every standard element in §1 is either proven or listed above. If you
> hit a hand-rolled element not in §1, add a row (with its `U*` mapping and a ⬜) rather than
> re-hand-rolling it.

---

## Setup reference (already in the repo — don't redo)

Per app, the four wiring points:

1. `vite.config.ts` — `ui({ icon: { clientBundle: { scan: true } } })` after `vue()`.
2. `src/assets/nuxt-ui.css` — `@import "tailwindcss"; @import "@nuxt/ui";`.
3. `main.ts` — `.use(uiVuePlugin)`; import `nuxt-ui.css` **then** `@repo/ui/tokens.css` +
   `@repo/ui/nuxt-ui-theme.css` (brand tokens win on overlap).
4. `<UApp>` at the App root — hosts toast / palette / slideover / tooltip portals.

**Versions:** `@nuxt/ui@^4.10.0` (Sept-2025 unified MIT release, all 125+ ex-Pro
components), `tailwindcss@^4`. Run `pnpm dev`/`build` once before `check-types` so the
generated `components.d.ts` / `auto-imports.d.ts` exist for `vue-tsc`.
