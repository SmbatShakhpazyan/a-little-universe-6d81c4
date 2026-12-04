# A little universe

A personal interactive 3D heart, a love letter for Arpine, and the 13-second soundtrack from the supplied Instagram reel. The music starts after tapping **Open your surprise** and loops. All runtime assets are local; no analytics, accounts, or remote APIs are used.

## Run or edit

```sh
npm ci
npm run build
npm run preview
```

Open http://127.0.0.1:4173. To edit the message, change `app/index.html`; the heart text is set in `app/main.js`. Rebuild after changing JavaScript. The committed bundle lets GitHub Pages serve the page without a build step.

## Hosting and access

The included workflow deploys `app/` to GitHub Pages on pushes to `main`. Choose GitHub Actions as the Pages source. All asset URLs are relative, so project subpaths work.

This is a publicly accessible gift page. The page requests that search engines do not index it, but that does not make either the page or a public GitHub repository private. Anyone who receives or discovers the URL can open it.

## Controls

Tap **Մտիր իմ սիրտը** or the heart itself to travel inside a chamber of light. Six original Armenian love messages for Arpine can be browsed using arrows, dots, keyboard arrows, or a horizontal swipe. Use **Սրտից դուրս** or Escape to leave. A pause/resume control remains available inside, and camera entry/exit also works while animation is paused.

Drag to rotate, double-tap the heart or press **A little magic** to scatter and reform it, choose rose/gold/violet, pause animation or music, and open the note. Reduced motion preferences are respected. A perspective Canvas fallback is provided for devices without WebGL.

The soundtrack is included for the personal gift requested by the user. It is not a license to redistribute the underlying music for other purposes. Three.js license is included in THIRD_PARTY_NOTICES.md.
