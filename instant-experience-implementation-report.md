# Campusly Instant Experience Implementation Report

Date: 2026-12-07

## Summary

Implemented targeted responsiveness changes in the existing Next.js/Supabase architecture. Kept the authenticated shell, RLS enforcement, request-scoped auth context, and server-side data reads. Did not add a state-management dependency, global private-data cache, speculative database index, or paid service.

## Bottlenecks addressed

- Navigation feedback immediately hid the current destination content and substituted a skeleton before the new route was ready.
- Inbox Realtime events for conversations outside the user's loaded list still created a new array and sorted it, causing avoidable list renders.
- Poll votes and notification read updates waited for the server before showing the user's choice.

## Changes implemented

- **Navigation:** Kept the current route content visible while a destination is loading. The persistent shell still marks the intended destination and announces navigation; actual route loading boundaries remain available for genuinely pending content.
- **Inbox:** Return the existing conversation state unchanged for unrelated or non-newer events. Only copy/update/sort the array when the message belongs to a loaded conversation and changes its preview or unread count.
- **Polls:** Mark the selected option and increment its local count immediately. Restore the prior poll and show an error if the server rejects the vote or the request fails. The server remains authoritative, and duplicate votes remain blocked while the request is pending.
- **Notifications:** Mark the currently unread rows as read immediately. Restore the prior rows and display an error if the server action fails.
- Existing optimistic post reactions, bookmarks, reposts, comments/replies, follows, and stable-ID message sends were retained; this patch did not replace their state architecture.

## Architecture decisions

- Kept authenticated data server-rendered and per-request; no cross-user client/server cache was introduced.
- Kept Supabase auth verification and RLS-backed mutations unchanged.
- Did not alter feed page size, query shape, realtime channel authorization, Storage URLs, or database indexes without production timings/query plans.
- Did not add artificial animation/delay, pretend upload percentages, or claim persistent success before server confirmation.

## Before/after measurements

There is **no valid before/after production comparison for this patch**: it has not been deployed, and the local development server was not available for a matching post-change run.

Available measurements:

| Condition | Metric | Result | Caveat |
| --- | --- | ---: | --- |
| Deployed app public/login surface, 2026-12-07, 876 × 426 | Response start | 200.1 ms | One uncontrolled browser sample |
| Same sample | DOMContentLoaded / load | 1,849.9 / 1,923.6 ms | Not authenticated |
| Same sample | FCP | 3,412 ms | One browser sample; not Lighthouse |
| Same sample | Resources / summed reported transfer | 21 / 266,634 bytes | Cross-origin bytes may be omitted |
| Historical local `/home`, 2026-12-02, 1280 × 900 | FCP / LCP | 1,308 / 1,912 ms | Development mode; not comparable |
| Historical local warm `/home` → `/explore` | Time to heading | 1,964 ms | Single historical sample |

The local server did not respond at `localhost:3000` during this task. No authenticated production account was used, so click-to-first-feedback, destination-content time, Supabase duration, message delivery, and route cache metrics could not be collected.

## Validation

- Targeted ESLint on all four changed components: passed.
- TypeScript check (`npx tsc --noEmit --incremental false`): passed.
- Authenticated browser, mobile device, slow-network, rapid-action, failure/reconnection, account-switch, and logout tests: not run; no authenticated browser session or local app server was available.

## Remaining bottlenecks and follow-up

- Authenticated route transitions still wait for route-specific server reads; request-level production timings are needed to identify which calls dominate.
- Feed images still use signed private Storage URLs without Next image optimization. Image size/transfer/decode impact requires a measured production trace.
- Social toggle actions still perform server-side verification and may require read-then-write requests; keep these secure unless timing evidence supports a safe atomic server-side operation.
- The inbox subscription can still receive events that are filtered client-side; production RLS/fanout measurements are needed before changing subscription scope.
- Bundle sizes, long tasks, INP/CLS, query plans, realtime recovery, multiple-account isolation, and deployed post-change metrics remain unverified.
