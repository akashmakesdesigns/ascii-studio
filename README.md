# ASCII Studio

Makes vertical videos of 3D objects drawn in letters, building themselves above the code that draws them.
Inspired by the ASCII reels of [@dwcminh.ascii](https://www.instagram.com/dwcminh.ascii/).

It is a plain static website: no build step, no server code, nothing uploaded. Videos are encoded in the visitor's browser.

**On this Mac:** double-click `ASCII Studio.command`, or run `node server.mjs` and go to http://localhost:4420.
**Online:** https://akashmakesdesigns.github.io/ascii-studio/, served by GitHub Pages from the `main` branch. Push a change and it goes live in a minute or two. If the address ever changes, update `og:url` and `og:image` in `index.html`.

## Add a subject

Put a new `.js` file in `scenes/`, add its name to `scenes/index.js`, then reload. It needs `info` and
`build(s)`; copy `3-heart.js` as a starting point.

- `s.part("name", from, to)` starts a part, timed in seconds of a 20 second video. The code panel
  highlights that line as the part appears.
- `s.dot`, `s.sphere`, `s.box`, `s.lathe`, `s.tube` add dots. The floor is y = 0, a tall subject is about 2 high.
- `chars` lists the letters for a material, from dark to bright. `glow: 1` ignores the lamp.
- `info.swing: true` keeps the subject facing forward; otherwise it makes full turns.

## Files

- `engine/cloud.js` shapes · `engine/render.js` letters, light, weather, glow · `engine/panel.js` code panel · `engine/film.js` ties them together
- `index.html`, `app/` the page. `export-worker.js` draws and encodes the MP4 in a worker, so hidden tabs are not slowed down.
- `fonts/` JetBrains Mono has its ligatures removed on purpose: they merged `===` and broke the letter grid.
- `vendor/mediabunny/` writes the MP4 (version 1.66.7, MPL-2.0, unmodified, loaded only when exporting)
- `server.mjs`, `ASCII Studio.command` only for opening it on this Mac; leave them out when uploading

Every frame depends only on its time, so preview and export always match. Keep `Math.random` and clocks out of the engine.
