/**
 * Makes "not finished yet" text easy to spot on the page.
 *
 * Writers type plain text in Markdown, and this turns it into a coloured label:
 *   (unconfirmed)          -> an "unconfirmed" badge, for facts a senior still has to check
 *   [[ some missing bit ]] -> a highlighted "missing: ..." label
 *   TODO: something        -> a highlighted note (a paragraph starting with TODO); only
 *                             on preview builds, the live site leaves it out (hideTodos)
 *   <!-- anything -->      -> removed completely, so hidden text never reaches readers
 *   **Senior's tip:** ...  -> a margin note. Start a paragraph (or a > quote) with **Senior's tip:**
 *                             or **Tip:** and it becomes a callout with that label (see .tip in global.css).
 *
 * It runs on the finished HTML in src/layouts/Article.astro, so it needs no extra packages.
 * The /tracker/ page still counts TODO and [[ ]] from the raw Markdown, so nothing changes there.
 */
import { t } from '../i18n';

// "Senior's tip" or "Tip", in bold, then an optional colon. The apostrophe may be straight or curly.
const TIP = String.raw`<strong>(Senior['\u2019]s tip|Tip):?<\/strong>:?\s*`;
// The label says "Senior's tip" only if the writer did.
const tipLabel = (word: string) => `<span class="tip-label">${t(word === 'Tip' ? 'tip.label' : 'tip.seniorLabel')}</span>`;

export function markFlags(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    // a > quote that starts with the tip label
    .replace(new RegExp(String.raw`<blockquote>\s*<p>${TIP}`, 'g'), (_, word: string) => `<aside class="tip">${tipLabel(word)}<p>`)
    .replace(/(<aside class="tip">[\s\S]*?)<\/blockquote>/g, '$1</aside>')
    // a plain paragraph that starts with the tip label
    .replace(new RegExp(String.raw`<p>${TIP}([\s\S]*?)<\/p>`, 'g'), (_, word: string, body: string) => `<aside class="tip">${tipLabel(word)}<p>${body}</p></aside>`)
    // Tags are matched too and left alone, so a web address containing "(unconfirmed)" isn't broken.
    .replace(
      /(<[^>]*>)|\(unconfirmed\)/g,
      (_, tag?: string) => tag ?? `<span class="flag flag-unconfirmed" title="${t('flag.unconfirmedTitle')}">${t('flag.unconfirmed')}</span>`,
    )
    .replace(/\[\[([^\]]*)\]\]/g, (_, gap: string) => `<span class="flag flag-gap">${t('flag.missing')}: ${gap.trim()}</span>`)
    .replace(/<p>TODO\b/g, '<p class="flag-todo">TODO');
}

/**
 * For pages that should simply leave out what isn't written yet (place pages):
 * removes [[ gaps ]] and TODO notes instead of showing them as labels.
 * They stay in the Markdown file, so the /tracker/ page still counts them.
 */
export function hideGaps(html: string): string {
  return html
    .replace(/\s*\[\[[^\]]*\]\]/g, '')
    .replace(/<p>TODO\b[\s\S]*?<\/p>/g, '')
    .replace(/<p>\s*<\/p>/g, '');
}

/**
 * For the live site: TODO notes are for writers, so readers don't get them. If that leaves a
 * heading with nothing under it, say so, or the page would look finished. [[ gaps ]] stay.
 */
export function hideTodos(html: string): string {
  const without = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<p>TODO\b[\s\S]*?<\/p>/g, '');
  return without.replace(
    // A heading followed by the end of the page or by another heading.
    /(<h([2-6])\b[^>]*>(?:(?!<\/h\2>)[\s\S])*<\/h\2>)(?=\s*(?:<h([2-6])\b|$))/g,
    // Empty only if what follows isn't one of its own smaller headings.
    (match, _heading, level: string, next?: string) => (!next || next <= level ? `${match}<p>${t('page.notWritten')}</p>` : match),
  );
}
