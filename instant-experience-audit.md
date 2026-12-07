# Campusly Instant Experience Audit

Date: 2026-12-07

## Executive summary

The application already uses Next.js App Router, a persistent authenticated route-group layout, server-rendered route data, request-scoped auth/profile deduplication, loading boundaries, and `Link` navigation. The main measurable gaps are authenticated-route latency (not measurable here without a test account), extra sequential server/data dependencies on some routes, original-size private media delivery, and a few client interactions that waited for confirmation or caused avoidable renders.

The codebase does not provide production route/query timing telemetry or database query plans. Therefore this audit separates direct browser measurements and source-confirmed bottlenecks from hypotheses that need an authenticated production trace. It does not claim production improvements from local source changes.

## Scope inspected

- Authenticated App Router layout and routes: Home, Explore, Messages/inbox/thread, Notifications, Profile, Communities, Study, Opportunities, and post detail.
- Shared shell, feed, post interactions, follow control, notification list, message inbox/thread, profile edit form, and post composer.
- Supabase server/browser clients, auth context, feed queries, server actions, realtime subscriptions, and existing migrations/indexes.
- Next.js scripts/configuration and existing performance reports.

There is no `/settings` route in the inspected App Router route group. Profile editing is exposed through onboarding. No paid analytics, bundle analyzer, or browser performance test harness is configured.

## Measurements available

### Deployed browser sample

One browser sample of the deployed app's public/login surface was captured on 2026-12-07 at an 876 × 426 viewport, without throttling or a repeat run:

| Metric | Sample |
| --- | ---: |
| Navigation response start | 200.1 ms |
| DOMContentLoaded | 1,849.9 ms |
| Load event | 1,923.6 ms |
| First Contentful Paint | 3,412 ms |
| Resource entries | 21 |
| Summed reported resource transfer size | 266,634 bytes |

This is a single uncontrolled entry-page sample, not an authenticated measurement, Lighthouse run, or production baseline for feed/navigation. Resource transfer totals can omit cross-origin bytes. No authenticated account was used to test private routes.

### Historical local samples

The repository's earlier audit recorded these authenticated local-development samples on 2026-12-02. They are historical and cannot be compared directly with the deployed sample above:

| Route / viewport | Response start | DOM ready | FCP | LCP |
| --- | ---: | ---: | ---: | ---: |
| `/home`, 1280 × 900 | 285 ms | 1,283 ms | 1,308 ms | 1,912 ms |
| `/home`, 390 × 844 | 436 ms | 1,361 ms | 1,428 ms | 1,796 ms |
| Warm `/home` → `/explore` | — | 1,964 ms to heading | — | — |

Those measurements were development-mode single samples. The local server was not responding on `localhost:3000` during this audit, so no comparable current local run or post-change browser measurement was possible.

## Findings by layer

### Client navigation and shell

- The authenticated route-group layout fetches the current user's auth/profile context and mounts the shared `AppShell`. `getAuthenticatedAppContext` uses React `cache`, deduplicating that work within a server render; it is not a cross-request or cross-user cache.
- Route pages also render an `AppShell`, which detects the parent shell through context and avoids rendering a second shell.
- The shell uses Next `Link` for internal navigation and the app has route-group and message-thread `loading.tsx` boundaries.
- Before this change, the shell's click handler immediately replaced the current route content with a new skeleton before the destination response arrived. This discarded useful context on a slow transition even though the persistent shell remained.
- No explicit prefetch strategy is configured. Next's default Link prefetch behavior is in effect; the cost/benefit of prefetching authenticated routes needs a production network trace before tuning.

### Authentication and server rendering

- Authenticated route loads verify the user with `supabase.auth.getUser()` and load a small profile projection. The request cache prevents duplicate layout/page verification in a single render.
- Separate server actions also verify auth before writes. That is security-preserving but can add auth/data round trips to interactions. No production latency data justifies weakening verification or changing this path.
- Personalized routes use dynamic server reads; no private data is globally cached. This avoids cross-account leakage but means each uncached destination waits for its own server/data work.

### Feed, Explore, and images

- The home feed calls `get_feed_posts` for 20 posts, then requests reaction summaries and signed media URLs in parallel. Pagination is offset-based, in 20-post pages, and the next page is loaded with an intersection observer. This avoids downloading the full feed.
- The first feed image is prioritized; other images are lazy-loaded with dimensions reserved. Feed images use private signed Storage URLs with Next Image optimization disabled, so original image size and cross-origin Storage latency remain possible LCP bottlenecks.
- Explore's default view requests six posts (the amount rendered), and independent initial requests run in parallel. Search/topic results have dependent follow-up reads for post authors or post rows; these are bounded batch queries, not per-row N+1 calls.
- No production image byte sizes, image decode timings, Supabase request durations, or feed cache-hit rates were available.

### Messages and notifications

- The inbox loads memberships first, then concurrently loads conversations, participants, recent messages, and unread counts, followed by a batch profile lookup. This is a dependency chain with bounded bulk reads, not a row-by-row profile query.
- The inbox subscribes to message inserts and updates its local preview/unread state. It previously rebuilt and sorted the entire conversation list for every received event, including events for conversations not in the visible inbox. That caused unnecessary React updates.
- A message thread has one Realtime channel with message inserts, member read-state updates, and typing broadcasts. It synchronizes missed messages on subscribe/reconnect/visibility and cleans up the channel and timers on unmount.
- Outgoing thread messages already render immediately with a stable client UUID, are reconciled by persisted ID/Realtime, and expose retry on failure. No authenticated Realtime delivery or reconnection measurement was possible.
- Notifications load the latest 50 rows, then batch-load actors and linked messages in parallel. Mark-all-read previously waited for the server before changing the UI.

### Optimistic interactions

- Post reactions, bookmarks, reposts, comments/replies, comment reactions, and follows already had optimistic UI with rollback/error feedback. These actions serialize interactions per post/control in several cases; no concurrent-user consistency test was available.
- Poll voting and marking notifications read were not optimistic before this patch.
- Message sending already has failure status and retry behavior. The inbox preview receives Realtime updates, but a full client-side optimistic preview update on send was not added because the thread does not own the inbox state.
- Profile form fields and avatar preview are local while editing; avatar upload is performed before the server action. The Storage upload API path in use does not expose a verified percentage-progress callback, so no fake progress value was added.

### Database, cache, bundles, and third parties

- Existing migrations include indexes for feed/search, follows, notifications, and conversation/message access patterns. No production `EXPLAIN` plans or query timings were available; no index was added speculatively.
- No application-level private route cache or background revalidation layer is configured. This is conservative for user-scoped data and avoids account-switch/logout leakage.
- The app uses `lucide-react`, Supabase, Next, React, and Zod. No generated production bundle analyzer output was available, so bundle-size claims cannot be made. The persistent client shell includes shared UI and the composer; no code-splitting change was made without verified bundle evidence.
- No blocking third-party script was found in the inspected app routes. A complete production request waterfall was not available.

## Prioritized improvement plan

1. **Measure authenticated production routes** with consenting test accounts: warm/cold Home, Following/Campus, Explore, Notifications, Messages, Profile; record click-to-feedback, route/RSC timing, FCP/LCP, Supabase request timing, bytes, and cache behavior.
2. **Capture request-level diagnostics** for the slowest route/action and correlate app-server wait with Supabase query duration before changing auth, RPCs, indexes, or caching.
3. **Measure private media transfer and decode costs** on real feed images before introducing a thumbnail/transformation pipeline; preserve signed URL authorization and expiry.
4. **Review inbox Realtime fanout** with production traffic/RLS behavior and confirm whether subscriptions can be safely narrowed without missed messages.
5. **Measure client bundle and long tasks** in a production build before extracting or replacing shared client components.
6. **Run controlled desktop/mobile and throttled-network tests** after deployment, including logout/account-switch isolation and failed/retried interactions.

## Constraints and unverified items

No Supabase project query plan, production instrumentation, authenticated test account, or reliable local dev server was available. Production TTFB for authenticated routes, Supabase latency, database execution time, route cache hits, INP, CLS, long tasks, message delivery, mobile-device performance, and failure/reconnection behavior remain unverified. These gaps are recorded rather than filled with estimates.
