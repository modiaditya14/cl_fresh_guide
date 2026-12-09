# Writing for the guide

Thanks for helping! You don't need to know how to code.

## The rules (non-negotiable)

1. **No named or rated professors.** Describe course-level patterns instead.
2. **No identifiable photos without consent.**
3. **Factual criticism only.**
4. **Opinions get tagged:** set `opinion: true` on pages that are mostly personal experience.
5. **Facts that change** (fees, rules, dates, contacts): link the official source in `sources` and update `lastChecked` whenever you re-check.

## How a page goes live

1. Write it with `status: draft`. Leave gaps as `[[ like this ]]` or `TODO`: the tracker counts them.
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

## Margin notes: "Senior's tip"

To add a tip that shows up as a note in the page margin, start a paragraph with **Senior's tip:** (or **Tip:**):

```md
**Senior's tip:** Carry a full set of photocopies in a separate folder.
```

On phones it sits inside the text with a tinted background. On wide screens it moves out into the right margin.
