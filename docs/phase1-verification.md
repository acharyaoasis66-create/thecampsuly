# Phase 1 verification report

**Run date:** 2026-12-01  
**Status:** Verification incomplete; Phase 1 is not declared complete.

## Features successfully tested

- Supabase project and Auth API reachable; local URL and publishable key match the active project.
- Authenticated sign-in completed in the browser with an existing confirmed account.
- Session survived a full page reload and a second tab in the same browser context.
- Logout cleared access; protected `/home` and `/onboarding` routes redirected to login afterward.
- Invalid credentials returned Supabase's generic “Invalid login credentials” response. Password mismatch was rejected without creating an account.
- Profile update was persisted, read back after reload, and the temporary test bio was restored to its original empty value.
- Landing, login, signup, and authenticated home were checked at 320, 375, 768, and 1280 px. No horizontal overflow was observed.
- Checked the mobile Home/Profile/Log out navigation, safe-area spacing, and light/dark theme tokens. Added an accessible loading indicator, retryable error boundary, and profile-save status notice; these pass the production build.
- Production build, TypeScript, ESLint, and `npm audit` passed. Dependency audit reported zero vulnerabilities.

## Database operations verified

- The active `TheBOOK` Supabase project has four migration records, matching the ordered files in [`supabase/migrations/`](../supabase/migrations/).
- Existing Phase 1 tables were present before migration tracking. The idempotent foundation migration was reconciled and recorded; security and privilege follow-up migrations were applied.
- All five application tables have RLS enabled. Anonymous REST reads of `profiles`, `student_verifications`, and `follows` were denied.
- Rollback-only SQL tests confirmed an unrelated authenticated identity could not read or update a private profile or verification record.
- Authenticated users could read and update their own profile and create/read their own pending verification request; a non-admin verification status update affected zero rows.
- A simulated admin role could pass the role check and insert, update, and delete an institution; the transaction was rolled back.
- Profile edits through the app persisted to Supabase and were restored after the test.

## Security issues discovered and fixed

- Removed `SECURITY DEFINER` from the exposed admin-role helper; it now runs as `SECURITY INVOKER`, has an empty search path, and is unavailable to `anon`.
- Replaced the role-table policy that called the helper recursively with a policy that lets an account read only its own role row.
- Split overlapping institution read/admin policies and added the missing authenticated table grants required for RLS-authorized admin CRUD.
- Set an explicit empty `search_path` on the profile timestamp trigger function.
- Added an index for the student-verification institution foreign key.
- Supabase security advisor no longer reports the database-function/policy findings. It still reports that leaked-password protection is disabled; this is a project Auth setting and remains outstanding.
- Performance advisor now reports only unused indexes for not-yet-built institution/course discovery and verification filtering; retain them for those planned queries and re-evaluate when those features ship.

## Remaining configuration requirements

- SMTP is not configured and email confirmation is required (`mailer_autoconfirm` is off). Configure an email provider in Supabase Auth before testing a new signup or email-confirmation flow.
- Enable leaked-password protection in Supabase Auth settings: [Supabase password strength and leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- Google OAuth remains disabled and is not part of this verification.
- The former Figma/Stitch direction is retired; the [new Campusly design system](../DESIGN.md) is the current source of truth.

## Outstanding bugs and verification gaps

- **Signup / fresh-profile creation:** not verified. Testing requires the SMTP configuration above; the existing confirmed account used for the real login test already had a profile.
- **Password recovery:** not implemented. Email confirmation/recovery requires the same email-delivery setup.
- **Expired-token behavior:** logout and missing-session redirects were verified, but a naturally expired access/refresh token was not available to test.
- **Follow-policy end-to-end tests:** policy definitions and access rules were audited, but follow-request/acceptance actions need a second test profile to exercise fully.
- **Student verification workflow:** the RLS-protected status table exists, but student-facing submission and moderator review screens are not implemented.
- No other application defect was found in the exercised flows. The feed and Phase 2 functionality remain intentionally unimplemented.

## Completion decision

Phase 1 is **not complete** yet. Real sign-in, session persistence, logout, protected-route behavior, profile edit persistence, and key RLS paths have been verified against Supabase. Signup and new-profile creation remain blocked by missing SMTP/email confirmation, and leaked-password protection still needs enabling. Re-run those checks after configuration before declaring Phase 1 complete.
