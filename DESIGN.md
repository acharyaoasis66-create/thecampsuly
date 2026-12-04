# Campusly design system

## 1. Visual theme and atmosphere

Campusly is a lively digital commons: social, open, tactile, and confidently optimistic. It should feel like arriving somewhere with familiar faces and room to contribute—not reading a publication or managing a school portal. Use balanced density, expressive but disciplined composition, and short purposeful motion. Design priority: the people and what they share.

The interface uses a warm mineral canvas, deep evergreen ink, and one recognizable citron signal. Content is composed through whitespace, typographic hierarchy, and occasional raised surfaces; do not wrap every region in a card. Distinct content types may have different rhythms while sharing the same tokens and interaction grammar.

## 2. Color palette and roles

### Light

- **Commons Canvas** — `#F4F6F0`; application background.
- **Clean Surface** — `#FFFFFF`; dialogs, compose surfaces, and distinct elevated content only.
- **Soft Surface** — `#EAF0E8`; quiet interactive and grouped areas.
- **Evergreen Ink** — `#17251F`; primary copy and dark controls.
- **Canopy Muted** — `#5D6C62`; secondary copy, metadata, and supporting labels.
- **Structure Line** — `#D9E2D9`; separators and restrained outlines.
- **Citron Signal** — `#B9E35B`; the single brand accent for primary actions, active states, and focus treatment. Pair with Evergreen Ink, never white, for text.
- **Warm Alert** — `#B64C3A`; destructive/error status only, not a second brand accent.
- **Positive State** — `#28734F`; success status only.

### Dark

- **Night Commons** — `#121A16`; application background.
- **Night Surface** — `#1B2620`; dialog and raised content surface.
- **Night Quiet Surface** — `#233129`; grouped and hover areas.
- **Moonlit Ink** — `#F0F4EB`; primary copy.
- **Sage Muted** — `#A7B5AA`; secondary copy.
- **Night Structure** — `#344239`; separators.
- **Citron Signal** — `#C5EC69`; primary action and active state, paired with Night Commons ink.
- **Warm Alert** — `#F08A78`; destructive/error status.
- **Positive State** — `#79C69B`; success status.

Avoid gradients, pure black, neon glows, and uncontrolled palette expansion. Keep contrast readable in both themes; do not place small white text on Citron Signal.

## 3. Typography

- **Display and interface:** Manrope, with a system sans-serif fallback. Use weight and compact tracking for hierarchy; avoid oversized promotional headlines inside the authenticated app.
- **Body:** Manrope, 14–16 px with relaxed line height. Keep long reading content to about 65 characters per line.
- **Utility mono:** The platform monospace stack, limited to short timestamps, technical labels, and counts; do not download another font solely for metadata.
- Do not use the former editorial serif stack or mix type families by page.

## 4. Components and interaction

- **Navigation:** Persistent desktop rail and clearly labeled mobile dock. Current location uses a quiet citron-tinted surface and icon/text emphasis. On selection, update the active treatment immediately and expose a non-blocking route status while server data arrives.
- **Buttons:** 44 px minimum touch size; citron fill for the single primary action, evergreen outline/quiet treatments for secondary actions, warm alert for destructive actions. Press feedback uses a small transform, not a glow.
- **Fields:** Visible labels above inputs, clear focus rings, supporting/error copy below, and preserved browser autofill behavior.
- **Identity:** Circular, image-first avatars with a consistent fallback monogram. Keep handles and campus context subordinate to names.
- **Feed entries:** Content-first layout with a distinct author row, readable text, well-sized media, and compact but reachable actions. Separate posts with whitespace and subtle dividers; use elevation only for content that truly needs focus.
- **Reactions and comments:** Preserve expressive reaction choices and counts; reveal choices on intent. Comments read as a conversation, with compact authorship and a visible reply relationship.
- **Messaging:** Keep the conversation list and thread visually related but independently scrollable. Message ownership is legible through alignment and tone, not color alone.
- **Dialogs and menus:** Clear title, close/cancel route, keyboard focus, and a visible backdrop. Keep action menus anchored to their trigger.
- **Loading:** Use dimension-matched skeletons and preserve existing content during refreshes. Do not use a blank route or generic spinner as the only feedback.
- **Empty/error states:** Explain the state and offer one relevant next step. Surface backend errors; never show fake activity.

## 5. Layout and responsive behavior

- Use a centered, fluid application frame with a persistent navigation rail, a readable primary column, and an optional contextual column.
- Build hierarchy with alignment, negative space, and image scale—not a repeating grid of identical cards.
- At tablet widths, remove the contextual rail before compressing the primary content.
- At widths below 700 px, use a mobile-first single-column experience, fixed labeled bottom navigation with safe-area padding, and edge-to-edge media.
- Support 320 px widths without horizontal page overflow. Keep every interactive target at least 44 × 44 px.
- Reserve media dimensions to prevent layout shift; lazy-load below-fold media and prioritize only the actual lead image.

## 6. Motion and dimensionality

- Typical feedback transitions: 120–220 ms, ease-out; animate transform and opacity only.
- Respect `prefers-reduced-motion` and avoid perpetual movement in the feed.
- The landing scene may use lightweight CSS perspective and user hover/press depth. It is an illustration, not a WebGL app: no 3D runtime, network asset, or continuous render loop. The scene must flatten on small screens and for reduced motion.
- Do not make content or navigation wait for animation.

## 7. Anti-patterns

- Never restore the Campus Gazette or Stitch screen layouts.
- No purple-blue gradients, generic dashboard templates, indiscriminate glass surfaces, decorative blobs, random iconography, or excessive shadows.
- No repeated identical cards, equal three-column feature grids, oversized app headings, or visual noise.
- No emoji as a substitute for interface icons, fabricated content, fake metrics, or controls that do not work.
- No global/private user data cache, inaccessible color pairing, horizontal mobile overflow, or motion that delays interaction.
