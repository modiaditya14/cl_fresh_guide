/**
 * Interface text (buttons, labels). Content lives in src/content.
 * To add a language: copy en.json to <lang>.json and translate the values.
 */
import en from './en.json';

const dictionaries = { en } as const;
export type Lang = keyof typeof dictionaries;
export type Key = keyof typeof en;

export function t(key: Key, lang: Lang = 'en'): string {
  return (dictionaries[lang] as Record<string, string>)[key] ?? en[key];
}
