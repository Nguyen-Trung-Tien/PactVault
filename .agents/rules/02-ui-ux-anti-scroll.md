# Rule 02 — UI/UX, Design System & Anti-Scroll Laws

1. **Visual Style:** Refined Modern Minimalism + Bento Grid UI + Dark Mode Elevation + subtle Progressive Blur.
2. **Zero Emojis:** **NEVER** render emojis (`🚀`, `✅`, `⚠️`, etc.) in any UI component, badge, toast, or empty state. Use `lucide-react` exclusively.
3. **Typography:** Use `JetBrains Mono` (`font-mono tabular-nums`) for all VND amounts, `SHA-256` hashes, and countdown timers.
4. **Anti-Scroll & Responsive Laws (`360px`–`2560px`):**
   - App Shell: `h-dvh overflow-hidden flex` with `<main className="flex-1 min-w-0 overflow-y-auto overflow-x-clip">`.
   - Every flex/grid child MUST include `min-w-0` when containing text, hashes, or tables.
   - Modals/Drawers scroll internally (`max-h-[90dvh] overflow-y-auto`); never cause double vertical scrollbars on the page.
   - Wide tables wrap `<table>` in `w-full overflow-x-auto` inside a `min-w-0` container.
5. **Mandatory UI States:** Every data-driven page/widget MUST implement:
   - Layout-matched Loading Skeleton
   - Empty State (with `lucide-react` icon + CTA)
   - Error State (with Retry button)
   - Pending / Anti-Double-Submit (`disabled={isPending}`) + `ConfirmDialog` for destructive/financial actions.
6. **Animation:** Use `motion/react` wrapped in `<MotionConfig reducedMotion="user">`.
