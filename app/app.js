import { makeFilm, W, H, FPS, FONT } from "../engine/film.js"
import files from "../scenes/index.js"
import { times } from "../engine/render.js"
import { readFiles, canRead, ACCEPT } from "./import.js"

const $ = (id) => document.getElementById(id)
const screen = $("screen").getContext("2d", { alpha: false })
const PICKS = {
  weather: [["snow", "Snow"], ["stars", "Stars"], ["embers", "Embers"], ["confetti", "Confetti"], ["none", "Nothing"]],
  duration: [[10, "10 s"], [15, "15 s"], [20, "20 s"], [30, "30 s"]],
  turns: [[0, "Still"], [0.5, "Slow"], [1, "Normal"], [2, "Fast"]],
  shape: [["cut", "Cut-out"], ["puffy", "Puffy"], ["relief", "Relief"]],
  axis: [["y", "Y, upright"], ["x", "X, head over heels"], ["z", "Z, like a wheel"]],
}
const SHAPE_HINT = {
  cut: "A flat slab with sides, each shape standing a little in front of the last.",
  puffy: "Rounded like a balloon, thickest in the middle.",
  relief: "Bright parts come forward, like a coin. Best for photos.",
}
const FLAT_POSE = { x: 0, y: 0, z: 0, size: 100 }
const saved = (() => { try { return JSON.parse(localStorage.ascii) || {} } catch { return {} } })()
const state = { scene: saved.scene, handle: saved.handle || "", byScene: saved.byScene || {}, upload: null, music: null }
const save = () => {
  try { localStorage.ascii = JSON.stringify({ scene: state.scene, handle: state.handle, byScene: state.byScene }) } catch {}
}

let scenes = [], engineSource = "", film, t = 0, playing = false, last = 0, busy = false, dirty = true
const audio = new Audio()

// ---------- loading ----------
async function load() {
  await Promise.all([`400 20px ${FONT}`, `700 20px ${FONT}`, "800 20px Geist"].map((f) => document.fonts.load(f)))
  engineSource = await fetch(new URL("../engine/render.js", import.meta.url)).then((r) => r.text())
  const loaded = await Promise.allSettled(files.map(async (f) => {
    const [m, source] = await Promise.all([import(`../scenes/${f}`), fetch(new URL(`../scenes/${f}`, import.meta.url)).then((r) => r.text())])
    return { file: f, id: f.replace(/^\d+-|\.js$/g, ""), info: m.info, build: m.build, listing: m.listing, source }
  }))
  loaded.forEach((r, i) => r.status === "rejected" && say(`${files[i]} has a mistake in it: ${r.reason.message}`, true))
  scenes = loaded.filter((r) => r.status === "fulfilled").map((r) => r.value)
  if (!scenes.some((s) => s.id === state.scene)) state.scene = scenes[0].id
  for (const name in PICKS) drawPick(name)
  drawSubjects()
  choose(state.scene, true)
  requestAnimationFrame(tick)
  for (const s of scenes) { await new Promise((r) => setTimeout(r, 20)); thumb(s) }
}

const scene = () => scenes.find((s) => s.id === state.scene)
function choice(s = scene()) {
  const own = state.byScene[s.id] || {}
  const upload = s.info.upload ? state.upload : null
  return {
    message: s.info.message, weather: s.info.weather, duration: 20, turns: 1, showCode: true,
    file: upload ? upload.name.replace(/\.[^.]*$/, "").replace(/[^\w-]+/g, "_").toLowerCase() + ".js" : s.info.file,
    code: "", words: s.info.words, axis: "y", shape: "cut", depth: 0.5, keep: true, ...own,
    pose: { ...FLAT_POSE, ...own.pose },
    colors: { ...s.info.colors, ...own.colors }, handle: state.handle,
    input: { words: own.words ?? s.info.words, upload, shape: own.shape || "cut", depth: own.depth ?? 0.5, keep: own.keep ?? true },
  }
}
function set(name, value) {
  (state.byScene[state.scene] ||= {})[name] = value
  changed()
}

let timer
function changed() {
  save()
  clearTimeout(timer)
  timer = setTimeout(rebuild, 90)
}
function rebuild() {
  clearTimeout(timer)
  try {
    film = makeFilm(scene(), engineSource, choice())
    t = Math.min(t, film.duration - 1 / FPS)
    dirty = true
    if (!busy && $("status").classList.contains("bad")) say("")
  } catch (e) {
    console.error(e)
    say("This subject could not be drawn: " + e.message, true)
  }
}

// ---------- preview ----------
function tick(now) {
  if (playing && !busy) {
    t += Math.min(0.1, (now - last) / 1000)
    if (t >= film.duration) { t = 0; syncMusic(true) }
    dirty = true
  }
  last = now
  if (dirty && film && !busy) {
    dirty = false
    film.frame(screen, Math.floor(t * FPS + 1e-6) / FPS)
    gizmo()
    $("seek").value = t / film.duration
    $("seek").style.setProperty("--v", (t / film.duration) * 100 + "%")
    $("clock").value = `${t.toFixed(1)} / ${film.duration} s`
  }
  requestAnimationFrame(tick)
}
function play(on) {
  playing = on
  document.body.classList.toggle("playing", on)
  $("play").setAttribute("aria-label", on ? "Pause" : "Play")
  syncMusic(true)
}
function syncMusic(jump) {
  if (!state.music) return
  if (jump) audio.currentTime = Math.min(state.music.from + t, (audio.duration || 1e9) - 0.05)
  if (playing && !busy) audio.play().catch(() => {})
  else audio.pause()
}
$("play").onclick = () => play(!playing)
$("seek").oninput = (e) => { t = Math.min(e.target.value * film.duration, film.duration - 1 / FPS); dirty = true; syncMusic(true) }
addEventListener("keydown", (e) => {
  if (e.code !== "Space" || busy) return
  // the picked subject keeps focus, so Space there means play or pause, not "pick it again"
  const picked = e.target.closest(".subject[aria-checked=true]")
  if (!picked && e.target.closest("input:not([type=range]), textarea, button, summary")) return
  e.preventDefault()
  play(!playing)
})

// ---------- subjects ----------
function radios(box, pick) {
  box.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const all = [...box.querySelectorAll("[role=radio]")]
    const next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]
    next.focus()
    pick(next)
  })
  box.addEventListener("click", (e) => { const b = e.target.closest("[role=radio]"); if (b) pick(b) })
}
function mark(box, value) {
  for (const b of box.querySelectorAll("[role=radio]")) {
    const on = b.dataset.v === String(value)
    b.setAttribute("aria-checked", on)
    b.tabIndex = on ? 0 : -1
  }
}
function drawSubjects() {
  for (const s of scenes) {
    const b = document.createElement("button")
    b.className = "subject"
    b.dataset.v = s.id
    b.setAttribute("role", "radio")
    const c = document.createElement("canvas")
    c.width = 250; c.height = 300
    s.thumb = c
    b.append(c, s.info.title)
    $("subjects").append(b)
  }
  radios($("subjects"), (b) => choose(b.dataset.v))
}
function thumb(s) {
  const big = new OffscreenCanvas(W, 1296)
  const c = { ...choice(s), showCode: true, duration: 20, turns: 1, message: "", handle: "" }
  try {
    makeFilm(s, "", c).frame(big.getContext("2d"), s.info.swing ? 15.6 : 18.6, true)
    const g = s.thumb.getContext("2d")
    g.imageSmoothingQuality = "high"
    g.drawImage(big, 90, 150, 900, 1080, 0, 0, 250, 300)
  } catch (e) { console.error(s.id, e) }
}
function choose(id, first) {
  state.scene = id
  mark($("subjects"), id)
  fill()
  save()
  rebuild()
  const calm = first && matchMedia("(prefers-reduced-motion: reduce)").matches
  t = calm ? film.duration * 0.8 : first ? film.duration * 0.06 : 0   // skip the empty sky on arrival
  dirty = true
  if (!calm) play(true)
}

// ---------- controls ----------
function drawPick(name) {
  const box = document.querySelector(`[data-for=${name}]`)
  for (const [v, label] of PICKS[name]) {
    const b = document.createElement("button")
    b.type = "button"
    b.dataset.v = v
    b.setAttribute("role", "radio")
    b.textContent = label
    box.append(b)
  }
  radios(box, (b) => {
    const v = PICKS[name].find((o) => String(o[0]) === b.dataset.v)[0]
    mark(box, v)
    if (name === "duration") t = (t / film.duration) * v
    if (name === "shape") $("shape-hint").textContent = SHAPE_HINT[v]
    if (name === "axis") { (state.byScene[state.scene] ||= {}).axis = v; film.look.axis = v; dirty = true; return save() }
    set(name, v)
    if (name === "duration") { rebuild(); syncMusic(true); limitMusic() }
  })
}
function fill() {
  const s = scene(), c = choice()
  for (const k of ["message", "file", "code"]) $(k).value = c[k]
  $("words").value = c.words || ""
  $("handle").value = state.handle
  $("showCode").checked = c.showCode
  $("code-more").hidden = !c.showCode
  $("own-words").hidden = !s.info.words
  $("own-file").hidden = !s.info.upload
  $("flat-more").hidden = state.upload?.kind === "mesh"
  $("shape-hint").textContent = SHAPE_HINT[c.shape]
  $("depth").value = c.depth
  paint($("depth"))
  $("depth-at").value = Math.round(c.depth * 100) + "%"
  $("keep").checked = c.keep
  $("keep").disabled = state.upload?.kind === "mesh" && !state.upload.colors
  showPose(c.pose)
  for (const name in PICKS) mark(document.querySelector(`[data-for=${name}]`), c[name])
  $("colors").replaceChildren(...Object.keys(s.info.colors).map((k) => {
    const l = document.createElement("label")
    const i = document.createElement("input")
    i.type = "color"
    i.value = c.colors[k]
    i.oninput = () => {
      const own = (state.byScene[state.scene] ||= {})
      own.colors = { ...own.colors, [k]: i.value }
      changed()
    }
    l.append(i, k.replace(/(\d)/, " $1"))
    return l
  }))
}
for (const k of ["message", "file", "code", "words"]) $(k).oninput = (e) => set(k, e.target.value)
$("handle").oninput = (e) => { state.handle = e.target.value; changed() }
$("showCode").onchange = (e) => { $("code-more").hidden = !e.target.checked; set("showCode", e.target.checked) }
$("reset-colors").onclick = () => { delete state.byScene[state.scene]?.colors; fill(); changed() }
$("form").onsubmit = (e) => e.preventDefault()

function dropZone(zone, input, use) {
  const all = input.multiple
  input.onchange = () => { if (input.files[0]) use(all ? [...input.files] : input.files[0]); input.value = "" }
  zone.ondragover = (e) => { e.preventDefault(); zone.classList.add("over") }
  zone.ondragleave = () => zone.classList.remove("over")
  zone.ondrop = (e) => {
    e.preventDefault()
    zone.classList.remove("over")
    document.body.classList.remove("dropping")
    const f = e.dataTransfer.files
    if (f[0]) use(all ? [...f] : f[0])
  }
}
addEventListener("dragover", (e) => { e.preventDefault(); if (!busy) document.body.classList.add("dropping") })
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dropping") })
addEventListener("drop", (e) => {
  e.preventDefault()
  document.body.classList.remove("dropping")
  const list = [...(e.dataTransfer?.files || [])]
  if (!list.length || busy || e.target.closest(".drop")) return
  if (list.some(canRead)) useFiles(list)
  else if (list[0].type.startsWith("audio/") || /\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(list[0].name)) useMusic(list[0])
  else useFiles(list)
})

// ---------- your own file ----------
const UPLOAD = scenes => scenes.find((s) => s.info.upload)
async function useFiles(list) {
  const target = UPLOAD(scenes)
  if (!target || busy) return
  say("Reading " + list[0].name + "…")
  try {
    const upload = await readFiles(list)
    state.upload = upload
    if (state.scene !== target.id) choose(target.id)
    const own = (state.byScene[target.id] ||= {})
    if (upload.suggest) own.shape = upload.suggest
    own.pose = { ...FLAT_POSE }
    $("upload-name").textContent = upload.name
    $("upload-note").textContent = upload.kind === "mesh"
      ? `${upload.triangles.toLocaleString("en-US")} triangles. Choose again to replace it.`
      : upload.photo ? "A photo becomes a relief: its bright parts come forward." : "Choose again to replace it."
    $("upload-clear").hidden = false
    say("")
    fill()
    rebuild()
    thumb(target)
    t = 0
    play(true)
  } catch (e) {
    console.error(e)
    say(e.message || "That file could not be read.", true)
  }
}
$("upload").accept = ACCEPT
dropZone($("upload-drop"), $("upload"), useFiles)
$("upload-clear").onclick = () => {
  state.upload = null
  $("upload-name").textContent = "Choose a file"
  $("upload-note").textContent = "SVG, PNG or JPG, or a 3D model: GLB, OBJ or STL. You can also drop it anywhere."
  $("upload-clear").hidden = true
  fill()
  rebuild()
  thumb(scene())
}
$("depth").oninput = (e) => { paint(e.target); $("depth-at").value = Math.round(e.target.value * 100) + "%"; set("depth", +e.target.value) }
$("keep").onchange = (e) => set("keep", e.target.checked)

// ---------- angle: sliders, views, dragging the preview, the axes ----------
const D = Math.PI / 180
const paint = (r) => r.style.setProperty("--v", ((r.value - r.min) / (r.max - r.min)) * 100 + "%")
const pose = () => choice().pose
function showPose(p) {
  for (const [k, id] of [["x", "rx"], ["y", "ry"], ["z", "rz"], ["size", "size"]]) {
    $(id).value = p[k]
    paint($(id))
    if (document.activeElement !== $(id + "-n")) $(id + "-n").value = Math.round(p[k]) + (k === "size" ? "%" : "°")
  }
}
// a new angle needs no rebuild: the dots stay where they are and only turn
function setPose(p) {
  const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180
  p = { x: wrap(p.x), y: wrap(p.y), z: wrap(p.z), size: Math.min(250, Math.max(30, p.size)) }
  ;(state.byScene[state.scene] ||= {}).pose = p
  if (film) film.look.pose = p
  showPose(p)
  dirty = true
  clearTimeout(setPose.later)
  setPose.later = setTimeout(save, 300)
}
for (const [k, id] of [["x", "rx"], ["y", "ry"], ["z", "rz"], ["size", "size"]]) {
  $(id).oninput = (e) => setPose({ ...pose(), [k]: +e.target.value })
  $(id + "-n").onchange = (e) => {
    const v = parseFloat(e.target.value)
    if (isFinite(v)) setPose({ ...pose(), [k]: v })
    e.target.value = ""
    showPose(pose())
  }
  $(id + "-n").onfocus = (e) => e.target.select()
}
const VIEWS = {
  front: [0, 0], back: [0, 180], left: [0, 90], right: [0, -90], top: [90, 0], bottom: [-90, 0],
}
function look(name) { const [x, y] = VIEWS[name]; setPose({ x, y, z: 0, size: pose().size }) }
for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => look(b.dataset.view)
$("angle-reset").onclick = () => setPose({ ...FLAT_POSE })

// turn a rotation matrix back into X, Y and Z angles (Blender's XYZ order)
function angles(m) {
  const y = Math.asin(Math.max(-1, Math.min(1, -m[6])))
  if (Math.abs(m[6]) > 0.9999) return { x: Math.atan2(-m[5], m[4]) / D, y: y / D, z: 0 }
  return { x: Math.atan2(m[7], m[8]) / D, y: y / D, z: Math.atan2(m[3], m[0]) / D }
}
function matrix(p) {
  const r = (axis, a) => {
    const c = Math.cos(a * D), s = Math.sin(a * D)
    return axis === "x" ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === "y" ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1]
  }
  return times(r("z", p.z), times(r("y", p.y), r("x", p.x)))
}
// dragging turns the subject the way your hand moves, whatever angle it is at
function orbit(dx, dy) {
  const p = pose()
  const turn = times([Math.cos(dx * D), 0, Math.sin(dx * D), 0, 1, 0, -Math.sin(dx * D), 0, Math.cos(dx * D)],
    times([1, 0, 0, 0, Math.cos(dy * D), -Math.sin(dy * D), 0, Math.sin(dy * D), Math.cos(dy * D)], matrix(p)))
  setPose({ ...angles(turn), size: p.size })
}
const pointers = new Map()
let moved = 0, pinch = 0
$("screen").addEventListener("pointerdown", (e) => {
  if (busy) return
  try { $("screen").setPointerCapture(e.pointerId) } catch {}
  pointers.set(e.pointerId, [e.clientX, e.clientY])
  moved = 0
  pinch = 0
})
$("screen").addEventListener("pointermove", (e) => {
  const was = pointers.get(e.pointerId)
  if (!was || busy) return
  const now = [e.clientX, e.clientY]
  pointers.set(e.pointerId, now)
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    const gap = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (pinch) setPose({ ...pose(), size: pose().size * (gap / pinch) })
    pinch = gap
    moved = 99
    return
  }
  const dx = now[0] - was[0], dy = now[1] - was[1]
  moved += Math.abs(dx) + Math.abs(dy)
  if (moved > 4) { orbit(dx * 0.5, dy * 0.5); $("screen").classList.add("turning") }
})
const lift = (e) => {
  if (!pointers.delete(e.pointerId)) return
  if (!pointers.size) $("screen").classList.remove("turning")
  if (e.type === "pointerup" && moved <= 4 && !pointers.size && !busy) play(!playing)
  pinch = 0
}
$("screen").addEventListener("pointerup", lift)
$("screen").addEventListener("pointercancel", lift)
$("screen").addEventListener("wheel", (e) => {
  if (busy) return
  e.preventDefault()
  setPose({ ...pose(), size: pose().size * Math.exp(-e.deltaY * 0.0015) })
}, { passive: false })
$("screen").addEventListener("dblclick", () => !busy && setPose({ ...FLAT_POSE }))
addEventListener("keydown", (e) => {
  if (busy || e.metaKey || e.altKey || e.target.closest("input, textarea")) return
  const key = e.code.replace(/^(Digit|Numpad)/, "")
  const name = { 1: e.ctrlKey ? "back" : "front", 3: e.ctrlKey ? "left" : "right", 7: e.ctrlKey ? "bottom" : "top" }[key]
  if (!name) return
  e.preventDefault()
  look(name)
})

// the coloured axes in the corner, like Blender's: they show which way the subject
// faces right now, and clicking one looks straight along it
const AXES = [["x", [1, 0, 0], "right", "left"], ["y", [0, 1, 0], "top", "bottom"], ["z", [0, 0, 1], "front", "back"]]
const NS = "http://www.w3.org/2000/svg"
const ends = []
for (const [name, , plus, minus] of AXES)
  for (const [sign, view] of [[1, plus], [-1, minus]]) {
    const g = document.createElementNS(NS, "g")
    g.classList.add("end", name, sign > 0 ? "plus" : "minus")
    g.setAttribute("role", "button")
    g.setAttribute("tabindex", "0")
    g.setAttribute("aria-label", `Look from the ${view}`)
    const line = document.createElementNS(NS, "line")
    const dot = document.createElementNS(NS, "circle")
    dot.setAttribute("r", sign > 0 ? 9 : 7)
    g.append(line, dot)
    if (sign > 0) {
      const label = document.createElementNS(NS, "text")
      label.textContent = name.toUpperCase()
      g.append(label)
    }
    g.onclick = () => look(view)
    g.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); look(view) } }
    $("gizmo").append(g)
    ends.push({ g, line, dot, name, sign })
  }
function gizmo() {
  if (!film) return
  const m = film.orient(t)
  const placed = ends.map((e) => {
    const k = AXES.findIndex((a) => a[0] === e.name)
    const v = [m[k], m[3 + k], m[6 + k]].map((x) => x * e.sign)
    return { ...e, x: v[0] * 34, y: -v[1] * 34, z: v[2] }
  })
  placed.sort((a, b) => a.z - b.z)
  for (const p of placed) {
    p.line.setAttribute("x2", p.x)
    p.line.setAttribute("y2", p.y)
    p.dot.setAttribute("cx", p.x)
    p.dot.setAttribute("cy", p.y)
    p.g.querySelector("text")?.setAttribute("x", p.x)
    p.g.querySelector("text")?.setAttribute("y", p.y + 0.5)
    $("gizmo").append(p.g)
  }
}

const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
function limitMusic() {
  if (!state.music || !audio.duration) return
  const max = Math.max(0, audio.duration - film.duration)
  $("music-from").max = max
  state.music.from = Math.min(state.music.from, max)
  $("music-from").value = state.music.from
  $("music-from").style.setProperty("--v", (max ? state.music.from / max : 0) * 100 + "%")
  $("music-at").value = minutes(state.music.from)
}
function useMusic(file) {
  if (state.music) URL.revokeObjectURL(audio.src)
  state.music = { file, from: 0 }
  audio.src = URL.createObjectURL(file)
  audio.onerror = () => { if (state.music) { clearMusic(); say("That file has no sound this app can play. Try an MP3, M4A or WAV.", true) } }
  audio.onloadedmetadata = () => {
    say("")
    $("music-name").textContent = file.name
    $("music-note").textContent = minutes(audio.duration) + " long. Choose again to replace it."
    $("music-more").hidden = false
    limitMusic()
    syncMusic(true)
  }
}
function clearMusic() {
  state.music = null
  audio.pause()
  audio.onerror = null
  audio.removeAttribute("src")
  $("music-name").textContent = "Add music"
  $("music-note").textContent = "or drop a file here"
  $("music-more").hidden = true
}
dropZone($("music-drop"), $("music"), useMusic)
$("music-clear").onclick = clearMusic
$("music-from").oninput = (e) => { state.music.from = +e.target.value; limitMusic(); syncMusic(true) }

// ---------- export ----------
function say(text, bad) {
  $("status").textContent = text
  $("status").classList.toggle("bad", !!bad)
}
// Decode the chosen song, start it where asked, fade the last moments, pad with silence.
async function soundtrack() {
  if (!state.music) return null
  const rate = 48000, length = film.duration
  const ctx = new OfflineAudioContext(2, length * rate, rate)
  const song = ctx.createBufferSource()
  song.buffer = await ctx.decodeAudioData(await state.music.file.arrayBuffer())
  const fade = ctx.createGain()
  fade.gain.setValueAtTime(1, length - 1.2)
  fade.gain.linearRampToValueAtTime(0, length)
  song.connect(fade).connect(ctx.destination)
  song.start(0, state.music.from)
  const out = await ctx.startRendering()
  return { left: out.getChannelData(0), right: out.getChannelData(1), rate }
}

let worker, ready, stopping
$("export").onclick = async () => {
  if (busy) { stopping = true; worker?.postMessage("cancel"); return say("Cancelling…") }
  rebuild()
  play(false)
  busy = true
  stopping = false
  if (ready) URL.revokeObjectURL(ready.url)
  ready = null
  $("finished").hidden = true
  document.body.classList.add("busy")
  const locked = document.querySelectorAll("form, .subjects, .transport")
  locked.forEach((n) => (n.inert = true))
  $("export").textContent = "Cancel"
  $("bar").hidden = false
  say("Getting ready…")
  const s = scene(), c = choice()
  try {
    if (typeof VideoEncoder === "undefined") throw new Error("This browser cannot make videos. Please try the latest Chrome, Edge or Safari.")
    const sound = await soundtrack().catch(() => { throw new Error("The music could not be read. Try an MP3, M4A or WAV file.") })
    worker = new Worker(new URL("export-worker.js", import.meta.url), { type: "module" })
    const began = performance.now()
    const result = !stopping && await new Promise((ok, no) => {
      worker.onerror = (e) => no(new Error(e.message || "Check your connection and try again."))
      worker.onmessage = ({ data }) => {
        if (data.error) return no(new Error(data.error))
        if (data.cancelled) return ok(null)
        if (data.done) return ok(data)
        const { progress, of, picture } = data
        screen.drawImage(picture, 0, 0)
        picture.close()
        $("bar").firstElementChild.style.transform = `scaleX(${progress / of})`
        const left = ((performance.now() - began) / progress) * (of - progress) / 1000
        if (progress > 24 && progress % 12 === 0 && $("status").textContent !== "Cancelling…") say(`Making your video… about ${left < 60 ? Math.ceil(left) + " seconds" : Math.ceil(left / 60) + " minutes"} left`)
      }
      worker.postMessage({ file: s.file, source: s.source, engineSource, choice: c, sound }, sound ? [...new Set([sound.left.buffer, sound.right.buffer])] : [])
    })
    if (result) finish(result, s, c)
    else say("Export cancelled.")
  } catch (e) {
    console.error(e)
    say("The export stopped. " + e.message, true)
  }
  worker?.terminate()
  worker = null
  busy = false
  dirty = true
  document.body.classList.remove("busy")
  locked.forEach((n) => (n.inert = false))
  $("bar").hidden = true
  $("bar").firstElementChild.style.transform = ""
  $("export").textContent = "Export video"
}

function finish({ done, silent }, s, c) {
  const words = s.info.upload && state.upload ? state.upload.name.replace(/\.[^.]*$/, "") : s.info.title + " " + (s.info.words ? c.input.words : c.message)
  const name = "ascii-" + words.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) + ".mp4"
  ready = { url: URL.createObjectURL(done), file: new File([done], name, { type: "video/mp4" }) }
  $("download").href = ready.url
  $("download").download = name
  $("download").textContent = `Download again (${Math.max(1, Math.round(done.size / 1e6))} MB)`
  $("finished").hidden = false
  // phones save to the photo library through the share sheet, which needs a tap
  const phone = matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [ready.file] })
  $("share").hidden = !phone
  if (phone) $("download").textContent = "Download"
  else $("download").click()
  say((phone ? "Your video is ready." : "Your video is ready and in your downloads.") + (silent ? " This browser cannot add music, so it has no sound. Chrome, Edge or Safari can." : ""))
}
$("share").onclick = () => navigator.share({ files: [ready.file] }).catch((e) => { if (e.name !== "AbortError") say("Sharing did not work. Use Download instead.", true) })
addEventListener("beforeunload", (e) => { if (busy) e.preventDefault() })

if (typeof OffscreenCanvas === "undefined") say("This browser is too old for ASCII Studio. Please try the latest Chrome, Edge or Safari.", true)
else load().catch((e) => { console.error(e); say("The page could not load fully. Check your connection and reload.", true) })
