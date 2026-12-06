# Phase-Close QA & Security Audit Checklist
1. [ ] `typecheck` (`strict` + `noUncheckedIndexedAccess`) passes on BE & FE.
2. [ ] `lint` passes with 0 errors on BE & FE.
3. [ ] `vitest run` passes all unit & integration tests.
4. [ ] `i18n:check` confirms 100% `vi` <-> `en` parity.
5. [ ] Zero `any`, zero `float` money, zero hardcoded secrets, zero emojis in UI.
6. [ ] All mutating financial endpoints enforce `Idempotency-Key` + `FOR UPDATE`.
