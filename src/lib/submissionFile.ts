/**
 * Turns an approved submission into a ready-made Markdown file for the editor to copy.
 *
 * What people typed is untrusted: Markdown pages can contain real HTML, so everything
 * is escaped here and shows up on the site as plain text.
 */
export interface Submission {
  code: string;
  title: string;
  /** Empty if the senior left it out. */
  branch: string;
  semester: number;
  batch: number;
  credits?: number;
  name?: string;
  covers?: string;
  mistakes?: string;
  assessed?: string;
  help?: string;
  /** What the sender said about their files. */
  note?: string;
}

/**
 * What an attached file is called once published, e.g. ma-101-7-1.pdf. Nothing comes from the
 * sender's own file name, which could give away who they are.
 */
export const publicFileName = (code: string, id: number, position: number, kind: string) =>
  `${code.toLowerCase()}-${id}-${position}.${kind}`;

const LINK = /(https?:\/\/[^\s<>\[\]`"'\\]+)/;

const escape = (text: string) =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\[\]`~*_]/g, '\\$&'); // links, images, code blocks, bold and italics

export function safeMarkdown(text = '') {
  return text
    .split('\n')
    .map((raw) => {
      // "* item" and "• item" become ordinary list items; indentation would make a code block.
      const line = raw.trim().replace(/^[*•]\s+/, '- ');
      // Web addresses are left as typed, or the backslashes would end up inside the link.
      return line
        .split(LINK)
        .map((part, i) => (i % 2 ? part : escape(part)))
        .join('')
        .replace(/^([-+]\s+)?#/, '$1\\#') // no accidental headings
        .replace(/^((?:[=-]\s*)+)$/, '\\$1'); // or underlines that turn the line above into one
    })
    .join('  \n') // two spaces keep the line breaks as typed
    // a blank line after a list, or the next line would join its last item
    .replace(/^((?:[-+]|\d+[.)]) .*?) {2}\n(?!(?:[-+]|\d+[.)]) | *\n)/gm, '$1\n\n');
}

/** A JSON string is also a valid YAML string, so quotes in a title can't break the file. */
const yaml = (value: string) => JSON.stringify(value);

/**
 * @param existing the subject's file name if the site already has this code, else undefined
 * @param today    YYYY-MM-DD
 */
export function submissionFile(s: Submission, id: number, existing: string | undefined, today: string) {
  const slug = s.code.toLowerCase();

  if (existing) {
    const parts = [
      ['What it covered', s.covers],
      ['Mistakes, and how to avoid them', s.mistakes],
      ['How it was assessed', s.assessed],
      ['Where to get help', s.help],
      ['About the files', s.note],
    ].filter(([, text]) => text);
    return {
      kind: 'experience' as const,
      path: `src/content/experiences/en/${existing}-${s.batch}-${id}.md`,
      content: [
        '---',
        `subject: ${yaml(`en/${existing}`)}`,
        `batch: ${s.batch}`,
        ...(s.branch ? [`branch: ${yaml(s.branch)}`] : []),
        ...(s.name ? [`name: ${yaml(s.name)}`] : []),
        'approved: true',
        `addedOn: ${today}`,
        '---',
        '',
        parts.map(([label, text]) => `**${label}**\n\n${safeMarkdown(text)}`).join('\n\n'),
        '',
      ].join('\n'),
    };
  }

  const section = (heading: string, text: string | undefined, gap: string) =>
    `## ${heading}\n\n${text ? safeMarkdown(text) : `TODO: ${gap}`}`;
  return {
    kind: 'subject' as const,
    path: `src/content/subjects/en/${slug}.md`,
    content: [
      '---',
      `code: ${s.code}`,
      `title: ${yaml(s.title)}`,
      ...(s.branch ? [`branch: ${yaml(s.branch)}`] : []),
      `semester: ${s.semester}`,
      ...(s.credits ? [`credits: ${s.credits}`] : []),
      '# Only found by searching. Set to true to show it in the Subject explorer list.',
      'listed: false',
      'owner: editor',
      `lastChecked: ${today}`,
      'status: draft',
      'reviewedBy: []',
      '# One senior wrote this from experience, so it carries the opinion tag.',
      'opinion: true',
      `contributors: [${yaml(`${s.name || (s.branch ? `A ${s.branch} senior` : 'A senior')} (${s.batch} batch)`)}]`,
      '---',
      '',
      section('What the course covers', s.covers, 'what the course covers'),
      '',
      section('Common mistakes, and how to avoid each', s.mistakes, 'common mistakes'),
      '',
      section("How it's assessed", s.assessed, 'how it is assessed'),
      '',
      section('Where to get help', s.help, 'where to get help'),
      '',
      ...(s.note ? [`**About the files**\n\n${safeMarkdown(s.note)}`, ''] : []),
    ].join('\n'),
  };
}
