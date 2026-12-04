# Campusly performance audit

Date: 2026-12-02

## Deployed public-route sample (2026-12-04)

The public landing page at `https://the-campusly.vercel.app/` was inspected in a browser. One sample reported DOMContentLoaded at 1,782 ms, load at 1,792 ms, 16 resource entries, and 173,656 transferred bytes at an 876 × 426 viewport. Largest Contentful Paint was not available from the browser's buffered entries. Treat this as a single navigation sample, not a Lighthouse run or a production performance baseline.

No authenticated test account was available, so deployed timings for feeds, Following/Campus, Notifications, Messages, and Profile were not measured. The local development samples below are historical and are not comparable to this deployed public-page sample. See [framework-evaluation.md](./framework-evaluation.md) for the architecture decision and measurement limits.

## Baseline and method

Measurements were captured in the authenticated local Next.js development app at `http://localhost:3000`, after the audio-calling rollback and before performance changes. This is a single-browser diagnostic, not a production benchmark. Hot reload, browser cache, Supabase network variation, and development-mode rendering affect the results.

| Route / viewport | Response start | DOM ready | Load event | FCP | LCP |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/home`, 1280 × 900 | 285 ms | 1,283 ms | 1,286 ms | 1,308 ms | 1,912 ms |
| `/home`, 390 × 844 | 436 ms | 1,361 ms | 1,366 ms | 1,428 ms | 1,796 ms |

The home document transferred approximately 15 KB. The browser reported 22 resource entries; summed `transferSize` was 6.9 KB at desktop and 25.9 KB at mobile. These figures are incomplete: cross-origin Supabase Storage resources reported zero transfer size. The first feed image was the LCP candidate and took 587 ms (desktop) / 304 ms (mobile) in these samples. Next.js also warned that this above-the-fold image should be eager-loaded.

A warm client navigation from `/home` to `/explore` took 1,964 ms until its heading appeared. This was measured once in development mode, without network throttling. It is not a reliable production navigation benchmark.

## Observed bottlenecks

- The first feed image is initially lazy-loaded despite being visible above the fold, delaying LCP.
- Explore's search and topic views fetch suggested-student and follow data that those views do not display.
- Default Explore fetches 20 feed posts but renders at most six; media URLs are signed for all fetched rows.
- Notifications waits for the profile query before starting the independent notifications query.
- The post composer module is in the initial route's resource list even before its button is used. A client-side deferred-import experiment did not defer that request in the running Next.js development app and was removed rather than counted as an optimization.
- The route-level loading skeleton avoids a blank page, but the measured warm navigation remains slow in the development environment.

## Database and infrastructure findings

- Existing migrations contain indexes for common feed, messaging, notification, and search access patterns. No index change is justified without production query plans.
- Database `EXPLAIN` plans, production Supabase query timings, Vercel/Supabase regions, and deployment settings were not available from this local browser session.
- Feed media uses private signed Storage URLs and bypasses Next Image optimization (`unoptimized`). No thumbnail pipeline or safe, user-scoped image transformation was verified. Do not globally cache or proxy these private URLs without validating authorization and URL expiry.
- Lighthouse, throttled-network, production, and repeated-run measurements were not available. The measurements above must not be interpreted as production Core Web Vitals.

## Rollback verification observed during the audit

After a fresh document navigation, the inbox rendered two existing conversations and its direct-message actions. No call control or incoming-call interface appeared. The browser's post-rollback home resource list contained no audio-call history request. No database changes were made.

## Audit follow-up

The measured comparison and implemented changes are documented in [performance-report.md](./performance-report.md). The report also records unresolved production, database, and infrastructure checks.
