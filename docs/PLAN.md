# Project Hub: plan

## Context
Project Hub rebuilds the old final-year project site: teams, mentor allocation, topic approval, two reviews and a final review. This is a greenfield build. There is no fixed go-live date, so work is ordered by dependency.

Sources: `Project Hub — PRD & Technical Design.md` and `Decision Docs/`. Decisions below override them where they differ.

## Decisions
- shadcn/ui + Tailwind, Prisma. Start on placeholder data with email off.
- The PRD wins over the older notes.
- Capacity limits mentor accepts only; admin manual matches may exceed it.
- The admin sets the number of allocation rounds and each deadline.
- A mentor who misses a deadline auto-rejects. A rejected team reaches its next mentor at once, with until the **next** round's deadline.
- A team rejected in the last round goes to manual matching (the admin can add a round before it closes).
- Incomplete teams are marked and need super admin approval.
- Leftover students: the admin creates teams by hand from a list filtered by branch and division, or generates random teams that prefer the same division and branch.
- Division and roll number are collected at sign-up. Sign-up is email and password.
- No Docker. The app uses a hosted PostgreSQL database with credentials in `.env`.
- The database is the owner's Supabase project; app and tests use separate non-public schemas.
- M1 enforces a fixed capacity of 3 on accept (configurable in M3).
- Team codes are 6 random capitals and digits without O, 0, I or 1; typed case is ignored.
- A mentor who already has 3 teams cannot be picked.
- Topics, files and chat are open to the team's members, the mentor who accepted it and the department's admin, who can act as any team's mentor (decide topics and requests, comment, mark, remove a match).
- A topic is editable while pending or sent back; a rejected one is frozen. Once one is approved, no topic changes. The mentor can still decide after the form closes.
- Stopping the topic form overrides approved extensions. The form deadline does not apply to the signed form or GitHub link.
- Chat polls every 4 seconds (the PRD's fallback) until Supabase Realtime keys exist.
- A cycle is a batch ("Third year 2027-28"); a department can have several open. Admins and mentors switch between them.
- Mentor capacity is per batch. Domains and the branch and division table are per batch.
- Students are in one batch at a time. The admin promotes a whole batch into another, which closes the first. Students and mentors can read earlier batches but not change them.
- After the formation deadline students cannot create, join, leave, invite or lock. The admin approves or creates teams.
- A leader whose team was locked without domains (approved or admin-made) may still choose them once.
- Domains, divisions and minimum domains are per cycle; a new batch copies the domains and mentor expertise of the one on screen.
- Evaluation choices (category, project type, domain, grade, nature) are suggestions taken from the old site; other wording is accepted.
- Final Review follows Review 2 and is marked the same way. Its categories start as a copy of Review 2's.
- A submitted review stays editable until the mentor completes it. The mentor can also comment without sending it back.
- Removing a match sends the team to its next choice if a round is open, else to manual matching. Withdrawing the mentor form keeps rankings and matches; deleting it removes both.
- Each team has a general chat plus one discussion per topic and per review. Project files: 5 per team, ZIP and RAR allowed.
- The mentor may correct marks after completing a review (audited). Categories are fixed once marks exist.
- Push uses standard Web Push with VAPID keys instead of the Firebase SDK (Chrome still delivers it through Google's service).

## Defaults for open points
Change any of these before the milestone that uses it.

| # | Issue | Default |
|---|---|---|
| 1 | No minimum team size | Incomplete = under 3 members or unlocked at the deadline |
| 2 | "Branch" vs department: teams cannot cross departments | A batch holds several branches, run by one admin; a student picks branch and division |
| 3 | Divisions and roll number format not defined | Admin ticks divisions per branch in each batch; roll number unique per cycle |
| 4 | Group ID format ("IT10") | Department code + sequence, assigned at lock |
| 5 | Mentor accepting a second-choice team while first-choice ones are pending | Allowed |
| 6 | Fewer published mentors than N | Ranking cannot open until published >= N |
| 7 | Team has not ranked mentors when allocation starts | Goes to manual matching |
| 8 | Mentor fills their last slot | Their other pending requests are rejected automatically |
| 9 | Can a mentor undo an accept or reject? | No |
| 10 | One role per user, but a super admin may also be a mentor | One account can hold both |
| 11 | No email, so no password reset or verification; anyone can claim a `@vit.edu.in` address | Admin sets temporary passwords and can disable accounts. **Verify addresses before real students use it** |
| 12 | Who creates departments, cycles and the first super admin | Seed script for departments and admins; admin creates cycles |
| 13 | Services mentions "join requests"; PRD has only code, link, invite | Code and link join immediately |
| 14 | No notifications listed for a new request to a mentor, or an extension decision | In-app only |
| 15 | PRD data model has no rounds table | Add one |
| 16 | PRD says capacity is "never exceeded" but allows admin override | Enforce in the accept transaction, not as a DB constraint |

### Still missing, not blocking yet
- Options for "quality grade" and "nature of project".
- Notification events for topic approvals and review rejections.
- The PRD diagrams (placeholders only) and the Old Website Feature Doc.
- Real departments, domains and mentors; an email sending domain; whether Vercel Hobby permits this use.

## Tech stack
Fixed: Next.js on Vercel, PostgreSQL (Supabase), Better Auth, Prisma, shadcn/ui, Tailwind, R2, Supabase Realtime, FCM, Resend, Vercel Cron and Queues, Upstash, Sentry, Pino, Better Stack.

Added: TypeScript, Zod (schema validation that rejects unknown fields), Vitest (rules), Playwright (flows, including phone width).

R2, Queues, Redis, FCM and monitoring arrive with the milestone that first needs them. Check current Next.js, Prisma and Better Auth docs at build time.

## Structure
- `prisma/schema.prisma`, `prisma/seed.ts`: tables added per milestone.
- `src/modules/<service>/`: one folder per PRD service, created when first needed.
- `src/app/(student|mentor|admin)/`: pages per role. `src/app/api/`: routes.
- `src/modules/auth/guard.ts`: the single role/department/cycle check used by every route.

**Every milestone also requires:** `npm run build` and tests pass, pages work at phone width, and each new API has a test that a wrong role or department is refused.

## Milestones

### MVP

- [x] **M1. Thin end-to-end slice**
  - Goal: seeded users log in; a student creates a team, a second joins by code, the leader locks and picks one mentor, the mentor accepts, both see the pairing. No admin UI, rounds or email.
  - Files: `.env.example`, `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/{db,auth}.ts`, `src/modules/{auth,teams,allocation}/`, student and mentor pages.
  - Checks: one Playwright test runs the whole flow; a fifth member is refused; an unlocked team cannot pick a mentor.

- [x] **M2. Accounts and roles**
  - Goal: sign-up with division and roll number (`@vit.edu.in` only, checked on the server), seeded super admin, admin creates and disables mentors and resets passwords.
  - Files: `src/modules/users/`, sign-up page, admin user pages, `guard.ts`.
  - Checks: other domains are refused; an admin cannot see another department; disabled users cannot log in.

- [x] **M3. Cycle settings**
  - Goal: admin creates a cycle and sets formation deadline, domains, divisions, published mentors, N, capacity and rounds. Audit log added.
  - Files: `src/modules/workflow/`, `src/modules/audit/`, admin settings pages.
  - Checks: round deadlines must increase; every change is audited; two cycles' data stays separate.

- [x] **M4. Full team rules**
  - Goal: join link, invites, leave, leader handover, delete, domain selection, lock, group ID.
  - Files: `src/modules/teams/`, team pages.
  - Checks: everything is frozen after lock; one team per student per cycle; concurrent joins never exceed 4; lock needs the minimum domains.

- [x] **M5. Formation deadline**
  - Goal: incomplete teams flagged and approved by admin; unteamed list filtered by branch and division; manual team creation; random generation with preview.
  - Files: `src/modules/teams/{deadline,random}.ts`, admin team pages.
  - Checks: nothing is created before confirm; random teams keep divisions together where numbers allow; no student is in two teams.

- [x] **M6. Ranking and allocation rounds**
  - Goal: leader ranks N mentors; rounds run with accept, reject and expiry.
  - Files: `src/modules/allocation/{rounds,accept,advance}.ts`, ranking page, mentor inbox, cron route.
  - Rules: a rejection in round k sends the team to its next mentor with a free slot, expiring at the round k+1 deadline. No next mentor or round means the manual list.
  - Expiry: `advanceExpired(cycle)`, safe to repeat, runs before allocation reads and writes, with daily cron as backup (Hobby cron is once a day). It uses the deadline, not the current time, as the event time.
  - Concurrency: lock the cycle row per transaction, so one change touching several mentors cannot deadlock (differs from the PRD's mentor-row lock).
  - Checks: concurrent accepts never exceed capacity; a last-day rejection gets the full next round; full mentors are skipped; missed rounds catch up; running expiry twice changes nothing.

- [x] **M7. Manual matching**
  - Goal: unmatched list; admin pairs any unmatched team with any mentor.
  - Files: `src/modules/allocation/manual.ts`, admin matching page.
  - Checks: over-capacity allowed; pending request cancelled; accepted pairs cannot be changed; audited.

- [x] **M8. Notifications**
  - Goal: in-app notifications for MVP events; email templates behind an off switch.
  - Files: `src/modules/notifications/`, notification menu.
  - Checks: each event reaches the right people; nothing is sent while email is off; a send failure does not undo the action.

- [ ] **M9. Deploy and MVP gate**
  - Goal: run on Vercel and Supabase with health checks.
  - Files: `src/app/api/health/{live,ready}/`, deploy config.
  - Checks: 20 teams and 6 mentors all end matched with no database edit. Capacity 3 gives only 18 slots, so this includes manual over-capacity matches.
  - Health routes, daily cron (`vercel.json`) and the 20-team gate test are done. **Open:** deploy to Vercel with the variables in `.env.example`, run `npx prisma migrate deploy` against that database, and check `/api/health/ready`.
  - Before real students: sending domain and address verification (point 11).

### v1.1

- [x] **M10. Topics**
  - Goal: topic submission, review, edit log, GitHub link.
  - Files: `src/modules/topics/`
  - Checks: only one approved topic per team; every edit is logged.
- [ ] **M11. Files**
  - Goal: uploads to R2 and the signed approval form.
  - Files: `src/modules/files/`
  - Checks: over 10 MB, over 5 files or wrong type refused; outsiders cannot download.
  - Built and tested against a stand-in for R2. **Open:** add the R2 keys (`.env.example`), a bucket CORS rule for PUT, and try one real upload. File type is checked by name and declared type, not content.
- [ ] **M12. Chat**
  - Goal: team and mentor chat.
  - Files: `src/modules/chat/`
  - Checks: messages arrive live; outsiders cannot subscribe.
  - Built with polling; earlier cycles' chats are readable. **Open:** Supabase Realtime, if 4 seconds is not live enough.
- [x] **M13. Deadlines and extensions**
  - Goal: forms lock; leader requests an extension; admin decides.
  - Files: `src/modules/workflow/extensions.ts`
  - Checks: the form locks on time; approval reopens it for that team only.

### v1.2

- [x] **M14. Review 1 submission**
  - Goal: contributions, submit, reject and resubmit.
  - Files: `src/modules/reviews/`
  - Checks: only the leader submits, with all entries and the percentage set.
- [x] **M15. Evaluation**
  - Goal: marks and the admin view.
  - Files: `src/modules/reviews/evaluation.ts`
  - Checks: only the allocated mentor or the department admin writes marks; visibility matches the PRD.
- [ ] **M16. Review 2 and push**
  - Goal: the second review and push notifications.
  - Files: `src/modules/reviews/`, `src/modules/notifications/push.ts`
  - Checks: Review 2 opens only after Review 1 completes; push arrives.
  - Review 2 is done and tested. Push is built but never sent for real. **Open:** set the VAPID keys and try one browser.

- [x] **M17. Batches**
  - Goal: several open batches, a batch switcher, promotion, history.
  - Files: `src/modules/auth/guard.ts`, `src/modules/workflow/cycle.ts`, `src/components/batch-switcher.tsx`.
  - Checks: batches stay separate; promotion keeps old teams, marks and roll numbers; a closed batch cannot be written.

v2.0 (old data import) is not scheduled. CSV export and the rest of `docs/OLD_SITE_GAPS.md` are built.

Added later, all admin only:

- **CSV import** of students and mentors into a batch (`src/modules/users/import.ts`), with a forced password change at first login.
- **Users table** with editing of batch and role (`src/app/(app)/admin/users/`).
- **Marks report**, one CSV row per student (`src/modules/reviews/report.ts`).
- **Analytics** page for the batch (`src/modules/analytics.ts`).
