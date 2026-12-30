# Anti-slop rules

Read before any UI, copy or error-handling change. `npm run check:slop` enforces the mechanical ones and runs inside `npm run check`.

## Visual
- Tokens live in `DESIGN.md` and `src/styles/theme.css` (crimson primary, spotlight amber accent, ivory/velvet neutrals). Do not add new hues. Purple, indigo and violet are banned; status colors are for status only.
- No decorative glows, orbs, blurred blobs, glass cards or gradient text. Gradients are allowed only as a scrim so text stays legible over a photo.
- Radius scale: 6px for data and media frames, 8px controls, 12px cards, 16px sheets and dialogs, full only for avatars and pills. No `rounded-2xl` on everything.
- Shadows: `shadow-sm` on resting cards, `shadow-md` on popovers, `shadow-lg` on drawers. No colored or `shadow-2xl` shadows, no `drop-shadow` on text.
- Motion only where it explains a state change (open, close, loading). Every animation needs a `prefers-reduced-motion` fallback.
  Exception: the marketing site (`app/(landing)`) uses scroll reveals and scroll-linked motion by client request; it lives in `landing.css` and `components/landing/motion.tsx`.
- One icon library per platform: `lucide-react` (web), `lucide-react-native` (mobile). No emoji in UI strings. Mock UI is not a substitute for a real screenshot.
- Vary layout by importance. No row of equal icon-title-two-lines cards.

## Copy voice
Plain, specific, a little opinionated. Say what the product does and for whom. Name the next step on every button ("Create a free profile", not "Get Started"). No "seamless", "supercharge", "revolutionize", "next-gen", "cutting-edge", "all-in-one", no tricolon headlines, few em dashes. No invented stats, clients or testimonials: leave a marked placeholder and tell the owner. "Unlock" is allowed only for the paid chat-unlock feature.

## Errors
Say what failed and what to do next. Never "Something went wrong". Codes and messages come from `docs/ERRORS.md` and the backend registry; do not invent a second shape.

## Code
Comments explain why, not what. Name things by domain term, not `data`, `result`, `helper`. No empty catch, no `console.log` outside CLI scripts and the startup banner, no commented-out code, no `href="#"`.
