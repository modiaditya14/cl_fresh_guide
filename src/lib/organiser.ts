/**
 * The "Organised by" dropdown, on /events/add/ and /review/: the clubs in config/clubs.ts
 * by group, "Independent event", and "Other" with a box to type the name.
 *
 * The text input stays the one that is sent: the dropdown only fills it in, and shows it
 * when "Other" is picked.
 */
import { CLUBS, CLUB_GROUPS, INDEPENDENT } from '../config/clubs';
import { organiserKey } from './eventFilter';

/** Wording from en.json: "choose", "independent", "other", "name" and one per club group. */
export type OrganiserWords = Record<string, string>;

const OTHER = '__other';

/**
 * Puts the dropdown before `input`. Returns a function to call after changing
 * `input.value` from code (or resetting the form), so the dropdown shows it.
 */
export function organiserPicker(input: HTMLInputElement, words: OrganiserWords, required = false) {
  const select = document.createElement('select');
  select.required = required;
  select.append(new Option(words.choose, ''), new Option(words.independent, INDEPENDENT));
  for (const group of CLUB_GROUPS) {
    const clubs = CLUBS.filter((club) => club.group === group);
    if (!clubs.length) continue;
    const box = document.createElement('optgroup');
    box.label = words[group];
    box.append(...clubs.map((club) => new Option(club.name, club.name)));
    select.append(box);
  }
  select.append(new Option(words.other, OTHER));
  input.before(select);
  input.setAttribute('aria-label', words.name);
  input.placeholder = words.name;

  const showOther = (other: boolean) => {
    input.hidden = !other;
    // A hidden box must not be required, or the form refuses to send without saying why.
    input.required = required && other;
  };
  const sync = () => {
    const key = organiserKey(input.value);
    const known = [...select.options].find((o) => o.value && o.value !== OTHER && organiserKey(o.value) === key);
    select.value = !key ? '' : (known?.value ?? OTHER);
    showOther(select.value === OTHER);
  };
  select.addEventListener('change', () => {
    const other = select.value === OTHER;
    input.value = other ? '' : select.value;
    showOther(other);
    if (other) input.focus();
  });
  sync();
  return sync;
}
