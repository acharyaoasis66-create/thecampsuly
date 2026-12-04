# Campusly performance report

Date: 2026-12-02

## Summary

Applied targeted query and image-priority improvements without changing Supabase policies, caching private data, adding dependencies, or changing infrastructure. Local development samples improved, but the warm Explore navigation target of under one second was not consistently met. These measurements are not production Core Web Vitals.

## Before-and-after measurements

Measurements used the authenticated local Next.js development app at `http://localhost:3000`. Baseline figures are from the single pre-change samples documented in [performance-audit.md](./performance-audit.md). After figures are small repeat samples after the changes; their median is reported where multiple samples were captured.

| Metric | Baseline | After | Notes |
| --- | ---: | ---: | --- |
| Home LCP, desktop 1280 × 900 | 1,912 ms | 1,392 ms median (1,176 / 1,608 ms) | Local browser LCP observer |
| Home LCP, mobile-sized 390 × 844 | 1,796 ms | 1,648 ms median (1,596 / 1,700 ms) | Emulated viewport, not a physical phone |
| Warm `/home` → `/explore` | 1,964 ms | 1,381 ms median (1,157 / 1,381 / 1,864 ms) | Until Explore heading appeared |

After introducing the persistent authenticated shell, a separate local warm `/home` → `/explore` smoke sample was approximately 1.12 seconds. This single sample is directional only and should not be compared as a controlled before-and-after measurement.

The first feed image now renders with `loading="eager"` and `fetchPriority="high"`; this was verified in the DOM. Image request duration varied substantially between runs (approximately 321–902 ms desktop and 404–509 ms mobile after changes), consistent with the private, cross-origin Storage dependency. The browser's cross-origin transfer-size values are unavailable. The local samples do not establish that production LCP will improve by the same amount.

The desktop LCP samples were below the 2.5-second goal. The three warm Explore samples did not consistently meet the under-one-second goal. INP and CLS were not measured; no Lighthouse or throttled-network run was available.

## Optimizations implemented

- **Explore query reduction:** Search and topic views no longer request follow lists or student recommendations they do not display. Search queries, trending topics, profile reads, and topic-row reads start concurrently where independent. The default Explore feed request now starts alongside its other independent reads.
- **Smaller Explore payload:** Default Explore requests six posts (the maximum it displays) instead of twenty, reducing post rows and signed media URLs. The main home feed and its pagination remain at twenty.
- **Notifications:** The independent profile and notification queries now run in parallel. Actor-profile loading remains dependent on the returned notification IDs.
- **Feed image priority:** The first feed image and Explore lead image use eager loading and high fetch priority. Existing image dimensions continue to reserve layout space; later feed images remain lazy-loaded.
- **Loading and navigation:** Existing Next.js `Link` navigation and loading skeletons were retained. No duplicate shell, custom route cache, or speculative global prefetch was added. A composer code-splitting experiment was removed because the development browser still loaded its chunk before interaction; it was not counted as a speedup.
- **Authenticated navigation shell:** Protected pages now share a persistent route-group layout. Request-scoped auth/profile lookups are deduplicated, the shell remains mounted during in-group navigation, and route-specific context content is cleared as the route changes. This does not globally cache private data.

## Remaining bottlenecks and limitations

- Repeat navigation times varied by more than 700 ms in the same local development session. Development compilation, browser cache, Supabase latency, and signed-image delivery make this unsuitable as a production benchmark.
- Each newly requested protected page still needs its own authenticated server data load; the persistent shell prevents remounting the shared navigation but does not eliminate route-specific server latency.
- Private feed media still downloads from Supabase Storage at original signed URLs. No thumbnail generation or safe image transformation path was verified. Do not globally cache or proxy signed URLs without authorization and expiry review.
- No production query timings or `EXPLAIN` plans were available. Existing indexes cover common feed, messaging, notifications, and search patterns; no speculative indexes were added.
- Vercel and Supabase deployment regions and production cache behavior could not be inspected. No paid infrastructure was added.
- Production Lighthouse, cold/warm network-throttled tests, physical mobile testing, bundle analysis, INP, and CLS remain outstanding.

## Validation

- `npm run lint`: passed.
- Source TypeScript check (`npx tsc --noEmit --project tsconfig.source-check.json`): passed. The temporary config was removed after the check.
- Standard `npm run typecheck`: blocked by stale generated `.next/types/validator.ts` references to pre-route-group page paths and the removed `src/app/api/calls/ice-servers/route.js`. The active source routes are under the authenticated route group; `.next` was left untouched to protect the running development server.
- `npm run build`: not run because the existing development server is active and a build could interfere with its shared `.next` directory.
- Browser smoke checks: feed and direct-message thread render; no call buttons or call-interface text remain. At a 320 px viewport the document had no horizontal overflow, and comment actions and the reaction picker measured 44 × 44 px.

## Recommended next steps

1. Run production Lighthouse and throttled desktop/mobile tests after a safe production build or in deployment preview.
2. Verify Vercel/Supabase regions and capture production Supabase query timings before changing infrastructure or indexes.
3. Use a user-authorized thumbnail/transform pipeline for private Storage media if image transfer remains the LCP bottleneck.
4. Measure route-specific server data loads and production navigation before considering further caching or prefetching.
