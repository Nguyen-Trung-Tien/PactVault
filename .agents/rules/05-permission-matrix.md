# Rule 05 — AI Agent 4-Tier File Permission Matrix

| Tier | Access Level | Paths / Patterns | Agent Behavior |
| :--- | :--- | :--- | :--- |
| **Tier 1** | **Read / Write** | `backend/src/**`, `frontend/src/**`, `docs/**`, `.agents/skills/**` | Normal creation and editing within approved phase scope. |
| **Tier 2** | **Create-Only (Append-Only)** | `backend/drizzle/*.sql`, `CHANGELOG.md`, `audit_logs` | May create new migration files; **NEVER** edit or delete existing SQL migrations. |
| **Tier 3** | **Read-Only (Approval Required)** | `.agents/rules/**`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, `package.json`, `tsconfig.json`, `.github/workflows/**` | Do not modify governance rules, manifests, or CI configs without explicit user approval. |
| **Tier 4** | **Prohibited (Never Read/Write)** | `.env`, `.env.local`, `.env.production`, `**/*.pem`, `**/*.key`, `backend/uploads/**` | **NEVER** read, print, log, or commit real `.env` files, private keys, or user uploads. Only read/edit `.env.example`. |
