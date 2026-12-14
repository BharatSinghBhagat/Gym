import { defineConfig } from 'drizzle-kit';

// Migrations use the DIRECT (non-pooled) Neon connection; the app uses the pooled one.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL! },
});
