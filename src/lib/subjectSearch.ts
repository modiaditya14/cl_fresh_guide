/** Does a subject match what was typed into the subject box on /contribute/? */
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Every typed word has to appear in the name or the code. "csc101", "CSC-101" and "data struct" all work. */
export function matchesSubject(query: string, code: string, title: string) {
  const text = `${words(title).join(' ')} ${words(code).join(' ')} ${words(code).join('')}`;
  return words(query).every((word) => text.includes(word));
}
