# Forge Fitness Club: website and gym management UI

A premium, responsive React front end for the **Gym Management Web App PRD**:

- **Public website** (`/`): hero, programs, membership plans (read live from the owner's plans), coaches, gallery with lightbox, testimonials, contact form, and WhatsApp CTAs.
- **Login** (`/login`): mobile OTP + Google UI (demo OTP `123456`), with member and owner roles.
- **Owner app** (`/owner`): dashboard with clickable KPI cards, Members grid, Payment approvals, Expiry tracker, Plans, WhatsApp reminders and logs, Settings.
- **Member portal** (`/member`): membership card, payment submission with proof upload, history, profile.

Two switchable themes: **Dark & Bold** (electric lime, condensed caps) and **Black & Gold** (champagne gold, serif). The choice is remembered per browser.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Stack

React 19 · Vite · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · Motion · TanStack Table · Recharts · Lucide · date-fns · Sonner

## Rebrand / customise

| What | Where |
| --- | --- |
| Gym name, tagline, phone, WhatsApp, address, hours, stats | `src/config/brand.ts` |
| Photos (Unsplash, free licence) | `public/images/*.jpg`: replace files keeping the same names |
| Theme colours and fonts | `src/index.css` (`[data-theme="bold"]` / `[data-theme="luxe"]`) |
| Coaches, programs, testimonials copy | `src/components/site/Sections*.tsx` |

## How the demo data works

`src/lib/store.tsx` is an in-memory store seeded by `src/data/seed.ts` (68 members with dates generated relative to today). It implements the PRD business rules so the UI behaves realistically:

- Memberships store a **snapshot** of plan name, fee and duration; editing a plan never changes existing memberships.
- Status (Upcoming / Active / Expired) is **derived from dates**; the end date is inclusive.
- Payment approval is **idempotent** and never extends a membership unless the owner confirms the renewal dates.
- Rejection **requires a reason**; only approved payments count towards revenue.
- WhatsApp messages are queued only for **opted-in** members, deduplicated by idempotency key; failed transient sends can be retried.
- Grid filters, sorting and paging live in the **URL**, so they persist across navigation and can be shared.

Changes reset on page reload. To go to production, replace the store functions with calls to the NestJS API (`GET /members?search=&page=&limit=`, `POST /payments/:id/approve`, …). The UI components already expect server-side filtered and paginated data. Authorisation, tenant isolation and WhatsApp credentials must live on the backend (PRD §11).

## Deploy

Static hosting (Cloudflare Pages, Netlify, Vercel). `public/_redirects` provides the SPA fallback.
