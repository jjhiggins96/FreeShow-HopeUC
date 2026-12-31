// Draws the ready-made backgrounds & effects of the Visuals page (public/visuals).
// Only needed after changing shaders.mjs. Requires ffmpeg and Chromium (its path in CHROMIUM_PATH, if it isn't Playwright's).
//
// node scripts/visuals/render.mjs                    everything
// node scripts/visuals/render.mjs "Aurora" "Dust"    some of them
// node scripts/visuals/render.mjs --stills <folder>  four pictures of each instead

import { spawn } from "child_process"
import { once } from "events"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { chromium } from "playwright"
import { effects, getSource, shaders } from "./shaders.mjs"

const WIDTH = 1920
const HEIGHT = 1080
const FPS = 30
const SECONDS = 12
const FRAMES = FPS * SECONDS

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const args = process.argv.slice(2)
const stills = args[0] === "--stills" ? args.splice(0, 2)[1] : ""

const all = [...Object.entries(shaders).map(([name, code]) => ({ name, code, folder: "backgrounds" })), ...Object.entries(effects).map(([name, code]) => ({ name, code, folder: "effects" }))]
const queue = args.length ? all.filter((a) => args.includes(a.name)) : all

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })

async function open(code, width, height) {
    const page = await browser.newPage()
    await page.setContent("<canvas></canvas>")
    await page.evaluate(
        ({ source, width, height }) => {
            const canvas = Object.assign(document.querySelector("canvas"), { width, height })
            const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false })
            const program = gl.createProgram()
            for (const [type, text] of [
                [gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1); }"],
                [gl.FRAGMENT_SHADER, source]
            ]) {
                const shader = gl.createShader(type)
                gl.shaderSource(shader, text)
                gl.compileShader(shader)
                if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
                gl.attachShader(program, shader)
            }
            gl.linkProgram(program)
            gl.useProgram(program)
            gl.uniform2f(gl.getUniformLocation(program, "R"), width, height)
            window.draw = (time) => {
                gl.uniform1f(gl.getUniformLocation(program, "T"), time)
                gl.drawArrays(gl.TRIANGLES, 0, 3)
                return canvas.toDataURL("image/jpeg", 0.98).split(",")[1]
            }
        },
        { source: getSource(code), width, height }
    )
    return page
}

async function render({ name, code, folder }) {
    const start = Date.now()
    if (stills) {
        fs.mkdirSync(stills, { recursive: true })
        const page = await open(code, 640, 360)
        for (const [i, time] of [0, 0.25, 0.5, 0.75].entries()) fs.writeFileSync(path.join(stills, `${name.replaceAll(" ", "-")}-${i}.jpg`), Buffer.from(await page.evaluate((t) => window.draw(t), time), "base64"))
        await page.close()
        return
    }

    const page = await open(code, WIDTH, HEIGHT)
    const output = path.join(root, "public/visuals", folder, `${name}.mp4`)
    fs.mkdirSync(path.dirname(output), { recursive: true })
    const color = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]
    const ffmpeg = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", `${FPS}`, "-i", "-", "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-maxrate", "6M", "-bufsize", "12M", "-x264-params", "aq-mode=3", "-g", "60", ...color, "-movflags", "+faststart", output], { stdio: ["pipe", "inherit", "inherit"] })
    for (let i = 0; i < FRAMES; i++) {
        const frame = Buffer.from(await page.evaluate((t) => window.draw(t), i / FRAMES), "base64")
        if (!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin, "drain")
    }
    ffmpeg.stdin.end()
    const [exitCode] = await once(ffmpeg, "close")
    if (exitCode) throw new Error(`ffmpeg failed: ${name}`)
    await page.close()
    console.log(`${name}: ${(fs.statSync(output).size / 1e6).toFixed(1)} MB, ${Math.round((Date.now() - start) / 1000)} s`)
}

for (const item of queue) await render(item).catch((err) => (console.error(item.name, String(err).slice(0, 600)), (process.exitCode = 1)))
await browser.close()
