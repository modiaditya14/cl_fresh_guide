# Plan: Android and iOS apps

*Status: idea, not decided. Written 24 Dec 2026. Nothing is built.*

## Where this sits in the brief

- The brief says the offline app is **not in v1**, and lists "installable offline app" under *after launch* (brief section 1 and section 13).
- So this plan is for after launch. Phase 1 below is cheap enough to pull forward if you want it before launch.

## Recommendation

**Don't build two native apps.** Instead:

1. **Make the website installable (a PWA).** It adds a manifest and a service worker, so Android and iPhone users can put it on their home screen. No store, no fees, one codebase.
2. **Only if you need store listings**, wrap the same site with **Capacitor** (a small native shell around the built site). Store fees apply here.

Why not native (Kotlin + Swift, or Flutter / React Native):
- Two codebases, two languages or a new framework. That breaks CLAUDE.md's "keep the stack as is" and is too much for about 4 hours a week.
- The content is Markdown in this repo. A native app would need a second way to show it.

## Options

| Option | What it is | Cost | In a store? | Effort | Verdict |
|---|---|---|---|---|---|
| A. PWA | Manifest + service worker; "Add to Home Screen" | Free | No (Android can list a PWA later through a Trusted Web Activity) | Low | **Do first** |
| B. Capacitor | Same Astro site inside a native shell | Google Play: about $25 once. Apple Developer: about $99 a year | Yes | Medium | Later, if needed |
| C. Native or Flutter / React Native | Apps rebuilt from scratch | Same store fees | Yes | High, two codebases | Not recommended |

Check current store rules before committing. Apple may reject a shell that only shows a website, unless it adds some app-like value (for example, the offline map or native features).

## Phases

### Phase 1: Installable website (PWA)

- Add a `manifest` (name, theme colour, `display: standalone`) and icons at 192 and 512 px, plus a "maskable" icon. Files go in `public/`, tags in the layout in `src/layouts/`.
- Add a service worker that caches the pages, CSS and fonts, so the site opens with a weak signal. Map tiles and the 3D map stay out of the cache (the brief says saved map tiles are after launch).
- An offline page that still shows official academic dates, which are small and already in the build.
- An install hint: a prompt on Android, and short text on iPhone ("Share, then Add to Home Screen"). All wording goes in `src/i18n/en.json`.
- **Dependencies:** writing the service worker by hand needs no new package. A helper plugin (for example `@vite-pwa/astro`) would be a new dependency, so I'd ask first.
- **Test:** Lighthouse installability check, then a real Android Chrome phone and an iPhone Safari (or a simulator), on a slow connection.

### Phase 2: Store apps (optional, after launch)

- Wrap the built site with Capacitor. Android goes to Google Play. iOS goes to the App Store, with TestFlight for beta testers.
- You need a Mac with Xcode for iOS (you have one), and an Android Studio setup for Android.
- Test on one low-end Android phone before submitting, as the brief asks.

### Phase 3: Upkeep

- Each store release needs its own review. Plan a yearly check of store rules and developer fees.
- Keep the release steps written down in a short `docs/` note, so a batchmate can repeat them.

## Costs and accounts (you do these yourself)

- **Google Play:** about $25, paid once, with a Google account and identity verification.
- **Apple Developer Program:** about $99 a year, with an Apple ID.
- Claude will not create these accounts or enter payment details. Check the current prices on each store's site before paying.

## Risks

- **Offline storage on iPhone:** Safari can clear some stored data after a period of non-use. An installed home-screen app is treated better. Test before relying on offline map data.
- **Store review:** rules can change, and a rejected app delays launch.
- **Content freshness:** with a bundled app, every content fix needs a new store release. See decision 3.
- **Low-end phones:** the brief's test rule still applies to the app shell.

## Decisions for you

1. **Timing:** is the PWA (Phase 1) for launch, or after launch? The brief currently says after launch.
2. **Store accounts:** will you pay and own the Google Play and Apple accounts yourself, or should a club or a senior hold them? Who keeps the releases going after you graduate?
3. **Content delivery** (only matters for Phase 2):
   - **Thin shell:** the app loads the live site. Content is always fresh, but it needs internet, and Apple may reject it as a website wrapper.
   - **Bundled:** the content is inside the app. It works offline and passes review more easily, but every content change needs a new release.
4. **Platform priority:** if only one store is possible first, which one? Suggest Android, since the brief assumes mid-range Android phones.

## Next step if you say yes

Start Phase 1 on a branch (for example `feat/pwa`). It would touch `public/`, `src/layouts/`, `src/i18n/en.json` and one small install-hint component. No new package unless you approve one.
