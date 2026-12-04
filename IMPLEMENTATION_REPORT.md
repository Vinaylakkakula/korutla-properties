# Korutla Properties - Implementation Report

## Verification status (read first)
| Check | Result |
|---|---|
| `npm install` | **NOT RUN** - the build sandbox had no network access |
| `npx tsc --noEmit` | **NOT RUN against real dependencies.** A syntax-level parse was run with a standalone compiler (it found and I fixed one unbalanced JSX block in `AgentProfilePage.tsx`). Remaining output was only missing-package noise because `node_modules` was absent. Type errors may still exist. |
| `npm run build` | **NOT RUN** |
| OTP delivery (email/SMS) | **UNVERIFIED** - needs your Supabase project, SMTP and SMS provider |
| RLS / column grants / storage policies | **UNVERIFIED** - written but never executed against a database |
| Admin flows, responsive layout | **UNVERIFIED** - never opened in a browser |

Please run: `npm install && npx tsc --noEmit && npm run build`, then follow `supabase/README.md`, and test the checklist at the bottom. Expect to fix a few small type errors on first compile.

## What changed
**Auth** - Passwordless Supabase Email OTP (primary) and Phone OTP (+91, optional, needs a paid SMS provider). 6-box code input, 60 s resend cooldown, attempt limit, clear error states (invalid/expired, rate limited, network, provider not configured, disabled account). Session persistence and restore by supabase-js, sign out, multi-tab sync. No hard-coded or fake OTPs. Password sign-up/forgot-password pages removed (routes redirect to `/signin`).

**Protected details** - `/property/:id` and `/schedule-visit/:id` require sign-in and return the user to the original property after OTP (`safeRedirect` blocks open redirects). Enforcement is in the database: anonymous users have column-level SELECT only on public listing columns (no address, images, plot details, coordinates, agent phone/email) and only on `published` rows. The full row is fetched only when signed in.

**Admin app** (`/admin/*`, separate layout, forest green / white / gold): login, dashboard, properties, users, agents, inquiries, visits, locations, reviews, notifications, settings. Admin = `profiles.role = 'admin'` in the database, checked by RLS and RPCs (never from user metadata, email, or localStorage). All hard-coded PINs/passwords removed. Dashboard stats come from the `admin_dashboard_stats` RPC.
- Properties: search, filters, sort, pagination, create/edit, multi-image upload to Storage, agent assignment, approve/reject (with reason)/publish/unpublish, featured/premium/verified, sold/rented, delete with confirmation.
- Users: list, search, role change (buyer/seller/agent only), enable/disable, edit name/phone.
- Inquiries/Visits: filters, status, agent assignment, internal notes, follow-up date, call/WhatsApp/email links, approve/reject visits.
- Locations, Agents, Reviews (moderation), Notifications (read/unread).

**Public site / user dashboard** - mock data removed; real data only, with loading/error/empty states. If Supabase is not configured or unreachable, a clear screen is shown instead of fake listings. No success toast is shown before the database confirms. Favourites sync to `saved_properties` when signed in. Users can submit listings (go to `pending` for admin approval). Dashboard: overview, saved, inquiries, visits (cancel), messages, profile, my listings, settings.

**Supabase** - official SDK everywhere; env vars are only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; the hard-coded fallback URL/key was removed. `.env.example` has no real values.

## Agent accounts (migration 002) - added after the first delivery
Separate login per agent. Admin adds the agent with their login email; on first email-OTP sign-in the account links itself (`link_agent_account()` RPC, confirmed emails only) and gets role `agent`. `/agent` portal: overview, inquiries (status + own notes, call/WhatsApp/email), visits (approve/reject/complete + notes), listings (assigned + own, with approval status; adding goes through `/sell` and stays pending). Enforced in the database: RLS limits rows to the agent's assignments, triggers restrict agents to status + notes, demoting the role removes access instantly. **UNVERIFIED**: migration 002 has never been run; the agent pages have never been opened in a browser.
**Agent self-registration (migration 003):** `/agent/register` (email OTP, then a details form) creates a *pending* application via `register_as_agent()`; an admin approves/rejects in Admin > Agents (`admin_set_agent_status()`), which sets/removes role `agent`. Until approved the person has no agent access and is hidden from the public agent list (RLS on `agents.status`). **UNVERIFIED** like the rest - migration 003 and the pages have not been run.
Also added `vercel.json` (SPA rewrites for direct URLs and refresh).

## Database (`supabase/migrations/001_secure_auth_and_rls.sql`)
Idempotent, non-destructive. Adds publish workflow, `is_active`, agent/admin-note columns, `localities`, `notifications`, `admin_activity_log`. Helper functions `is_admin()`, `current_agent_id()`. Triggers: profile creation (role always `buyer`), block role/active self-edit, non-admin property writes forced to `pending`, inquiry rate limit (10/hour), visit-update guard (users may only cancel), server-generated notifications, admin audit log. Old permissive policies are dropped and replaced with least-privilege policies and column grants. Storage bucket locked to 5 MB JPEG/PNG/WebP; admin writes `properties/`, users write only `submissions/<uid>/`.

## Security notes
- Service-role key is never used in the frontend.
- Rotate the previously committed anon key - steps are in `supabase/README.md` section 9.
- Back up before running the migration on a live project; it replaces every existing policy.

## Required external setup
Email template with `{{ .Token }}`, custom SMTP for production, optional SMS provider (paid), Site URL/redirect URLs, first admin via SQL. All described in `supabase/README.md`.

## Known limits / left as-is
- `CityPage` and the `src/data/*.ts` seed files are still in the repo (static city metadata; seed data is no longer used as a fallback).
- Phone OTP is optional and untested.
- Page-level search in the admin top bar searches properties only.

## Test checklist
1. Signed-out: open `/property/<id>` -> redirected to `/signin`, then back after OTP.
2. In the Supabase SQL editor as `anon`: `select address from properties` must fail.
3. Wrong/expired OTP shows an error; resend is blocked for 60 s.
4. Non-admin signs in at `/admin/login` -> "not an administrator".
5. Promote an admin via SQL; create a property with images; approve a user submission.
6. Disable a user -> they can't sign in; refresh and second-tab logout behave.
