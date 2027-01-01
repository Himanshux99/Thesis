# How Project Hub works

Project Hub runs a department's final-year projects: form a team, get a mentor, get a topic approved, pass three reviews.
Route and field details are in [API.md](API.md), the database in [DB.md](DB.md).

## 1. Who uses it

| Role | Does | Account created by |
|---|---|---|
| Student | Forms a team, ranks mentors, submits topics and reviews | Sign-up |
| Mentor | Accepts teams, approves topics, gives marks | Admin |
| Super admin | Sets up batches and deadlines, fixes exceptions | Seed script |

A super admin can also be a mentor.

## 2. Two ideas to understand first

**Department** (e.g. IT). Nothing crosses departments.

**Batch** (called `cycle` in code), e.g. "Third year 2027-28". Teams, settings, deadlines and marks belong to a batch. Several can be open at once; admins and mentors pick one with the batch switcher. A closed batch is read-only.

## 3. The full journey

```
Admin sets up batch
      ↓
Students sign up → form team (1–4) → choose domains → LOCK
      ↓
Leader ranks mentors → Admin starts allocation → mentors answer in rounds
      ↓
Topic submitted → mentor approves → signed approval form uploaded
      ↓
Review 1 → Review 2 → Final Review (each: write entries → submit → marks)
```

### Step 1: Admin setup
1. **Batches:** create the batch, add divisions and domains, set marking categories.
2. **Users:** add mentors and their expertise.
3. **Forms & timeline:** set the formation deadline, publish mentors, choose how many each team ranks, capacity (3 or 4), and round deadlines.

### Step 2: Team formation
- A student creates a team and becomes leader, or joins by code, link or invite.
- The leader picks domains and **locks** the team. Locking is permanent and assigns a group ID.
- A team with fewer than 3 members, or unlocked after the deadline, needs admin approval.
- Students with no team are placed by the admin, by hand or with random teams (same division where possible).

### Step 3: Mentor allocation
1. The leader ranks mentors.
2. The admin starts allocation. Each team's **1st choice** gets a request, due by the round 1 deadline.
3. The mentor answers:

| What happens | Result |
|---|---|
| Accept | Team is matched |
| Reject | Next choice is asked at once, due at the **next** round's deadline |
| No answer by the deadline | Same as reject (`expired`) |
| Mentor becomes full | Their other waiting teams move on |
| No choice or round left | Admin matches manually |

Full mentors are skipped. A manual match may exceed capacity.

**Example:** Team A ranks X, Y, Z. X rejects in round 1, so Y is asked and has until the round 2 deadline. Y is silent, so Z is asked for round 3. Z accepts.

### Step 4: Topic approval
- The admin opens the topic form. The team can propose several topics.
- The mentor approves, asks for changes, or rejects. Any edit sends the topic back to `pending`.
- Only **one** topic can be approved; after that no topic changes.
- The leader downloads the approval form, gets it signed, uploads it, and can add the GitHub link.
- Past the deadline, the leader asks for an extension and the admin decides.

### Step 5: Reviews
1. The admin opens the review.
2. Each member writes what they did and can attach files.
3. The leader submits with a completion percentage.
4. The mentor comments, sends it back, or gives marks (which completes it).

Each review unlocks only when the previous one is completed. The admin sees all marks.

### Step 6: Next year
The admin creates a new batch and **promotes** students into it. Logins stay; old teams and marks are kept read-only.

## 4. How the code is organised

```
src/app/              pages and API routes (thin)
src/app/api/          each route: check role + body, call one function
src/modules/          all business rules
  auth/               who is asking, what they may touch
  users/              accounts, sign-up
  teams/              teams, invites, random teams
  allocation/         mentor rounds
  workflow/           batches, settings, forms, extensions
  topics/             topics and team access check
  files/              uploads to R2
  reviews/            reviews and marks
  chat/               messages
  notifications/      in-app, email, push, reminders
  overview.ts         mentor overview and CSV
src/components/       UI
src/lib/              database, auth, time helpers
prisma/               database schema, migrations, seed
tests/, e2e/          Vitest and Playwright tests
```

**One change, start to finish** (a leader clicks "Lock team"):

1. [api-form.tsx](../src/components/api-form.tsx) asks to confirm, then posts `{}` to `/api/teams/lock` with the batch id.
2. The route calls `handle()`: session, role, batch, body.
3. `lockTeam()` checks leader, deadline and domains inside a database transaction.
4. Group ID is assigned and an audit row written.
5. Members are notified.
6. The page reloads its data.

## 5. Design points worth knowing

**Deadlines apply themselves.** There is no constantly running job. Before allocation data is read or changed, `advanceExpired()` processes any missed deadline, using the deadline as the event time. The daily cron is only a backup.

**No two changes collide.** Allocation changes lock the batch row, and team changes lock the team row, so simultaneous clicks run one at a time. The database also enforces: one open or accepted request per team, one approved topic per team, one team per student per batch.

**Round logic has no database.** [engine.ts](../src/modules/allocation/engine.ts) works on plain objects: load state, apply rules, save what changed. That makes it easy to test.

**Access.** A team's topics, files, reviews and chat are open only to its members, its accepted mentor and the department admin (`teamAccess`). Everyone else gets 404.

**Notifications never break an action.** They are sent after the change is saved; a failure is only logged.

| Channel | When | Status |
|---|---|---|
| In-app | Most events | Always on |
| Email | Important events | Off until Resend keys are set |
| Push | Mentor found, extension requests, reminders | Off until VAPID keys are set |

**Live updates** use polling: chat every 4 seconds, the student page every 30 seconds while you have no team, or are a leader with a pending invite (and on returning to the tab).

**Audit log.** Important changes are recorded with who and when. There is no screen for it yet.

## 6. Run it

```bash
cp .env.example .env        # fill in
npm install
npx prisma migrate deploy
npx prisma db seed          # dev database only
npm run dev
```

Seeded logins: `admin@vit.edu.in`, `mentor1`…`mentor10@vit.edu.in`, `student1`…`student6` and `student11`…`student30@vit.edu.in`, password `SEED_PASSWORD`. Students 1 to 6 have no team.

Tests: `npm test` and `npx playwright test`.

## 7. Not finished yet

Known bug: a team cannot keep project files and the signed form together ([details](DB.md#upload)).

From [PLAN.md](PLAN.md):
- Deployment to Vercel.
- File uploads and push: built, not yet tried with real keys.
- Chat: polling, not Supabase Realtime.
- Email addresses are **not verified**, so anyone could claim a `@vit.edu.in` address. Fix before real students use it.
