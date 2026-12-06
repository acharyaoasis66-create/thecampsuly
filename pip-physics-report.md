# Pip Physics Implementation Report

## Implementation

Pip keeps the existing SVG, resting placement, tip card, and click-through behavior. Dragging now feeds pointer samples into a small physics state held in refs; a single `requestAnimationFrame` loop integrates position, velocity, gravity, angular momentum, air resistance, and rotation using capped frame deltas.

Throws use recent pointer velocity, with stale release samples decaying and extreme input capped. The flight simulation applies gravity and air drag, checks all four viewport edges, and uses a velocity-based rebound with squash/stretch and angular recoil. Once motion settles, a damped spring brings Pip and his rotation back to the measured home position. Resize and orientation changes refresh that position; temporarily hidden layouts do not replace it with zero-sized bounds.

Velocity selects reactions: gentle movement stays quiet, forceful throws can trigger Pip's scream, and sufficiently strong edge impacts show an impact reaction. Reactions are temporary speech bubbles positioned beside Pip. No suitable sound assets were found, so no audio or external audio service was added.

Reduced-motion preferences lower throw speed, gravity, and bounce while keeping a shorter, softer spring return. The loop pauses when the page is hidden or Pip is outside the viewport. Pointer capture, cancellation, and repeated grabs are handled without starting competing loops or rerendering on each physics frame.

## Validation performed

- `npm run lint` — passed.
- `npm run typecheck` — passed after refreshing generated Next.js route types.
- `npm run build` — passed.
- Browser interaction checks on a temporary isolated render (removed afterward):
  - Slow drag and release: no scream; Pip returned to rest.
  - Forceful throw away from an edge: displayed `AAAAAAAHHHHH!`.
  - Throws into the left, right, top, and bottom viewport boundaries: displayed `OWWW!` and stayed within the viewport.
  - Rapid repeated throws before returning: remained on-screen and eventually settled at home.
  - Resize during flight, including a temporarily hidden short-landscape layout followed by a mobile portrait viewport: Pip remained recoverable and returned to the mobile resting position.
  - Reduced-motion preference: exercised a gentler throw without a scream.
  - Mobile-sized viewport drag: exercised with pointer input and returned to rest.

A physical touchscreen was not available for this browser run; touch support relies on the existing Pointer Events handlers and `touch-action: none`.
