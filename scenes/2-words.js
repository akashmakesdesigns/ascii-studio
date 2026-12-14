// Your words, standing up in 3D

export const info = {
  title: "3D words",
  file: "big_words.js",
  message: "HAPPY NEW YEAR",
  weather: "confetti",
  swing: true,
  words: "2027",
  colors: { face: "#ffc53d", side: "#e0382f", spark: "#4aa8ff", dust: "#f4f1ea" },
  accents: ["face", "side", "spark"],
}

const FACE = "=+xx%%&&##@@"
const SIDE = ".:-=++xx"
const DEEP = 0.15

// draw the words flat first, then read back which pixels are ink
function stencil(words) {
  const lines = words.trim().split(/\s+/).slice(0, 4)
  const el = new OffscreenCanvas(900, 900)
  const ctx = el.getContext("2d", { willReadFrequently: true })
  ctx.font = "800 200px Geist"
  ctx.letterSpacing = "20px"
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
  const size = Math.min((200 * 800) / widest, 1000 / lines.length)
  const tall = Math.min(1.75, 1000 / lines.length / size)   // short words grow taller
  ctx.font = `800 ${size}px Geist`
  ctx.letterSpacing = `${size * 0.1}px`
  ctx.textAlign = "center"
  ctx.setTransform(1, 0, 0, tall, 450, 450)
  lines.forEach((l, i) => ctx.fillText(l, 0, (i - lines.length / 2 + 0.9) * size * 0.8))
  const px = ctx.getImageData(0, 0, 900, 900).data
  return (x, y) => x >= 0 && y >= 0 && x < 900 && y < 900 && px[((y | 0) * 900 + (x | 0)) * 4 + 3] > 127
}

export function build(s) {
  const rng = s.random
  const ink = stencil(s.input.words || info.words)
  const spot = (px, py) => [(px - 450) / 355, 1.02 - (py - 450) / 440]

  const solid = [], rim = []
  for (let y = 0; y < 900; y += 5)
    for (let x = 0; x < 900; x += 5) {
      if (!ink(x, y)) continue
      solid.push([x, y])
      for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5]])
        if (!ink(x + dx, y + dy)) rim.push([x, y, dx / 5, -dy / 5])
    }

  // the sides rise first, like a mould being cast
  s.part("sides", 0.9, 5.4)
  for (const [x, y, nx, ny] of rim)
    for (let k = 0; k < 9; k++) {
      const [X, Y] = spot(x + rng.range(0, 5), y + rng.range(0, 5))
      s.dot([X, Y, rng.range(-DEEP, DEEP)], [nx, ny, 0], s.color.side, {
        chars: SIDE, at: x / 900, light: 1.15, glow: 0.2, solid: 1,
      })
    }

  // then the faces pour in from left to right
  s.part("faces", 4.2, 9)
  for (const [x, y] of solid)
    for (const face of [1, -1]) {
      const [X, Y] = spot(x + rng.range(0, 5), y + rng.range(0, 5))
      s.dot([X, Y, face * DEEP], [0, 0, face], s.color.face, {
        chars: FACE, at: x / 900, light: 0.72 + 0.4 * (1 - y / 900), glow: 0.5, solid: 1,
      })
    }

  // sparks sit along the edges and blink
  s.part("sparks", 8.6, 11)
  for (let i = 0; i < Math.min(90, rim.length); i++) {
    const [x, y, nx, ny] = rim[Math.floor(rng() * rim.length)]
    const [X, Y] = spot(x, y)
    const at = rng(), blink = rng()
    for (let k = 0; k < 8; k++)
      s.dot([X + nx * 0.02, Y + ny * 0.02, DEEP + 0.02], [0, 0, 1], s.color.dust, {
        chars: "+*##", at, glow: 1, twinkle: blink,
      })
  }

  // one bright flare in the top corner
  s.part("flare", 11, 11.2)
  const [x, y] = rim.reduce((a, b) => (b[0] - b[1] * 1.4 > a[0] - a[1] * 1.4 ? b : a), rim[0] || [450, 450])
  s.glint([...spot(x, y), DEEP])
}
