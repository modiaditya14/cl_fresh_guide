/**
 * Content schemas: the rules every content file must follow.
 *
 * If a file breaks a rule (say a page has no `owner`), `npm run build`
 * stops with a message naming the file and the field. That's on purpose:
 * gaps get caught here instead of reaching readers.
 *
 * Folder layout:
 *   src/content/guide/en/<section>/<page>.md   guide pages
 *   src/content/subjects/en/<code>.md          subject explorer
 *   src/content/offerings.yaml                 pick-one courses offered to each batch
 *   src/content/experiences/en/<name>.md       what seniors said about a subject
 *   src/content/places/en/<place>.md           map places
 *   src/content/events/<yyyy-mm-dd>-<name>.md  events (one file each)
 *   src/content/academic-calendar.yaml         official dates
 */
import { defineCollection, reference } from 'astro:content';
import { BRANCH_CODES } from './config/branches';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';
import { SECTION_IDS, TIMELINE_IDS, PLACE_CATEGORIES } from './config/sections';
import { CHOICES } from './lib/offerings';

const courseCode = z.string().regex(/^[A-Z]{2,5}-\d{3}[A-Z]?$/, 'Course code like MA-101 or EO-202N');
/** Lecture-Tutorial-Practical hours, e.g. "3-1-2" */
const ltp = z.string().regex(/^\d-\d-\d$/);

/** draft → in-review → published. Only `published` shows on the live site. */
const status = z.enum(['draft', 'in-review', 'published']).default('draft');

/** Fields every page carries (brief §4). */
const pageBase = {
  title: z.string().min(3),
  owner: z.string({ error: 'Every page needs an owner (who keeps it up to date).' }).min(1),
  lastChecked: z.coerce.date(),
  status,
  /** Seniors who fact-checked it. Required before publishing. */
  reviewedBy: z.array(z.string()).default([]),
  /** Official sources: shown as a list at the end of the page. */
  sources: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
};

/** Published pages must name at least one reviewer. */
function requireReviewWhenPublished(data: { status: string; reviewedBy: string[] }, ctx: z.RefinementCtx) {
  if (data.status === 'published' && data.reviewedBy.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['reviewedBy'],
      message: 'A published page needs at least one reviewer in `reviewedBy`.',
    });
  }
}

const guide = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/guide' }),
  schema: z
    .object({
      ...pageBase,
      description: z.string().max(200).optional(),
      section: z.enum(SECTION_IDS),
      /** Where it sits in the first-year timeline. */
      timeline: z.enum(TIMELINE_IDS),
      /** Lower numbers come first within a section. */
      order: z.number().default(100),
      /** Shows the "Opinion" tag: use for anything subjective. */
      opinion: z.boolean().default(false),
      /**
       * Keeps the page off the site completely, even on preview builds, but keeps the file.
       * Use it for pages the team isn't ready to show anyone yet.
       */
      hidden: z.boolean().default(false),
      /** Include in the PDF edition. Set false for fast-changing pages. */
      inPdf: z.boolean().default(true),
    })
    .superRefine(requireReviewWhenPublished),
});

const subjects = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/subjects' }),
  schema: z
    .object({
      ...pageBase,
      code: courseCode,
      /** Other codes this course has gone by, so search and senior entries still find the page. */
      otherCodes: z.array(courseCode).default([]),
      semester: z.number().int().min(1).max(10),
      credits: z.number().positive().optional(),
      /** Which branch takes it, for subjects outside the CSE first year. */
      branch: z.string().optional(),
      /**
       * true: shown in the Subject explorer list. false (the default): only found by searching.
       * Set true for CSE subjects.
       */
      listed: z.boolean().default(false),
      /** Shows the "Opinion" tag: for pages that are mostly one person's experience. */
      opinion: z.boolean().default(false),
      ltp: ltp.optional(),
      /** Seniors and friends whose experience went into this page. */
      contributors: z.array(z.string()).default([]),
    })
    .superRefine(requireReviewWhenPublished),
});

/**
 * The pick-one courses offered to each batch (humanities, Creative Practices).
 * strictObject: a misspelled field stops the build instead of being silently ignored.
 */
const offerings = defineCollection({
  loader: file('src/content/offerings.yaml'),
  schema: z.strictObject({
    id: z.string(),
    /** The year the batch joined. */
    batch: z.number().int().min(2000).max(2100),
    semester: z.number().int().min(1).max(10),
    choice: z.enum(CHOICES),
    complete: z.boolean().default(true),
    /** Where the list came from. Not shown on the site. */
    source: z.string().min(5),
    lastChecked: z.coerce.date(),
    courses: z
      .array(z.strictObject({ code: courseCode.optional(), title: z.string().min(3), credits: z.number().positive().optional(), ltp: ltp.optional() }))
      .min(1),
  }),
});

/**
 * A senior's own experience of a subject. Submitted on /contribute/, approved by the
 * editor, then saved here. Only `approved: true` entries appear on the site.
 */
const experiences = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/experiences' }),
  schema: z.object({
    /** "en/" plus the subject's file name, e.g. "en/ma-101". */
    subject: reference('subjects'),
    /** The year the senior joined. */
    batch: z.number().int().min(2000).max(2100),
    branch: z.string().optional(),
    /** Only if they asked to be credited. */
    name: z.string().optional(),
    approved: z.boolean().default(false),
    addedOn: z.coerce.date(),
  }),
});

const places = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/places' }),
  schema: ({ image }) =>
    z
      .object({
        ...pageBase,
        category: z.enum(PLACE_CATEGORIES),
        // Rough box around Varanasi: catches swapped or mistyped coordinates.
        lat: z.number().min(25.1).max(25.45),
        lng: z.number().min(82.85).max(83.15),
        /** Set true once someone has stood there and checked the pin. */
        pinVerified: z.boolean().default(false),
        /** One plain line saying what the place is. Shown on map cards and the map list. */
        summary: z.string().min(5).max(160).optional(),
        tip: z.string().min(5).max(240),
        photo: image().optional(),
        photoAlt: z.string().optional(),
        /** One of your own campus drawings. */
        drawing: image().optional(),
        drawingAlt: z.string().optional(),
        /** Credit for photos/drawings, e.g. "Photo: A. Senior (with consent)" */
        credits: z.string().optional(),
        /**
         * The branches this place matters to, as codes from src/config/branches.ts: `[CSE, MnC]`.
         * Leave it out for places every first-year uses (the library, hostels, the health centre).
         * Readers who choose a branch on /map/ see its places highlighted and first in directions.
         */
        branches: z.array(z.enum(BRANCH_CODES)).default([]),
      })
      .superRefine((d, ctx) => {
        requireReviewWhenPublished(d, ctx);
        if (d.photo && !d.photoAlt) ctx.addIssue({ code: 'custom', path: ['photoAlt'], message: 'Add photoAlt: describe the photo for screen readers.' });
        if (d.drawing && !d.drawingAlt) ctx.addIssue({ code: 'custom', path: ['drawingAlt'], message: 'Add drawingAlt: describe the drawing.' });
        if (d.status === 'published' && !d.photo) ctx.addIssue({ code: 'custom', path: ['photo'], message: 'A published place needs a photo.' });
        if (d.status === 'published' && !d.pinVerified) ctx.addIssue({ code: 'custom', path: ['pinVerified'], message: 'Check the pin on campus before publishing.' });
      }),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time like 18:30');

const events = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/events' }),
  schema: z
    .object({
      title: z.string().min(3),
      date: z.coerce.date(),
      /** For multi-day events (fests). */
      endDate: z.coerce.date().optional(),
      startTime: time,
      endTime: time.optional(),
      /** Venue as people say it, e.g. "Swatantrata Bhawan". */
      venue: z.string().min(2),
      /**
       * Links the event to a map pin: "en/" plus the place's file name, e.g. "en/lt-1".
       * A wrong name doesn't stop the build, but the event won't show on the map.
       */
      place: reference('places').optional(),
      organiser: z.string().min(2),
      /**
       * The club wants everyone to see it, whatever they chose to hide on the calendar
       * (src/lib/eventFilter.ts). Keep it for events truly meant for every first-year.
       */
      openToAll: z.boolean().default(false),
      /** Group fest events together for recaps, e.g. "technex-2027". */
      fest: z.string().optional(),
      link: z.url().optional(),
      owner: z.string().default('events-editor'),
      status,
      // Reserved for real-time updates in v2: keep these optional.
      updatedAt: z.coerce.date().optional(),
      liveNote: z.string().max(140).optional(),
      cancelled: z.boolean().default(false),
    })
    .refine((e) => !e.endDate || e.endDate >= e.date, { path: ['endDate'], message: 'endDate is before date.' }),
});

/** Official academic calendar dates. Fill in when the 2027 calendar is out. */
const academicDates = defineCollection({
  loader: file('src/content/academic-calendar.yaml'),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    endDate: z.coerce.date().optional(),
    kind: z.enum(['term', 'exam', 'holiday', 'registration', 'induction', 'other']),
    /** Link to the official calendar PDF/notice. */
    source: z.url(),
    lastChecked: z.coerce.date(),
  }),
});

export const collections = { guide, subjects, offerings, experiences, places, events, academicDates };
