# i18n Key Parity Rules
- Every JSON file in `frontend/src/i18n/vi/<ns>.json` must have an identical key tree in `frontend/src/i18n/en/<ns>.json`.
- Zero raw English/Vietnamese strings hardcoded inside TSX components.
- Zero emojis inside translation strings.
