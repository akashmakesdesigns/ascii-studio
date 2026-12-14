// The code panel under the picture, and the small readouts over it.

const C = { text: "#d6d9e8", key: "#ee7389", str: "#a6d8a0", num: "#f2a765", note: "#686d84", call: "#7fa8f8", built: "#7fcfe4", line: "#484c62" }
const KEYS = new Set(("const let var function return for while if else import export from of in new class extends this null true false break continue default typeof async await static " +
  "def lambda None True False and or not is elif pass with as try except raise yield global").split(" "))
const BUILT = new Set("Math np self int len range enumerate print String Array Float32Array Uint8Array s rng math sum min max abs float str list".split(" "))
const TOKEN = /(\/\/.*|#(?![0-9a-fA-F]{6}).*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d._]*(?:e-?\d+)?\b)|([A-Za-z_$][\w$]*)(?=(\s*\()?)|(\s+|.)/g

const cache = new Map()
export function colorise(line) {
  if (cache.has(line)) return cache.get(line)
  const out = []
  let col = 0
  for (const m of line.matchAll(TOKEN)) {
    const [all, note, str, num, word, call] = m
    const c = note ? C.note : str ? C.str : num ? C.num
      : word ? (KEYS.has(word) ? C.key : BUILT.has(word) ? C.built : call ? C.call : C.text) : C.text
    if (all.trim()) out.push([col, all, c])
    col += all.length
  }
  cache.set(line, out)
  return out
}

// Which line is being "run" at each moment: every part of the subject is tied to
// the line that starts it, so the highlight reaches the star as the star lands.
export function script(source, sceneLines, cloud, look) {
  const lines = source.replace(/\t/g, "    ").split("\n")
  const keys = [[0, 0]]
  if (sceneLines) {
    let from = 0
    for (const p of [...cloud.parts].sort((a, b) => a.from - b.from)) {
      const at = lines.findIndex((l, i) => i >= from && l.includes(`s.part("${p.name}"`))
      if (at < 0) continue
      keys.push([p.from * look.stretch, at])
      from = at + 1
    }
    keys.push([Math.min(cloud.ends * look.stretch + 0.2, look.duration * 0.95), sceneLines - 2])
    const [t, l] = keys[keys.length - 1]
    keys.push([look.duration, Math.min(lines.length - 1, l + (look.duration - t) * 16)])
  } else keys.push([look.duration, lines.length - 1])
  return { lines, keys }
}

export function lineAt(keys, t) {
  let i = 1
  while (i < keys.length - 1 && t > keys[i][0]) i++
  const [t0, a] = keys[i - 1], [t1, b] = keys[i]
  return a + (b - a) * Math.min(1, Math.max(0, (t - t0) / Math.max(0.01, t1 - t0)))
}

export function drawPanel(ctx, top, W, H, text, file, t, font) {
  const pos = lineAt(text.keys, t)
  const now = Math.round(pos)
  const LINE = 30, first = top + 44, focus = first + 168
  ctx.fillStyle = "#090a12"
  ctx.fillRect(0, top, W, H - top)
  ctx.fillStyle = "rgba(120,132,190,.14)"
  ctx.fillRect(0, focus + (now - pos) * LINE, W, LINE)
  ctx.textBaseline = "middle"
  for (let i = Math.max(0, now - 8); i < Math.min(text.lines.length, now + 18); i++) {
    const y = focus + (i - pos) * LINE + LINE / 2
    if (y < first - 10 || y > H + LINE) continue
    ctx.globalAlpha = Math.max(0, Math.min(1, (y - first) / 36, (H - y) / 60 + 0.1))
    mono(ctx, font, 400)
    ctx.fillStyle = C.line
    ctx.fillText(String(i + 1).padStart(3), 10, y)
    for (const [col, word, color] of colorise(text.lines[i])) {
      ctx.fillStyle = color
      ctx.fillText(word, 64 + col * 12, y)
    }
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = "#11141f"
  ctx.fillRect(0, top, W, 44)
  ctx.fillStyle = C.text
  ctx.fillText(file, 24, top + 22)
  right(ctx, "● running · 30 fps", W - 24, top + 22, "#ffc45a", t)
}

export function drawReadouts(ctx, W, bottom, look, t, info, counter, font) {
  mono(ctx, font, 400)
  ctx.textBaseline = "middle"
  const line = (s, x, y, c) => { ctx.fillStyle = c; ctx.fillText(s, x, y) }
  right(ctx, "● t " + t.toFixed(2).padStart(5, "0") + "s", W - 24, 30, "#ffc45a", t)
  if (look.handle) line(look.handle, 24, bottom - 106, "#b0a8c4")
  line("rotation " + info.turn.toFixed(2).padStart(6, "0") + "°", 24, bottom - 67, "#747c92")
  if (counter) line(counter.label + " " + String(counter.value).padStart(4), 264, bottom - 67, "#747c92")
  line("letters " + info.used.toLocaleString("en-US"), 24, bottom - 38, "#747c92")
}

function right(ctx, s, x, y, color, t) {
  ctx.fillStyle = color
  const from = x - s.length * 12
  ctx.globalAlpha = t % 1 < 0.62 ? 1 : 0.15
  ctx.beginPath()
  ctx.arc(from + 6, y, 5, 0, 7)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillText(s.slice(2), from + 24, y)
}

// this font is exactly 12 pixels wide at this size, the same as one cell
export function mono(ctx, font, weight) {
  ctx.font = `${weight} 20px ${font}`
}
