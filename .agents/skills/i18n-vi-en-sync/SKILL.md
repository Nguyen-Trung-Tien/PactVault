---
name: i18n-vi-en-sync
description: Manage bilingual vi/en JSON namespaces, error code mappings, and locale-aware VND/date formatting with 100% key parity.
---

# Skill: i18n VI/EN Sync

## When to Use
Use whenever adding UI copy, backend error codes, or notification templates.

## Mandatory Procedure
1. **Default Locale:** `vi` is default; `en` is secondary. Both must remain 100% in sync.
2. **Error Codes:** Every code in `docs/04-API-CONTRACT-AND-ERROR-CODES.md` MUST have a matching key under `errors.*` in both `frontend/src/i18n/vi/` and `frontend/src/i18n/en/`.
3. **Formatting:** Use `Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' })` (or `vi-VN`/`en-US` formatting) and `Intl.DateTimeFormat` with the Pact's IANA timezone.
4. **Verify Parity:** Run `pnpm --filter frontend i18n:check` after every edit.
