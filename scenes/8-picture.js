// Any picture, rebuilt in letters with real depth

import { unit } from "../engine/cloud.js"

export const info = {
  title: "Your picture",
  file: "picture.js",
  message: "",
  weather: "stars",
  swing: true,
  picture: true,
  colors: { accent: "#ffc45a", second: "#7fa8f8" },
  accents: ["accent", "second"],
}

const INK = " .:-=+xo%&#@@"
const DEEP = 0.34

export function build(s) {
  const rng = s.random
  const { pixels, width, height } = s.input.picture || sample()
  const scale = Math.min(2.2 / width, 2.1 / height)

  // brightness of one pixel, from 0 to 1
  const raw = (x, y) => {
    const i = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4
    return ((pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11) / 255) * (pixels[i + 3] / 255)
  }
  // lift dark photos, so the brightest part always reaches full light
  const all = []
  for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) all.push(raw(x, y))
  const top = Math.max(0.15, all.sort((a, b) => a - b)[Math.floor(all.length * 0.96)])
  const light = (x, y) => Math.min(1, raw(x, y) / top) ** 0.8

  // average the neighbours, so the relief is smooth rather than spiky
  const raised = (x, y) => {
    let v = 0
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) v += light(x + i * 2, y + j * 2)
    return v / 25
  }

  // bright areas come forward, dark areas sink back
  s.part("picture", 0.9, 9)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (pixels[i + 3] < 128) continue
      const v = light(x, y)
      if (v < 0.05) continue
      const color = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255]
      const peak = Math.max(...color, 0.01)
      const vivid = color.map((c) => c / peak)
      const z = (raised(x, y) - 0.45) * DEEP
      for (let k = 0; k < 2; k++)
        s.dot([(x + rng() - width / 2) * scale, 1.05 + (height / 2 - y - rng()) * scale, z], unit([0, 0, 1]), vivid, {
          chars: INK, at: 1 - y / height + rng.normal(0.01), light: v ** 0.85, glow: 1,
        })
    }
}

// shown until you choose a picture: a small sunset
function sample() {
  const width = 150, height = 150
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sun = Math.hypot(x - 75, y - 66) < 40
      const hill = y > 98 + 14 * Math.sin(x / 17) + 6 * Math.sin(x / 7)
      const stripe = sun && y > 66 && (y - 66) % 11 < 4
      const c = hill ? [40, 110 + (y - 90), 120] : sun && !stripe ? [255, 210 - (y - 26) * 1.6, 70] : [70 + y * 0.5, 30 + y * 0.2, 90]
      pixels.set([...c, Math.hypot(x - 75, y - 75) < 74 ? 255 : 0], (y * width + x) * 4)
    }
  return { pixels, width, height }
}
