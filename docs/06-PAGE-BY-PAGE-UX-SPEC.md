# 06 — Page-by-Page UX & Interaction Specification

> **Rule:** Every page MUST implement 4 explicit states: **Loading Skeleton** (layout-matched), **Empty State** (with CTA), **Error State** (with Retry), and **Pending / Anti-Double-Submit** on all mutations.

---

## 1. Public & Auth Routes `(public)`

### 1.1 `/` — Landing Page
- **Layout:** Asymmetric 2-column Hero (`lg:grid-cols-12`: 7 cols value proposition + CTA; 5 cols **Interactive Mini Clause Scanner**).
- **Interactive Mini Clause Scanner:** Visitors can paste or pick 1 sample commitment sentence, click "Quét lỗ hổng / Scan Clause", and see real-time findings + `Pact Score` powered by `POST /clause-scanner/scan` (no login required).
- **States:** Scanner button shows spinner while scanning; rate-limit errors render inline `ErrorState` banner.

### 1.2 `/login` & `/register`
- **Layout:** Centered elevated card (`max-w-md`), header includes `vi` <-> `en` switcher and theme toggle.
- **Behavior:** `react-hook-form` + `zod` real-time validation. Submit button disables immediately on pending (`isPending`) to prevent duplicate requests.

---

## 2. User Portal `(portal)` — Sidebar + Topbar App Shell

### 2.1 `/dashboard` — Bento Grid Dashboard
- **Layout (`grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4`):**
  1. **Escrow Summary Card (Span 1):** `MoneyDisplay` for `USER_ESCROW` + `USER_AVAILABLE` + link to `/wallet`.
  2. **Urgent Check-in Countdown (Span 1):** Nearest `PENDING` check-in with `CountdownBadge` (turns amber `< 6h`, red `< 1h`) and quick "Nộp bằng chứng / Submit Evidence" CTA.
  3. **Active Pacts Grid (Span 2, Row 2):** List of `ACTIVE` / `LOCKED` / `DISPUTED` pacts with `Pact Score` badge, stake amount, and status pill.
  4. **Mini Ledger Tape (Span 2):** Last 5 `ledger_entries` with direction (`+/-`), `MoneyDisplay`, and timestamp.
- **States:** 4 matched Bento skeletons on load; `EmptyState` with "Tạo Pact đầu tiên / Create First Pact" if 0 pacts.

### 2.2 `/pacts/new` & `/pacts/[id]/edit` — Pact Studio (Split-Pane Clause Scanner)
- **Layout (`grid-cols-1 lg:grid-cols-12 gap-6`):**
  - **Left Pane (7 cols):** Structured form (`title`, `pactType`, `stakeAmountVnd`, `timezone`, `checkinFrequencyHours`, `startsAt`, `endsAt`, `objective`, `evidenceSpec`, `penaltyClause`, `gracePeriodMinutes`).
  - **Right Pane (5 cols, sticky on desktop):** **Live Clause Scanner** featuring:
    - Animated `Pact Score (0-100)` gauge (Red `< 50`, Amber `50-79`, Emerald `>= 80`).
    - Findings list grouped by severity (`CRITICAL` -> `LOW`) with **"Sửa nhanh 1-click / 1-Click Fix"** button that patches the target field and re-scans.
- **Lock Gate:** "Kích hoạt & Nạp cọc / Lock & Stake" button is **disabled** with tooltip if `pactScore < 80` or any `CRITICAL` finding exists. Clicking Lock triggers `ConfirmDialog` showing exact VND debit.

### 2.3 `/pacts/[id]` — Pact Room & Check-in Vault
- **Header:** Pact title, status badge, `HashChip` displaying `terms_hash` (clicking opens a modal showing the immutable `terms_snapshot` JSON).
- **Body:**
  - Participants roster (`INVITED` / `ACCEPTED` / `STAKED` / `COMPLETED` / `FORFEITED`).
  - **Check-in Timeline:** Chronological list of `pact_checkins` with status, `due_at` in pact timezone, and evidence preview.
  - **Actions:**
    - Owner of `PENDING` check-in: **"Nộp bằng chứng / Submit Evidence"** opens `Drawer` with file dropzone (presigned upload) + note.
    - Peer participant on another's `SUBMITTED` check-in: **"Tố cáo gian lận / Flag Fraud"** opens `ConfirmDialog` requiring a reason (`>= 10` chars).

### 2.4 `/wallet` — Escrow Wallet & Double-Entry Ledger
- **Top Row (3 KPI Cards):** `Khả dụng (Available)`, `Đang khóa cọc (Escrow)`, `Đóng băng tranh chấp (Dispute Hold)`.
- **Actions:** "Nạp ví giả lập / Simulated Top-up" & "Rút ví giả lập / Simulated Withdraw" open `FormModal` with `Idempotency-Key` protection.
- **Ledger Table:** `DataTable` synced with `nuqs` (`?page&limit&txType&from&to`).

### 2.5 `/disputes` — My Disputes
- **Layout:** List of user's disputes (as flagger or accused) + slide-over detail drawer showing timeline and **"Gửi phản biện / Submit Rebuttal"** form (`dispute_evidences`).

### 2.6 `/templates` — Pact Templates Explorer
- **Layout:** Category filter pills (`nuqs` `?category=`) + Bento template cards showing `recommendedStakeVnd` and clause preview. Clicking **"Dùng mẫu này / Use Template"** navigates to `/pacts/new?templateId=...`.

---

## 3. Admin & Arbitrator Console `(admin)`

### 3.1 `/admin` — Command Center (Bento Grid)
- **4 Bento KPIs:** Open Disputes & SLA Breaches (`slaDueAt < now + 6h`), Total System Escrow (`SYSTEM_ESCROW_HOLD`), Ledger Reconciliation Status (`Balanced` Emerald / `Alert` Red), Last Settlement Cron Run timestamp.

### 3.2 `/admin/arbitration` & `/admin/arbitration/[id]` — Arbitration Desk (3-Column War Room)
- **Queue (`/admin/arbitration`):** `DataTable` sorted by `slaDueAt ASC` with SLA countdown badges.
- **War Room (`/admin/arbitration/[id]`, `grid-cols-1 xl:grid-cols-12 gap-4`):**
  - **Column 1 (4 cols):** Immutable `terms_snapshot` + `terms_hash`, highlighting the specific clause relevant to the dispute.
  - **Column 2 (4 cols):** Submitted check-in evidence (image/PDF preview), peer `flag_reason`, and chronological `dispute_evidences` rebuttals from both parties.
  - **Column 3 (4 cols):** Verdict Panel (`RESOLVED_UPHELD`, `RESOLVED_PENALIZED`, `RESOLVED_CANCELLED`) + **"Chạy thử dòng tiền / Dry-Run Payout Preview"** button rendering exact VND debits/credits per participant before commit + **"Xác nhận phán quyết / Issue Verdict"** opening `ConfirmDialog` with mandatory `resolutionReason`.

### 3.3 `/admin/rules` — Clause Rule Engine Studio
- **Layout:** `DataTable` of `clause_rules` (toggle `is_active`, edit weight/severity/bilingual copy) + **"Live Sandbox Drawer"** to test regex/keyword rules against sample text before activating.

### 3.4 `/admin/ledger` — System Ledger & Reconciliation
- **Layout:** Global $\sum \text{Debit}$ vs $\sum \text{Credit}$ verification banner, `SYSTEM_*` pool balances (`FAUCET`, `ESCROW_HOLD`, `FORFEIT_POOL`, `ROUNDING_POOL`), and recent settlement batch logs.

### 3.5 `/admin/audit` & `/admin/users` — Audit Logs & RBAC
- **`/admin/audit`:** Append-only `DataTable` filtered via `nuqs` (`?actorId&entityType&from&to`).
- **`/admin/users`:** User directory with `RoleGate` (`SUPER_ADMIN` only) role-assignment `ConfirmDialog`.
