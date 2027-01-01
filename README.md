# Bear With Me

Matchmaking for people with a @baylor.edu or @alumni.baylor.edu email.

## Try it
Open `preview.html` (or `index.html`) in a browser. With `config.js` empty it runs in demo mode:
made-up people, any 6-digit code, and demo changes saved only in this browser. No real email or Supabase request is sent.

For the full beginner-friendly launch process, follow [LAUNCH_GUIDE.md](LAUNCH_GUIDE.md).

## Repository launch check

Run:

```bash
npm run launch-check
```

This reports missing files, invalid JavaScript, unconfigured Supabase values, secret-key mistakes, and
configuration warnings. It does not create external accounts or deploy anything.

## Go live
1. **Get a domain** you control (needed to send sign-in emails).
2. **Create a project** at supabase.com.
3. **Database:** in the SQL editor run `supabase/schema.sql`, then `supabase/seed_questions.sql`.
   Use a new project; this schema does not upgrade an older one. The file includes the table grants new projects need.
4. **Email sending (do this before step 5).** Under Authentication > Emails > SMTP Settings, connect an email
   provider (Resend, Brevo, Postmark, etc.). The built-in sender only reaches your own team, and new free projects
   cannot edit email templates without your own provider. Then raise the email limit under Authentication > Rate Limits.
5. **Email templates:** in "Confirm signup", "Magic Link" and "Change Email Address", replace the link with a code:
   `<p>Your Bear With Me code is {{ .Token }}</p>`
6. **Auth settings:** keep "Confirm email" and "Secure email change" ON. Turn off every sign-in provider except Email.
7. **Configure** `config.js`: project URL, *publishable* key (never the secret key), `supportEmail`, `operatorName`.
8. **Host it:** upload the whole folder, except `tests/`, to Netlify, Cloudflare Pages or Vercel (no build step).
   `_headers` / `vercel.json` set the security headers. If you use a custom Supabase domain, add it to them.
9. **Make yourself a moderator.** Sign in once, accept the terms, then run in the SQL editor:
   `insert into public.moderators select id from auth.users where email = 'you@baylor.edu';`
   Settings now shows Moderation > Reports. To see the owner dashboard, also run:
   `insert into public.admins select id from auth.users where email = 'you@baylor.edu';`
10. **Test with two real Baylor inboxes** (include an alumni one). University filters may quarantine the code.

## Launch checklist
- [ ] Terms and privacy notice (`legal.js`) reviewed by someone qualified. They are a draft I wrote, not legal advice.
- [ ] Checked Baylor's policies on student-run apps and use of the university name.
- [ ] At least two moderators, and someone who reads reports daily.
- [ ] Support inbox works.
- [ ] Sign-in, photo crop, in-app camera, video and voice recording tried on a real iPhone and a real Android phone.
      The camera and microphone only work over https (hosting gives you that) and after the person allows them.
- [ ] Plan limits checked. A free Supabase project has 1 GB of file storage and pauses after a week of inactivity.
      Each person can add about 75 MB of video, so a handful of heavy users could fill it. Consider the paid plan.
- [ ] A backup plan for the database.

## Keeping trolls out
- **Approval:** nobody sees a new or changed photo, video or voice note until a moderator approves it
  (Settings > Moderation > Approve profiles). Until then that person is not matched. Set `review_required()` to false to turn this off.
- **Text filter:** the database refuses terms in `blocked_terms`, and links in bios. The starter list is short and has no slurs;
  add them (lowercase) in the Table editor before launch. Creative spelling can get around any word list.
- **Auto-hide:** three different people reporting an account hides it until a moderator acts.
- **Limits:** 30 "interested" taps and 20 reports per person per day.
- There is no automatic image recognition. A person can have both a student and an alumni address, so check for returning bans.

## Moderation
Block or report on any match files a report with a reason. Moderators can dismiss, hide the profile, ban,
or restore. No email addresses are shown in the app. Photos and text are not screened automatically.

## Dashboard
Settings > Owner > Dashboard shows accounts now and ever, deletions, active people (today, 7 and 30 days), matches,
reports and storage, with a 30-day table you can download. Counting starts when the database is set up. Deleted
accounts are kept only as anonymous counts. "Active" means a signed-in person opened the app that day (Central time).
Visitors who never sign in are not counted. Set `fileLimitGB` and `databaseLimitGB` in `config.js` to match your plan.

The dashboard includes 7-, 30- and 90-day reporting periods, operational health summaries, retention metrics,
moderation counts, plan/storage meters, and CSV export. Live values come from authenticated owner RPCs.

## Tests
`cd tests && npm install && npm test` checks the database rules (sign-up restrictions, privacy, matching, moderation).

## Graduation and privacy
- Class year comes from the graduation month and year, and moves up every August 1. It is an estimate from the
  date, not from credit hours.
- After the graduation month passes, the app asks what happened. Until then the person is hidden from new matches.
- Only first names (one word) are accepted, emails are blocked from text fields, and majors are hidden by default.
  These can't stop someone typing a last name into a bio, or recognizing a face.
- Per Baylor's help desk, alumni accounts are created before graduation and student inboxes stay active for one
  term afterward: https://helpdeskplus.web.baylor.edu/alumniemail

## Dating and friends
- People pick Dates, Friends or both when they sign up. There is a separate dating quiz (50 questions) and friend
  quiz (45), with no shared questions, answers or deal breakers. Each mode has its own preferences, likes, notes, deal breakers and matches.
  Someone appears only in a mode they chose, and a like in one never counts in the other.
- Each mode unlocks at 30 answers that count for it.
- Photos, videos, bio and "in your own words" are the same in both modes. Blocking applies to both.

## Matches and settings
- Each mode shows a short curated list (12 at most): mutual matches, people you're interested in, then the next best fits.
- "Not for me" sets someone aside; it can be undone under Settings. Blocking clears interest both ways.
- "Strongest on" names up to three quiz sections, never answers.
- Put your support inbox in `config.js` (`supportEmail`). Review the safety, guidelines and data pages in `app.js`
  before launch; they are a starting draft, not a legal privacy policy.

## How matching works
Two people are shown to each other only if both are 18+, have 3 photos and 30+ answers, fit each other's
gender, age and class year preferences, neither trips the other's deal breakers, and neither has blocked the other.
The score is `sqrt(yours x theirs) - 1/n`: yours/theirs are the weighted shares (1, 3 or 8 points) of each
person's preferences the other meets, and n is the answers you share. Below 60% nobody is introduced
(`min_score()` in schema.sql and `MIN_SCORE` in api.js). Lists are computed live from current answers. Mutual
matches stay until someone withdraws. The score measures answer agreement, not the odds a relationship works.
Contact info and personal notes appear only after both tap Like.

## Videos, voice notes and written answers
- Optional: 3 videos (30 s, 25 MB each) and 1 voice note (60 s, 5 MB). They're private, with the same visibility as photos.
- Location data is stripped from photos and MP4/MOV/M4A files in the browser before upload. The server can't
  enforce this or the length limits, so someone bypassing the app could skip them (size and type are enforced).
- Some iPhone videos may not play in every browser. Test on both iPhone and Android.
- **Storage costs:** video fills a free Supabase project quickly (up to about 80 MB per user). Check current plan limits.
- An answer explanation is visible to anyone who can see that profile, along with the question and answer.
- If you ran an earlier version of `schema.sql`, start with a fresh Supabase project.

## Changing things
- **Questions:** edit `questions.js`, run `node build-seed.js`, run the seed SQL again. Keep existing ids, and only add new options at the end.
- **Terms:** after editing `legal.js`, bump `TERMS_VERSION` in `api.js` and `terms_version()` in the database so everyone agrees again.
- `vendor/supabase.js` is the official Supabase browser library (2.121.0, MIT), bundled so no outside script host is needed.

## Not included
In-app chat, email or push notifications, automatic photo screening.
