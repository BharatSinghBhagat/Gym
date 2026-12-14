// One-command demo of Forge Gym:  npm run demo   (from forge-gym/)
//   local Postgres (PGlite) → Firebase Auth emulator → migrations → API → web (demo build) → seed → public link
// Everything is in memory and re-seeded on every start. Ctrl+C stops it all.
//   --no-tunnel   only http://localhost:4173 (and your Wi-Fi address), no public link

import { spawn } from "node:child_process"
import { chmodSync, createWriteStream, existsSync, mkdirSync } from "node:fs"
import net from "node:net"
import path from "node:path"

const here = import.meta.dirname
const root = path.resolve(here, "../..")
const apiDir = path.join(root, "apps/api")
const webDir = path.join(root, "apps/web")
const bin = (dir, name) => path.join(dir, "node_modules/.bin", name)
const logs = path.join(here, "logs")
mkdirSync(logs, { recursive: true })
const tunnel = !process.argv.includes("--no-tunnel")

const DB_URL = "postgres://postgres:postgres@127.0.0.1:5433/postgres"
const PROJECT = "demo-forge"
const children = []

function start(name, cmd, args, opts = {}) {
  const out = createWriteStream(path.join(logs, `${name}.log`))
  const child = spawn(cmd, args, { ...opts, env: { ...process.env, ...opts.env }, stdio: ["ignore", "pipe", "pipe"] })
  child.stdout.pipe(out)
  child.stderr.pipe(out)
  children.push(child)
  child.on("exit", (code) => { if (!stopping && code) console.error(`✗ ${name} exited (${code}) — see tools/demo/logs/${name}.log`) })
  return child
}
function run(name, cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const c = start(name, cmd, args, opts)
    c.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${name} failed — see tools/demo/logs/${name}.log`))))
  })
}
const waitPort = (port, timeout = 90_000) =>
  new Promise((resolve, reject) => {
    const t0 = Date.now()
    const tryOnce = () => {
      const s = net.connect(port, "127.0.0.1")
      s.on("connect", () => { s.end(); resolve() })
      s.on("error", () => (Date.now() - t0 > timeout ? reject(new Error(`port ${port} never opened`)) : setTimeout(tryOnce, 400)))
    }
    tryOnce()
  })
const portFree = (port) =>
  new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1")
    s.on("connect", () => { s.end(); resolve(false) })
    s.on("error", () => resolve(true))
  })

let stopping = false
function stop() {
  if (stopping) return
  stopping = true
  console.log("\nStopping demo…")
  for (const c of children.reverse()) c.kill("SIGTERM")
  setTimeout(() => process.exit(0), 1500)
}
process.on("SIGINT", stop)
process.on("SIGTERM", stop)

async function ensureCloudflared() {
  const file = path.join(here, "bin/cloudflared")
  if (existsSync(file)) return file
  mkdirSync(path.dirname(file), { recursive: true })
  const arch = process.arch === "arm64" ? "arm64" : "amd64"
  console.log("• Downloading cloudflared (one time)…")
  const res = await fetch(`https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${arch}`)
  if (!res.ok) throw new Error(`cloudflared download failed: ${res.status}`)
  const { writeFile } = await import("node:fs/promises")
  await writeFile(file, Buffer.from(await res.arrayBuffer()))
  chmodSync(file, 0o755)
  return file
}

async function main() {
  for (const port of [5433, 9099, 3000, 4173])
    if (!(await portFree(port))) throw new Error(`Port ${port} is already in use — stop whatever is using it (maybe a previous demo) and retry.`)

  console.log("• Starting local Postgres (PGlite)…")
  start("postgres", bin(here, "pglite-server"), ["--port=5433", "--max-connections=1"])
  await waitPort(5433)

  console.log("• Starting Firebase Auth emulator…")
  start("auth-emulator", bin(here, "firebase"), ["emulators:start", "--only", "auth", "--project", PROJECT], { cwd: here })
  await waitPort(9099)

  console.log("• Creating tables…")
  await run("migrate", bin(apiDir, "drizzle-kit"), ["migrate"], { cwd: apiDir, env: { DATABASE_URL: DB_URL, DATABASE_URL_DIRECT: DB_URL } })

  console.log("• Building + starting API…")
  await run("api-build", bin(apiDir, "nest"), ["build"], { cwd: apiDir })
  start("api", process.execPath, ["dist/main.js"], {
    cwd: apiDir,
    env: { DATABASE_URL: DB_URL, DATABASE_POOL_MAX: "1", FIREBASE_PROJECT_ID: PROJECT, FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", PORT: "3000", NODE_ENV: "development" },
  })
  await waitPort(3000)

  console.log("• Building web app (demo mode)…")
  const webOut = path.join(here, "web-dist")
  await run("web-build", bin(webDir, "vite"), ["build", "--outDir", webOut, "--emptyOutDir"], {
    cwd: webDir,
    env: {
      VITE_FIREBASE_API_KEY: "demo-api-key",
      VITE_FIREBASE_AUTH_DOMAIN: `${PROJECT}.firebaseapp.com`,
      VITE_FIREBASE_PROJECT_ID: PROJECT,
      VITE_FIREBASE_APP_ID: "1:000000000000:web:demo",
      VITE_FIREBASE_AUTH_EMULATOR_HOST: "same-origin",
      VITE_API_URL: "/api",
    },
  })
  start("web", bin(webDir, "vite"), ["preview", "--outDir", webOut, "--port", "4173", "--strictPort"], { cwd: webDir })
  await waitPort(4173)

  console.log("• Seeding sample gym…")
  await run("seed", process.execPath, [path.join(here, "seed.mjs")])
  const { readFileSync } = await import("node:fs")
  console.log("  " + readFileSync(path.join(logs, "seed.log"), "utf8").trim())

  let url = "http://localhost:4173"
  if (tunnel) {
    console.log("• Opening public link…")
    const cf = await ensureCloudflared()
    const t = start("tunnel", cf, ["tunnel", "--no-autoupdate", "--url", "http://localhost:4173"])
    url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("tunnel URL not received — see tools/demo/logs/tunnel.log")), 60_000)
      t.stderr.on("data", (b) => {
        const m = String(b).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
        if (m) { clearTimeout(timer); resolve(m[0]) }
      })
    })
  }

  console.log(`
────────────────────────────────────────────────────────────
  Alpha Fitness Club demo is live:  ${url}

  Owner login   ${url}/login?role=owner   phone 63958 53998
  Member login  ${url}/login              phone 98111 11111
  (Demo mode: the OTP is shown on the login screen — tap it to fill.)

  Sample data only, reset on every start. Keep this terminal open; Ctrl+C to stop.
────────────────────────────────────────────────────────────`)
}

main().catch((e) => {
  console.error(`\n✗ ${e.message}`)
  stop()
})
