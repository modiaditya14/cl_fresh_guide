# Freshers Guide '27 — Product Brief

*v0.14 · 1 Jan 2027 · v0.13 plus yearly lists for pick-one subjects · Written to be handed to Claude Code*

**How to read this:** this brief holds every product, content, design and process decision made so far. It deliberately contains **no technology choices** (no stack, hosting, repo tooling, file formats or data schemas). Those live in the repo's `README.md`, and must stay within the requirements in section 11. Items marked *(provisional)* are proposed defaults that are not yet confirmed.

---

## 1. What we're building

A free website and a PDF that help first-year B.Tech CSE students get through their first year at IIT BHU: academics, hostel life, clubs, events, and the practical things nobody explains.

- Student-written, in the voice of a friendly senior.
- Secondary payoff: a portfolio and community project.
- The website is the source of truth. The PDF is derived from it.
- Name: a working title for now. The public name is decided by Phase 2.

**About me:** I'm a current first-year CSE student at IIT BHU, and I'm the editor and builder. I have about 4 hours a week, nothing during exam crunch weeks. I'm open to your suggestions on approach, and I'm still learning to build, so explain choices and keep things simple to maintain.

## 2. Audience and scope

- **Audience:** incoming 4-year B.Tech CSE students only. Not IDD, and not other branches. Other branches are a possible stretch goal for v2.
- **Contributors (decided 24 Dec 2026):** seniors from any branch can add experiences and subjects. Subjects outside the CSE first-year set are not listed by default, but search finds them.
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
2. **Subject explorer:** first-year subjects only (semesters 1 and 2). Every subject page has the same structure: what the course covers, common mistakes, how to avoid each, and where to get help. A tracker lists the gaps, and a senior who took the course fills each one. Source material is my own "common mistakes" documents plus experiences collected from friends and seniors.
3. **Interactive campus map:** a real map with a pin per place, and my own campus drawings attached to place pages or overlaid. Pins link to the relevant place page and to events happening there that week. Credit map data sources properly, check how well the map data covers campus before relying on it, and do not use official campus maps without permission. *(Provisional.)*
   - **"Live event updates", decided 9 Dec 2026:** in v1 each pin and place page shows that place's events for today and this week, updated whenever the events editor publishes. Real-time updates (venue changes, "starting now") move to v2. The events information is set up so they can be added later without redoing it.
   - **Campus drawings, decided 9 Dec 2026:** some exist and more are planned. v1 attaches them to place pages as images. Overlaying them on the map is decided once more drawings exist.

The offline app is not in v1. The map matters more than offline access.

## 7. The PDF

- An automatic export of the website, which is the source of truth.
- Mobile-friendly, about 30–40 pages, with a QR code to the live site.
- *(Provisional)* Contains the evergreen sections plus a static map image and a glossary, no events calendar, labelled "Edition 2027".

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
- Confirm the subject explorer and the final list of subjects (see appendix)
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