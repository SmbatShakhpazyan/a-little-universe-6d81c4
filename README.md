# A little universe for Arpine

An interactive heart containing 50 original Armenian love notes. Tap the heart or **Բացիր իմ սիրտը** to enter a connected, heart-shaped graph. Selecting a numbered star smoothly approaches that note and opens its words at the graph node.

## Run and edit

```sh
npm ci
npm run build
npm run preview
```

Open http://127.0.0.1:4173. The build creates content-hashed JavaScript and CSS and updates `app/index.html` to prevent old cached files from disabling new controls.

- `app/notes.js`: the 50 Armenian messages.
- `app/main.js`: navigation, search, progress, audio, and resilient entry.
- `app/graph.js`: connected graph, node focus, pan, pinch, wheel zoom, and keyboard access.
- `app/scene.js`: 3D particle heart, orbiting words, camera entry, and Canvas fallback.
- `app/styles.css`: the current visual design.
- `scripts/build.mjs`: repeatable asset bundling and cache hashes.

`app/bundle.js` and `app/style.css` are retained for previously cached legacy pages. Current pages load the hashed assets.

## Explore

Drag to move through the graph. Use a two-finger pinch, mouse wheel, or **+ / −** to zoom. Tap a numbered node to read it. Use the target button to return to the overview. Previous/next arrows and the searchable list reach all 50 messages. Opened notes are marked locally on the visitor's device.

Keyboard: Left/Right select notes, +/− zoom, 0 returns to overview, Escape returns from a note to the graph and then leaves the heart. The searchable list is a native accessible dialog. Motion can be paused inside or outside; camera transitions remain functional while paused and respect reduced motion preferences.

The soundtrack from the user-supplied Instagram reel starts after opening the surprise and loops. No analytics, accounts, or external runtime APIs are used. A projected graph remains available through the Canvas fallback on devices without WebGL.

## Hosting and access

The GitHub Actions workflow publishes `app/` to GitHub Pages when `main` changes. Run the build before publishing JavaScript or CSS changes. This gift is publicly accessible. It requests no search indexing, which does not make either the page or its public source repository private.

The soundtrack is included for the personal gift requested by the user. Three.js license is included in THIRD_PARTY_NOTICES.md.
