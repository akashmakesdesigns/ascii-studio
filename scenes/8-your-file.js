// Your own file, rebuilt in letters: a drawing (SVG), a picture (PNG, JPG) or a
// 3D model (GLB, OBJ, STL). The page reads the file; this turns it into dots.

import { unit } from "../engine/cloud.js"

export const info = {
  title: "Your file",
  file: "your_file.js",
  message: "",
  weather: "stars",
  upload: true,
  colors: { main: "#ffc45a", sides: "#e0382f", points: "#7fa8f8" },
  accents: ["main", "points"],
}

const FACE = " .:-=+xo%&#@@"
const SIDE = ".:-=++xx"
const BACK = ".:-=+x"

export function build(s) {
  const file = s.input.upload || sample()
  if (file.kind === "mesh") model(s, file)
  else flat(s, file, s.input.shape || "cut", s.input.depth ?? 0.5)
}

// ---------- flat art: give it a front, a back and sides ----------

function flat(s, f, shape, depth) {
  const rng = s.random, keep = s.input.keep !== false
  const { width: w, height: h, rgba, layer } = f
  const scale = Math.min(2.2 / w, 2.1 / h)
  const X = (x) => (x - w / 2) * scale, Y = (y) => 1.05 + (h / 2 - y) * scale
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && layer[y * w + x] > 0
  let top = 1
  for (let i = 0; i < layer.length; i++) top = Math.max(top, layer[i])
  const { front, back } = heights(f, shape, 0.04 + 0.22 * depth, scale, top)

  const look = (i) => {
    const rgb = [rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255]
    const lum = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11
    const color = keep ? ink(rgb) : s.color.main
    return f.photo ? { color, light: Math.min(1, lum / (f.bright || 1)) ** 0.85, glow: 1 }
      : { color, light: 0.78 + 0.32 * lum, glow: 0.35 }
  }
  // which way a surface faces, from how steeply it rises
  const slope = (H, x, y) => {
    const at = (i, j) => (on(i, j) ? H[j * w + i] : H[y * w + x])
    return [(at(x + 1, y) - at(x - 1, y)) / (2 * scale), (at(x, y - 1) - at(x, y + 1)) / (2 * scale)]
  }

  // the back goes down first, swept from left to right
  s.part("back", 0.9, 4.2)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!layer[i]) continue
      const { color, light } = look(i)
      const [dx, dy] = slope(back, x, y)
      s.dot([X(x + rng()), Y(y + rng()), back[i]], unit([dx, dy, -1]), color, {
        chars: BACK, at: x / w + rng.normal(0.01), light: light * 0.6, glow: 0.1, solid: 1,
      })
    }

  // the sides rise wherever the surface steps up or ends
  s.part("sides", 2.4, 6.2)
  const gap = scale * 1.2
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!layer[i]) continue
      const { color } = look(i)
      const side = keep ? color.map((c) => c * 0.8) : s.color.sides
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const walls = []
        if (!on(x + dx, y + dy)) walls.push([back[i], front[i]])
        else {
          const j = (y + dy) * w + x + dx
          if (front[i] - front[j] > gap) walls.push([front[j], front[i]])
          if (back[j] - back[i] > gap) walls.push([back[i], back[j]])
        }
        for (const [lo, hi] of walls) {
          const count = Math.min(40, Math.ceil((hi - lo) / 0.022))
          for (let k = 0; k < count; k++) {
            const along = rng() - 0.5
            s.dot([X(x + 0.5 + dx * 0.5 + dy * along), Y(y + 0.5 + dy * 0.5 + dx * along), lo + ((hi - lo) * (k + rng())) / count],
              [dx, -dy, 0], side, { chars: SIDE, at: (layer[i] - 1) / top * 0.4 + 0.6 * (1 - y / h), light: 1.05, glow: 0.2, solid: 1 })
          }
        }
      }
    }

  // then the face pours in, one layer at a time
  s.part("front", 4.2, 9)
  let shine = null
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!layer[i]) continue
      const o = look(i)
      const [dx, dy] = slope(front, x, y)
      const at = top > 1 ? (layer[i] - 1 + rng()) / top : 1 - y / h + rng.normal(0.01)
      const p = [X(x + rng()), Y(y + rng()), front[i]]
      s.dot(p, unit([-dx, -dy, 1]), o.color, { chars: FACE, at, light: o.light, glow: o.glow, solid: 1 })
      if (!shine || x - y > shine[3]) shine = [...p, x - y]
    }

  // and one bright flare on its top corner
  s.part("shine", 9.3, 9.5)
  if (shine) s.glint(shine.slice(0, 3))
}

// How far each pixel stands out in front, and sinks behind.
//   cut:    a flat slab, later shapes stacked in front of earlier ones
//   puffy:  rounded like a balloon, thickest far from the edges
//   relief: bright parts come forward, like a coin
function heights(f, shape, T, scale, top) {
  const { width: w, height: h, rgba, layer } = f
  const front = new Float32Array(w * h), back = new Float32Array(w * h)
  if (shape === "puffy") {
    const d = distance(layer, w, h)
    let far = 1
    for (const v of d) far = Math.max(far, v)
    const tall = Math.min(T * 2.4, far * scale * 0.9)
    for (let i = 0; i < w * h; i++) {
      if (!layer[i]) continue
      const p = Math.min(1, d[i] / (far * 0.8))
      const round = Math.sqrt(1 - (1 - p) ** 2)
      front[i] = tall * round + (layer[i] - 1) * 0.02 + 0.004
      back[i] = -tall * round - 0.004
    }
  } else if (shape === "relief") {
    const lum = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) lum[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255
    const soft = (x, y) => {
      let v = 0, n = 0
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const a = x + i, b = y + j
          if (a < 0 || b < 0 || a >= w || b >= h || !layer[b * w + a]) continue
          v += lum[b * w + a]
          n++
        }
      return n ? v / n : 0
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (!layer[i]) continue
        front[i] = T * 0.35 + T * 1.6 * soft(x, y)
        back[i] = -T * 0.35
      }
  } else {
    const step = Math.min(T * 0.45, 0.5 / top)
    for (let i = 0; i < w * h; i++) {
      if (!layer[i]) continue
      front[i] = T + (layer[i] - 1) * step
      back[i] = -T
    }
  }
  return { front, back }
}

// how many pixels each pixel is from the nearest edge
function distance(layer, w, h) {
  const d = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) d[i] = layer[i] ? 1e9 : 0
  const pass = (x, y, dx, dy) => {
    const i = y * w + x
    if (!d[i]) return
    for (const [a, b, c] of [[dx, 0, 1], [0, dy, 1], [dx, dy, 1.414], [-dx, dy, 1.414]]) {
      const X = x + a, Y = y + b
      const n = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : d[Y * w + X]
      d[i] = Math.min(d[i], n + c)
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pass(x, y, -1, -1)
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) pass(x, y, 1, 1)
  return d
}

// Keep a colour's hue but at full strength, so it reads on the dark sky.
// Near-black has no hue to keep, so it turns a soft grey instead of vanishing.
function ink(rgb) {
  const peak = Math.max(...rgb)
  const k = Math.min(1, peak / 0.25)
  return rgb.map((c) => 0.62 * (1 - k) + (c / Math.max(peak, 1e-3)) * k)
}

// ---------- 3D models: their corners first, then their whole surface ----------

function model(s, f) {
  const rng = s.random, keep = s.input.keep !== false && f.colors
  const { points, normals, colors, corners } = f
  let lo = Infinity, hi = -Infinity
  for (let i = 1; i < points.length; i += 3) { lo = Math.min(lo, points[i]); hi = Math.max(hi, points[i]) }
  const rise = (y) => (y - lo) / (hi - lo || 1)

  s.part("points", 0.9, 4)
  for (let i = 0; i < corners.length; i += 3)
    s.dot([corners[i], corners[i + 1], corners[i + 2]], [0, 1, 0], s.color.points, {
      chars: ".:+*", at: rise(corners[i + 1]) + rng.normal(0.02), light: 0.5, glow: 1,
    })

  s.part("surface", 2.8, 9)
  for (let i = 0; i < points.length; i += 3) {
    let color = s.color.main, light = 1
    if (keep) {
      const rgb = [colors[i], colors[i + 1], colors[i + 2]]
      color = ink(rgb)
      light = 0.28 + 0.72 * (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11) ** 0.8
    }
    s.dot([points[i], points[i + 1], points[i + 2]], [normals[i], normals[i + 1], normals[i + 2]], color, {
      chars: FACE, at: rise(points[i + 1]) + rng.normal(0.02), light, glow: 0.12, solid: f.sides?.[i / 3] ?? 2,
    })
  }
}

// ---------- the code that scrolls under the picture ----------

// The panel shows this file's data as real code: the picture as rows of letters,
// the drawing's paths, or the model's corners and triangles.
export function listing(input) {
  const f = input.upload || sample()
  const out = [`// ${f.name.slice(0, 40)}, rebuilt in letters by ASCII Studio`]
  const list = (name, rows, max) => {
    out.push(`  const ${name} = [`)
    out.push(...rows.slice(0, max).map((r) => "    " + r))
    if (rows.length > max) out.push(`    // ...and ${(rows.length - max).toLocaleString("en-US")} more`)
    out.push("  ]")
  }
  if (f.kind === "mesh") {
    out.push(`// ${f.vertices.toLocaleString("en-US")} corners, ${f.triangles.toLocaleString("en-US")} triangles, ${(f.points.length / 3).toLocaleString("en-US")} dots`, "",
      `import { surface } from "../engine/cloud.js"`, `const INK = "${FACE}"`, "", "export function build(s) {", `  s.part("points", 0.9, 4)`)
    const v = f.listing.vertices, rows = []
    for (let i = 0; i < v.length; i += 9) rows.push(v.slice(i, i + 9).reduce((a, n, k) => a + (k % 3 ? ", " : k ? "], [" : "[") + n.toFixed(2), "") + "],")
    list("vertices", rows, 260)
    out.push(`  for (const v of vertices) s.dot(v, UP, s.color.points, { chars: ".:+*" })`, "", `  s.part("surface", 2.8, 9)`)
    const t = f.listing.triangles, tri = []
    for (let i = 0; i < t.length; i += 9) tri.push(t.slice(i, i + 9).reduce((a, n, k) => a + (k % 3 ? ", " : k ? "], [" : "[") + n, "") + "],")
    list("triangles", tri, 200)
    out.push(`  for (const t of triangles)`, `    surface(s, t.map((i) => vertices[i]), { chars: INK })`, "}")
    return out.join("\n")
  }
  const shape = input.shape || "cut"
  out.push(`// ${f.width} by ${f.height} pixels, ${f.layers} layer${f.layers > 1 ? "s" : ""}, shaped as ${shape === "cut" ? "a cut-out" : shape}`, "",
    `import { unit } from "../engine/cloud.js"`, `const INK = "${FACE}", SHADE = "${BACK}"`, "", "export function build(s) {", `  s.part("back", 0.9, 4.2)`)
  list("picture", art(f).map((r) => JSON.stringify(r) + ","), 90)
  out.push(`  for (const [x, y, ink] of pixels(picture))`, `    s.dot([x, y, -THICK], BACK, ink, { chars: SHADE })`, "", `  s.part("sides", 2.4, 6.2)`)
  if (f.paths?.length) {
    const rows = []
    for (const p of f.paths) {
      rows.push(`{ ${p.tag}: ${JSON.stringify(p.fill)}, d:`)
      for (let k = 0; k < Math.max(1, p.d.length); k += 66) rows.push(`  ${JSON.stringify(p.d.slice(k, k + 66))}${k + 66 < p.d.length ? " +" : " },"}`)
    }
    list("shapes", rows, 160)
  } else list("colours", palette(f).map((c) => JSON.stringify(c) + ","), 40)
  out.push(`  for (const edge of outline(picture)) wall(s, edge, THICK)`, "", `  s.part("front", 4.2, 9)`,
    `  for (const [x, y, ink, layer] of pixels(picture))`,
    `    s.dot([x, y, THICK + layer * STEP], normal(x, y), ink, { chars: INK })`, "",
    `  s.part("shine", 9.3, 9.5)`, `  s.glint(corner(picture))`, "}")
  return out.join("\n")
}

// the picture as rows of letters, darker to brighter
function art(f) {
  const { width: w, height: h, rgba, layer } = f
  const cols = Math.min(64, w), rows = Math.max(1, Math.round((cols * h) / w / 2))
  const ramp = " .:-=+*#%@"
  const lines = []
  for (let r = 0; r < rows; r++) {
    let line = ""
    for (let c = 0; c < cols; c++) {
      let v = 0, n = 0
      for (let y = Math.floor((r * h) / rows); y < Math.floor(((r + 1) * h) / rows); y++)
        for (let x = Math.floor((c * w) / cols); x < Math.floor(((c + 1) * w) / cols); x++) {
          const i = y * w + x
          n++
          if (layer[i]) v += 0.35 + 0.65 * (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255
        }
      line += ramp[Math.min(ramp.length - 1, Math.round((v / (n || 1)) * (ramp.length - 1)))]
    }
    lines.push(line.trimEnd())
  }
  while (lines.length && !lines[0].trim()) lines.shift()
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  return lines
}

// the most used colours in the picture
function palette(f) {
  const count = new Map()
  for (let i = 0; i < f.layer.length; i += 3) {
    if (!f.layer[i]) continue
    const c = [0, 1, 2].map((k) => Math.round(f.rgba[i * 4 + k] / 32) * 32).map((v) => Math.min(255, v).toString(16).padStart(2, "0"))
    const key = "#" + c.join("")
    count.set(key, (count.get(key) || 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 24).map((e) => e[0])
}

// ---------- shown until you choose a file: a star badge in three layers ----------

let made
function sample() {
  if (made) return made
  const w = 150, h = 150
  const star = (c) => {
    c.beginPath()
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 26 : 58
      c.lineTo(75 + r * Math.cos(a), 78 + r * Math.sin(a))
    }
    c.fill()
  }
  const shapes = [
    ["#3d6bff", (c) => { c.beginPath(); c.arc(75, 75, 72, 0, 7); c.fill() }],
    ["#ffc45a", star],
    ["#ff5d73", (c) => { c.beginPath(); c.arc(75, 79, 13, 0, 7); c.fill() }],
  ]
  const all = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })
  const one = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })
  const layer = new Uint8Array(w * h)
  shapes.forEach(([color, draw], k) => {
    all.fillStyle = one.fillStyle = color
    draw(all)
    one.clearRect(0, 0, w, h)
    draw(one)
    const px = one.getImageData(0, 0, w, h).data
    for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 127) layer[i] = k + 1
  })
  made = {
    kind: "flat", name: "a sample badge", width: w, height: h, layers: 3, layer,
    rgba: all.getImageData(0, 0, w, h).data,
    paths: [
      { tag: "circle", fill: "#3d6bff", d: "cx=75 cy=75 r=72" },
      { tag: "polygon", fill: "#ffc45a", d: "points=75,20 90,57 130,60 99,86 109,125 75,104 41,125 51,86 20,60 60,57" },
      { tag: "circle", fill: "#ff5d73", d: "cx=75 cy=79 r=13" },
    ],
  }
  return made
}
