/**
 * What another app shared to FreshKit (Android's "Share" menu), picked up by /events/add/.
 *
 * public/sw.js receives it and keeps it on the phone; the names here must match that file.
 * Nothing is sent to the server until the person presses Send on the form.
 */
const SHARE_CACHE = 'freshkit-shared';
/** Older than this and it's forgotten, so a message doesn't turn up days later. */
const MAX_AGE = 60 * 60 * 1000;

/** Apps split a share differently (a link may arrive as text, title or url), so join what's new in each. */
export function sharedMessage(parts: { title?: string; text?: string; url?: string }) {
  let message = '';
  for (const part of [parts.title, parts.text, parts.url]) {
    const line = part?.trim();
    if (line && !message.includes(line)) message = message ? `${message}\n${line}` : line;
  }
  return message;
}

/** Returns what was shared, once: it is removed from the phone as it is read. */
export async function takeShared(now = Date.now()) {
  try {
    const cache = await caches.open(SHARE_CACHE);
    const words = await cache.match('/shared/words');
    if (!words) return null;
    const data = await words.json();
    const picture = await (await cache.match('/shared/poster'))?.blob();
    await caches.delete(SHARE_CACHE);
    if (now - data.at > MAX_AGE) return null;
    return {
      message: sharedMessage(data),
      poster: picture && new File([picture], 'poster', { type: picture.type }),
    };
  } catch {
    // No storage, or something unreadable: the form just starts empty.
    return null;
  }
}
