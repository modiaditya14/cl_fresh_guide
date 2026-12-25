# Senior sign-in: setup and daily use

## How it works

1. A senior opens `/contribute/` and signs in with their institute Google account.
2. What they send waits in a small database (Cloudflare D1). **Nothing from the database appears on the site.**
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

If the site moves to a new address, add the new callback address here too. Sign-in does not work on branch preview links.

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

Never put these in a file that gets committed.

### 6. Try it, then open it

Sign in on `/contribute/`, send a test entry, and delete it on `/review/`.

The form tells seniors to "tell the editor" to get an entry removed, so give them a way first: set `feedbackFormUrl` in `src/config/site.ts` (or put a contact line in `contribute.privacy` in `src/i18n/en.json`).

Then set `contributionsOpen: true` in `src/config/site.ts` so readers see the "Add your experience" buttons.

## Reviewing entries

1. Open `/review/` and sign in.
2. Read the entry. Reject it if it names a professor or another student, or isn't factual.
3. **Approve**, then **Copy the text**.
4. On GitHub, **Add file → Create new file**, type the path the page shows you, paste, and commit to a new branch or `main`.

- An entry about a subject that already has a page becomes an **experience** shown under that subject.
- An entry about a new subject becomes a **subject page**. It is `listed: false`, so only search finds it. Read it through, and set `listed: true` if it belongs in the main list.
- To remove something already published, delete its file. To remove it from the database too, use **Delete** on `/review/`.

## Testing on your computer (optional)

`npm run dev` shows the pages but can't sign in. To try the whole thing, fill in `wrangler.jsonc` (steps 1 and 2), then create a file called `.dev.vars` (git ignores it) with the four secrets, one `NAME="value"` per line. Then:

```sh
npm run build
```

```sh
npx wrangler dev
```

`npx wrangler` downloads Cloudflare's tool the first time.
