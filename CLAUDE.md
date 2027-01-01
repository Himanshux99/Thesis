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
npx tsx prisma/simulate.ts  # wipe and reseed the switcher's testing copies (<schema>_sim_<stage>); rerun after a new migration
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
- Students see no mentor accept, decline or expiry until the last round's deadline passes or the admin ends allocation (`Cycle.resultsHeldSince`). Answering every request early, or withdrawing, shows nothing.
- Incomplete teams (under 3 members or unlocked) need super admin approval.
- Leftover students: admin creates teams by branch and division, or generates random teams preferring the same division and branch.
- A mentor approves one topic per team, and can undo a mistaken approval until the team submits a review. The signed form then moves to project files.
- One admin runs several branches in the same batch. Each batch has its own branch and division table; students pick both.
- Remove and delete actions are red (`variant="danger"`), never a bordered button. Removing one item from a list shows a dustbin icon (`icon` on `ApiForm`, or `Trash2Icon`) with an accessible name; bigger actions (delete team, account, form) keep red text.
- Mobile responsive throughout.
- A cycle is a batch; several can be open. Never assume one active cycle per department: use the viewer's selected batch, or the team's own `cycleId`.
- Students and mentors read earlier batches; promotion never changes old teams or marks.
- Each batch has its own domains, and mentor expertise is per batch. A new batch copies both from the one on screen.
- The admin imports students and mentors from CSV into the batch on screen. A mentor is "in a batch" when published for it (`CycleMentor`). Import never changes an existing account; it only adds an existing mentor to the batch.
- An imported account's first password is two letters of the first name, two of the last, then day and month of birth (`ASPA2111`), so it must be changed at first login. Birth dates are not stored.
- The admin can change anyone's batch or role unless records would break: a student in a team stays in its batch, a role does not change across team or mentoring history, and a batch that started allocating keeps its mentors.

Other defaults are in `docs/PLAN.md`.
