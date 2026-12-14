import { firebaseAuth, firebaseConfigured } from "./firebase"

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api"
const GYM_KEY = "forge-gym-id"

export class ApiError extends Error {
  status: number
  details?: string[]
  constructor(status: number, message: string, details?: string[]) {
    super(message)
    this.status = status
    this.details = details
  }
}

export const gymSelection = {
  get: () => { try { return localStorage.getItem(GYM_KEY) ?? undefined } catch { return undefined } },
  set: (id?: string) => { try { if (id) localStorage.setItem(GYM_KEY, id); else localStorage.removeItem(GYM_KEY) } catch { /* ignore */ } },
}

async function authHeaders(base?: HeadersInit) {
  const headers = new Headers(base)
  if (firebaseConfigured) {
    const user = firebaseAuth().currentUser
    if (user) headers.set("Authorization", `Bearer ${await user.getIdToken()}`)
  }
  const gym = gymSelection.get()
  if (gym) headers.set("X-Gym-Id", gym)
  return headers
}

/** Authenticated binary download (payment screenshots). */
export async function apiBlob(path: string): Promise<Blob> {
  const res = await fetch(`${BASE}${path}`, { headers: await authHeaders() }).catch(() => { throw new ApiError(0, "Can't reach the server. Is the API running?") })
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? "Screenshot not found" : "Couldn't load the screenshot")
  return res.blob()
}

/** Fetch wrapper: attaches the Firebase ID token (auto-refreshed) and the chosen gym. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = await authHeaders(init.headers)
  let body = init.body
  if (init.json !== undefined) {
    headers.set("Content-Type", "application/json")
    body = JSON.stringify(init.json)
  }

  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers, body })
  } catch {
    throw new ApiError(0, "Can't reach the server. Is the API running?")
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => undefined)
  if (!res.ok) {
    const msg = data?.message
    const list = Array.isArray(msg) ? msg.map(String) : undefined
    // "phone: Enter a valid…" → "Enter a valid…"
    const text = list ? list.map((m) => m.replace(/^[\w.]+: /, "")).join(" · ") : typeof msg === "string" ? msg : res.statusText
    throw new ApiError(res.status, text || "Something went wrong", list)
  }
  return data as T
}

export const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, String(v)) })
  const s = p.toString()
  return s ? `?${s}` : ""
}
