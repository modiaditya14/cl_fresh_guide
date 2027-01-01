/**
 * What an institute email says about its owner: name.cse25@… joined in 2025, in CSE.
 * Only used to fill in boxes on /contribute/, which the person can change.
 */

/**
 * The letters just before the two year digits, and what to write in the branch box for them.
 * A code that isn't listed fills in no branch.
 */
const BRANCHES: Record<string, string> = {
  cse: 'CSE', // Computer Science
  ece: 'ECE', // Electronics
  eee: 'EEE', // Electrical and Electronics
  mec: 'MEC', // Mechanical
  civ: 'CIV', // Civil
  che: 'CHE', // Chemical
  met: 'MET', // Metallurgy
  min: 'MIN', // Mining
  cer: 'CER', // Ceramic
  phy: 'PHY', // Physics
  mat: 'MnC', // Mathematics and Computing
  apd: 'APD', // Architecture, Planning and Design
  phe: 'PHE', // Pharmaceutical Engineering
  // Biochemical is left out until someone confirms the code its emails use.
};

/** Each is '' when the address doesn't say. */
export function fromEmail(email: string, today = new Date()) {
  const name = email.split('@')[0].split('+')[0].toLowerCase();
  // Exactly two digits at the end: "name2005" is not a batch.
  const [, code = '', digits] = name.match(/([a-z]*)(?<!\d)(\d{2})$/) ?? [];
  const year = digits ? 2000 + Number(digits) : 0;
  // Nobody joined in a year that hasn't come yet, so "name99" says nothing.
  if (!year || year > today.getUTCFullYear()) return { batch: '', branch: '' };
  return { batch: String(year), branch: Object.hasOwn(BRANCHES, code) ? BRANCHES[code] : '' };
}
