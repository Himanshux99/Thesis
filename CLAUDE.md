# Project Hub

Final-year project management site: teams, mentor allocation, topic approval, two reviews and a final review.

- Plan and milestones: `docs/PLAN.md` (tick a box only when its checks pass)
- Requirements: `Project Hub — PRD & Technical Design.md`, `Decision Docs/`

## Commands
Copy `.env.example` to `.env` and fill it in first.

```bash
npm install                 # also generates the Prisma client
npx prisma migrate deploy   # apply migrations; the only migration command allowed on real data
npx prisma db seed          # placeholder accounts; dev database only
npm run dev
npm run build
npm test                    # Vitest, on TEST_DATABASE_URL
npx playwright test         # end to end: builds, serves on port 3100
npx prisma migrate dev      # create a migration; dev database only
```

## Database safety
- No Docker. PostgreSQL is hosted; credentials go in `.env` (git-ignored), with `.env.example` committed.
- Tests and development use a separate database or schema from real data. Test setup must refuse to run if its URL matches the app's.
- Never run `migrate dev`, `migrate reset` or `db seed` against real data.

## Stack
Next.js, TypeScript, Prisma, PostgreSQL (Supabase), Better Auth, shadcn/ui, Tailwind, Zod, Vitest, Playwright.

## Decisions (these override the PRD and notes; otherwise the PRD wins)
- Email is off for now; sign-up is email and password, `@vit.edu.in` only, with division and roll number. Addresses must be verified before real students use it.
- Capacity limits mentor accepts only. Admin manual matches may exceed it.
- The admin sets the number of rounds and each deadline.
- A missed deadline auto-rejects. A rejected team goes to its next mentor at once, expiring at the next round's deadline.
- Rejected in the last round: manual matching.
- Incomplete teams (under 3 members or unlocked) need super admin approval.
- Leftover students: admin creates teams by branch and division, or generates random teams preferring the same division and branch.
- Mobile responsive throughout.
- A cycle is a batch; several can be open. Never assume one active cycle per department: use the viewer's selected batch, or the team's own `cycleId`.
- Students and mentors read earlier batches; promotion never changes old teams or marks.

Other defaults are in `docs/PLAN.md`.
