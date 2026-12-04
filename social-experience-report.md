# Campusly social experience update

Date: 2026-12-02

## What changed

- Added eight post reaction types with per-type totals, preserving the existing post interaction and visibility model.
- Added optimistic comment creation and comment likes, author-only comment editing/deletion, readable timestamps, and one-level replies.
- Added progressive comment expansion and a collapse control for longer threads.
- Improved empty-feed copy and surfaced a clear notice when the database reaction-summary migration is unavailable.
- Updated the design system guidance for reaction summaries and conversational comment threads.

## Architecture and privacy

- Social mutations continue through authenticated server actions with input validation and user-scoped access.
- The new additive migration defines reaction summary support, comment reactions, and reply-depth enforcement. It has not been applied by this work. Remote database migration status has not been independently verified; apply only after checking the Supabase migration history.
- Existing comment/reply notification triggers and messaging behavior were left intact.
- Protected application pages now share a persistent authenticated shell. Auth and profile reads are deduplicated per server render; private data is not placed in a global cache.

## Validation

- Browser smoke checks previously confirmed a persistent shell across protected routes, a working direct-message thread render, and no horizontal overflow at 320 px.
- A local warm Home-to-Explore navigation sample after the shell change was approximately 1.12 seconds; it is a single development-mode sample, not a production benchmark.
- Final lint and typecheck results are recorded in the task response. A production build was not run because the active development server shares the `.next` directory.
