# Forge Gym

Gym management web app: a premium public website, an owner workspace and a member portal.

```
forge-gym/
├─ apps/web   React 19 + Vite + Tailwind + shadcn/ui (website, owner app, member portal)
├─ apps/api   NestJS 12 + Drizzle + PostgreSQL (Neon) + Firebase Auth token verification
└─ docs/      Milestone notes: M1.md (architecture, ERD, permissions, API, tests)
```

## Quick start

```bash
npm run install:all
cp apps/api/.env.example apps/api/.env          # Neon URLs + FIREBASE_PROJECT_ID
cp apps/web/.env.example apps/web/.env.local    # Firebase web config
npm run db:migrate
npm run dev:api    # :3000  (Swagger: http://localhost:3000/api/docs)
npm run dev:web    # :5173  (proxies /api to :3000)
npm test           # API unit + e2e tests (no external services needed)
```

Milestone status: **M1 complete** (auth, gyms, roles, plans, members, memberships). Payments (M2) and WhatsApp (M3) screens are previews with sample data. See [docs/M1.md](docs/M1.md).
