import { makeFilm, W, H, FPS, FONT } from "../engine/film.js"
import files from "../scenes/index.js"

const $ = (id) => document.getElementById(id)
const screen = $("screen").getContext("2d", { alpha: false })
const PICKS = {
  weather: [["snow", "Snow"], ["stars", "Stars"], ["embers", "Embers"], ["confetti", "Confetti"], ["none", "Nothing"]],
  duration: [[10, "10 s"], [15, "15 s"], [20, "20 s"], [30, "30 s"]],
  turns: [[0, "Still"], [0.5, "Slow"], [1, "Normal"], [2, "Fast"]],
}
const saved = (() => { try { return JSON.parse(localStorage.ascii) || {} } catch { return {} } })()
const state = { scene: saved.scene, handle: saved.handle || "", byScene: saved.byScene || {}, picture: null, music: null }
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
    return { file: f, id: f.replace(/^\d+-|\.js$/g, ""), info: m.info, build: m.build, source }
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
  return {
    message: s.info.message, weather: s.info.weather, duration: 20, turns: 1, showCode: true,
    file: s.info.file, code: "", words: s.info.words, ...own,
    colors: { ...s.info.colors, ...own.colors }, handle: state.handle,
    input: { words: own.words ?? s.info.words, picture: state.picture },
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
$("screen").onclick = () => !busy && play(!playing)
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
  $("own-picture").hidden = !s.info.picture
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
  input.onchange = () => { if (input.files[0]) use(input.files[0]); input.value = "" }
  zone.ondragover = (e) => { e.preventDefault(); zone.classList.add("over") }
  zone.ondragleave = () => zone.classList.remove("over")
  zone.ondrop = (e) => { e.preventDefault(); zone.classList.remove("over"); if (e.dataTransfer.files[0]) use(e.dataTransfer.files[0]) }
}
addEventListener("dragover", (e) => e.preventDefault())
addEventListener("drop", (e) => e.preventDefault())

async function usePicture(file) {
  try {
    const img = await createImageBitmap(file)
    const k = 170 / Math.max(img.width, img.height)
    const width = Math.max(1, Math.round(img.width * k)), height = Math.max(1, Math.round(img.height * k))
    const c = new OffscreenCanvas(width, height).getContext("2d")
    c.imageSmoothingQuality = "high"
    c.drawImage(img, 0, 0, width, height)
    state.picture = { pixels: c.getImageData(0, 0, width, height).data, width, height }
    $("picture-drop").querySelector("b").textContent = file.name
    $("picture-clear").hidden = false
    say("")
    rebuild()
    thumb(scene())
    t = 0
    play(true)
  } catch { say("That picture could not be opened. Try a PNG or JPG.", true) }
}
dropZone($("picture-drop"), $("picture"), usePicture)
$("picture-clear").onclick = () => {
  state.picture = null
  $("picture-drop").querySelector("b").textContent = "Choose a picture"
  $("picture-clear").hidden = true
  rebuild()
  thumb(scene())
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
  const words = s.info.title + " " + (s.info.words ? c.input.words : c.message)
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
