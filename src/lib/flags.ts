/**
 * Makes "not finished yet" text easy to spot on the page.
 *
 * Writers type plain text in Markdown, and this turns it into a coloured label:
 *   (unconfirmed)          -> an "unconfirmed" badge, for facts a senior still has to check
 *   [[ some missing bit ]] -> a highlighted "missing: ..." label
 *   TODO: something        -> a highlighted note (a paragraph starting with TODO)
 *   <!-- anything -->      -> removed completely, so hidden text never reaches readers
 *
 * It runs on the finished HTML in src/layouts/Article.astro, so it needs no extra packages.
 * The /tracker/ page still counts TODO and [[ ]] from the raw Markdown, so nothing changes there.
 */
import { t } from '../i18n';

export function markFlags(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /\(unconfirmed\)/g,
      `<span class="flag flag-unconfirmed" title="${t('flag.unconfirmedTitle')}">${t('flag.unconfirmed')}</span>`,
    )
    .replace(/\[\[([^\]]*)\]\]/g, (_, gap: string) => `<span class="flag flag-gap">${t('flag.missing')}: ${gap.trim()}</span>`)
    .replace(/<p>TODO\b/g, '<p class="flag-todo">TODO');
}
