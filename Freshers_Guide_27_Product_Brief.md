# Freshers Guide '27 — Product Brief

*v0.16 · 1 Jan 2027 · v0.15 plus the first PDF · Written to be handed to Claude Code*

**How to read this:** Part 1 (sections 1–14) holds the product, content, design and process decisions. Part 2 (sections 15–25) explains the technology and the reasons for it, and must stay within the requirements in section 11. Items marked *(provisional)* are proposed defaults that are not yet confirmed.

# Part 1: The product

---

## 1. What we're building

A free website and a PDF that help first-year students get through their first year at IIT BHU: academics, hostel life, clubs, events, and the practical things nobody explains.

- Student-written, in the voice of a friendly senior.
- Secondary payoff: a portfolio and community project.
- The website is the source of truth. The PDF is derived from it.
- Name: a working title for now. The public name is decided by Phase 2.

**About me:** I'm a current first-year CSE student at IIT BHU, and I'm the editor and builder. I have about 4 hours a week, nothing during exam crunch weeks. I'm open to your suggestions on approach, and I'm still learning to build, so explain choices and keep things simple to maintain.

## 2. Audience and scope

- **Audience (changed 31 Dec 2026):** all incoming first-year students, whatever their branch or programme. CSE students are the first users. Much of the content still comes from CSE experience.
- **Contributors (decided 24 Dec 2026):** seniors from any branch can add experiences and subjects. Subjects outside the CSE first-year set are not listed by default, but search finds them. *(1 Jan 2027: the CSE core courses of all eight semesters are listed too.)*
- **Seniors as readers (decided 30 Dec 2026):** freshers are still the main audience, but the home page has an "I'm a fresher / I'm a senior" switch. The seniors' view (`/seniors/`) is about helping freshers and, for now, offers the subject explorer, map and calendar.
- **Subjects that change (decided 31 Dec 2026):** pick-one courses (humanities, Creative Practices) differ from year to year. A course's page is kept for good; which courses each batch was offered is recorded separately and always shown with its year. A course that leaves the list is marked, not deleted.
- **Moment of use:** v1 is for students once they have arrived, starting after hostel reporting, registration and induction.
- **Out of v1:** JoSAA, branch choice, packing, documents, getting to Varanasi (all the before-admission and pre-arrival material goes to v2).

### Must-have for v1
1. **Campus maps and navigation**
2. **First-year academics:** how courses and grading work, attendance, subject-wise common mistakes
3. **Hostel and mess life**
4. **Clubs and societies**, and how to join
5. **Events coverage** (see section 5)
6. **CSE roadmap for year 1:** what to learn, how to start, what to ignore for now
7. **Safety and support:** ragging, mental health, official contacts
8. **Money and Varanasi basics:** budgeting, food, transport

### Maybe later
Laptop and tools setup, FAQs, a glossary of IIT BHU slang.
A short, senior-sourced page on how internships and placements work.

### Deferred to v2
Before-admission and pre-arrival guide, Hinglish switcher, installable offline app, guide chatbot, other branches, real-time event updates on the map.

## 3. Structure, voice and trust

- **Structure:** organised by the first-year timeline: first week, first month, then the rest of the year.
- **Voice:** friendly first-person senior, clear English.
- **Language:** English only for v1. Build it so a second language can be added later (no text locked into the design, stable page names, content separable by language). A Hinglish version of the most-needed pages (FAQ and similar) is a possible v1.1 stretch, AI-drafted and human-reviewed.
- **Positioning:** independent, with 2–3 seniors fact-checking. Approaching SAKHA for endorsement is optional, and moved to May 2027, ideally with a working draft to show.
- **Trust rules:**
  - Little here is fully official, so subjective opinions get a visible tag.
  - Link official sources wherever they exist.
  - Sections whose facts can change (fees, rules, dates, contacts) carry a visible "last checked" date.
- **Sensitive content rules (non-negotiable):**
  - No named or rated professors. Describe course-level patterns instead.
  - No identifiable photos without consent.
  - Factual criticism only.
  - Official anti-ragging and wellbeing contacts are included and verified.

## 4. Information each kind of page carries

Not a schema, just what readers and maintainers need on each kind of page:

- **Every page:** title, section, an owner, and a last-checked date. Also its review status (draft, in review or published), who fact-checked it, and whether it's an opinion (which shows the visible opinion tag).
- **Events:** date, time, venue, organiser.
- **Places:** coordinates and category, plus a short tip and a photo.
- **Subjects:** the semester.

Quality bar: the build or publish process should catch pages missing this basic information, so gaps don't reach readers. A page can't be published until at least one senior is listed as having fact-checked it.

## 5. Events coverage (must-have)

- An upcoming-events calendar, a "this week" block, and a short recap page per big fest.
- Each event is its own unit of content.
- Clubs submit events through a form. A technical teammate acts as weekly events editor.
- **Backup, decided 10 Dec 2026:** only if clubs refuse to submit events on the website, volunteers forward WhatsApp announcements to a bot that drafts events for the events editor to approve. See `Plan_WhatsApp_Forward_Bot.md`.
- Official academic dates are merged into the same calendar.

## 6. Signature features for v1

1. **First-year calendar:** merges official academic dates with events.
2. **Subject explorer:** the CSE core courses of all eight semesters, with elective slots shown as plain lines *(decided 1 Jan 2027; before that, first year only)*. Writing still starts with the first year; later courses are outlines with visible gaps. Every subject page has the same structure: what the course covers, common mistakes, how to avoid each, and where to get help. A tracker lists the gaps, and a senior who took the course fills each one. Source material is my own "common mistakes" documents plus experiences collected from friends and seniors.
3. **Interactive campus map:** a real map with a pin per place, and my own campus drawings attached to place pages or overlaid. Pins link to the relevant place page and to events happening there that week. Credit map data sources properly, check how well the map data covers campus before relying on it, and do not use official campus maps without permission. *(Provisional.)*
   - **"Live event updates", decided 9 Dec 2026:** in v1 each pin and place page shows that place's events for today and this week, updated whenever the events editor publishes. Real-time updates (venue changes, "starting now") move to v2. The events information is set up so they can be added later without redoing it.
   - **Campus drawings, decided 9 Dec 2026:** some exist and more are planned. v1 attaches them to place pages as images. Overlaying them on the map is decided once more drawings exist.

The map matters more than offline access. *(Updated: the website became installable, and opens already-visited pages offline, on 24 Dec 2026. Separate apps and saved map tiles are still not in v1.)*

## 7. The PDF

- An automatic export of the website, which is the source of truth.
- Mobile-friendly, about 30–40 pages, with a QR code to the live site.
- *(Provisional)* Contains the evergreen sections plus a static map image and a glossary, no events calendar, labelled "Edition 2027".
- **First version (31 Dec 2026):** the first-week guide pages and a campus map only, about 26 small (A6) pages; first-month and rest-of-year pages, subjects and the glossary are left for later. The site has no download button yet. *(1 Jan 2027: light throughout so it prints well, with the two maps first.)*

## 8. Design, access and privacy

- **Look:** clean and mobile-first, light and dark modes, one accent colour. Design inspiration includes Lusion, the UNC campus website, and the Media Club's Freshers' Survival Guide. I want it to feel unique, not like a template.
- **Devices:** *(provisional)* assume a mid-range Android phone on patchy data. Keep pages light, load the map only when opened, cover accessibility basics, and test on a low-end phone before launch.
- **Access:** free subdomain to start. Unlisted while drafting, public at launch.
- **Feedback:** a feedback form on every page. *(Provisional)* also a "Was this helpful?" widget on every page.
  - *(31 Dec 2026)* Until the form exists, the link on each page emails the editor. The "helpful" question shows only once analytics can record it.
- **Unfinished pages (31 Dec 2026):** readers don't see TODO notes (preview builds do), a page with no reviewer says no senior has checked it, and an About page explains who makes the guide.
- **Seniors' view (31 Dec 2026):** its first page also shows this week's events, and knows when a senior is already signed in.
- **Measurement and privacy:** *(provisional)* cookie-free analytics, page views only, no personal data. *(Exception, 24 Dec 2026: seniors who sign in to contribute have their institute email and anything they attach saved, seen only by the editor and whoever runs the site, with a cookie that keeps them signed in.)*
- **Sign-in (31 Dec 2026):** optional for everyone with an institute account, and no page needs it. It lasts 60 days after the last visit, for at most a year. The email decides the view: one ending in the newest batch's year before the @ (27, then worked out from the date each 1 July) is a fresher until first-semester exams are over (1 December), anyone else a senior, and a signed-in person sees only their own side. After the first semester the new batch can see both sides and add content. Editors can review for 30 days after signing in with Google. The only progress saved to an account is a senior's unfinished entry.
- **Signed in (1 Jan 2027):** the reader's Google picture replaces the sign-in button. From the third visit on a device, the home pages swap the headline, intro and photo for one short welcome line.
- **Submissions page (decided 24 Dec 2026):** seniors sign in on the site with their institute account and add experiences or a new subject. Nothing appears until the editor approves it. A name shows only if the senior gives one. *(26 Dec 2026: they can also attach their own PDFs or photos. The editor checks each one and publishes it by hand. Seniors can delete their own entries; rejected ones are deleted after 30 days, and approved ones lose their email after 90.)*

## 9. Living guide, ownership and licence

- One evergreen address with a visible "last updated" date. Updated yearly.
- Handover owners are named in Phase 5, ideally two students from the incoming batch.
- *(Provisional)* Owned by a shared organisation space rather than my personal account. Private while drafting and public at launch.

## 10. Team, process and time

- **Me:** editor and builder, about 4 hours a week, nothing scheduled in exam crunch weeks.
- **Team:** technical teammates will join, 3–5 batchmates each own a section, and 2 seniors review. Specific roles and how contributors submit content are parked for now.
- **Biggest risk:** getting the content. The pilot is the subject explorer, starting with four semester 1 subjects: Engineering Drawing (ME-104), Engineering Mathematics-I (MA-101), Physics-I (PHY-101) and Computer Programming (C) (CSO-101). Names follow the appendix.
- **Reference material I've gathered:** the institute PR Cell brochure "The IIT (BHU), Varanasi Experience", and screenshots of the Media Club's Freshers' Survival Guide.
- **Cut order if time runs short** *(provisional)*: map extras first, then subject-explorer breadth, then PDF polish, then fest recaps. Never cut the core sections, the events calendar or the feedback form.

## 11. Requirements that constrain your technical choices

You choose the technology. Whatever you propose must satisfy:

1. The website and PDF come from **one source of content**, so they never drift apart.
2. Beginner-friendly content editing: batchmates who aren't developers can add and edit content without breaking anything.
3. Cheap or free to run, with no hosting worries for the first build.
4. Fast on mid-range phones with poor connections, with the map loading on demand.
5. A second language can be added later without restructuring.
6. Content can be reviewed before it goes live (seniors fact-check).
7. Easy for a first-year builder to understand, maintain and hand over.


## 12. Timeline

Target: **live by early July 2027**, before the new batch reports in late July. In 2026 the first-year induction ran Jul 30 – Aug 5 and classes began Aug 7. Confirm the 2027 dates when the official academic calendar is out.

| Phase | When | What | Done when |
|---|---|---|---|
| 0 Plan | Nov 7 – Dec 8, 2026 | Settle open decisions, site map | Done |
| 1 Foundations | Dec 9 – 30, 2026 (winter break) | Site skeleton, content templates, events and calendar, test map with 3–5 real places, test PDF, preview links, handover docs. Run the scope survey. | An empty site and a test PDF build from the same content, and a test map shows |
| — | January 2027 | Light: hand over maps and subject docs, recruit section owners | Every section has an owner |
| 2 Draft | Feb – Mar 2027 | Write every must-have section, subject explorer pilot, add map places | Each must-have section has a first draft |
| 3 Review | Apr – May 2027 | Senior fact-check, sensitive-content check, map pins verified on campus, optional SAKHA approach | Light workload around spring end-sems |
| 4 Polish and launch | Jun – early Jul 2027 | Official 2027 dates, final PDF, phone testing, publish | Live site and PDF link both work |
| 5 Live | Jul 2027 onwards | Induction-week push, feedback, keep events current, name handover owners, plan v2 | |

My first-semester end-sems are done. The winter break (Dec 1–30) is the best build window.

## 13. Still to decide

- ~~Confirm the map approach, and what form my campus drawings are in~~ Decided 9 Dec 2026 (section 6). What the drawings cover is still open.
- ~~Confirm the subject explorer and the final list of subjects~~ Decided 1 Jan 2027: all CSE core courses (section 6)
- Public name, plus confirm ownership and licence. Suggested licences: CC BY-SA 4.0 for the content, MIT for the code. For now the repo sits on my personal GitHub account, to be moved to a shared organisation before launch.
- Scope survey of current first-years and seniors (proposed: 6–8 questions, 30–50 responses). Suggested: run it during the winter break, since content is the biggest risk.
- Confirm the cut order, measurement and privacy approach, PDF contents, and device targets (all marked provisional above)
- ~~"Live event updates" on the map~~ Decided 9 Dec 2026 (section 6)
- Team roles and how contributors submit content (parked)
- Whether the WhatsApp backup for events is needed. Suggested: ask clubs by March 2027, once the submission form is live (section 5).
- ~~Walking routes on the map~~ Decided 10 Dec 2026: in v1. Routes mainly follow the radial and ring roads. No street names on the 3D map for now.
- ~~Class timetable~~ Decided 10 Dec 2026: the CR uploads one timetable for the whole batch, and the map page shows each class with directions. Students upload nothing.
- After launch: turn-by-turn directions on the map (v1 draws the route and estimates the time)
- After launch: offline use (installable app, saved map tiles)

## 14. How I'd like to work with you

- One task at a time. Plan with me before building anything non-trivial, especially the submissions page.
- Keep this brief updated as decisions land, and bump the version at the top.
- Keep content drafts separate from this brief.
- Ask me when a choice is mine (content, tone, scope). Decide and explain when it's purely technical.

---

# Part 2: How it's built, and why

*Written 1 Jan 2027 from the code as it is. Sections 1–14 say what and why for the product. This part does the same for the technology.*

**How to read the reasons.** Where a reason was already written down (a code comment, a plan file, this brief), it's repeated here. Much of the rest was never written down, so it is Claude's explanation of why the choice holds up. Treat those as arguments to test, not as history. Each decision also says **the catch**: what it costs you.

## 15. The whole thing in one picture

```text
You, or a senior        Markdown files in GitHub (src/content/)
                                   │  push to main
                                   ▼
                        Cloudflare builds the site with Astro
                                   │
               ┌───────────────────┴────────────────────┐
               ▼                                        ▼
     Ready-made pages (dist/)                 A small server (worker/)
     sent to every reader                     answers only /api/*
                                                        │
                                   ┌────────────────────┼──────────────────┐
                                   ▼                    ▼                  ▼
                             Google sign-in      D1 database         GitHub (an approved
                                                 (what people send)   event becomes a file)
```

Two ideas explain most of the design:

1. **Almost everything is decided when the site is built, not when someone reads it.** That is what "static site" means. It is fast, free and hard to break.
2. **The database never feeds the pages directly.** Anything a person sends must become a file in GitHub first, so a person checks it, there is a history, and it can be undone.

## 16. The stack

| Piece | What it does here | Why this one | The catch |
|---|---|---|---|
| **Astro** (v7) | Turns Markdown and components into finished HTML | Ships very little JavaScript, which suits slow phones. Built for content sites, and checks content for you. Next.js is aimed at apps; WordPress needs a server and updates; Google Sites or Notion can't do the map, schemas or PDF plans | A change appears only after a rebuild (a few minutes). You have to learn `.astro` files |
| **Markdown + frontmatter** | All content | Batchmates can edit it on GitHub without coding. Plain text shows every change, and can later feed a PDF | A typo in the top block can stop the build |
| **TypeScript** | The logic in `src/lib/` and `worker/` | Catches wrong names and types before readers do | One more syntax to learn |
| **Plain CSS with design tokens** | The look (`src/styles/global.css`) | Change a colour once and the site follows. No CSS framework to learn or ship | You write the styles yourself |
| **Cloudflare Workers** with static assets | Hosting and the small server | Free tier, worldwide, one place for pages, server, database and scheduled jobs | Tied to Cloudflare for the server part. The pages themselves could move anywhere |
| **Cloudflare D1** (SQLite) | Holds what people send | Comes with the Worker, and you learn ordinary SQL | The free database holds 500 MB, so files are tightly limited |
| **Google sign-in** | Proves someone has an institute email | No passwords to store or leak. Everyone already has the account | Depends on Google and on the institute keeping it |
| **GitHub** | Stores code and content, triggers builds | History, undo and review for free | Editors need a GitHub account, or you commit for them |
| **MapLibre GL** | The campus map | Free and open source, no key and no bill. Google Maps needs a billing account | About 450 KB of compressed script, loaded only on the map page |
| **OpenStreetMap** | Streets, buildings, map pictures | Free to use with credit. Official campus maps may not be used without permission | Quality depends on volunteers, and pins aren't checked on campus |

There are deliberately **only a few dependencies** (`package.json`). Each one is something that can break, needs updating, or adds weight. Search, routing, the CSV reader and the sign-in cookies are written by hand for that reason. The catch: you maintain that code yourself.

## 17. Content: files, rules and drafts

**Decision: every kind of content has a schema** (`src/content.config.ts`). A page with no owner or date, a wrong course code, or "published" with no reviewer stops the build.
*Why:* the brief asks that gaps never reach readers, and a rule a computer enforces doesn't depend on anyone remembering. *The catch:* a non-developer can block an update with one typo. The live site stays as it was, and the build log names the file.

**Decision: draft → in-review → published**, with `SITE.showDrafts` in `src/config/site.ts` deciding whether drafts go live.
*Today it is `true`,* so the live site shows unreviewed pages, each saying so. *Why:* seniors and readers can see and correct them. *The catch:* this goes against requirement 6 (review before it goes live). Set it to `false` before launch, and check safety and money facts first.

**Decision: mark gaps instead of filling them** with `[[ like this ]]` or `TODO`. The tracker page counts them.
*Why:* a guessed exam pattern or phone number is worse than a visible hole.

**Decision: settings and wording live apart from code** (`src/config/`, `src/i18n/en.json`).
*Why:* you can flip a switch or reword a button without reading a component, and a second language means adding one file and one content folder.

**Decision: elective slots are a short list in code** (`src/config/electives.ts`), not pages.
*Why:* a slot has no code, topics or exam of its own, so a page for it would be empty.

## 18. Pages and speed

- **Static pages, scripts only where needed.** Measured on 1 Jan 2027: the home page is about 9 KB compressed, plus a 32 KB font and the CSS and images.
- **Things that depend on today's date run on the phone** ("This week", today's classes). *Why:* the site isn't rebuilt every day, so a date worked out at build time would go stale.
- **India time everywhere** (`src/lib/week.ts`). *Why:* a phone set to another time zone would otherwise show the wrong day.
- **Fonts are served by the site itself**, not Google Fonts. *Why:* one fewer outside request, and readers aren't reported to anyone.
- **Small scripts run before the page is drawn** (theme, fresher or senior view, returning reader). *Why:* no flash of the wrong colour or a hero that jumps away.
- **Dark is the default theme**, and a reader's choice is remembered on their device.

## 19. Installable and offline (`public/sw.js`)

**Decision: make the website installable (a PWA) instead of building apps.** From `Plan_Mobile_Apps.md`: native apps would mean two extra codebases, store fees and about twice the work, on 4 hours a week.

A **service worker** is a script the browser keeps that sits between the page and the network:

| Request | What it does | Why |
|---|---|---|
| A page | Network first, saved copy if offline | Readers get the newest facts when they can |
| Built files in `/_astro/` | Saved copy first | Their names change when they change, so they can't be stale |
| `/api/*` and other websites | Left alone | Private answers must never be saved |

*The catch:* if you change the caching rules you must change `CACHE_NAME`, or phones keep the old ones. Offline, you get the home pages and pages already opened, but not the map pictures.

## 20. The map

- **Flat street map by default, 3D as a toggle.** *Why:* the flat map is familiar and readable; 3D helps to recognise buildings.
- **Map data is downloaded once and saved in the repo** (`public/map-data/`). *Why:* the site doesn't depend on OpenStreetMap's query server being up. *The catch:* run `scripts/get-campus-paths.mjs` again when campus changes. The flat view's map pictures still come from OpenStreetMap's servers, which ask that use stays light.
- **Walking routes are worked out on the reader's phone** (`src/lib/route.ts`) with **Dijkstra's algorithm**, which always extends the cheapest path found so far. *Why:* no routing service to pay for, and your location never leaves the phone.
- **Main roads are preferred** by counting small paths as twice as long. *Why:* radial and ring roads are easier to follow than the shortest shortcut.
- **It gives up rather than guesses:** far from any street, or a route over 2.5 times the straight line, shows a dotted straight line and says it's an estimate.
- **Place search is hand-written** (`src/lib/placeSearch.ts`): exact matches first, spelling mistakes allowed only if nothing matched. Numbers are never guessed, so "LT4" can't offer LT1.
- **"Open in Maps"** hands over to Google Maps for turn-by-turn directions, which isn't worth rebuilding.

## 21. Sign-in (`worker/index.ts`)

**What happens:**

1. The button goes to `/api/auth/login`, which sends the reader to Google with a random `state` value, also saved in a 10-minute cookie.
2. Google sends them back with a one-time code.
3. The server swaps the code for their email, and checks it is a verified, institute-managed address in an allowed domain.
4. The browser gets a **signed cookie**. Signing (HMAC) means the browser can hold it but can't change it without the server noticing.

| Decision | Why | The catch |
|---|---|---|
| Sign-in is optional | The guide must be readable by anyone, at once | Personal features can't be assumed |
| No session table: the cookie itself is the proof | Nothing to store or clean up, no database read per visit | One cookie can't be cancelled on its own. Changing `SESSION_SECRET` signs everyone out |
| 60 days after the last visit, at most a year | Rarely signing in again, without lasting for ever | A shared computer stays signed in unless they sign out |
| Editors must have signed in within 30 days | An editor's cookie opens every submission | You sign in again monthly |
| Permissions are re-checked on every request | The cookies that pages can read only change what is shown, so editing them grants nothing | A little work on each call |
| Fresher or senior comes from the email and today's date | No form to fill in, and nothing to update each July | It relies on the institute's email pattern |
| POSTs must come from this site | Stops another website acting as you (called CSRF) | Testing with other tools needs the right `Origin` header |
| The Google picture's address stays in a cookie, never the database | Less personal data held | Older sessions show a plain icon until they sign in again |

**Home page for returners:** from the third visit, signed-in readers lose the intro and photo. The visit count is kept on the device. *Why:* it needs no database and no tracking. *The catch:* it resets if browser data is cleared, and differs between phone and laptop.

## 22. What people send: the database and review

**Decision: nothing appears on the site until a person approves it.** *Why:* the brief's rules (no named professors, factual criticism, consent) need a human reader.

**Decision: two different publishing routes.**

- **Seniors' entries:** you approve, copy the file the page gives you, and commit it. *Why:* long text usually wants a light edit, and there aren't many. *The catch:* it waits for you.
- **Club events:** approving saves the event in the database, and pages read it from `/api/events/public` (cached a minute), with a copy built into each page and the last list kept on the phone (`worker/events.ts`, `src/lib/liveEvents.ts`). *Why (changed 2 Jan 2027):* no GitHub key that can change the repo, and events show within a minute. *The catch:* new events need the server; without it, readers see the last copy. Published events are kept 3 months after they end, or 1 or 2 years if the editor marks them long term or persistent. Events are **switched off** until tested.

| Table | Holds | Kept for |
|---|---|---|
| `submissions`, `files` | Seniors' entries and attachments | Rejected 30 days; never decided 180; approved lose email and files after 90 |
| `drafts` | One unfinished entry per person | 180 days untouched |
| `events` | Messages and posters from clubs | 30 days after a decision; 90 if undecided |
| `sends` | Who sent something today, scrambled | One day, for the daily limits |

Safety habits worth learning from this code:

- **Typed values go into SQL through `bind`,** never glued into the text, so typed text can't become a command.
- **Check and write in one statement** where two taps could race.
- **Judge a file by its first bytes,** not its name.
- **Photos are redrawn in the browser,** which drops location data. PDFs are sent as they are, so check them by eye.
- **Text people typed is shown as text,** never as HTML.
- **Logs record the kind of error only,** never emails or what people wrote.
- **Secrets live in Cloudflare's settings,** never in a file.
- **A scheduled job deletes old data** every 3 days, so keeping the privacy promise doesn't rely on memory. The wording shown to users states the same numbers: change both together.

## 23. Building, testing and going live

- **A push to `main` is a release.** Cloudflare rebuilds and the site changes in a few minutes. Work on a branch and merge when ready.
- **Branch preview links are off** (`preview_urls: false`). *Why:* they also kept every old version online, connected to the real database. *The catch:* seniors can't be sent a preview link; use `npm run build:preview` on your computer, or set up a separate preview with no database.

| Command | What it proves |
|---|---|
| `npm run build` | Content follows the schemas and the site builds |
| `npm run check` | Types are consistent |
| `npm test` | Sign-in, permissions and submissions against a pretend database and Google; routes, search and labels |

*Why tests for those parts:* a wrong permission or a lost entry is harm you wouldn't see by looking. *The catch:* nothing tests what pages look like, and no test uses the real Google or Cloudflare.

## 24. Not built or not settled

- **The PDF** (section 7, requirement 1) has no code yet.
- **Analytics** (GoatCounter) and the **feedback form** are switches in `site.ts` with nothing filled in.
- **Search engines are blocked** (`indexable: false`) until launch.
- **A real Google sign-in** by a non-admin institute account, and a real file upload, still need confirming.
- **Security headers** don't yet limit which scripts may run, because pages use small inline scripts.
- **Tidying:** the Fraunces font package is listed but unused, and `README.md` still says Cloudflare Pages with preview links.
- **Licence and shared ownership** are open (section 13). The repo and the accounts are personal, which is a risk at handover.

## 25. How to learn this, in order

1. Edit one file in `src/content/`, run `npm run dev`, then break a field and read the error.
2. Read `src/content.config.ts`: these are the rules.
3. Read `src/pages/subjects/[slug].astro`, then `src/layouts/Article.astro`: how a file becomes a page.
4. Read `src/lib/week.ts` and `walk.ts`: small, clear TypeScript.
5. Read `src/lib/route.ts` with an article on Dijkstra's algorithm beside it.
6. Read `worker/index.ts` from the routing at the bottom upwards.
7. Read `tests/worker.test.mjs`: each test is an attack or a mistake the server must survive.

**Words used here:** *build*, turning source files into the finished site. *Static*, made in advance. *Frontmatter*, the settings block at the top of a Markdown file. *Schema*, the rules a file must follow. *Worker*, a small program on Cloudflare's servers. *Cookie*, a small value the browser sends back with requests. *localStorage*, a small store in the browser that isn't sent. *OAuth*, signing in through another service.


---

## Appendix: first-year course list (for the subject explorer)

*As seen by the 2026 batch. Syllabus links did not come through.*

**Semester 1** (minimum 23.00 credits):
- CSO-101 Computer Programming (C), 5.00 credits, L-T-P 3-1-2
- MA-101 Engineering Mathematics-I, 4.00, 3-1-0
- ME-104 Engineering Drawing, 2.50, 1-0-3
- PHY-101 Physics-I: Classical, Relativistic and Quantum Mechanics, 5.00, 3-1-2
- One CP course, 2.50 each, 0-1-3 (students take only one): CP-111 Music Instrumental, CP-112 Music Vocal, CP-113 Dance, CP-121 Painting, CP-123 Advertising Designing and Calligraphy
- HS-101 Universal Human Values, 2.00, 2-0-0

**Semester 2** (minimum 17.50 credits):
- CSE-101 Data Structures, 4.00, 3-0-2
- EO-101 Fundamentals of Electrical Engineering, 4.00, 3-1-0
- EO-202N Digital Circuits, 3.00, 3-0-0
- MA-102 Engineering Mathematics-II, 4.00, 3-1-0
- PE-101 Elementary Physical Education, 2.50, 0-1-3
- HS Course