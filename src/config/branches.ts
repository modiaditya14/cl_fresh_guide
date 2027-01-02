/**
 * Branches, for the map's "Your branch" choice and the `branches:` list on place files.
 *
 * `code` is what a place file lists (e.g. `branches: [CSE, MnC]`) and what is saved in the
 * reader's browser, so never rename one. `email` is the letters an institute email has
 * before the batch digits (name.cse25@…), used to guess a signed-in reader's branch.
 */
export const BRANCHES = [
  { code: 'CSE', email: 'cse', name: 'Computer Science' },
  { code: 'ECE', email: 'ece', name: 'Electronics' },
  { code: 'EEE', email: 'eee', name: 'Electrical and Electronics' },
  { code: 'MEC', email: 'mec', name: 'Mechanical' },
  { code: 'CIV', email: 'civ', name: 'Civil' },
  { code: 'CHE', email: 'che', name: 'Chemical' },
  { code: 'MET', email: 'met', name: 'Metallurgy' },
  { code: 'MIN', email: 'min', name: 'Mining' },
  { code: 'CER', email: 'cer', name: 'Ceramic' },
  { code: 'PHY', email: 'phy', name: 'Engineering Physics' },
  { code: 'MnC', email: 'mat', name: 'Mathematics and Computing' },
  { code: 'APD', email: 'apd', name: 'Architecture, Planning and Design' },
  { code: 'PHE', email: 'phe', name: 'Pharmaceutical Engineering' },
  // Biochemical is left out until someone confirms the code its emails use.
] as const;

export type BranchCode = (typeof BRANCHES)[number]['code'];
export const BRANCH_CODES = BRANCHES.map((b) => b.code) as [BranchCode, ...BranchCode[]];
