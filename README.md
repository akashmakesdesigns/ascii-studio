# ASCII Studio

Makes vertical videos of 3D objects drawn in letters, building themselves above the code that draws them.
Inspired by the ASCII reels of [@dwcminh.ascii](https://www.instagram.com/dwcminh.ascii/).

It is a plain static website: no build step, no server code, nothing uploaded. Videos are encoded in the visitor's browser.

**On this Mac:** double-click `ASCII Studio.command`, or run `node server.mjs` and go to http://localhost:4420.
**Online:** https://akashmakesdesigns.github.io/ascii-studio/, served by GitHub Pages from the `main` branch. Push a change and it goes live in a minute or two. If the address ever changes, update `og:url` and `og:image` in `index.html`.

## Your own files

The "Your file" subject (`scenes/8-your-file.js`) takes a file you drop anywhere on the page. `app/import.js`
reads it in the browser, and nothing is uploaded.

- **SVG**: drawn once whole for its colours, then each shape alone (up to 16 groups), so later shapes stand further forward.
- **PNG, JPG, WebP**: transparent parts are cut away. A plain white or black background is lifted off too. A photo with
  a busy background becomes a relief.
- Flat art has three shapes: cut-out (a slab with sides), puffy (rounded like a balloon), relief (bright comes forward).
- **GLB / glTF, OBJ, STL**: 90,000 dots are spread over the surface, with colours from materials, textures, vertex colours
  and emission. Glass and other see-through materials are left out. A `.gltf` or `.obj` can be chosen together with its
  `.bin`, `.mtl` and texture files. STL is turned from Z-up to Y-up. Draco-compressed GLBs are unpacked with
  `vendor/draco/`; Meshopt-compressed ones are not supported.
- The code panel scrolls real code made from the file: the picture as rows of letters, the SVG's shapes, or the model's
  corners and triangles.

The Angle panel tilts any subject on X, Y and Z (Blender's XYZ order) and sizes it. The tilt is applied after the spin,
so a tilted subject still turns on its own axis like a turntable. You can also drag the preview, scroll to zoom, click
the axes in its corner, or press 1, 3 and 7 (Ctrl for the opposite side). With no tilt the picture is exactly as before.

## Add a subject

Put a new `.js` file in `scenes/`, add its name to `scenes/index.js`, then reload. It needs `info` and
`build(s)`; copy `3-heart.js` as a starting point.

- `s.part("name", from, to)` starts a part, timed in seconds of a 20 second video. The code panel
  highlights that line as the part appears.
- `s.dot`, `s.sphere`, `s.box`, `s.lathe`, `s.tube` add dots. The floor is y = 0, a tall subject is about 2 high.
  `solid: 1` hides a dot when its surface faces away; `solid: 2` lights it from both sides.
- An optional `listing(input)` returns the code to scroll instead of the file itself.
- `chars` lists the letters for a material, from dark to bright. `glow: 1` ignores the lamp.
- `info.swing: true` keeps the subject facing forward; otherwise it makes full turns.

## Files

- `engine/cloud.js` shapes · `engine/render.js` letters, light, weather, glow · `engine/panel.js` code panel · `engine/film.js` ties them together
- `index.html`, `app/` the page. `export-worker.js` draws and encodes the MP4 in a worker, so hidden tabs are not slowed down.
- `fonts/` JetBrains Mono has its ligatures removed on purpose: they merged `===` and broke the letter grid.
- `vendor/mediabunny/` writes the MP4 (version 1.66.7, MPL-2.0, unmodified, loaded only when exporting)
- `vendor/draco/` Google's Draco decoder from three.js r169 (Apache-2.0, unmodified, loaded only for compressed models)
- `server.mjs`, `ASCII Studio.command` only for opening it on this Mac; leave them out when uploading

Every frame depends only on its time, so preview and export always match. Keep `Math.random` and clocks out of the engine.
