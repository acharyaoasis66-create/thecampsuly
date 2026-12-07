# Campusly Production Performance Investigation

**Measurement date:** 2026-12-07  
**Production site:** `https://the-campusly.vercel.app`  
**Status:** Initial authenticated baseline captured; server-side instrumentation is implemented locally but is not deployed.

## Executive summary

The authenticated route samples took **1.83–3.37 seconds from click to a destination-content landmark** for most routes in the tested session. Their corresponding Next.js RSC resource durations were **1.80–3.35 seconds**, making the route request/data-render path the primary observed wait. A message thread completed in **430 ms** with no RSC request observed after the click; this is consistent with prefetch or client cache reuse, but does not prove which one occurred.

This is a useful directional baseline, not a controlled cold-versus-warm benchmark. The measurements came from one already-active, unthrottled authenticated browser session with browser and Next.js cache/prefetch state intact. The small sample cannot distinguish server rendering, Supabase round trips, and network delay.

A separate direct Home load produced two LCP observations of **4.30 s** and **4.62 s**. In both, the LCP candidate was an image. The browser could not expose image byte sizes, so the evidence is insufficient to justify an image-pipeline change.

Server operation timing, client navigation marks, and interaction confirmation marks have been added without a third-party analytics service. They pass lint, TypeScript, and a production build, but **must be deployed before they can measure the current production server or appear in its logs**.

## Test environment and methodology

- Production browser session was authenticated; no account identifiers or personal data were recorded.
- Viewport: **876 × 426 CSS pixels**. Device class and device pixel ratio were not established.
- Network and CPU throttling: **none**. No controlled latency, bandwidth, or packet-loss profile was applied.
- Navigation: sequential in-app link clicks through the tested routes, followed by one Explore revisit. Cache state was not cleared between visits.
- One direct Home document load was measured for Navigation Timing and a second for LCP/image details. These were not isolated from browser caching.
- “First visit” and “repeat visit” below describe whether that route had already been visited in this tab, not a verified cold or warm cache.
- Click-to-content is the browser-observed interval from the navigation click to the first destination content landmark used by the test. RSC duration is the corresponding observed resource duration where one was captured. Neither is pure server time or database time.
- Feedback figures are frame-timing observations, not proof that pixels were painted. Only two route samples exposed the feedback mark.
- No authenticated desktop-versus-mobile comparison, slow-network run, second-account run, or failure/reconnection test was performed.

## Authenticated route measurements

| Route | Visit | Click → content landmark | RSC resource duration | Reported RSC transfer bytes | Click → next-frame feedback observation |
|---|---|---:|---:|---:|---:|
| Following | First in tab | 2,704.4 ms | 2,668.8 ms | 3,463 | 18.3 ms |
| Campus | First in tab | 2,035.0 ms | 2,024.5 ms | 3,878 | Not captured |
| Explore | First in tab | 1,830.6 ms | 1,799.7 ms | 3,595 | Not captured |
| Notifications | First in tab | 3,082.8 ms | 3,068.2 ms | 3,343 | Not captured |
| Messages inbox | First in tab | 2,369.6 ms | 2,357.0 ms | 4,051 | Not captured |
| Message conversation | First observed navigation | 430.1 ms | No post-click request captured | 0 | 30.2 ms |
| Profile | First in tab | 3,365.7 ms | 3,345.6 ms | 3,138 | Not captured |
| Explore | Repeat in tab | 1,632.7 ms | 1,604.4 ms | 3,596 | Not captured |

RSC byte counts are browser-reported resource-timing values, not application payload totals validated against a network capture. The conversation result is consistent with a response prefetched before the click or already available in the client router cache; the capture does not establish which. The Explore repeat was about 198 ms faster than its first observation, but one sample per visit is not enough to claim a warm-cache improvement.

### Direct Home document and content paint

Two direct authenticated Home document loads yielded LCP observations of **4,300 ms** and **4,616 ms**. Both LCP candidates were `IMG` elements; the second reported natural dimensions of **1122 × 1402 px**. In the first navigation-timing sample:

| Metric | Observation |
|---|---:|
| HTTP status | 200 |
| Response start | 37.4 ms |
| DOMContentLoaded | 4,117.1 ms |
| Load event | 4,560.9 ms |
| Document transfer size | 13,536 bytes |
| LCP | 4,616 ms |

The response-start figure is a single sample and is not representative TTFB under controlled conditions. An earlier browser read reported FCP at 516 ms, but a subsequent direct read returned no paint entries; FCP is therefore not treated as a reliable baseline here.

The later Home image sample found six loaded images. Three resource durations were nonzero (**325.4–587.6 ms**); all six reported zero transfer, encoded, and decoded bytes. Cross-origin timing visibility and cache state prevent interpreting those zero-byte values as actual image sizes. Image decode duration was not measured.

## Production-build JavaScript measurement

`npm run build` succeeded with **Next.js 16.4.6 / Turbopack**. The generated `.next/static/chunks` contained **24 JavaScript files**:

| Scope | Raw bytes | Locally gzip-compressed bytes |
|---|---:|---:|
| All emitted client chunks across the application | 1,044,316 | 320,108 |

These are local build-artifact totals, not a per-route initial bundle or measured production wire size. A browser resource-timing snapshot separately reported 11 script entries and 239,214 encoded bytes, but zero transfer bytes; the browser state was cached and that figure is not a valid cold-download measurement. Route-level chunk attribution and compressed production transfer remain unverified.

## Route dependencies and likely blocking work

The following chains come from the inspected route code. “Parallel” describes the calls launched together; the server-rendered page still awaits all required results before returning its destination content.

| Route | Required work before content can render | Parallel work / likely non-critical work |
|---|---|---|
| Home, Following, Campus | Authenticated user verification and current-profile lookup; feed query, followed by reaction summary and signed-URL generation | Feed, trending topics, follows, and suggestions start together. Within the feed, the summary and signed URLs run together after feed rows arrive. The page awaits the sidebar reads as well as the feed. |
| Explore | Auth/profile; initial feed query then its reaction summary and signed URLs | Initial trend, recommendation, and feed work is launched in parallel. Search launches student, post, and campus searches together with trending topics. Topic lookup is followed by post lookup; post-author profiles follow the results. |
| Notifications | Auth/profile; latest notifications; then actor profiles and message-to-conversation links | Actor and conversation-link reads are parallel after notification IDs are known. Both are awaited before rendering. |
| Messages inbox | Auth/profile; current-user memberships; then inbox data; then participant profiles | Conversation rows, participants, latest message previews, and unread counts run together after memberships. Profile lookup follows participant IDs. There is no per-conversation query loop in this path. |
| Message conversation | Auth/profile; conversation existence/authorization-related lookup; then participant membership and initial messages; then participant profiles | Membership and message reads run together. Member/profile checks remain necessary to preserve private-conversation authorization. |
| Profile | Auth/profile; target-profile lookup; then feed and relationship/optional connections reads | Feed, follow state, and requested connections run together after the target profile is known. The target lookup is needed before visibility checks and dependent queries. |

The authenticated layout and pages both request the shared app context; `React.cache` deduplicates it within the server request. Authentication and profile verification remain on the critical path and were not weakened. The observed RSC durations are near the click-to-content durations for most routes, but without deployed server operation timings it is not possible to determine whether Supabase, Next.js rendering, or network transit dominates.

### Loading, persistence, prefetch, and background work

- The authenticated layout retains the shared `AppShell`. Its current profile/auth context is required before that shell is returned.
- An authenticated-group loading boundary exists, and the message-conversation route has a conversation-specific skeleton. Their effectiveness during the sampled delays was not measured with screenshots or paint instrumentation.
- The app shell now keeps its existing content in place while a route is pending and records a click-to-next-frame feedback mark. A persistent-shell mark is recorded as already mounted; it is not a measurement of a newly rendered shell.
- The browser emitted aborted `_rsc` requests for Explore and Messages during rapid route changes. These are consistent with canceled prefetches/navigation requests and were not counted as successful route responses or treated as user-visible failures.
- The fast conversation navigation with no request after the click suggests that existing Next.js prefetch/cache behavior may help likely destinations. It does not justify adding broader prefetching. No evidence supports preloading every route or dataset.
- Feed pagination and Realtime delivery were not separately benchmarked in this production run.

## Supabase and client instrumentation added

The workspace now contains lightweight instrumentation for a follow-up production run:

- Server-side `measureServerOperation` writes structured `[campusly-performance]` records with a fixed route label, operation name, duration, success/failure, and `sequential`/`parallel` dependency classification.
- Covered server operations include authenticated user/profile lookup, route-specific reads, feed query, reaction summary, signed URL generation, messaging reads, and relevant social actions.
- These durations measure the Supabase client operation round trip; they **do not** isolate PostgreSQL execution time. Query plans and database-only timings require Supabase-side instrumentation or query-plan access.
- Client User Timing entries cover navigation start, next-frame feedback, persistent-shell availability, destination content commit, matching RSC request windows (including recent pre-click requests), LCP, long tasks, selected image decode/resource data, optimistic feedback, and server confirmation for instrumented interactions.
- Client timing details contain route/feature labels and numeric timings only. Server logs do not include user IDs, credentials, message contents, profile fields, request URLs, or raw database errors. No external analytics service was added.
- Browser measurements are held in the local Performance Timeline; server measurements appear in server logs only after this code is deployed. Neither production logging access nor a deployment was available during this investigation.

Files: [performance-metrics.ts](./src/app/components/performance-metrics.ts), [server.ts](./src/lib/performance/server.ts), [authenticated-app-context.ts](./src/lib/supabase/authenticated-app-context.ts), [data.ts](./src/lib/social/data.ts), [app-shell.tsx](./src/app/components/app-shell.tsx).

## Other client/runtime observations

- One minified React **#418 hydration mismatch** was observed during route activity in the shared production browser. It was not reproduced in the later route pass and its cause was not established. Treat it as a separate issue to reproduce; do not attribute the route durations to it without evidence.
- The browser Performance API returned zero long-task entries in the sampled page, but no observer was present from initial page startup in that run. This does not establish that the page had no long tasks.
- Hydration duration, React render counts, component-level commit cost, main-thread attribution, and third-party script blocking were not measured in a controlled production trace.
- No database indexes were added. There are no query plans or database-only timings to justify an index change.
- Supabase Storage signed URLs are currently generated in a batch with a **900-second (15-minute) expiry**, in parallel with reaction summaries after feed rows are known. Image byte sizes and signed-URL generation duration are unavailable from the undeployed instrumentation. Current evidence does not justify replacing the signed-URL approach or introducing an image pipeline.

## Highest-impact next steps

1. **Deploy this instrumentation, then capture server logs and browser marks together.** Repeat the same authenticated route sequence and collect several cold and warm runs with a fixed browser profile, viewport, and documented network conditions. Keep identifiers and content out of logs.
2. **Attribute the 1.8–3.4 s RSC waits.** Compare route-level browser RSC durations with server operation durations. If one Supabase operation dominates, inspect its query plan and RLS-aware access path before proposing indexes or query changes.
3. **Reduce the critical path only where timings support it.** The current pages await secondary reads such as suggestions, trending content, actors, or participant profiles before all route content returns. If those are material contributors, consider rendering essential destination content first and streaming/deferring genuinely secondary content while preserving authorization and data correctness.
4. **Capture a controlled production network trace for media.** Record actual image response sizes and cache behavior, and correlate the LCP candidate with its response. Keep signed URL expiry and access control intact; do not build a new image pipeline until these measurements show a real transfer bottleneck.
5. **Reproduce the hydration mismatch and capture a startup trace.** Install long-task/LCP observation before initial route work, and use a production React profiler or browser trace to locate hydration and main-thread costs.
6. **Test route prefetching selectively.** Verify prefetch hit rate and bandwidth cost for common destinations before changing defaults. The single fast conversation transition is suggestive, not conclusive.

## Validation and unmeasured areas

- Targeted ESLint on all changed instrumentation and route files: **passed**.
- `npx tsc --noEmit --incremental false`: **passed**.
- `npm run build`: **passed**; dynamic authenticated routes compiled successfully.
- Production measurements above were taken from the deployed site before this workspace instrumentation was deployed.
- Unmeasured: production Supabase operation durations and database execution plans; controlled TTFB and network decomposition; true cold/warm cache comparison; verified image transfer sizes and decode duration; route-specific initial JavaScript transfer; long-task attribution; component render counts; desktop and actual mobile devices; throttled network; multiple accounts; failed writes/retries; logout/account switching; and Realtime reconnect behavior.
