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

## Official music playlist

Four full releases play through one visible YouTube IFrame player:

1. D’Litte feat. Gharib — Ես քեզ սպասել եմ
2. D’Litte feat. Gharib — Թղթե վարդեր
3. Ed Sheeran — Perfect
4. HOVO — Սիրում եմ քեզ

When each full video ends, the controller loads the next official video and stops after the last. Tracks are not cut to previews and commercial audio is not downloaded or republished. `app/tracks.js` contains the official video IDs and source links; `app/youtube-queue.js` owns the player. The player remains visible at least 200 × 200 pixels while playing. Closing it or hiding the page pauses playback. Mobile browsers may require a tap on the native Play button for initial audio.

`app/music-layout.css` reserves screen space for the player on phones and in landscape. The build combines it with styles.css and hashes the combined stylesheet. The track selector includes previous/next, seeking, volume, and official links. The earlier native MP3 controller remains as an unused optional module for future user-supplied files.

YouTube requires network access. The heart graph and notes remain local assets. No application analytics or accounts are added. A projected graph remains available through the Canvas fallback on devices without WebGL.

YouTube can restrict individual embeds by region or rights settings. A restricted track is skipped so the queue can continue; every track has a separate official YouTube link. The official Perfect lyric video returned an embedding restriction in the test browser.

## Hosting and access

The GitHub Actions workflow publishes `app/` to GitHub Pages when `main` changes. Run the build before publishing JavaScript or CSS changes. This gift is publicly accessible. It requests no search indexing, which does not make either the page or its public source repository private.

Music streams from the official YouTube releases. Three.js license is included in THIRD_PARTY_NOTICES.md.
