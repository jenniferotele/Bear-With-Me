# Bear With Me: complete launch guide

This guide assumes you have not deployed a web app before. It explains the launch from a blank computer to a working public app.

## 1. Decide what you are launching

This repository contains:

- `index.html`, `styles.css`, `app.js`, `media.js`, and `api.js`: the website and app.
- `config.js`: the public settings that tell the app where your Supabase project is.
- `supabase/schema.sql`: tables and secure server functions for the live app.
- `supabase/seed_questions.sql`: the quiz questions.
- `_headers` and `vercel.json`: browser security headers.
- `preview.html`: a preview with made-up profiles; it is useful for design and testing but is not the live app.

The live app needs HTTPS hosting and a Supabase project. It cannot accept real users while `supabaseUrl` and `supabaseKey` in `config.js` are empty.

## 2. Get the required accounts

Create accounts for:

1. A hosting service: Netlify, Cloudflare Pages, or Vercel.
2. Supabase.
3. A domain registrar.
4. A transactional email provider such as Resend or Brevo.

Use a domain you control. A custom domain is strongly recommended because university email systems are more likely to trust mail sent from a domain you own.

## 3. Register and configure a domain

Register a domain that is clearly yours, for example `bearwithme.example`.

Do not use “Baylor” in a way that suggests Baylor University operates or endorses the app. Keep the existing non-affiliation notice. Confirm Baylor student-app policies before publicizing or using Baylor branding.

When your hosting provider asks for DNS settings:

1. In the registrar DNS panel, add the records shown by the host.
2. Usually these are an A or CNAME record for the domain and optional records for `www`.
3. Wait for DNS verification. This can take from a few minutes to several hours.
4. Enable HTTPS if the host does not enable it automatically.

Do not continue until the custom domain shows a secure lock in the browser.

## 4. Create the Supabase project

1. Sign in at supabase.com.
2. Choose **New project**.
3. Create a strong database password and store it in a password manager.
4. Do not share that password.
5. Choose the region closest to Baylor.
6. Wait until the project finishes provisioning.

Open **Project Settings > API**. Keep this page open. You will need:

- **Project URL**
- **Publishable key** or legacy **anon key**

Never copy or place the **service_role** key in `config.js`, any JavaScript file, GitHub, or a hosting environment exposed to browsers.

## 5. Set up the database

Supabase provides a SQL Editor. Open it.

1. Start with a new Supabase project. The schema is not an upgrade script for an unknown database.
2. Open `supabase/schema.sql` in a text editor and copy the full file.
3. Paste it into the Supabase SQL Editor.
4. Run it once.
5. Open `supabase/seed_questions.sql` and run it once.

If a command fails:

- Read the exact error in Supabase; do not ignore it.
- Verify the full schema finished before running the seed.
- Do not rerun pieces from a half-finished setup unless you understand the resulting state.
- For a fresh project, delete and recreate the project rather than attempting to patch an unknown partial database.

The schema creates profiles, answers, private media buckets, moderation tables, owner/moderator roles, report limits, text safeguards, and server functions.

## 6. Configure Supabase authentication

Open **Authentication > Providers**:

- Enable Email.
- Disable Google, GitHub, Apple, phone, and every provider you do not explicitly intend to support.

Open **Authentication > Email** or **Authentication > Templates**:

- Turn **Confirm email** on.
- Turn **Secure email change** on.
- Configure the Confirm Signup, Magic Link, and Change Email templates.

Replace template link content with:

```html
<p>Your Bear With Me code is {{ .Token }}</p>
```

Do not send the long `{{ .ConfirmationURL }}` link. This app signs users in with the six-digit code.

Set your application URL and redirect settings:

- Site URL: `https://your-domain.example`
- Additional redirect URL: `https://your-domain.example/**`

Open **Authentication > URL Configuration** and verify these values after your domain is working.

## 7. Configure transactional email

Supabase's built-in email sender is not suitable for reliable public launch.

In Supabase, open **Authentication > SMTP Settings** and enter settings from your email provider. A provider commonly requires:

- SMTP host
- Port
- Username
- Password or API-derived SMTP credential
- From name
- From address on a domain you control

Then open **Authentication > Rate Limits** and set limits appropriate for your expected sign-ups. Raising limits only after real testing prevents false lockouts.

Test delivery:

1. Send a code to a Baylor student or alumni inbox.
2. Check Spam and Junk.
3. Check Microsoft quarantine or IT-held mail.
4. Repeat from both student and alumni addresses.

The app cannot reliably deliver mail if SPF, DKIM, or your sender domain is configured incorrectly. Configure those DNS records exactly as the email provider specifies.

## 8. Configure `config.js`

Open `config.js`. Replace the empty values:

```javascript
window.BWM_CONFIG = {
  supabaseUrl: 'https://YOUR-PROJECT-ID.supabase.co',
  supabaseKey: 'YOUR-PUBLISHABLE-OR-ANON-KEY',
  supportEmail: 'support@your-domain.example',
  operatorName: 'Your Student Organization',
  fileLimitGB: 1,
  databaseLimitGB: 0.5
};
```

Set:

- `supabaseUrl` to the project URL.
- `supabaseKey` to the publishable or anon key.
- `supportEmail` to an inbox that staff actually monitor.
- `operatorName` to the real name of the person or organization responsible.
- Storage limits to the actual Supabase plan limits.

Do not add any secret key.

## 9. Deploy the website

### Netlify

1. Push the repository to GitHub or GitLab.
2. In Netlify, choose **Add new project**.
3. Import the repository.
4. Leave build command empty.
5. Set publish directory to the repository root.
6. Deploy.
7. Add your custom domain.
8. Enable HTTPS.

### Cloudflare Pages

1. Import the repository.
2. Leave framework preset set to None.
3. Leave build command empty.
4. Set output directory to `/`.
5. Deploy.
6. Add the custom domain.

### Vercel

1. Import the repository.
2. Framework preset: Other.
3. Build command: none.
4. Output directory: the repository root.
5. Deploy.

After deployment, open `https://your-domain.example`.

Do not deploy the `tests` directory to public hosting. Its dependencies and test setup are for development.

## 10. Add yourself as moderator and owner

First, open the deployed app and sign in.

1. Enter your Baylor email.
2. Enter the code delivered by email.
3. Accept the terms.
4. Complete or at least start the profile.

Then open the Supabase SQL Editor and run:

```sql
insert into public.moderators(user_id)
select id
from auth.users
where lower(email) = lower('you@baylor.edu')
on conflict do nothing;
```

For owner-dashboard access, run:

```sql
insert into public.admins(user_id)
select id
from auth.users
where lower(email) = lower('you@baylor.edu')
on conflict do nothing;
```

Return to the app, sign out, sign in again, and open Settings.

You should now see Moderation and Owner sections. If they are missing, verify the email in the SQL query exactly matches the authenticated address.

## 11. Add moderators and content reviewers

Use at least two moderators. One person should not be the only reviewer.

Give moderator access only to accountable, adult staff or authorized student operators:

```sql
insert into public.moderators(user_id)
select id
from auth.users
where lower(email) = lower('reviewer@baylor.edu')
on conflict do nothing;
```

Create a written schedule for:

- Reviewing new profiles.
- Reviewing open reports.
- Restoring, hiding, or banning accounts.
- Responding to support email.
- Checking for safety incidents.

Never ask moderators to approve content they cannot view safely or privately.

## 12. Test the complete sign-up flow

Use two real addresses: one student and one alumni address.

For each address:

1. Request a code.
2. Enter the wrong code and confirm the error.
3. Enter the correct code.
4. Accept the terms.
5. Choose Romance, Friends, or Both.
6. Enter the profile.
7. Confirm that under-18 birthdays are rejected.
8. Upload three photos.
9. Complete at least 30 questions in each selected quiz.
10. Confirm matches unlock only after 30 answers.
11. Confirm one mode does not unlock the other.
12. Change a profile preference and confirm matching changes.
13. Add a liked person and confirm contact details appear only after mutual interest.

Complete this test on both an iPhone and Android.

## 13. Test uploads and permissions

On both devices:

- Upload a JPG or PNG.
- Crop and reframe a photo.
- Test the in-app camera.
- Upload and record a video.
- Try an audio/voice recording.
- Deny browser permissions, then restore them.
- Test with low bandwidth.
- Rotate the phone.
- Leave and return to the app.
- Reload the page.

Verify that:

- Three photos are required.
- Video length and size limits are enforced.
- Voice length and size limits are enforced.
- Location metadata is removed from supported files.
- Private media is not public.

Camera and microphone access require HTTPS and browser permission. They may fail in older browsers or restricted work profiles.

## 14. Test moderation

1. Sign in as a normal test account.
2. Submit a profile for review.
3. Sign in as moderator.
4. Approve the profile.
5. Confirm it becomes eligible.
6. Send the profile back with a reason.
7. Confirm the rejection reason is shown.
8. Block/report a test account.
9. Confirm the report appears in the queue.
10. Test dismiss, hide, restore, and ban.
11. Confirm a banned account cannot continue.

Three distinct reports automatically hide a profile until a moderator acts. Moderators should review hidden profiles promptly.

## 15. Test privacy and account deletion

Verify:

- No email address or last name is displayed to another match.
- Contact details appear only after mutual interest.
- A blocked person cannot see or match the blocker.
- Pausing hides the profile.
- "Not for me" can be restored.
- Exported data contains the expected profile and answers.
- Account deletion removes profile answers and matching records.

There is no single perfect “delete” implementation for third-party auth. The current account deletion flow anonymizes/removes app data and signs out the user, but Supabase administrator deletion still requires manual handling if you must remove the auth user completely.

## 16. Test the owner dashboard

Open Settings > Owner > Dashboard.

The dashboard shows:

- Current accounts and accounts ever seen.
- Deleted account records.
- Active users in the selected period.
- Match totals.
- Open and resolved reports.
- Moderation holds and bans.
- Storage and database estimates.
- Daily sign-ups, activity, matches, and reports.
- A CSV export.

Use 7, 30, or 90-day periods. Refresh after changes and verify a moderator can open reports directly from the safety status.

The live dashboard requires real authenticated owners in `public.admins`. Demo numbers are explicitly labeled and only appear in `preview.html` or demo mode.

## 17. Add text and content safeguards

The database rejects:

- Email addresses.
- HTTP/HTTPS links and `www` links.
- A starter list of unsupported commercial terms.

Do not assume any text filter is complete. Expand `public.blocked_terms` only with a clearly reviewed policy:

```sql
insert into public.blocked_terms(term)
values ('term-to-block')
on conflict(term) do update set active = true;
```

Add variants, but avoid blocking ordinary words without a documented reason. The app and database cannot catch every creative spelling or personally identifying detail.

## 18. Configure daily limits

The live schema tracks:

- 30 interested taps per user per Central-time day.
- 20 reports per user per Central-time day.
- Automatic profile hold after three distinct reports.

Review `public.daily_limits` and moderation rules periodically. Do not raise limits casually until you have a support and moderation plan.

## 19. Set up email notifications

The app has notification preferences and a notification queue. It is ready to send mutual-match, profile-review, report-update, and optional weekly-summary email after you connect a sending provider.

### Choose a provider

The included email worker uses Resend. Alternatives such as Brevo or Postmark require changing the API request inside `supabase/functions/send-notifications/index.ts`.

Create a Resend account and add and verify your sending domain. Resend will show the DNS records for SPF and DKIM.

Do not use a Gmail, Yahoo, or personal inbox as the production sending domain.

### Add provider secrets

In Supabase, open **Edge Functions**. Deploy `send-notifications`:

```bash
npx supabase functions deploy send-notifications --project-ref YOUR_PROJECT_REF
npx supabase secrets set RESEND_API_KEY=re_YOUR_KEY NOTIFICATION_FROM="Bear With Me <notifications@your-domain.example>"
```

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The first deploy command requires the Supabase CLI and an authorized login:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

Never put `RESEND_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `config.js`, `app.js`, GitHub, or an HTML file.

### Schedule the worker

Open **Edge Functions** and use the scheduler or Supabase cron support to call the function every five minutes:

```text
https://YOUR-PROJECT-ID.supabase.co/functions/v1/send-notifications
```

Use an authorization bearer token for the Supabase Edge Function if your function is configured to require JWT verification. Supabase Cron may require a `pg_net` HTTP call with vault secrets; if you are new to this, run the function manually first and confirm the first queue item status.

The worker processes up to 25 unsent items per run and retries failed items up to five times.

### Test notifications

1. Open Settings > Email notifications.
2. Enable Mutual matches.
3. Create a mutual interest between two test accounts.
4. Confirm two rows appear in `public.notification_outbox`.
5. Run the Edge Function.
6. Confirm `sent_at` is populated.
7. Check both test inboxes and Spam.

Profile-review and report-update notifications require the corresponding application triggers to enqueue them; mutual-match notifications are already queued by the schema trigger. If you add more notification categories, add a clear preference switch and enqueue an outbox row through a database trigger or server function.

## 20. Back up the database

Use Supabase backups for the live project.

At minimum:

1. Enable the backup feature on your Supabase plan.
2. Verify that backups run.
3. Download or schedule exports for essential configuration.
4. Test restoring to a temporary project.
5. Record the owner, database, and Supabase account recovery details in a password manager.

Do not keep database passwords, service-role keys, or SMTP passwords in Git.

## 21. Review legal and operational obligations

Before launch, have an appropriately qualified person review:

- Terms of use.
- Privacy notice.
- Community guidelines.
- Data retention policy.
- Account deletion process.
- Safety response plan.
- Under-18 handling.
- Student records and university policy concerns.

The copy in `legal.js` is a starting draft, not a complete legal document.

Confirm whether Baylor permits the name, likeness, domains, or university references you plan to use.

## 22. Final launch checklist

- [ ] A real domain is connected with HTTPS.
- [ ] Supabase URL and publishable/anon key are configured.
- [ ] Service-role key is absent from browser files.
- [ ] `schema.sql` ran successfully on a fresh project.
- [ ] `seed_questions.sql` ran successfully.
- [ ] SMTP sender domain, SPF, DKIM, and rate limits are configured.
- [ ] Email templates send six-digit codes.
- [ ] Email change and confirmation are enabled.
- [ ] Test sign-in works for one student and one alumni address.
- [ ] Profile, photos, quiz, matching, likes, and mutual contacts work.
- [ ] Camera and microphone are tested on iPhone and Android.
- [ ] Two moderators and one owner are assigned.
- [ ] Moderation actions were tested.
- [ ] Support email is staffed.
- [ ] Backups are enabled and restoration was tested.
- [ ] Legal and Baylor policy review is complete.
- [ ] A public host has been selected.
- [ ] Security headers are active.
- [ ] The public app is opened once in a private browser window.
