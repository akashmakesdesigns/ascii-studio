// One film = a subject + your choices. `frame(ctx, t)` draws any moment of it.

import { Cloud, hex } from "./cloud.js"
import { Grid, Painter, letters, orient, angle, CELL_H } from "./render.js"
import { drawPanel, drawReadouts, script } from "./panel.js"

export const W = 1080, H = 1920, FPS = 30
export const FONT = '"JetBrains Mono"'
const CODE_ROWS = 72, FULL_ROWS = 107
const ascii = (s) => s.normalize("NFD").replace(/[^\x20-\x7e]/g, "")

export function makeFilm(scene, engineSource, choice) {
  const colors = {}
  for (const k in scene.info.colors) colors[k] = hex(choice.colors?.[k] || scene.info.colors[k])
  const cloud = new Cloud({ color: colors, input: choice.input })
  scene.build(cloud)
  cloud.done()

  const accents = scene.info.accents.map((k) => colors[k])
  const duration = choice.duration
  const look = {
    duration, stretch: duration / 20, turns: choice.turns, swing: scene.info.swing,
    pose: choice.pose, axis: choice.axis,
    floor: scene.info.floor !== false, beat: scene.info.beat, weather: choice.weather,
    key: accents[0], accents, message: ascii(choice.message || "").toUpperCase(), handle: choice.handle,
  }
  look.messageAt = Math.min(cloud.ends + 0.6, 15) * look.stretch
  look.typing = Math.max(8 / look.stretch, look.message.length / (2.6 * look.stretch))

  // a subject may write its own code to show, such as the data of a file you chose
  const own = choice.code?.trim()
  const shown = (scene.listing ? scene.listing(choice.input || {}) : scene.source).trimEnd()
  const source = own ? choice.code : shown + "\n\n\n" + engineSource
  const text = script(source, own ? 0 : shown.split("\n").length, cloud, look)
  const rows = choice.showCode ? CODE_ROWS : FULL_ROWS
  const grid = new Grid(rows), painter = new Painter(rows)

  return {
    duration, cloud, look,
    frames: Math.round(duration * FPS),
    orient: (t) => orient(look, angle(look, t)),
    frame(ctx, t, bare = false) {
      const info = letters(grid, cloud, look, t)
      const bottom = choice.showCode ? CODE_ROWS * CELL_H : H
      painter.paint(ctx, grid, FONT)
      if (bare) return
      const counter = scene.info.counter && {
        label: scene.info.counter, value: cloud.ticks.filter((x) => x <= t / look.stretch).length,
      }
      drawReadouts(ctx, W, bottom, look, t, info, counter, FONT)
      if (choice.showCode) drawPanel(ctx, bottom, W, H, text, choice.file || scene.info.file, t, FONT)
    },
  }
}
