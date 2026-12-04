# Campusly framework evaluation

Date: 2026-12-04

## Decision

Keep Next.js App Router. The evidence does not justify a Vite migration. Prioritize client-side route feedback, progressive boundaries, route-local caching where safe, and measurement of authenticated route requests before changing frameworks.

## Current architecture observed

- Next.js 16 App Router with server-rendered authenticated pages and a shared `(authenticated)` layout.
- Internal navigation already uses `next/link`; the shell persists across protected-route navigation.
- `getAuthenticatedAppContext` uses request-scoped `React.cache` to deduplicate authentication/profile access within a render. This is not a cross-user cache.
- Supabase SSR authentication and RLS are used for page data. Mutations use server actions and `revalidatePath`.
- Several independent page queries already start concurrently. Home's feed, topics, follows, and suggestions use `Promise.all`; Explore starts independent query groups together. Notifications still fetches actor profiles after notification rows because actor IDs are needed.
- Authenticated routes remain data-dependent server renders; navigation can wait for a server request and Supabase reads. The existing generic route loading UI does not provide immediate route-specific feedback in the persistent shell.
- Existing routes cover Home/feeds, Explore, profiles, posts, notifications, messages, communities, study, and opportunities, plus login/signup/onboarding. A Settings route, stories, and short-form video routes were not found in the route tree; this redesign does not invent those missing product features.

## Next.js versus Vite

| Concern | Keep Next.js | Migrate to Vite |
| --- | --- | --- |
| Current production model | SSR/App Router and authenticated server data are already integrated | Would require a client-router/data architecture and a separate deployment rewrite |
| Navigation | Client navigation and persistent layouts are available; authenticated server data still incurs route work | Client route changes can be instant for cached data, but cache and optimistic states must be built |
| Supabase auth | Existing SSR cookies, route checks, server actions, and RLS-aware reads remain | Client SDK integration is possible, but SSR/session handling and server-only actions must be reimplemented |
| Initial load | Server-rendered HTML with route loading support | SPA shell and route chunks; initial JavaScript/hydration may increase |
| Production performance evidence | No authenticated deployed route timing is available in this audit | No benchmark demonstrates that replacing Next removes the measured bottleneck |
| Migration cost/risk | Targeted improvements preserve current feature and URL structure | High: routing, server actions, auth, rendering, deployment, and every data route need migration and parity tests |

Development server startup speed is not evidence of faster production navigation. A Vite SPA may help after the first data load if it has a correct user-scoped client cache, but it does not eliminate Supabase latency or provide that cache automatically. Do not migrate without authenticated production traces that isolate a Next-specific cost.

## Production measurement and limitations

An unauthenticated browser visit to `https://the-campusly.vercel.app/` was sampled on 2026-12-04. The browser reported an 876 × 426 viewport, DOMContentLoaded at 1,782 ms, load at 1,792 ms, 16 resource entries, and 173,656 transferred bytes. LCP was unavailable in the browser's buffered entries. This is a single public landing-page sample, not a controlled cold-cache or Core Web Vitals run.

No authenticated test account was available. Feed, Following/Campus, Notifications, Messages, and Profile production navigation latency, INP, CLS, and throttled-network results were therefore not measured. No credentials were read or used for this audit.

After the redesign, a single local development-mode navigation from `/` to `/login` took 128 ms until the email field was visible at an 876 × 426 viewport. This public route sample confirms client navigation is functioning, but it does not measure authenticated production navigation and is not comparable to the deployed document-load sample above.

## Next engineering steps

1. Deploy the redesign, then instrument authenticated production route transitions and Supabase request durations with a consenting test account.
2. Measure Following/Campus and Notifications with cold/warm navigation on desktop/mobile and throttled connections.
3. Only add a user-scoped browser cache after identifying a repeated query and defining account-switch invalidation.
4. Reconsider Vite only if traces show a material Next server-navigation cost that targeted improvements cannot remove.
