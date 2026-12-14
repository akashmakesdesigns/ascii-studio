// Serves this folder on this computer. Any static web host does the same job online.
import http from "node:http"
import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 4420
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain" }

http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://localhost")
    const file = path.normalize(path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : decodeURIComponent(pathname)))
    if (!file.startsWith(ROOT + path.sep) || !(await stat(file)).isFile()) throw 0
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" })
    createReadStream(file).pipe(res)
  } catch { res.writeHead(404).end("Not found") }
}).listen(PORT, "127.0.0.1", () => console.log(`ASCII Studio: http://localhost:${PORT}`))
  .on("error", (e) => {
    console.log(e.code === "EADDRINUSE" ? `ASCII Studio is already open: http://localhost:${PORT}` : e.message)
    process.exit(e.code === "EADDRINUSE" ? 0 : 1)
  })
