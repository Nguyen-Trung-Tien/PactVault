# 05 — Design System, Animation & Anti-Scroll Specification

> **Visual Style:** *Refined Modern Minimalism + Bento Grid UI + Dark Mode Elevation* + subtle *Progressive Blur* for sticky headers and modal backdrops.  
> **Iconography Rule:** **ZERO emojis** anywhere in UI components, labels, or empty states. Use **`lucide-react`** exclusively.

---

## 1. Visual Principles & Surface Elevation

PactVault blends Legal-Tech authority with Fintech clarity:
- **Light Mode:** Crisp off-white canvas (`#F8FAFC`), pure white cards (`#FFFFFF`), `1px` hairline borders (`#E2E8F0`).
- **Dark Mode Elevation (Default / Toggleable):** Deep slate canvas (`#090D16`), elevated card surface (`#111827`), floating/popover surface (`#1E293B`), subtle `1px` hairline borders (`rgba(148, 163, 184, 0.14)`).
- **Progressive Blur:** Sticky topbars and modal overlays use `backdrop-blur-md bg-surface-0/80` with subtle bottom hairline dividers.

---

## 2. Design Tokens (Light & Dark)

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` (Level 0) | `#F8FAFC` | `#090D16` | App shell background |
| `--bg-card` (Level 1) | `#FFFFFF` | `#111827` | Bento cards, tables, panels |
| `--bg-elevated` (Level 2) | `#F1F5F9` | `#1E293B` | Modals, popovers, dropdowns |
| `--border-hairline` | `#E2E8F0` | `rgba(148, 163, 184, 0.14)` | `1px` card & divider borders |
| `--text-primary` | `#0F172A` | `#F8FAFC` | Headings, primary values |
| `--text-secondary` | `#475569` | `#94A3B8` | Labels, metadata, captions |
| `--accent-primary` | `#4F46E5` | `#6366F1` | Primary CTAs, active nav |
| `--status-escrow` | `#0284C7` | `#38BDF8` | Locked escrow funds |
| `--status-verified` | `#059669` | `#34D399` | Score >= 80, verified check-in, balanced ledger |
| `--status-risk-medium` | `#D97706` | `#FBBF24` | Medium risk, SLA warning, pending review |
| `--status-risk-high` | `#DC2626` | `#F87171` | Critical clause flaw, disputed, forfeited |

### Typography
- **UI & Headings:** `Inter` / `Geist Sans` (`font-sans`).
- **Financials, Hashes, Timers:** `JetBrains Mono` (`font-mono tabular-nums`) so VND amounts, `SHA-256` hashes, and countdowns never jitter horizontally.

---

## 3. Animation System (`motion/react`)

All animations must respect `prefers-reduced-motion` (`<MotionConfig reducedMotion="user">`).

| Preset Name | Config / Behavior | Where Used |
| :--- | :--- | :--- |
| `springSnappy` | `{ type: 'spring', stiffness: 420, damping: 32 }` | Drawers, ConfirmDialog, Popovers |
| `bentoStagger` | `staggerChildren: 0.05`, `y: 8 -> 0`, `opacity: 0 -> 1` | `/dashboard` & `/admin` Bento Grid entrance |
| `scoreGauge` | Smooth spring width/arc transition (`duration: 0.45`) | Live Clause Scanner `Pact Score (0-100)` |
| `flawPulse` | Subtle 2-cycle border ring pulse (`--status-risk-high`) | Highlighting newly detected clause flaw in Pact Studio |
| `skeletonShimmer` | CSS gradient pulse matching exact card/table row dimensions | Loading states (prevents CLS) |

---

## 4. Absolute Anti-Scroll & Responsive Laws (`360px` – `2560px`)

1. **Fixed App Shell:** Portal & Admin shells use `h-dvh overflow-hidden flex` with a single scrollable `<main className="flex-1 min-w-0 overflow-y-auto overflow-x-clip">`.
2. **Zero Horizontal Overflow:** Root `<html>` and `<body>` enforce `overflow-x-clip`. Every flex/grid child uses `min-w-0` so long hashes, URLs, or tables never push the viewport wider than `100vw`.
3. **No Double Vertical Scrollbars:** Nested panels inside pages expand naturally inside `<main>`; only `Modal` / `Drawer` overlays use internal scrolling (`max-h-[90dvh] overflow-y-auto`).
4. **Wide Tables:** `DataTable` wraps `<table>` in `w-full overflow-x-auto` inside a `min-w-0` card container, keeping horizontal scroll strictly local to the table.
5. **Responsive Breakpoints:**
   - `360px–639px` (Mobile): 1-column Bento stack, bottom/slide-over nav drawer, stacked Pact Studio (Editor above Scanner).
   - `640px–1023px` (Tablet): 2-column Bento grid, collapsible sidebar.
   - `1024px–2560px` (Desktop / Ultrawide): `max-w-[1440px]` centered container, 4-column Bento grid, side-by-side Split-Pane Pact Studio, 3-column Arbitration War Room.

---

## 5. Three-Tier Reusable Component Architecture

1. **`components/ui/` (Primitives):**
   `Button`, `Card`, `Input`, `Textarea`, `Select`, `Badge`, `Dialog`, `Drawer`, `Tabs`, `Tooltip`, `Skeleton`, `Toast`.
2. **`components/shared/` (Cross-Domain Composed Blocks):**
   - `PageHeader` (Title, subtitle, breadcrumbs, primary action slot)
   - `DataTable` (Typed columns, server pagination, `nuqs` sort/filter, skeleton & empty states)
   - `ConfirmDialog` + `useConfirm()` hook (Supports mandatory reason input for Arbitration/Admin actions)
   - `FormModal` (React Hook Form + Zod + pending disable)
   - `EmptyState` & `ErrorState` (Lucide icon, i18n copy, retry/CTA button)
   - `RoleGate` (Declarative RBAC UI guard)
   - `MoneyDisplay` (`tabular-nums` VND formatter per locale)
   - `CountdownBadge` (Live UTC->local countdown with urgent color shift)
   - `HashChip` (Truncated `SHA-256` with copy-to-clipboard & full modal view)
   - `NotificationPopover` (Unread badge, list, mark-read)
3. **`features/<domain>/` (Domain Modules):**
   Composed strictly from `ui/` and `shared/` components + TanStack Query hooks.
