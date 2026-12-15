// Draws every frame in order and encodes it to MP4, all inside the visitor's browser.
// It lives in a worker so the browser does not slow it down in a hidden tab.
import { makeFilm, W, H, FPS } from "../engine/film.js"
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioSampleSource, AudioSample, canEncodeVideo, canEncodeAudio } from "../vendor/mediabunny/mediabunny.js"

const FONTS = [
  ["JetBrains Mono", "jetbrains-mono-400", "400"],
  ["JetBrains Mono", "jetbrains-mono-700", "700"],
  ["Geist", "geist", "100 900"],
]
const VIDEO = {
  codec: "avc", bitrate: 16e6,
  // Safari labels its video "full range" when it is not, which turns black into grey, so state it ourselves
  onEncodedPacket: (_, meta) => {
    if (meta?.decoderConfig) meta.decoderConfig.colorSpace = { primaries: "bt709", transfer: "iec61966-2-1", matrix: "bt709", fullRange: false }
  },
}
const AUDIO = { codec: "aac", bitrate: 192e3 }

let cancelled = false
onmessage = async ({ data }) => {
  if (data === "cancel") { cancelled = true; return }
  const { file, source, engineSource, choice, sound } = data
  let output
  try {
    if (!(await canEncodeVideo("avc", { width: W, height: H, bitrate: VIDEO.bitrate })))
      throw new Error("This browser cannot make MP4 videos. Please try the latest Chrome, Edge or Safari.")
    const hear = sound && (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: sound.rate, bitrate: AUDIO.bitrate }))

    for (const [family, f, weight] of FONTS) {
      const face = new FontFace(family, `url(${new URL(`../fonts/${f}.woff2`, import.meta.url)})`, { weight })
      self.fonts.add(await face.load())
    }
    const m = await import(`../scenes/${file}`)
    const film = makeFilm({ info: m.info, build: m.build, listing: m.listing, source }, engineSource, choice)
    const canvas = new OffscreenCanvas(W, H)
    const ctx = canvas.getContext("2d", { alpha: false })

    output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() })
    const video = new CanvasSource(canvas, VIDEO)
    output.addVideoTrack(video, { frameRate: FPS })
    const audio = hear && new AudioSampleSource(AUDIO)
    if (audio) output.addAudioTrack(audio)
    await output.start()

    for (let i = 0; i < film.frames && !cancelled; i++) {
      film.frame(ctx, i / FPS)
      await video.add(i / FPS, 1 / FPS)
      if (audio && i % FPS === 0) await addSecond(audio, sound, i / FPS)
      if (i % 6 === 0) {
        const picture = await createImageBitmap(canvas)
        postMessage({ progress: i, of: film.frames, picture }, [picture])
      }
    }
    if (cancelled) {
      await output.cancel()
      return postMessage({ cancelled: true })
    }
    await output.finalize()
    postMessage({ done: new Blob([output.target.buffer], { type: "video/mp4" }), silent: !!sound && !hear })
  } catch (e) {
    await output?.cancel().catch(() => {})
    postMessage({ error: e.message })
  }
}

// hand over one second of sound at a time, left channel then right
async function addSecond(audio, { left, right, rate }, second) {
  const from = second * rate, to = Math.min(left.length, from + rate)
  if (to <= from) return
  const data = new Float32Array((to - from) * 2)
  data.set(left.subarray(from, to), 0)
  data.set(right.subarray(from, to), to - from)
  const sample = new AudioSample({ data, format: "f32-planar", numberOfChannels: 2, sampleRate: rate, timestamp: second })
  await audio.add(sample)
  sample.close()
}
