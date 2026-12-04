# Campusly redesign performance report

Date: 2026-12-04

## What changed

- Preserved the Next.js App Router, server-side Supabase authentication, RLS, and existing server actions.
- Added a persistent-shell route status and active-navigation feedback for internal links.
- Added an authenticated-route loading boundary with content-shaped skeletons.
- Feed tabs update their selected state immediately and announce that server data is still refreshing.
- Kept personalized data request-scoped; no global or cross-user cache was introduced.
- Used a CSS-only perspective scene on the landing page. No WebGL package, model download, or continuous animation loop was added.

## Measurements

| Environment | Route / viewport | Result | Interpretation |
| --- | --- | ---: | --- |
| Deployed, before redesign | Public landing, 876 × 426 | DOMContentLoaded 1,782 ms; load 1,792 ms; 16 resources; 173,656 bytes | One uncontrolled browser sample. LCP was unavailable. |
| Local development, after redesign | Warm `/` → `/login`, 876 × 426 | 128 ms until email field visible | One client-navigation sample; not authenticated or production. |
| Local responsive check | Landing, 320 px wide | Document width matched viewport (320 px) | No horizontal overflow observed. |
| Local responsive check | Login, 320 px wide | Document width matched viewport (320 px) | No horizontal overflow observed. |

These are not a controlled before-and-after comparison. The redesign has not been deployed, so post-change production performance is not yet measurable. No production LCP, INP, CLS, feed/navigation timings, or network-throttled results are claimed.

## Framework decision

Retain Next.js. The application already uses persistent App Router layouts, `Link`, route prefetching, request-scoped auth/profile deduplication, and server-side RLS-aware reads. The observed cost is in server-rendered authenticated data loading; there is no authenticated production trace demonstrating that Next.js itself causes the delay. A Vite migration would require rebuilding routing, server actions, SSR auth, and deployment without proven improvement.

## Constraints and next steps

- The authenticated routes could not be exercised in production without a test account; no credentials were read.
- Production verification requires deploying this code and measuring authenticated Following/Campus, Notifications, Messages, and Profile transitions with a consenting test account.
- Do not add a user-scoped client cache until route traces identify repeat reads and account-switch invalidation is defined.
- `npm run build` was not run because the existing development server uses the shared `.next` directory.
