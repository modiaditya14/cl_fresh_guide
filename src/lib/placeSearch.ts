/**
 * The map's search (see src/components/MapSearch.astro).
 *
 * First it looks for the words exactly as typed. Only if that finds nothing does it allow
 * spelling mistakes ("libary", "gimkana"), so a correct search is never cluttered with guesses.
 * It all runs on the reader's phone, with no extra package.
 */

export interface SearchPlace {
  slug: string;
  title: string;
  url: string;
  group: string;
  summary: string;
  events: Array<{ title: string; organiser: string; end: string }>;
  /** The branches the place matters to (src/lib/branch.ts). Empty or missing: everyone's. */
  branches?: string[];
  /** The place's id, like "en/lt-1", so events from the database can be matched to it. */
  id?: string;
}

/** `event` is set when the place was found through one of its events. */
export type SearchResult = { place: SearchPlace; event?: string };

// How forgiving to be. A word shorter than the first number must be typed correctly.
const ONE_MISTAKE_FROM = 4;
const TWO_MISTAKES_FROM = 7;
const MOST_RESULTS = 8;

/** Ignore capitals, spaces and hyphens, so "LT1", "lt 1" and "lt-1" are all the same. */
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const wordsOf = (s: string) => s.split(/[^\p{L}\p{M}\p{N}]+/u).map(plain).filter(Boolean);
/** "Student Activity Centre" can be found as "SAC", "Training and Placement Office" as "TPO". */
const initials = (title: string) => title.split(/\s+/).filter((w) => !['and', 'of', 'the'].includes(w.toLowerCase())).map((w) => w[0]).join('');

/** How well a place matches what was typed: lower is better, null means not at all. */
const exactMatch = (place: SearchPlace, query: string, words: string[], today: string) => {
  const names = [place.title, place.slug].map(plain);
  if (names.some((n) => n.startsWith(query))) return { rank: 0 };
  const short = plain(initials(place.title));
  if (names.some((n) => n.includes(query)) || (short.length > 1 && short === query)) return { rank: 1 };
  const event = place.events.find((e) => e.end >= today && plain(`${e.title} ${e.organiser}`).includes(query));
  if (event) return { rank: 2, event: event.title };
  const rest = plain(`${place.title} ${place.group} ${place.summary}`);
  if (rest.includes(query) || (words.length > 1 && words.every((w) => rest.includes(w)))) return { rank: 3 };
  return null;
};

/**
 * How many mistakes turn `typed` into the start of `word`. A mistake is one letter missing,
 * extra or wrong, or two neighbours swapped. Matching only the start means results
 * stay while someone is still typing.
 */
const mistakes = (typed: string, word: string) => {
  let twoBack: number[] = [];
  let previous = Array.from({ length: word.length + 1 }, (_, j) => j);
  for (let i = 1; i <= typed.length; i++) {
    const row = [i];
    for (let j = 1; j <= word.length; j++) {
      const wrong = typed[i - 1] === word[j - 1] ? 0 : 1;
      let best = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + wrong);
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) {
        best = Math.min(best, twoBack[j - 2] + 1);
      }
      row.push(best);
    }
    twoBack = previous;
    previous = row;
  }
  return Math.min(...previous);
};

/** The fewest mistakes for one typed word among these words, or Infinity if it is none of them. */
const closest = (typed: string, words: string[]) => {
  // Numbers are never guessed: "LT4" must not offer LT1, and "G12" is not G11.
  if (/\p{N}/u.test(typed)) return words.includes(typed) ? 0 : Infinity;
  if (words.some((w) => w.startsWith(typed))) return 0;
  const allowed = typed.length >= TWO_MISTAKES_FROM ? 2 : typed.length >= ONE_MISTAKE_FROM ? 1 : 0;
  // The first letter is nearly always typed right, and insisting on it keeps odd guesses out.
  const scores = words.filter((w) => w[0] === typed[0]).map((w) => mistakes(typed, w));
  const best = Math.min(Infinity, ...scores);
  return best <= allowed ? best : Infinity;
};

/** Total mistakes if every typed word is found among these words, or Infinity. */
const total = (typed: string[], words: string[]) => typed.reduce((sum, t) => sum + closest(t, words), 0);

/** The match allowing for spelling mistakes. `score` is the number of mistakes. */
const fuzzyMatch = (place: SearchPlace, typed: string[], today: string) => {
  // Summaries are left out: with so many words in them, almost anything would match.
  const own = [...wordsOf(`${place.title} ${place.slug} ${place.group}`), plain(place.title)];
  let found: { score: number; event?: string } = { score: total(typed, own) };
  for (const event of place.events) {
    if (event.end < today) continue;
    const score = total(typed, wordsOf(`${event.title} ${event.organiser}`));
    if (score < found.score) found = { score, event: event.title };
  }
  return found.score < Infinity ? found : null;
};

/**
 * The places to list for what was typed, best first. `today` is a date like "2027-01-31".
 * With `branch` (a code like "CSE"), that branch's places come first among equally good matches.
 */
export function searchPlaces(places: SearchPlace[], input: string, today: string, branch = ''): SearchResult[] {
  const query = plain(input);
  if (!query) return [];
  const words = input.split(/\s+/).map(plain).filter((w) => w.length > 1);

  let found = places.flatMap((place) => {
    const match = exactMatch(place, query, words, today);
    return match ? [{ place, score: match.rank, event: match.event }] : [];
  });
  if (!found.length) {
    // Unlike `words` above, this keeps single characters, so the "2" in "theatre 2" counts.
    const typed = wordsOf(input);
    found = places.flatMap((place) => {
      const match = fuzzyMatch(place, typed, today);
      return match ? [{ place, score: match.score, event: match.event }] : [];
    });
  }
  const mine = (p: SearchPlace) => (branch && p.branches?.includes(branch) ? 0 : 1);
  return found
    .sort((a, b) => a.score - b.score || mine(a.place) - mine(b.place) || a.place.title.localeCompare(b.place.title))
    .slice(0, MOST_RESULTS)
    .map(({ place, event }) => ({ place, event }));
}
