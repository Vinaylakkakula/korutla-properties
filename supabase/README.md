# Supabase setup - Korutla Properties

The app uses the official `@supabase/supabase-js` SDK. All access control is enforced in the database (RLS, column grants, triggers) - the React route guards are only UX.

## 1. Create the project
Create a project at supabase.com. Copy **Project URL** and the **anon public** key (Settings -> API) into `.env.local` (see `.env.example`). Never use the `service_role` key in the frontend.

## 2. Run the SQL (in this order, SQL Editor)
1. `supabase/schema.sql` - tables, RLS enabled, seed data. (Skip if tables already exist.)
2. `supabase/migrations/001_secure_auth_and_rls.sql` - publish workflow, admin RPCs, triggers, least-privilege policies and column grants, storage bucket rules.

The migration is written to be re-runnable and does not drop data. Existing properties are marked `published`. **Take a backup (Database -> Backups) before running it on a live project.** It replaces all old policies - including the previous permissive ones.

## 3. Email OTP (primary login)
Authentication -> Providers -> Email: enable; keep "Confirm email" on.
Authentication -> Email Templates -> **Magic Link** and **Confirm signup**: the body must include `{{ .Token }}` so users receive the 6-digit code, e.g.
`Your Korutla Properties code is {{ .Token }}`
Authentication -> Providers -> Email -> OTP length: **6**, expiry as desired (default 1 hour; shorter is safer).

**SMTP:** Supabase's built-in email sender is for testing only (a handful of emails per hour). For production, configure custom SMTP (Authentication -> SMTP Settings) with a provider such as Resend, SendGrid, Brevo, SES. Until then OTP emails may be rate limited or not delivered.

## 4. Phone OTP (optional, +91)
Phone OTP needs an SMS provider (Twilio, MessageBird, Vonage, TextLocal). **It is not free** - each SMS is billed by the provider, and Indian SMS routes may need DLT registration. Enable Authentication -> Providers -> Phone and add provider credentials. If it is not configured the app shows a clear "not configured" error; it never pretends an SMS was sent. Email OTP works without it.

## 5. Create the first admin
Admins are never created from the UI, from user metadata, or from client code.
1. Sign in once at `/signin` with the admin's email (this creates the profile).
2. In the SQL Editor run:
```sql
UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@example.com';
```
3. Sign in at `/admin/login` with an email OTP.

To demote: set `role = 'buyer'`. Role changes for non-admins are done in Admin -> Users.

## 6. Storage
The migration creates the public `property-images` bucket (5 MB limit, JPEG/PNG/WebP). Admins may write under `properties/`; signed-in users may upload only under `submissions/<their uid>/`. Verify in Storage -> Policies.

## 7. URLs and sessions
Authentication -> URL Configuration: set Site URL to your production domain and add local/preview URLs to Redirect URLs. Sessions persist in the browser, refresh automatically and sync across tabs.

## 8. Deployment
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your host (Vercel/Netlify/etc.), then `npm run build`. Configure an SPA fallback so `/admin/*` and `/property/*` serve `index.html`.

## 9. Rotate the previously exposed anon key
An earlier version hard-coded a project URL and anon key in the source. The anon key is public by design, but since it was committed you should rotate it, and make sure the old RLS policies are gone (migration 001 does this):
1. Supabase Dashboard -> Project Settings -> API -> JWT Settings / API keys -> generate a new anon key (or rotate the JWT secret, which invalidates all keys and sessions).
2. Update `.env.local` and every deployment environment variable.
3. Rebuild and redeploy.
4. Confirm that `select` on `properties` as anon no longer returns address/images/plot details and that writes are rejected.
If the old project held real user data, also review Authentication -> Users and the `inquiries`/`visits` tables for anything inserted by outsiders.

## 10. Agent accounts (migration 002)
Run `supabase/migrations/002_agent_accounts.sql` after 001.
1. Admin -> Agents -> Add agent, using the agent's **login email** (the address they will receive the code at).
2. The agent opens the site, goes to `/signin`, enters that email and the code. On first sign-in the account is linked automatically and the role becomes `agent` (the list shows "login linked").
3. A new "Agent Portal" link appears in the navbar -> `/agent`: their inquiries, visits (approve/reject/complete) and listings. They see only items assigned to them; the database enforces this and limits what they may edit (status and their own notes).
4. Listings an agent adds via "List Property" are attributed to them and stay `pending` until an admin approves.
5. To remove access: set the user's role to buyer in Admin -> Users (access stops immediately) or delete the agent.
Notes: the link only happens for an email that Supabase has confirmed with a code, so nobody can claim an agent record without owning the inbox. `admin_notes` on an inquiry are visible to the assigned agent, so keep truly private remarks off them.

## 11. Agents creating their own account directly (migrations 003 + 004)
Run `supabase/migrations/003_agent_registration.sql` after `002`, then `supabase/migrations/004_direct_agent_registration.sql`.
- `/signin` offers two options right on the sign-in screen: **Buyer / Seller** and **Property Agent**.
- Selecting **Property Agent** (or opening `/agent/register`) lets an agent verify their email with a 6-digit code, fill in name, mobile, experience, areas and about, and immediately activate their agent account (no waiting for admin approval).
- Once registered, they get instant access to the Agent Portal (`/agent`) and appear on the website.
- Admin -> Agents still lets an administrator add agents manually, toggle the Verified badge, or suspend/reject (`X`) / re-approve (`Check`) any agent.
