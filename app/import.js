// Reads a file you chose and turns it into something the "Your file" subject can build.
// Flat art (SVG, PNG, JPG) becomes coloured pixels in layers.
// 3D models (GLB, GLTF, OBJ, STL) become dots spread over their surface.
// Everything happens here in the browser; nothing is sent anywhere.

import { random } from "../engine/cloud.js"

const FLAT = 160       // flat art is read at this many pixels across
const DOTS = 150000    // dots spread over a model (the Christmas tree has 110,000)
const MESH = ["glb", "gltf", "obj", "stl"]
const PICTURE = ["png", "jpg", "jpeg", "webp", "gif", "avif", "bmp"]
const ext = (name) => name.toLowerCase().split(".").pop()
const base = (path) => decodeURIComponent(path).split(/[\\/]/).pop().toLowerCase()

export const ACCEPT = [".svg", ...PICTURE, ...MESH, "mtl", "bin"].map((e) => (e[0] === "." ? e : "." + e)).join(",") + ",image/*"

export function canRead(file) {
  const e = ext(file.name)
  return MESH.includes(e) || e === "svg" || PICTURE.includes(e) || file.type.startsWith("image/")
}

export async function readFiles(list) {
  const files = [...list]
  const named = new Map(files.map((f) => [f.name.toLowerCase(), f]))
  const main = files.find((f) => MESH.includes(ext(f.name))) || files.find(canRead)
  if (!main) throw new Error(unknown(files[0]))
  const e = ext(main.name)
  if (e === "glb" || e === "gltf") return mesh(main.name, await gltf(main, named))
  if (e === "obj") return mesh(main.name, await obj(main, named))
  if (e === "stl") return mesh(main.name, stl(await main.arrayBuffer()))
  if (e === "svg" || main.type === "image/svg+xml") return svg(main)
  return picture(main)
}

function unknown(file) {
  const e = file ? ext(file.name) : ""
  if (["fbx", "blend", "usdz", "usd", "3ds", "dae", "ply", "max", "c4d", "3mf"].includes(e))
    return `ASCII Studio can't read .${e} files. Export it as GLB, OBJ or STL first (Blender can do this from File > Export).`
  return "That kind of file can't be used. Try SVG, PNG, JPG, or a GLB, OBJ or STL model."
}

// ---------- flat art ----------

function canvas(w, h) {
  return new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })
}
function fit(w, h) {
  const k = FLAT / Math.max(w, h)
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]
}

async function picture(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error("That picture could not be opened. Try a PNG or JPG.") })
  const [width, height] = fit(img.width, img.height)
  const c = canvas(width, height)
  c.imageSmoothingQuality = "high"
  c.drawImage(img, 0, 0, width, height)
  img.close()
  const rgba = c.getImageData(0, 0, width, height).data
  const layer = new Uint8Array(width * height)
  let clear = false
  for (let i = 0; i < layer.length; i++) {
    layer[i] = rgba[i * 4 + 3] >= 128 ? 1 : 0
    if (!layer[i]) clear = true
  }
  // a logo on a plain white or black background: lift it off
  const cut = !clear && cutBackground(rgba, layer, width, height)
  const photo = !clear && !cut
  if (!layer.some((v) => v)) throw new Error("That picture is empty, or all of it is see-through.")
  return {
    kind: "flat", name: file.name, width, height, rgba, layer, layers: 1, photo,
    bright: photo ? brightest(rgba, layer) : 1,
    suggest: photo ? "relief" : "puffy",
  }
}

// If all four corners share one colour, clear everything joined to the edge in that colour.
function cutBackground(rgba, layer, w, h) {
  const at = (x, y) => [0, 1, 2].map((k) => rgba[(y * w + x) * 4 + k])
  const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)]
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  if (corners.some((a) => corners.some((b) => far(a, b) > 40))) return false
  const bg = [0, 1, 2].map((k) => corners.reduce((s, c) => s + c[k], 0) / 4)
  const seen = new Uint8Array(w * h), todo = []
  for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1)
  let gone = 0
  while (todo.length) {
    const i = todo.pop()
    if (seen[i]) continue
    seen[i] = 1
    if (far(at(i % w, (i / w) | 0), bg) > 48) continue
    layer[i] = 0
    gone++
    const x = i % w, y = (i / w) | 0
    if (x > 0) todo.push(i - 1)
    if (x < w - 1) todo.push(i + 1)
    if (y > 0) todo.push(i - w)
    if (y < h - 1) todo.push(i + w)
  }
  if (gone > 0.03 * w * h && gone < 0.97 * w * h) return true
  layer.fill(1)
  return false
}

// dark photos are lifted so their brightest part reaches full light
function brightest(rgba, layer) {
  const all = []
  for (let i = 0; i < layer.length; i += 3)
    if (layer[i]) all.push((rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255)
  all.sort((a, b) => a - b)
  return Math.max(0.15, all[Math.floor(all.length * 0.96)] || 1)
}

const SHAPES = "path,rect,circle,ellipse,polygon,polyline,line,text,use,image"
const MAX_LAYERS = 16

// An SVG is drawn once whole for its colours, then each shape alone, so every pixel
// knows which shape is on top there. Later shapes stand further forward.
async function svg(file) {
  const doc = new DOMParser().parseFromString(await file.text(), "image/svg+xml")
  const root = doc.documentElement
  if (root.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) throw new Error("That SVG could not be read. Is it a complete SVG file?")
  // web pages inside a drawing can't be read back as pixels, and scripts never run in a picture
  for (const el of root.querySelectorAll("foreignObject, script")) el.remove()
  // pictures linked from elsewhere are never fetched; drop them so no broken-image icon is drawn
  for (const el of root.querySelectorAll("image")) {
    const href = el.getAttribute("href") || el.getAttributeNS("http://www.w3.org/1999/xlink", "href") || ""
    if (!href.startsWith("data:")) el.remove()
  }
  const box = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number)
  const num = (a) => parseFloat(root.getAttribute(a)) || 0
  const vw = box?.[2] || num("width") || 300, vh = box?.[3] || num("height") || 150
  if (!box) root.setAttribute("viewBox", `0 0 ${vw} ${vh}`)
  const [width, height] = fit(vw, vh)
  root.setAttribute("width", width)
  root.setAttribute("height", height)

  const c = canvas(width, height)
  const draw = async (node) => {
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(node)], { type: "image/svg+xml" }))
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      c.clearRect(0, 0, width, height)
      c.drawImage(img, 0, 0, width, height)
      return c.getImageData(0, 0, width, height).data
    } finally { URL.revokeObjectURL(url) }
  }
  const visible = (el) => !el.closest("defs, clipPath, mask, symbol, pattern, marker")
  const shapes = [...root.querySelectorAll(SHAPES)].filter(visible)
  const rgba = await draw(root).catch(() => { throw new Error("That SVG could not be drawn.") })

  // put the shapes into at most 16 groups, in the order they are drawn
  const groups = Math.min(MAX_LAYERS, shapes.length)
  const layer = new Uint8Array(width * height)
  for (let g = 0; g < groups; g++) {
    const copy = root.cloneNode(true)
    const mine = [...copy.querySelectorAll(SHAPES)].filter(visible)
    mine.forEach((el, k) => {
      if (Math.floor((k * groups) / mine.length) !== g) el.setAttribute("style", (el.getAttribute("style") || "") + ";display:none")
    })
    const px = await draw(copy).catch(() => null)
    if (!px) continue
    for (let i = 0; i < layer.length; i++) if (px[i * 4 + 3] > 100) layer[i] = g + 1
  }
  // keep only the groups that show, numbered from 1; anything else that is drawn joins the back
  const used = [...new Set(layer)].filter((v) => v).sort((a, b) => a - b)
  const renumber = new Map(used.map((v, k) => [v, k + 1]))
  for (let i = 0; i < layer.length; i++) {
    layer[i] = rgba[i * 4 + 3] < 100 ? 0 : renumber.get(layer[i]) || 1
  }
  if (!layer.some((v) => v)) throw new Error("That SVG has nothing filled in to build from.")

  // the colour each shape really shows, classes and styles included, read back from the
  // drawing itself: the most common colour where that shape ends up on top
  const counts = new Map()
  for (let i = 0; i < layer.length; i++) {
    if (!layer[i]) continue
    const key = layer[i] + ":" + [0, 1, 2].map((k) => rgba[i * 4 + k].toString(16).padStart(2, "0")).join("")
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const shown = new Map()
  for (const [key, n] of counts) {
    const [id, hex] = key.split(":")
    if (!shown.has(+id) || n > shown.get(+id)[1]) shown.set(+id, ["#" + hex, n])
  }
  const fillOf = (el) => {
    const id = renumber.get(Math.floor((shapes.indexOf(el) * groups) / shapes.length) + 1)
    if (id && shown.has(id)) return shown.get(id)[0]
    for (let n = el; n && n.getAttribute; n = n.parentNode) {
      const f = n.getAttribute("fill") || /fill:\s*([^;]+)/.exec(n.getAttribute("style") || "")?.[1]
      if (f) return f.trim()
    }
    return "black"
  }
  const paths = shapes.slice(0, 80).map((el) => {
    const tag = el.nodeName.toLowerCase()
    const d = tag === "path" ? el.getAttribute("d") || ""
      : [...el.attributes].filter((a) => !/^(fill|style|class|id|stroke.*|transform|opacity)$/.test(a.name)).map((a) => `${a.name}=${a.value}`).join(" ")
    return { tag, fill: fillOf(el), d: d.replace(/\s+/g, " ").trim() }
  })
  return { kind: "flat", name: file.name, width, height, rgba, layer, layers: Math.max(1, used.length), photo: false, paths, suggest: "cut" }
}

// ---------- 3D models ----------

// Every model is read into one list of triangles, with what we know about each corner.
class Soup {
  constructor() { Object.assign(this, { P: [], N: [], C: [], UV: [], M: [], S: [], mats: [], vertices: 0, coloured: false }) }
  // a surface is seen from both sides unless the file says which way it faces
  tri(p, n, c, uv, m, oneSided = false) {
    this.S.push(oneSided ? 1 : 2)
    this.P.push(...p)
    this.N.push(...(n || NONE))
    this.C.push(...(c || NONE))
    this.UV.push(...(uv || [0, 0, 0, 0, 0, 0]))
    this.M.push(m ?? -1)
  }
}
const NONE = [NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN]
const toScreen = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

// Read a texture image small enough to look up colours in quickly.
async function texture(blob) {
  try {
    const img = await createImageBitmap(blob)
    const k = Math.min(1, 512 / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k))
    const c = canvas(w, h)
    c.drawImage(img, 0, 0, w, h)
    img.close()
    return { w, h, px: c.getImageData(0, 0, w, h).data }
  } catch { return null }
}

async function gltf(file, named) {
  const raw = await file.arrayBuffer()
  let json, bin
  if (ext(file.name) === "glb") {
    const dv = new DataView(raw)
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("That GLB file is damaged or not really a GLB.")
    for (let at = 12; at + 8 <= raw.byteLength;) {
      const length = dv.getUint32(at, true), type = dv.getUint32(at + 4, true)
      const chunk = raw.slice(at + 8, at + 8 + length)
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk))
      else if (type === 0x004e4942) bin = chunk
      at += 8 + length
    }
  } else json = JSON.parse(new TextDecoder().decode(raw))
  if (!json) throw new Error("That model could not be read.")
  if ((json.extensionsRequired || []).some((e) => /meshopt/i.test(e)))
    throw new Error("This model is compressed with Meshopt, which can't be opened here. Export it again with compression turned off.")

  const fetchFile = async (uri) => {
    if (uri.startsWith("data:")) return (await fetch(uri)).arrayBuffer()
    const f = named.get(base(uri))
    if (!f) throw new Error(`This model also needs "${base(uri)}". Choose it together with the .gltf file.`)
    return f.arrayBuffer()
  }
  const buffers = await Promise.all((json.buffers || []).map((b) => (b.uri ? fetchFile(b.uri) : bin)))
  const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
  const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
  const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }
  const read = (index) => {
    const a = json.accessors[index], size = SIZE[a.type] || 1
    const out = new Float32Array(a.count * size)
    if (a.bufferView === undefined) return { size, data: out }
    const v = json.bufferViews[a.bufferView], buf = buffers[v.buffer]
    const dv = new DataView(buf, (v.byteOffset || 0) + (a.byteOffset || 0))
    const bytes = BYTES[a.componentType], stride = v.byteStride || bytes * size
    const t = a.componentType, k = a.normalized ? NORM[t] : 1
    const get = t === 5126 ? (o) => dv.getFloat32(o, true) : t === 5125 ? (o) => dv.getUint32(o, true)
      : t === 5123 ? (o) => dv.getUint16(o, true) : t === 5122 ? (o) => dv.getInt16(o, true)
      : t === 5121 ? (o) => dv.getUint8(o) : (o) => dv.getInt8(o)
    for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) out[i * size + c] = get(i * stride + c * bytes) / k
    return { size, data: out }
  }

  const soup = new Soup()
  const images = await Promise.all((json.images || []).map(async (im) => {
    if (im.bufferView !== undefined) {
      const v = json.bufferViews[im.bufferView]
      return texture(new Blob([new Uint8Array(buffers[v.buffer], v.byteOffset || 0, v.byteLength)], { type: im.mimeType }))
    }
    return im.uri ? texture(new Blob([await fetchFile(im.uri).catch(() => new ArrayBuffer(0))])) : null
  }))
  for (const m of json.materials || []) {
    const pbr = m.pbrMetallicRoughness || {}
    const f = pbr.baseColorFactor || [1, 1, 1, 1]
    const tex = pbr.baseColorTexture && images[json.textures?.[pbr.baseColorTexture.index]?.source]
    // glass and other mostly see-through parts are left out, so you can see what is behind them
    const clear = m.alphaMode === "BLEND" && (f[3] ?? 1) < 0.5
    // some models keep their colour in the light they give off, not in the surface
    const strength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1
    const glow = (m.emissiveFactor || [0, 0, 0]).map((c) => toScreen(Math.min(1, c * strength)))
    const glowTex = m.emissiveTexture && images[json.textures?.[m.emissiveTexture.index]?.source]
    soup.mats.push({ color: f.slice(0, 3).map(toScreen), tex: tex || null, set: pbr.baseColorTexture?.texCoord || 0, clear,
      glow: glow.some((c) => c > 0.01) ? glow : null, glowTex: glowTex || null, double: !!m.doubleSided })
    soup.coloured = true
  }

  // parts squeezed with Draco are unpacked first, with Google's decoder
  const unpacked = new Map()
  for (const meshDef of json.meshes || [])
    for (const prim of meshDef.primitives) {
      const ext = prim.extensions?.KHR_draco_mesh_compression
      if (!ext) continue
      const v = json.bufferViews[ext.bufferView]
      unpacked.set(prim, await undraco(new Int8Array(buffers[v.buffer], v.byteOffset || 0, v.byteLength), ext.attributes, json, prim))
    }
  const attribute = (prim, name) => {
    const got = unpacked.get(prim)?.[name]
    if (got) return got
    const i = name === "indices" ? prim.indices : prim.attributes[name]
    return i === undefined ? null : read(i)
  }

  const walk = (n, parent) => {
    const node = json.nodes[n]
    const local = node.matrix || compose(node.translation || [0, 0, 0], node.rotation || [0, 0, 0, 1], node.scale || [1, 1, 1])
    const world = mul4(parent, local)
    if (node.mesh !== undefined) addMesh(json.meshes[node.mesh], world)
    for (const c of node.children || []) walk(c, world)
  }
  const addMesh = (meshDef, m) => {
    for (const prim of meshDef.primitives) {
      const mode = prim.mode ?? 4
      if (mode < 4 || prim.attributes.POSITION === undefined) continue
      const mat = soup.mats[prim.material]
      if (mat?.clear) continue
      const P = attribute(prim, "POSITION").data
      const N = attribute(prim, "NORMAL")?.data
      const C = attribute(prim, "COLOR_0")
      const UV = attribute(prim, "TEXCOORD_" + (mat?.set || 0))?.data
      const count = P.length / 3
      soup.vertices += count
      const index = attribute(prim, "indices")
      let order = index ? Array.from(index.data) : Array.from({ length: count }, (_, i) => i)
      if (mode === 5) order = strip(order)
      if (mode === 6) order = fan(order)
      if (C) soup.coloured = true
      for (let i = 0; i + 2 < order.length; i += 3) {
        const p = [], n = N ? [] : null, c = C ? [] : null, uv = UV ? [] : null
        for (const v of order.slice(i, i + 3)) {
          p.push(...point(m, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]))
          if (n) n.push(...direction(m, N[v * 3], N[v * 3 + 1], N[v * 3 + 2]))
          if (c) c.push(...[0, 1, 2].map((k) => toScreen(C.data[v * C.size + k])))
          if (uv) uv.push(UV[v * 2], UV[v * 2 + 1])
        }
        soup.tri(p, n, c, uv, prim.material, !!n && !mat?.double)
      }
    }
  }
  const scene = json.scenes?.[json.scene ?? 0]
  const roots = scene?.nodes || (json.nodes || []).map((_, i) => i).filter((i) => !(json.nodes || []).some((n) => n.children?.includes(i)))
  if (roots.length) for (const r of roots) walk(r, ID)
  else for (const m of json.meshes || []) addMesh(m, ID)
  return soup
}
// Draco: load the decoder the first time it is needed, then unpack one part
let draco
async function undraco(bytes, ids, json, prim) {
  draco ||= (async () => {
    if (!globalThis.DracoDecoderModule) await new Promise((ok, no) => {
      const tag = document.createElement("script")
      tag.src = new URL("../vendor/draco/draco_wasm_wrapper.js", import.meta.url)
      tag.onload = ok
      tag.onerror = () => no(new Error("The decoder for compressed models could not load. Check your connection."))
      document.head.append(tag)
    })
    const wasmBinary = await fetch(new URL("../vendor/draco/draco_decoder.wasm", import.meta.url)).then((r) => r.arrayBuffer())
    return new Promise((ok) => DracoDecoderModule({ wasmBinary }).then((m) => { delete m.then; ok(m) }))
  })()
  const D = await draco
  const decoder = new D.Decoder(), mesh = new D.Mesh()
  try {
    const status = decoder.DecodeArrayToMesh(bytes, bytes.byteLength, mesh)
    if (!status.ok() || !mesh.ptr) throw new Error("A compressed part of this model could not be unpacked.")
    const take = (count, fill) => {
      const ptr = D._malloc(count * 4)
      fill(ptr)
      const out = new Float32Array(D.HEAPF32.buffer, ptr, count).slice()
      D._free(ptr)
      return out
    }
    const faces = mesh.num_faces() * 3
    const ptr = D._malloc(faces * 4)
    decoder.GetTrianglesUInt32Array(mesh, faces * 4, ptr)
    const out = { indices: { size: 1, data: new Uint32Array(D.HEAPF32.buffer, ptr, faces).slice() } }
    D._free(ptr)
    const NORM = { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }
    for (const [name, id] of Object.entries(ids)) {
      const a = decoder.GetAttributeByUniqueId(mesh, id)
      const size = a.num_components(), count = mesh.num_points() * size
      const data = take(count, (p) => decoder.GetAttributeDataArrayForAllPoints(mesh, a, D.DT_FLOAT32, count * 4, p))
      const acc = json.accessors[prim.attributes[name]]
      if (acc?.normalized && NORM[acc.componentType]) for (let i = 0; i < data.length; i++) data[i] /= NORM[acc.componentType]
      out[name] = { size, data }
    }
    return out
  } finally {
    D.destroy(mesh)
    D.destroy(decoder)
  }
}

const strip = (o) => o.slice(2).flatMap((_, i) => (i % 2 ? [o[i + 1], o[i], o[i + 2]] : [o[i], o[i + 1], o[i + 2]]))
const fan = (o) => o.slice(2).flatMap((_, i) => [o[0], o[i + 1], o[i + 2]])

// 4 by 4 matrices, stored column by column as glTF does
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
function mul4(a, b) {
  const o = new Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return o
}
function compose([tx, ty, tz], [x, y, z, w], [sx, sy, sz]) {
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ]
}
const point = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
const direction = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]

async function obj(file, named) {
  const text = await file.text()
  const soup = new Soup()
  const v = [], vt = [], vn = [], vc = []
  const mats = new Map()
  for (const lib of text.matchAll(/^mtllib\s+(.+)$/gm)) {
    const f = named.get(base(lib[1].trim()))
    if (f) await mtl(await f.text(), named, soup, mats)
  }
  let mat = -1
  for (const line of text.split("\n")) {
    const p = line.trim().split(/\s+/), k = p[0]
    if (k === "v") {
      v.push([+p[1], +p[2], +p[3]])
      vc.push(p.length >= 7 ? [+p[4], +p[5], +p[6]] : null)
      if (p.length >= 7) soup.coloured = true
    } else if (k === "vt") vt.push([+p[1], 1 - +p[2]])
    else if (k === "vn") vn.push([+p[1], +p[2], +p[3]])
    else if (k === "usemtl") mat = mats.get(p.slice(1).join(" ")) ?? -1
    else if (k === "f") {
      const corners = p.slice(1).map((s) => s.split("/").map((n, j) => {
        const i = parseInt(n)
        const len = [v, vt, vn][j].length
        return isNaN(i) ? -1 : i < 0 ? len + i : i - 1
      }))
      for (let i = 1; i + 1 < corners.length; i++) {
        const three = [corners[0], corners[i], corners[i + 1]]
        if (three.some((c) => !v[c[0]]) || soup.mats[mat]?.clear) continue
        const hasN = three.every((c) => vn[c[2]]), hasT = three.every((c) => vt[c[1]]), hasC = three.every((c) => vc[c[0]])
        soup.tri(three.flatMap((c) => v[c[0]]), hasN ? three.flatMap((c) => vn[c[2]]) : null,
          hasC ? three.flatMap((c) => vc[c[0]]) : null, hasT ? three.flatMap((c) => vt[c[1]]) : null, mat, hasN)
      }
    }
  }
  soup.vertices = v.length
  return soup
}

async function mtl(text, named, soup, mats) {
  let cur = null
  for (const line of text.split("\n")) {
    const p = line.trim().split(/\s+/)
    if (p[0] === "newmtl") {
      cur = { color: [0.8, 0.8, 0.8], tex: null, clear: false }
      mats.set(p.slice(1).join(" "), soup.mats.push(cur) - 1)
    } else if (cur && p[0] === "Kd") { if (!cur.tex) cur.color = [+p[1], +p[2], +p[3]]; soup.coloured = true }
    else if (cur && p[0] === "d") cur.clear = +p[1] < 0.5
    else if (cur && p[0] === "Tr" && !/(^|\n)\s*d\s/.test(text)) cur.clear = +p[1] > 0.5
    else if (cur && p[0] === "map_Kd") {
      // like Blender, a texture shows its own colours rather than being tinted
      const f = named.get(base(p[p.length - 1]))
      if (f) { cur.tex = await texture(f); cur.color = [1, 1, 1]; soup.coloured = true }
    }
  }
}

function stl(buf) {
  const soup = new Soup()
  const dv = new DataView(buf)
  const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0
  // most STL files stand on Z, so turn them to stand on Y like everything else
  const up = (x, y, z) => [x, z, -y]
  if (84 + n * 50 === buf.byteLength) {
    for (let t = 0; t < n; t++) {
      const at = 84 + t * 50 + 12, p = []
      for (let k = 0; k < 3; k++) p.push(...up(dv.getFloat32(at + k * 12, true), dv.getFloat32(at + k * 12 + 4, true), dv.getFloat32(at + k * 12 + 8, true)))
      soup.tri(p)
    }
  } else {
    const text = new TextDecoder().decode(buf)
    const v = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => up(+m[1], +m[2], +m[3]))
    for (let i = 0; i + 2 < v.length; i += 3) soup.tri([...v[i], ...v[i + 1], ...v[i + 2]])
  }
  soup.vertices = soup.P.length / 3
  return soup
}

// Spread dots over the surface (bigger triangles get more), then centre and size the model.
function mesh(name, soup) {
  const { P, N, C, UV, M, S, mats } = soup
  const T = P.length / 9
  if (!T) throw new Error("No surfaces were found in that model.")
  const area = new Float64Array(T)
  let total = 0
  for (let t = 0; t < T; t++) {
    const o = t * 9
    const a = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]]
    const b = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]]
    total += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2 || 0
    area[t] = total
  }
  if (!(total > 0)) throw new Error("That model has no surface area to draw.")

  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < P.length; i++) {
    const v = P[i]
    if (!isFinite(v)) continue
    lo[i % 3] = Math.min(lo[i % 3], v)
    hi[i % 3] = Math.max(hi[i % 3], v)
  }
  const k = 2 / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9)
  const mid = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2)
  const fitted = (x, y, z) => [(x - mid[0]) * k, 1.05 + (y - mid[1]) * k, (z - mid[2]) * k]

  const R = random(11)
  const points = new Float32Array(DOTS * 3), normals = new Float32Array(DOTS * 3)
  const colors = soup.coloured ? new Float32Array(DOTS * 3) : null
  const sides = new Uint8Array(DOTS)
  for (let d = 0; d < DOTS; d++) {
    const r = R() * total
    let a = 0, b = T - 1
    while (a < b) { const m = (a + b) >> 1; if (area[m] < r) a = m + 1; else b = m }
    const t = a, o = t * 9
    let u = R(), v = R()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const w = 1 - u - v
    const mix = (A, s) => w * A[o + s] + u * A[o + 3 + s] + v * A[o + 6 + s]
    points.set(fitted(mix(P, 0), mix(P, 1), mix(P, 2)), d * 3)
    sides[d] = S[t]
    let n
    if (N[o] === N[o]) n = [mix(N, 0), mix(N, 1), mix(N, 2)]
    else {
      const e = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], f = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]]
      n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    }
    const len = Math.hypot(...n) || 1
    normals.set(n.map((x) => x / len), d * 3)
    if (colors) {
      let c = C[o] === C[o] ? [mix(C, 0), mix(C, 1), mix(C, 2)] : [1, 1, 1]
      const mat = mats[M[t]]
      if (mat) {
        c = c.map((x, i) => x * mat.color[i])
        if (mat.tex) {
          const q = t * 6
          const tu = w * UV[q] + u * UV[q + 2] + v * UV[q + 4], tv = w * UV[q + 1] + u * UV[q + 3] + v * UV[q + 5]
          const { w: tw, h: th, px } = mat.tex
          const x = Math.floor((((tu % 1) + 1) % 1) * tw), y = Math.floor((((tv % 1) + 1) % 1) * th)
          const i = (Math.min(th - 1, y) * tw + Math.min(tw - 1, x)) * 4
          c = c.map((x, k) => (x * px[i + k]) / 255)
        }
        if (mat.glow) {
          let g = mat.glow
          if (mat.glowTex) {
            const q = t * 6
            const tu = w * UV[q] + u * UV[q + 2] + v * UV[q + 4], tv = w * UV[q + 1] + u * UV[q + 3] + v * UV[q + 5]
            const { w: tw, h: th, px } = mat.glowTex
            const i = (Math.min(th - 1, Math.floor((((tv % 1) + 1) % 1) * th)) * tw + Math.min(tw - 1, Math.floor((((tu % 1) + 1) % 1) * tw))) * 4
            g = g.map((x, k) => (x * px[i + k]) / 255)
          }
          c = c.map((x, k) => Math.min(1, x + g[k]))
        }
      }
      colors.set(c, d * 3)
    }
  }

  // a few thousand of the model's own corners, drawn first as faint points
  const step = Math.max(1, Math.floor(P.length / 3 / 2500))
  const corners = []
  for (let i = 0; i < P.length / 3; i += step) corners.push(...fitted(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]))

  // and the start of its real data, for the code panel
  const ids = new Map(), vertices = [], triangles = []
  for (let t = 0; t < Math.min(T, 1200); t++)
    for (let c = 0; c < 3; c++) {
      const p = fitted(P[t * 9 + c * 3], P[t * 9 + c * 3 + 1], P[t * 9 + c * 3 + 2])
      const key = p.map((x) => x.toFixed(3)).join()
      if (!ids.has(key)) { ids.set(key, vertices.length / 3); vertices.push(...p) }
      triangles.push(ids.get(key))
    }

  return {
    kind: "mesh", name, points, normals, colors, sides,
    corners: Float32Array.from(corners), vertices: soup.vertices, triangles: T,
    listing: { vertices, triangles },
  }
}
