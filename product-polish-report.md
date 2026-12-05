# Campusly product polish report

Date: 2026-12-05

## Summary

This pass prioritized messaging reliability and mobile layout, then simplified account entry and made the existing CSS campus illustration more dimensional. No application-wide redesign or new runtime dependency was introduced.

## 1. Mobile messaging layout

### Root cause

The mobile shell placed the Create Post control at a fixed bottom offset while the bottom navigation was also fixed to the viewport. The message composer itself remained in normal document flow inside a thread sized from `100svh`, with a fixed shell bottom spacer. When the on-screen keyboard changed the visual viewport, that sizing did not follow it; the composer, floating post action, and navigation could compete for the same bottom area.

### Changes

- The Create Post floating action is hidden on both the inbox and conversation routes; it no longer competes with message controls.
- Conversation layout uses a flexible stream and composer, not an absolutely positioned composer. The app reads `visualViewport` changes, updates its visible-height variable, and hides the bottom navigation while the keyboard is open.
- Safe-area insets are included in the shell, composer, and navigation spacing.
- The textarea grows with content up to 160px, then scrolls internally. The Send target is at least 48px high and retains a visible label.
- Conversation history scrolls independently. New messages keep the viewport at the bottom only when the user was already there; older history can be loaded in stable 100-message pages without losing the scroll position.
- Conversation changes remount the thread so messages and drafts from one conversation cannot bleed into another.

The mobile CSS applies across the full `max-width: 700px` range, including the requested 320, 360, 375, 390, 412, and 430px widths; tablet and desktop use the bounded-height thread layout. These widths were code-reviewed, but not exercised in a live browser during this pass.

## 2. Messaging latency and reliability

### Findings

- Outgoing messages were already inserted optimistically, so the prior UI did not wait for the database before showing a bubble. However, the sending path then crossed a Next.js server-action request, performed another server-side `getUser()`, and finally called Supabase. It also serialized sends behind one `isSending` flag and removed failed bubbles rather than offering retry.
- The conversation subscribed to Realtime, but the code also initiated a separate catch-up fetch and polled every 15 seconds. Realtime delivery, inbox previews, and unread state were not connected end-to-end.
- Conversation history initially fetched only the latest 100 rows and had no way to retrieve older messages.
- The existing message RLS policy already requires the authenticated sender and conversation membership. It remains in place; direct browser inserts still go through Supabase RLS.

### Changes

- Sends now write directly through the authenticated browser Supabase client. A client-generated UUID is used as the persisted message primary key, allowing the Realtime event, insert response, and retry to reconcile to one record without a schema change or duplicate insert.
- Optimistic bubbles show Sending, Sent only after persistence is confirmed, or Not sent with a Retry action. Multiple distinct messages can be sent while earlier inserts are in flight.
- One subscription is maintained per open conversation and cleaned up on route changes. Reconnection, visibility restoration, and network recovery trigger persisted-data catch-up; the recurring 15-second polling loop is removed.
- Event IDs are deduplicated and messages are ordered by timestamp and ID. Catch-up follows a cursor until the missed batch is exhausted.
- A single RLS-filtered inbox subscription updates previews and unread badges. Reading a conversation updates its last-read timestamp and marks that conversation’s durable message notifications as read.
- A new migration adds message notifications, an RLS-respecting unread-count function, and a conversation-scoped notification-read function. It does not grant users access to other members’ messages.

## 3. Authentication UX

- Signup now asks for name, email, and one password; the redundant password-confirmation field was removed. Name and password requirements are explained inline.
- Login/signup navigation is available in both directions. Password visibility controls are available on login, signup, reset, and onboarding is kept focused on the required username/name.
- Forgot-password and reset-password routes use existing Supabase Auth methods. Recovery responses avoid confirming whether an email belongs to an account; expired links return an actionable error. Email confirmation behavior after signup is unchanged.
- Optional campus, course, year, bio, interests, and skills are grouped in a collapsed onboarding section for new profiles. Existing profiles open that section for editing.
- Existing login, session cookies, redirects, RLS, and account data were not changed. No OAuth provider or service credential was added.

## 4. 3D experience

- The existing landing campus illustration now has stronger depth and hover parallax using CSS 3D transforms.
- Login, signup, recovery, reset, and onboarding headers share a small interactive Campusly orbit mark, representing students connected around a campus.
- No Three.js/React Three Fiber dependency, model, texture, asset request, or continuous animation loop was added. Both visuals have useful static CSS fallbacks, and transforms are disabled for reduced-motion preferences. The effect therefore adds no 3D asset download or WebGL context cost.
- Message threads show a short-lived animated typing indicator from authenticated conversation members. Typing broadcasts contain no draft text, expire automatically, and are authorized by the private Realtime-topic policies in `20261205195000_typing_and_avatar_storage.sql`.
- Onboarding allows an optional JPG, PNG, or WebP profile photo (up to 3 MB), previews it before saving, and shows saved photos in direct-message rows and headers. The browser uploads image bytes directly to authenticated Supabase Storage under the existing owner-folder RLS policy; the Server Action receives and validates only the resulting user-scoped storage path, avoiding Next's 1 MB Server Action body limit. Failed profile saves clean up the new upload.

## 5. Messages inbox visual polish

- The inbox now opens with a more welcoming, student-centered headline and a quiet privacy cue, plus a small Campusly conversation motif.
- Direct and group conversation starters are distinct, compact action cards with clearer descriptions and refined open/close feedback.
- Connection health and unread totals are visible at a glance. Conversation rows have improved hierarchy, clearer group/pinned context, stronger unread emphasis, and calmer hover feedback.
- Empty and search-no-result states guide the next useful action without showing fabricated conversations or people.
- Styling follows the existing palette and reduces motion for users who request it.
- The conversation view has a brief arrival motion for new bubbles, tactile send/retry controls, clearer focus feedback, and a reduced-motion-safe typing indicator.
- A shared route-entry treatment now brings authenticated pages, account screens, and the landing page in with a restrained stagger and ambient campus accent. Lists and cards gain subtle hover lift and pressed feedback without adding a runtime animation dependency.
- Selected post reactions now have stronger contrast and a clear “Liked” label. The comment count opens the comments, while the reaction summary opens an accessible per-type breakdown instead of hiding lower-frequency reactions.
- The reaction breakdown now dismisses on outside click or Escape, returns keyboard focus to its trigger on Escape, and the comment action’s visible label matches its expanded state.
- Pip is now a front-facing, lantern-tipped campus bird with leaf-like wings, a bright face, orbit details, and layered SVG depth. It bobs and blinks, flutters its wings on hover, and opens a page-aware tip when tapped. Dragging Pip with a mouse or finger makes him follow within the viewport; he says “Where are we going for a ride?”, flaps while being carried, then says “Wheee! Back to my spot.” as he spins back to his exact starting position. A short drag threshold preserves ordinary taps. The movement uses Pointer Events and CSS only, with no 3D runtime or asset download; reduced-motion settings disable the animations. On desktop Pip floats at the lower-right; at tablet widths he sits in the navigation rail; on phones his 40px trigger floats 6px above and centered on the Create Post button. The tip opens above Pip, leaving the post button and bottom navigation clear. Pip remains hidden on message threads and the mobile messages inbox.
- The original mobile collision came from the Create Post button and mascot sharing the same bottom-right position. Pip now has its own compact fixed slot above the plus button; the 52px post target remains unobstructed and higher in the stacking order.
- The profile-photo picker layers a real, transparent file input over its visible label control. This preserves native user-gesture behavior, avoids desktop browser differences caused by hidden input styling, and remains keyboard accessible.

## 6. Before-and-after measurements

| Stage | Before (code path) | After (instrumented path) | Runtime result |
|---|---|---|---|
| Local send feedback | Optimistic bubble existed; no measured paint timing or delivery state | Two animation frames after the optimistic state update are logged as `local-feedback` | Not captured; no live authenticated session was available |
| Persistence | Browser → server action → server `getUser()` → Supabase insert → response | Browser → Supabase insert under RLS; logs `persistence` duration | Not captured against a live Supabase project |
| Subscription setup | Realtime subscription plus overlapping initial sync/polling behavior | Subscription-ready time logged as `subscription-ready`; no recurring poll | Not captured against a live project |
| Incoming event | Open thread handled inserts, but inbox preview/unread state did not update live | Thread and inbox handlers deduplicate and apply incoming rows; handler cost logged as `realtime-event` | Event transit latency not measured; handler timing alone is not network delivery latency |
| Catch-up query | Repeated 15-second query plus focus/online and subscription sync | Cursor catch-up on subscribe, reconnect, visibility, and online; query duration/rows logged as `sync` | Not captured |

Measurements are intentionally not fabricated. In development, the browser console emits the listed stage timings. To establish before/after latency numbers, run two authenticated accounts against a project with the migrations applied and measure WebSocket event transit under desktop, mobile, and throttled-network conditions.

## 7. Verification and test results

### Completed

- Source TypeScript check passed with a temporary config that excludes stale generated `.next` files.
- ESLint passed on all modified TypeScript/TSX files.
- `git diff --check` passed.
- Desktop browser check at 1440px: clicking the profile-photo control opened the native file chooser. It was dismissed without selecting a file or changing profile data.
- Root-cause check: the browser console showed the selected image being posted to `/onboarding` inside a Server Action and rejected above 1 MB, before the app's 3 MB check could run. The upload path now sends image bytes directly to Supabase Storage; no live profile save was performed during this fix to avoid changing account data.
- Browser check at 375x812: the conversation route rendered its shared page stage; the composer and 48px-high Send button were visible above the mobile navigation.
- Authenticated feed check: opening comments loaded two existing comments; the current user's own post reaction toggled off/on, persisted across reloads, and was restored to its original state.
- Authenticated feed check: clicking the displayed comment count expanded its two comments; clicking the reaction summary opened the reaction type/count breakdown.
- Dismissal check: Escape and outside interaction close the reaction breakdown; the comment count toggles its expanded state and the action label updates to “Hide comments” while open.
- Mascot/Post check at 320, 360, 375, 390, 412, and 430px: Pip stays fully in view, centered 6px above the plus button; a center-point hit test confirms the button remains clickable. At 320, 375, and 430px, the opened tip stays in the viewport and clears the plus button and bottom navigation. Escape dismisses the tip, and the post button opens the composer. Tablet checks at 768 and 1024px and desktop at 1440px confirmed Pip's trigger is usable and its open tip stays within the viewport.
- Pip drag checks: mouse drag at 390px and touch-pointer emulation at 320px moved him across the screen, including toward the top-left edge. The pickup and return messages appeared in order, the speech bubble stayed in view, and his final bounds exactly matched his starting position. Reduced-motion mode removes the animation and still returns Pip home. A normal tap still opens the campus tip, Escape closes it, and the Create Post center remains clickable after Pip returns. Real-device testing remains to be verified.
- RLS behavior was inspected in the existing messaging policies; the application continues to rely on them.

### Not run

- The full messaging-layout viewport matrix, tablet messaging layouts, opening the real mobile keyboard, and long-history scroll testing. The six mobile widths above were checked specifically for mascot/Create Post placement.
- Selecting an image and saving it to Supabase from desktop; the desktop chooser was tested without uploading or modifying the signed-in profile.
- Two-account send/receive, rapid-send, retry after a real network failure, disconnect/reconnect, ordering, duplicate, or live notification tests.
- Signup, verification, existing-account login, invalid credentials, password recovery, expired recovery link, session expiry, and account-switching tests against Supabase.
- Reduced-motion and device-performance profiling.

The normal workspace `tsc` command also reads existing generated `.next/types/validator.ts` entries for route files that are no longer present, and reports those stale generated references. The `.next` directory was not altered, in accordance with the request to avoid interfering with development output. The existing local server repeatedly reported a Next.js HMR WebSocket handshake error during browser checks; it was left running.

## 8. Remaining limitations

- Apply `supabase/migrations/20261205183000_message_notifications.sql` and `supabase/migrations/20261205195000_typing_and_avatar_storage.sql` to the intended Supabase project before using message notifications, typing signals, or profile-photo uploads. This workspace has no linked/authenticated Supabase CLI session, and no remote migration was applied.
- Real Realtime delivery, RLS behavior against a live project, and desktop/mobile latency remain unverified. Network transit is not inferred from local handler timings.
- The notification screen reads durable message notifications on navigation/refresh; it does not yet subscribe to notification inserts while that screen is already open.
- Recovery links require the deployed app URL to be allowed in Supabase Auth redirect URL settings.
- The 3D effect is intentionally limited to the landing illustration and authentication brand mark; it uses CSS rather than a full 3D scene.
