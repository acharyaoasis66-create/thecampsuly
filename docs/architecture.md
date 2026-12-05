# Architecture and delivery plan

## Phase 1 foundation

- Next.js App Router, React, strict TypeScript; server components for protected reads and server actions for writes.
- Shared authenticated routes use keyed page stages for subtle entrance and card interactions; the landing and account pages use the same reduced-motion-aware visual language without a new animation dependency.
- A Next.js proxy refreshes Supabase Auth cookies; server components use `getUser()` for trusted identity checks.
- Supabase Auth and Postgres access use the public publishable key (legacy anon key supported). Authorization is enforced by Postgres RLS; no service-role key is used by the app.
- `/`, `/login`, `/signup`, `/onboarding`, `/home`, and `/profile/[username]` are the foundation routes.
- The former Figma/Stitch direction is retired. The current design source of truth is the [Campusly design system](../DESIGN.md).

## Social experience

- `/home` provides database-ranked For You, Following, and Campus feeds; `/explore` searches visible students, posts, and campuses; `/profile/[username]` shows privacy-filtered profiles and posts.
- `/post/[id]` provides a shareable post view, and `/notifications` reads and marks the signed-in student's notifications.
- Server actions and RLS back posts, image storage, reactions, comments/replies, bookmarks, reposts, follows, polls, mentions, reports, and notifications. Social tables are created by the ordered migrations in `supabase/migrations/`.
- No sample activity is seeded. See [phase2-verification.md](./phase2-verification.md) for what has and has not been verified against the live project.

## Phase 3 student ecosystem and messaging

- `/communities` and `/communities/[slug]` provide searchable circles, public joins, private membership requests, moderation, announcements, pinned posts, and member discussions.
- `/study` provides academic questions and answers, attributed study-resource links, public/private rooms, and room invitations. `/study/questions/[id]` provides voting and accepted answers.
- `/opportunities` and `/opportunities/[id]` provide approved listings, verified-publisher requests, saving, and application tracking.
- `/messages` and `/messages/[id]` provide direct and group conversations, private paginated history, realtime updates with catch-up on reconnect/focus, optimistic sends, retryable failures, ephemeral member-only typing indicators, read receipts, unread message notifications, search, pins, and group invitations. Browser inserts use a client-generated UUID as the row ID, so a retry after an ambiguous network failure is idempotent; Postgres RLS remains the authorization boundary. One filtered channel serves an open conversation, and one RLS-filtered channel serves the inbox. Public profiles provide a direct-message action; the inbox also supports starting a message by username. The direct-message RPC's variable/column ambiguity fix is in `20261202175500_direct_message_rpc_ambiguity.sql`; durable message notifications and RLS-respecting unread-count/read RPCs are in `20261205183000_message_notifications.sql`; private broadcast access and user-owned avatar storage are in `20261205195000_typing_and_avatar_storage.sql`.
- Profile onboarding accepts optional JPG, PNG, or WebP photos up to 3 MB. Files are stored under the authenticated user's path in the public `campusly-avatars` bucket; the profile row remains protected by its existing RLS and column grants.
- Ecosystem and messaging schema, indexes, storage access, and RLS are in `supabase/migrations/20261202170000_student_ecosystem.sql` and `supabase/migrations/20261202173000_messaging.sql`.
- New migrations have not been applied to the configured remote project from this workspace: `.env.local` contains only the public URL and publishable key, and the Supabase CLI is not linked/authenticated to a database. Applying DDL requires an authenticated Supabase CLI session and the database password; never store the service-role key or database password in `NEXT_PUBLIC_*`.
- Realtime recovery runs after channel subscription, browser visibility restoration, and network recovery; there is no 15-second polling loop. Development builds log `local-feedback`, `persistence`, `subscription-ready`, `sync`, and realtime handler timings in the browser console. These are instrumentation points, not production telemetry or a substitute for measuring event transit with real accounts.
- The product polish scope, findings, verification, and unmeasured scenarios are documented in [product-polish-report.md](../product-polish-report.md).
- No sample activity is seeded. See [phase2-verification.md](./phase2-verification.md) for what has and has not been verified against the live project.

## Local setup

1. Install Node.js 20.9 or later.
2. Run `npm install`.
3. Create a Supabase project, configure email/password auth, set the app's local redirect URL, and enable SMTP for confirmation emails. Enable leaked-password protection in Supabase Auth settings.
4. Copy `.env.example` to `.env.local`; set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
5. Authenticate/link the Supabase CLI to the intended project, then apply the ordered SQL migrations in `supabase/migrations/`. CLI database credentials are separate from the public app key; keep them out of source control and browser-exposed environment variables.
6. Run `npm run dev`. Without Supabase configuration, the marketing pages remain viewable and account actions report that setup is required.

The publishable/anon key is intended for browser-facing use; never put the Supabase service-role key in a `NEXT_PUBLIC_*` variable or client bundle.

## Data and access

- `auth.users` is the identity source; `profiles` is the public/limited profile record.
- `institutions` holds the optional institution catalog. `institution_name` supports students whose institution is not yet in the catalog.
- `student_verifications` stores verification method/status only. Private evidence uploads and review workflow are not implemented in this phase.
- `app_roles` is provisioned out-of-band by a trusted administrator; no user-facing role mutation exists.
- `follows` distinguishes active follows from private-profile follow requests; only accepted follows grant access to private profile reads. Block/mute behavior and feed queries remain later-phase work.
- Public profile reads require an authenticated session. Private profiles are visible only to their owner and accepted followers, as represented in `follows`.
- Profile onboarding inserts new rows, while profile edits use a column-scoped update. Do not use `upsert` for profiles: the social migration intentionally revokes table-wide update privileges to protect managed columns.
- Follow insertion uses the restricted `is_profile_public` helper to avoid an RLS cycle between `profiles` reads and `follows` writes. The helper reveals only whether a profile is public; its policy and function grants are updated by `20261202174500_follow_policy_no_recursion.sql`.
- Post media insertion verifies storage ownership through the restricted `user_owns_post_media_object` helper. This avoids an RLS cycle between `post_media` inserts and the storage object read policy; apply `20261202182000_post_media_policy_no_recursion.sql` to the remote project.
- Reaction updates write only `reaction_type`, matching its column-scoped grant. Reply-parent validation uses `can_reply_to_social_comment` rather than selecting `comments` inside its own insert policy; reaction/comment grants and policy are repaired by `20261202183000_reaction_and_comment_policy_fixes.sql`.
- The role-check helper is `SECURITY INVOKER`, and each account can read only its own `app_roles` row. Admin institution writes are additionally gated by RLS.

## Roadmap

1. **Foundation:** Design language, responsive shell, account entry, profile onboarding, base schema/RLS.
2. **Social experience:** Posts/media, comments, reactions, follows, bookmarks, global search, and notifications (implementation in progress; see verification report).
3. **Communities and communication:** Community membership/discussions, and core direct/group messaging are implemented; stories, attachments, and message reactions remain future work.
4. **Student ecosystem:** Communities, Q&A, attributed resource links, study rooms, and opportunity/application tracking are implemented. Resource file upload, external reminders, events, projects, and marketplace remain future work.
5. **Engagement:** Contribution-based XP, achievements, challenges, recommendation signals and progress summaries.
6. **Admin and safety:** Moderation queue, verification review, privacy controls, abuse prevention, export/deletion and RLS audit.
7. **Polish:** Dark mode controls, mobile/accessibility pass, media performance, testing and deployment docs.

Each later phase must use real persistence and authorization before a feature is described as available. External AI, OAuth, and payments stay disabled until explicitly configured. Realtime messaging and private resource storage require the corresponding SQL migrations to be applied.
