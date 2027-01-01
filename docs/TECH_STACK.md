# Tech stack

What the site uses today, taken from the code. Last checked 28 December 2026.

## App

| Tool | What it does here | Where |
|------|-------------------|-------|
| Next.js 16 (App Router), React 19 | Pages and API routes | `src/app/` |
| TypeScript | Language | |
| Zod | Checks request input | `src/app/api/`, `src/modules/` |

## Database and auth

| Tool | What it does here | Where |
|------|-------------------|-------|
| Supabase | Hosted PostgreSQL only. The app connects through the transaction pooler (port 6543), migrations through port 5432. | `prisma.config.ts`, `.env.example` |
| Prisma 7 (`@prisma/adapter-pg`) | Database schema, migrations and queries | `prisma/`, `src/lib/db.ts` |
| Better Auth | Email and password sign-in and sessions, stored in our own database. Sign-up goes through `/api/signup`, which checks the email domain. Disabled accounts cannot sign in. | `src/lib/auth.ts` |

## Files and notifications

| Tool | What it does here | Where |
|------|-------------------|-------|
| Cloudflare R2 (through `aws4fetch`) | Topic attachments and signed forms. Off unless the `R2_*` variables are set. | `src/modules/files/storage.ts` |
| Web Push (`web-push`, service worker) | Browser notifications. Off unless the `VAPID_*` variables are set. | `src/modules/notifications/send.ts`, `public/sw.js` |
| Resend (plain HTTP call) | Email. **Written but switched off** (`EMAIL_ENABLED` is not `true`). | `src/modules/notifications/send.ts` |

## Live updates

No realtime service. The browser polls:

- Chat asks for new messages every 4 seconds (`src/components/topics/chat.tsx`).
- The student home, topics and reviews pages and the mentor's team page reload their data when you return to the tab, and every 30 seconds (the home page only while an answer is expected) (`src/components/auto-refresh.tsx`).

## UI

| Tool | What it does here |
|------|-------------------|
| Tailwind CSS 4, `tw-animate-css` | Styling |
| shadcn/ui on Base UI | Buttons, inputs, dialogs, toasts |
| Motion | Animations |
| Lucide | Icons |
| Inter Tight, Instrument Serif (`next/font/google`) | Fonts |

## Hosting and scheduled jobs

Configured for Vercel in `vercel.json`: region `bom1` (Mumbai) and one daily cron at 02:30 UTC (08:00 IST). It calls `/api/cron/daily` to apply missed deadlines and send reminders, and needs `CRON_SECRET`.

## Testing

| Tool | What it does here | Where |
|------|-------------------|-------|
| Vitest | Unit and integration tests, on a separate test schema | `tests/` |
| Playwright | End-to-end browser tests | `e2e/` |

## Links, not integrations

Teams can paste a Google Meet (or any web) link and a GitHub repository link. The site stores them and calls neither service's API.

## Not used

- **Redis** (Vercel, Upstash or other)
- **Supabase Realtime**: only mentioned in code comments as a later option
- **Supabase Auth**: Better Auth does this
- **Supabase Storage**: Cloudflare R2 does this
