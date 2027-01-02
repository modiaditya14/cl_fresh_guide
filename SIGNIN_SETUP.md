# Senior sign-in: setup and daily use

## How it works

1. A senior opens `/contribute/` and signs in with their institute Google account.
2. What they send, including up to 3 files, waits in a small database (Cloudflare D1). **Nothing from the database appears on the site.**
3. You open `/review/`, approve an entry, and copy the file it gives you into the repo.
4. The site rebuilds with it, like any other content change.

The code is in `worker/index.ts` (sign-in and saving), `src/pages/contribute/` and `src/pages/review/`.

## One-time setup

Only you can do these, because they use your accounts. The menu names below may have moved slightly.

### 1. Create the database

1. Cloudflare dashboard → **Storage & Databases → D1** → **Create**. Name it `freshkit-submissions`.
2. Copy its **Database ID**.
3. In `wrangler.jsonc`, remove the `//` in front of the three `d1_databases` lines and paste the ID.

The table is created automatically the first time it's used.

### 2. Say which emails may sign in

In `wrangler.jsonc`, set `ALLOWED_EMAIL_DOMAINS` to the part after `@` in your institute email. Check it against your own address. If students and staff have different ones, separate them with a comma.

### 3. Create the Google sign-in

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and make a project.
2. Set up the consent screen (**Google Auth Platform**). Choose audience **External**, then **publish** the app. While it's in "Testing", only people you list by hand can sign in.
3. **Clients → Create client → Web application**. Under **Authorised redirect URIs**, add exactly:
   - `https://cl-fresh-guide.kalmethical.workers.dev/api/auth/callback`
   - `http://localhost:8787/api/auth/callback` (only for testing on your computer)
4. Keep the **Client ID** and **Client secret** for step 5.

If the site moves to a new address, add the new callback address here too, and change `url` in `src/config/site.ts` and `site` in `astro.config.mjs`. Preview links are switched off (`preview_urls` in `wrangler.jsonc`).

### 4. Deploy

The server code has not yet been run by Cloudflare's own tools, so check it before it reaches the live site:

1. Push the branch and wait for Cloudflare's build of that branch to pass.
2. Then merge into `main`. This branch was made on top of `feat/pwa`, so merging it also ships the installable-app change.

The site keeps working as before, and `/contribute/` says sign-in isn't available until step 5.

### 5. Add the secrets

Cloudflare dashboard → **Workers & Pages → cl-fresh-guide → Settings → Variables and Secrets**. Add each as type **Secret**:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from step 3 |
| `GOOGLE_CLIENT_SECRET` | from step 3 |
| `SESSION_SECRET` | a long random text. Run `openssl rand -hex 32` to make one |
| `ADMIN_EMAILS` | your email (the one you'll sign in with to review) |

One more is optional but worth adding now: `EMAIL_SECRET`, another long random text. It's the key for the scrambled emails. **Never change it** once set, or seniors lose sight of their old entries. Without it, `SESSION_SECRET` does this job, and changing that one has the same effect.

Never put these in a file that gets committed.

### 6. Try it, then open it

Sign in on `/contribute/`, send a test entry, and delete it on `/review/`.

The form tells seniors to email the editor to get an entry removed. That address is `contactEmail` in `src/config/site.ts`, and anyone can read it.

The on/off switch is `open` in `src/config/contributions.ts`. When it's `false`, readers see no "Add your experience" buttons and the server refuses new entries from everyone except `ADMIN_EMAILS`.

## Reviewing entries

1. Open `/review/` and sign in.
2. Read the entry. Reject it if it names a professor or another student, or isn't factual.
3. **Approve**, then **Copy the text**.
4. On GitHub, **Add file → Create new file**, type the path the page shows you, paste, and commit to a new branch or `main`.

- An entry about a subject that already has a page becomes an **experience** shown under that subject.
- An entry about a new subject becomes a **subject page**. It is `listed: false`, so only search finds it. Read it through, and set `listed: true` if it belongs in the main list.
- **Files** show under the entry with a **Download** button. Nothing publishes them for you. To publish one, check it first. Open a PDF in your browser and save a fresh copy with **Print → Save as PDF**, which drops scripts; publish that copy. In a photo, check that it carries no location (on a Mac: Preview → Tools → Show Inspector). In both, look through the pages and the document details such as author and title (names, faces, phone numbers, anything copied from a book or a professor), then on GitHub use **Add file → Upload files** to put it in `public/files/`, and add the line the review page shows you to the text. Git remembers deleted files, so check before you upload, not after.
- **Delete** on `/review/` removes an entry and its files from the database. The database's backups can keep them for up to 30 days.
- **Removal requests:** seniors can delete their own entries on `/contribute/`. For an approved one, it shows up under **Removal requests** instead, with the files to look for in the repo. Delete those, then tap **Delete**.
- **Automatic clean-up**, every 3 days (so up to 3 days later than the numbers here): rejected entries go after 30 days. 90 days after approval, the email becomes a scrambled code and the files leave the database, so publish anything you want within that time. Entries you never decide on are deleted after 180 days. The numbers are at the top of `worker/index.ts`; keep `contribute.retention` in `src/i18n/en.json` matching them.
- The limits: 3 files an entry, 1.4 MB each, 10 files a day per person, and 300 MB in total.
- To remove something already published, delete its file. To remove it from the database too, use **Delete** on `/review/`.

## Staying signed in

- A sign-in lasts 60 days after the last visit, and at most a year. Nobody has to sign in to read the guide.
- **Freshers or seniors:** an email ending in the newest batch's year before the @, such as `name.cse27@itbhu.ac.in`, is a fresher for their first semester (until 1 December of the year they join, after end-semester exams). Freshers don't see the senior pages and can't send entries or events. From then they can do both, and the switch between the two home pages comes back for them. The number comes from the date: it is 27 until June 2028, then moves up every 1 July (`src/lib/fresher.ts`), so there's nothing to change. Admins and event editors are never treated as freshers.
- **Editors** can review and approve for 30 days after signing in with Google, then `/review/` asks them to sign in again. A copy of an editor's sign-in cookie works for that long too, and signing out can't cancel it, so sign out on shared computers. To cancel every sign-in at once, change `SESSION_SECRET` (set `EMAIL_SECRET` first, see step 5).
- **Picture and home page:** once signed in, the header shows the person's Google picture instead of the sign-in button. Its address is kept in cookies on their device, not in the database. Anyone who signed in before this was added sees a plain icon until they sign in again. From the third visit on a device, the home pages of someone signed in drop the headline, the line of text and the photo, and keep one short line and the buttons. A new visit starts after 30 minutes without opening a page. Visits made while signed out count too. The count is kept on that device, so it isn't tied to an account.
- **Drafts:** what a senior types on `/contribute/` is saved to their account before they send it, and deleted when they send or clear it, or after 180 days untouched. It's stored under a scrambled email.

## Events from clubs

1. Someone signs in on `/events/add/` with an institute account and pastes the WhatsApp message, adds the poster, or both.
2. On `/review/`, an event editor reads it, types the title, date, time, venue and organiser, chooses how long to keep it, and taps **Approve and publish**.
3. The event is saved in the database. The site reads approved events from `/api/events/public` (no sign-in), so it shows on the calendar, the home page and the map within about a minute. Nothing is saved to GitHub, and the site doesn't rebuild.

The message, the poster and the sender's email are never published. Only what the editor typed is.

### How the pages get events (and stay fast)

- **Built into each page:** every build reads `/api/events/public` once and puts that list into the pages, so readers see events straight away, even without JavaScript. If the server can't be reached during a build, the build carries on without them.
- **On the phone:** a small script (`src/lib/liveEvents.ts`) keeps the last list it loaded, shows it at once, then asks the server for a newer one. Offline, the calendar says how old its list is.
- **At Cloudflare:** the server's answer is kept for a minute, so the database is read about once a minute per Cloudflare location, not once per reader.
- **Phone calendars:** the server makes `/events.ics` itself, adding the database's events to the built list (`/events-base.json`). If it can't, the copy made at the last build is served.
- **Event files still work:** a file in `src/content/events/` shows next to the database's events. Editing one of those on `/review/` moves it into the database, and the file is then left out (delete it when convenient).

### One-time setup

Do steps 1 to 5 above first. Then:

1. Optional: add `EVENT_EDITOR_EMAILS` as a secret, a comma-separated list of people who may approve events. They never see seniors' entries. `ADMIN_EMAILS` can already approve events.
2. No GitHub key is needed. If you added `GITHUB_TOKEN` before, delete it in Cloudflare and revoke it on GitHub.

### Try it, then open it

While the switch is off, only editors can send, so you can test the whole path. **An approval really publishes**, so delete the test event on `/review/` afterwards (it leaves the site within a minute). Also check that an institute account that isn't an admin can sign in. Then set `open` to `true` in `src/config/events.ts`.

### Day to day

- **A change or cancellation sent by the club:** choose the published event in the first box; the form fills itself in, and approving replaces it. Its page keeps the same address.
- **Fixing a published event yourself:** open **Published**, tap **Edit**, change it and tap **Save changes**. You can add a short note shown on the event, like "Moved to LT2".
- **Same date and venue**, or the same time elsewhere, shows a warning.
- **Delete** on `/review/` takes a published event off the site within a minute.
- **How long events stay:** a published event is kept 3 months after it ends, 1 year if you choose "long term" (a fest), or 2 years if you choose "persistent". The numbers are `KEEP_DAYS` in `src/config/events.ts`; keep `addEvent.privacy` matching them.
- **Automatic clean-up:** message and poster go 30 days after you decide; events you don't use, after 30 days; ones you never decide on, after 90. The numbers are at the top of `worker/events.ts`.

## Testing on your computer (optional)

`npm test` checks the sign-in server against a pretend database and Google. Run it after changing `worker/index.ts`.

`npm run dev` shows the pages but can't sign in. To try the whole thing, fill in `wrangler.jsonc` (steps 1 and 2), then create a file called `.dev.vars` (git ignores it) with the four secrets, one `NAME="value"` per line. Then:

```sh
npm run build
```

```sh
npx wrangler dev
```

`npx wrangler` downloads Cloudflare's tool the first time.
