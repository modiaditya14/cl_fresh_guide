/**
 * What goes into the PDF edition (`npm run pdf`).
 */
import type { TimelineId } from './sections';

/**
 * Which parts of the first-year timeline are printed: 'week-1', 'month-1', 'year'.
 * Only the first week for now. Add the others here to bring those pages back.
 */
export const PDF_STAGES: TimelineId[] = ['week-1'];
