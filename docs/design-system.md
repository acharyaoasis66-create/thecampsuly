# TheBOOK design system

## Direction exploration

1. **Campus Gazette** — editorial paper surfaces, disciplined Swiss grid, ink typography, and one vivid signal color. Feels like a living student publication.
2. **Night Studio** — dark-first creator culture, electric accents, dense media, and cinematic full-bleed moments. Distinctive, but less comfortable for long reading.
3. **Field Notes** — warm utility, hand-marked details, earthy colors, and scrapbook-like modules. Welcoming, but risks looking handcrafted rather than like a durable digital platform.

## Selected direction: Campus Gazette

TheBOOK is the front page of student life: a social publication made by students, not a school portal. Editorial typography and a precise grid bring clarity; a vermilion accent gives the product a recognizable pulse. Real content should supply the color and texture. UI decoration stays restrained. No gradients, glass effects, or generic dashboard cards.

### Brand

- **Wordmark:** `theBOOK`, set in a confident serif; the lowercase name signals a shared publication.
- **Voice:** Curious, encouraging, student-to-student. Clear, never institutional.
- **Signal:** Vermilion marks primary actions, selected navigation, and important status. Never use color alone to convey meaning.
- **Iconography:** Lucide outline icons, consistent 18–20 px size, paired with labels where meaning is not universal. Icons are not emoji.

### Color tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#F7F4ED` | `#181714` | Page background |
| `surface` | `#FDFBF7` | `#1F1E1A` | Content surfaces |
| `ink` | `#24231F` | `#EDE9DF` | Primary text |
| `muted` | `#56544C` | `#B5B0A4` | Secondary text |
| `line` | `#D4CEC2` | `#38362F` | Dividers and borders |
| `signal` | `#AD2B1B` | `#FFB4A7` | Accessible actions and active states |
| `signal-container` | `#D94A36` | `#D94A36` | Vermilion fills and brand emphasis |
| `signal-ink` | `#FFFFFF` | `#680300` | Text on signal |
| `positive` | `#377A59` | `#83C29C` | Success |
| `caution` | `#A8651B` | `#E5B36E` | Warnings |

Use solid color fills. Dark theme uses the same hierarchy, not inverted pure black. Illustration and button surfaces have theme-aware tokens too.

### Typography

- Display / editorial headings: **Newsreader**, regular weight; short, sentence-case, compact.
- Interface and long-form reading: **Lato**, then system UI.
- Metadata: **Spline Sans Mono**, 11–12 px, medium weight, muted color.
- Body: 15–16 px with 1.55 line height. Avoid long all-caps labels.
- Numeric tabular alignment for counts and dates.

### Layout and spacing

- 4 px base spacing; common steps 8, 12, 16, 24, 32, 48, 64.
- Desktop: centered 1440 px maximum canvas; 224 px navigation rail, flexible 600–680 px main column, 280 px contextual rail, 24 px gutters.
- Tablet: 72 px icon rail, main column up to 680 px, contextual rail progressively hidden.
- Mobile: edge-to-edge reading canvas, 16 px gutters, fixed 5-item bottom navigation with safe-area padding; compose action remains reachable without covering content.
- 1 px dividers define editorial sections. Use 6–10 px radii for controls and media; avoid turning every region into a card.
- Motion: 120–200 ms ease-out for feedback and navigation. Respect `prefers-reduced-motion`; never animate content to delay access.

### Components and states

- **Buttons:** 40 px minimum height; primary solid signal, secondary outlined, tertiary quiet text. Clear hover, focus-visible, pressed, disabled, and loading states.
- **Fields:** persistent labels, explicit error text, visible focus ring, autocomplete and password-manager support.
- **Navigation:** labeled active item with signal marker; mobile bottom navigation labels remain visible.
- **Feed entries:** author and timestamp header, content-first text/media, compact action row, divider between posts. Use a restrained set of eight reactions with visible aggregate counts; avoid repeated floating cards.
- **Comments:** conversational, one-level replies with timestamps, comment likes and author edit/delete controls. Expand longer threads progressively and keep post actions visually distinct from comment actions.
- **Media:** aspect-ratio aware, lazy-loaded, alt text; controls remain visible and keyboard accessible.
- **Profile:** prominent identity and institution, optional cover and avatar, privacy-aware counts, editable sections with progressive disclosure.
- **Feedback:** skeletons for loading, inline errors with retry, useful empty states with a single next action; never imply an unsaved action succeeded.
- **Accessibility:** WCAG AA contrast, semantic landmarks, keyboard operability, clear labels, reduced-motion support, 44 px touch targets on mobile.

### Core screen compositions

| Screen | Composition |
|---|---|
| Landing | Editorial masthead, concise promise, student-life preview, direct sign-in/create-account paths; no SaaS gradient hero |
| Authentication | Quiet focused form; email/password, recovery, email verification, and explicit provider availability states |
| Onboarding | Saveable steps for identity, institution, interests, verification choice, and privacy/discovery controls; progress and skip where optional |
| Main feed | Following / For you / Campus selection, real story rail only when data exists, text-first posts, contextual opportunities |
| Explore / search | Search-led index with suggestions, recent queries, meaningful filters, topic and community discovery |
| Student profile | Identity-led masthead, follow/edit action, posts/projects/about sections, privacy-aware counts and visibility |
| Individual post | Reading-first content, media viewer, action row, nested discussion, report/share/save actions |
| Communities | Community directory with campus/topic filters, membership state, rules, moderators and clear public/private distinction |
| Community discussion | Community masthead, announcement and discussion stream, event/resource context, member-appropriate posting |
| Direct messages | Desktop conversation list + active thread; mobile list and thread are separate navigable screens; safety/report affordances |
| Stories | Full-viewport media with explicit close/progress controls, privacy and replies; no forced autoplay |
| Short video | One vertical video per viewport with visible playback controls, captions, creator and actions; swipe is optional on mobile |
| Academic workspace | Searchable subject questions, answer sorting, accepted-answer treatment and resource references |
| Study rooms | Participant list, shared focus timer, goals and room discussion; public/private access made explicit |
| Events | Editorial event listings, date/location/eligibility, registration state and reminders |
| Opportunities | Filterable opportunities with source, deadline, eligibility, verified-submitter status and save/reminder actions |
| Notifications | Grouped activity with read state, preference access and a calm, useful empty state |
| Settings | Account, privacy, discovery, notification, quiet-hours, accessibility and deletion/export controls grouped by intent |
| Admin moderation | Separate role-protected queue, evidence context, action confirmation and immutable audit trail |

### Additional ecosystem surfaces

- **Resources:** subject/semester filters, creator attribution, file preview and clear report/copyright controls.
- **Projects and teammate discovery:** project-first portfolio, collaborator credits, skills and explicit open-to-collaborate state.
- **Student marketplace:** image-led listings with price, campus, seller identity, contact and report controls; no implied payment processing.
- **Study and productivity tools:** timetable, assignments, goals and session recap appear when invited, never as the main social feed.
- **Achievements:** progress is tied to learning/helpfulness, with accessible reduced-motion celebration and no streak-loss pressure.
- **Moderation/account safety:** report, block, mute, quiet hours, privacy and deletion affordances remain reachable from the relevant context.

### Component variants and states

- Buttons: primary, secondary, quiet, destructive, loading, disabled, hover, pressed, keyboard focus.
- Fields: empty, filled, invalid with inline explanation, disabled, submitting, and password-manager/autofill states.
- Membership/follow: not joined, pending, member, moderator; public and private profile requests are distinct.
- Feed and search: loading skeleton, populated, empty, retryable error, offline/unavailable.
- Media: loading, paused/playing, muted/unmuted, captioned, failed with retry, keyboard and touch controls.
- Notifications/messages: unread/read, delivered/seen when implemented, no-conversation state, restricted contact, blocked sender.
- Admin decisions: pending, approved, rejected, escalated; require clear confirmation and audit context.
- Theme: the same component states, contrast, dividers, and focus treatment are specified in light and dark.

### Responsive and theme behaviors

- Light and dark themes share dimensions, type scale, and semantic colors.
- Desktop uses persistent left navigation and optional context; tablet removes context before compressing content; mobile becomes a focused, bottom-navigation-driven experience.
- Breakpoints: 640 px (mobile-to-tablet), 1024 px (tablet-to-desktop), 1280 px (wide editorial grid).
- Forms, dialogs, media controls, focus rings, and empty states must be checked in both themes and at 320 px width.

### Stitch implementation tokens

The connected Stitch design system is the source for the live theme tokens above. Its canvas is 1360 px wide, with a 220 px navigation rail, a 640–680 px reading column, and a 320 px contextual column. Use the warm paper and charcoal-ink palette, Newsreader/Lato/Spline Sans Mono type stack, a 4 px spacing rhythm, and 2–8 px component radii. The full extracted token set is in `.agents/skills/stitch-react-components/resources/style-guide.json`; screen metadata and downloaded HTML references are in `.stitch/`.

Stitch did not expose per-screen PNG assets through MCP. The downloaded screen HTML is the visual fallback; screens not stored as local HTML were still retrieved through MCP for inspection. This is not a claim of pixel-diff validation against original screenshots.

### Figma status

No Figma MCP integration or Figma extension is available in this workspace. This document is the design-system source of truth until a connected Figma workspace is provided. It records the direction and screen compositions before frontend implementation; it is not a claim that high-fidelity Figma frames have been created.
