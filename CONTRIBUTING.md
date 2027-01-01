# Writing for the guide

Thanks for helping! You don't need to know how to code.

## The rules (non-negotiable)

1. **No named or rated professors.** Describe course-level patterns instead.
2. **No identifiable photos without consent.**
3. **Factual criticism only.**
4. **Opinions get tagged:** set `opinion: true` on pages that are mostly personal experience.
5. **Facts that change** (fees, rules, dates, contacts): link the official source in `sources` and update `lastChecked` whenever you re-check.

## How a page goes live

1. Write it with `status: draft`. Leave gaps as `[[ like this ]]` or `TODO`: the tracker counts them. Readers see `[[ gaps ]]` labelled "missing"; `TODO` lines show only on preview links.
2. When it's ready, set `status: in-review` and ask a senior to read the preview link.
3. The senior adds their name to `reviewedBy`, and the editor sets `status: published`.

The build refuses a page that is published without a reviewer, or that's missing its title, owner or last-checked date.

## The top of every page

```yaml
---
title: "How credits, grades and CPI work"
description: "One sentence shown under the title and in previews."
section: academics        # campus, academics, hostel, clubs, events, cse-roadmap, safety, money
timeline: week-1          # week-1, month-1 or year
owner: your-name          # who keeps this page up to date
lastChecked: 2027-02-14   # when the facts were last checked
status: draft             # draft, in-review or published
reviewedBy: []            # e.g. ["A. Senior"]
opinion: false
sources:
  - label: "Academic ordinance (official)"
    url: "https://..."
---
```

Subject pages always use the same four headings: *What the course covers*, *Common mistakes, and how to avoid each*, *How it's assessed*, *Where to get help*. Copy an existing subject file to start a new one.

## Adding an event

Make one file per event in `src/content/events/` (create the folder if it isn't there yet). Name it with the date first, such as `2027-08-14-coding-club-intro.md`. Copy this and change every line:

```markdown
---
title: "Name of the event"
date: 2027-08-14
endDate: 2027-08-16        # only for events that run over several days
startTime: "17:30"         # 24-hour time, in quotes
venue: "Room or building, as people say it"
place: en/lt-1             # links it to the map: en/ plus a file name from src/content/places/en/
organiser: "Club or council"
status: draft
---

One or two lines about the event.
```

It then appears in the calendar, on the map page and in the "This week" block. Delete the `endDate` and `place` lines if they don't apply. If an event is called off, add `cancelled: true` instead of deleting the file. The phone calendar feed (`/events.ics`) only includes events with `status: published`.

## Pick-one courses: the lists change every year

Humanities electives and Creative Practices are chosen from a list, and the list differs from batch to batch. It lives in one file, `src/content/offerings.yaml`, separate from the subject pages.

**Each time a new list comes out** (at semester registration):

1. Add a new block at the end of the file. Copy an old one and change `id`, `batch`, `semester`, `source`, `lastChecked` and the courses.
2. Don't edit or delete old blocks, and don't delete the page of a course that has gone. The site works out what is missing from the newest list, says so on the page, and keeps the seniors' advice.
3. If you only know some of the list, add `complete: false`. Nothing is then marked as removed.
4. If a course has a new code and already has a page, put the old code in the page's `otherCodes`, and change `code`. Don't rename the file: its name is the page's address, and seniors' experiences point to it.

A course on the list doesn't need a page. Add one (a file in `src/content/subjects/en/`) only when someone has something to write; with the same `code`, the list links to it by itself.

When a new batch joins, also change `currentBatch` in `src/config/site.ts`. The tracker then warns until that batch's lists are added.

## Seniors: sharing experiences

Seniors from any branch don't need to edit files. They sign in on `/contribute/` and fill in a form, for an existing subject or a new one. They can attach their own notes or photos, and delete their own entries. The editor reads each entry, and checks each file, on `/review/` before it goes anywhere (see [SIGNIN_SETUP.md](SIGNIN_SETUP.md)).

A new subject built from one senior's entry is marked `opinion: true`. Subjects show in the Subject explorer list only with `listed: true` (the CSE first-year ones). All others are found by searching.

## Margin notes: "Senior's tip"

To add a tip that shows up as a note in the page margin, start a paragraph with **Senior's tip:** (or **Tip:**):

```md
**Senior's tip:** Carry a full set of photocopies in a separate folder.
```

On phones it sits inside the text with a tinted background. On wide screens it moves out into the right margin.

## The class timetable (for the CR)

The CR uploads one file for the whole batch, and it shows up on the map page for everyone, with directions to each class.

1. Make a spreadsheet (Google Sheets or Excel) with one class per row. The first row must be exactly these column names:

   | day | start | end | subject | place | note |
   |---|---|---|---|---|---|
   | Mon | 09:00 | 10:00 | MA-101 | LT1 | |
   | Mon | 14:00 | 16:00 | ME-104 drawing | ED Hall | F11 |
   | Tue | 11:00 | 13:00 | CSO-101 lab | CSO Lab | Group A only |

   (Those rows only show the format. They aren't real classes.)
   - **Semester:** add one row above the column names with `term` in the first cell and the semester in the next, like `term` | `CSE, 2nd semester, 2026-27`. The site shows it above the classes, so nobody mistakes an old timetable for theirs.
   - **Times:** 24-hour, like `09:00` or `14:30`.
   - **place:** somewhere on the map, like `LT1`, `ED Hall`, `CSO Lab` or `Physics Lab`. Leave it empty if the place isn't on the map.
   - **note:** optional. Room number, or which group the class is for.
2. Download it as **CSV** (in Google Sheets: File → Download → Comma-separated values) and name it `timetable.csv`.
3. On GitHub, open the `src/content` folder, choose **Add file → Upload files**, and upload it over the old `timetable.csv`. No GitHub access? Send the file to whoever runs the site.

If something in the file is wrong, the site keeps showing the old timetable, and the build error gives the row to fix. Don't put names or phone numbers in the file, because anyone can see it.

## The PDF edition

The PDF is made from the same files as the website, so there's nothing extra to write.

```sh
npm run pdf
```

It saves `pdf/FreshKit-guide.pdf`. The first time on a computer, run `npx playwright install chromium` once.

- **What goes in:** the first-week guide pages, a campus map and a QR code to the site. Subject pages, place pages and events stay on the website.
- **Printing:** the pages are A6, the same shape as A4. In the print box choose 2 or 4 pages per sheet.
- **Add the later pages:** put `'month-1'` or `'year'` in the list in `src/config/pdf.ts`.
- **Leave a page out:** add `inPdf: false` to the lines at the top of that page.
- **Read it through** before sending it to anyone. Parts marked "missing" or "unconfirmed" show in the PDF just as they do on the site.
- The file isn't saved to GitHub, and the site has no download button yet.
