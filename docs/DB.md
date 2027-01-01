# Project Hub: database schema

PostgreSQL through Prisma. Sources: [schema.prisma](../prisma/schema.prisma) and [migrations](../prisma/migrations).
Which API touches which table is listed in [API.md](API.md).

**Legend:** PK primary key · FK foreign key · UQ unique · IX index · `?` nullable
**On delete:** *cascade* deletes the child rows, *restrict* blocks the delete, *set null* clears the column.

## Contents
- [Relationships](#relationships)
- [People and login](#people-and-login): [Department](#department), [User](#user), [Account](#account), [Session](#session), [Verification](#verification), [PastEnrollment](#pastenrollment)
- [Batch setup](#batch-setup): [Cycle](#cycle), [Round](#round), [CycleMentor](#cyclementor), [FormWindow](#formwindow), [Domain](#domain), [Division](#division)
- [Teams](#teams): [Team](#team), [TeamMember](#teammember), [TeamInvite](#teaminvite)
- [Allocation](#allocation): [MentorPreference](#mentorpreference), [AllocationRequest](#allocationrequest)
- [Topics, files and chat](#topics-files-and-chat): [Topic](#topic), [TopicEvent](#topicevent), [Upload](#upload), [Message](#message), [FormExtension](#formextension)
- [Reviews](#reviews): [Review](#review), [Contribution](#contribution), [Mark](#mark)
- [System](#system): [Notification](#notification), [PushSubscription](#pushsubscription), [AuditLog](#auditlog)
- [Indexes at a glance](#indexes-at-a-glance)
- [Later enhancements](#later-enhancements)

---

## Relationships

```mermaid
erDiagram
  Department ||--o{ User : has
  Department ||--o{ Cycle : has
  Department ||--o{ Domain : lists
  Department ||--o{ Division : lists
  Cycle ||--o{ Team : contains
  Cycle |o--o{ User : "current batch"
  Cycle ||--o{ Round : has
  Cycle ||--o{ CycleMentor : publishes
  Cycle ||--o{ FormWindow : opens
  User ||--o{ CycleMentor : "published as"
  User ||--o{ PastEnrollment : "was in"
  Cycle ||--o{ PastEnrollment : records
  User ||--o{ TeamMember : joins
  Team ||--o{ TeamMember : has
  Team ||--o{ TeamInvite : sends
  Team ||--o{ MentorPreference : ranks
  Team ||--o{ AllocationRequest : makes
  User ||--o{ AllocationRequest : receives
  Team }o--o{ Domain : chooses
  User }o--o{ Domain : expertise
  Team ||--o{ Topic : proposes
  Topic ||--o{ TopicEvent : history
  Team ||--o{ Upload : owns
  Topic |o--o{ Upload : attaches
  Contribution |o--o{ Upload : attaches
  Team ||--o{ Message : chats
  Team ||--o{ FormExtension : requests
  Team ||--o{ Review : has
  Review ||--o{ Contribution : has
  Review ||--o{ Mark : has
  User ||--o{ Account : "logs in with"
  User ||--o{ Session : has
  User ||--o{ Notification : gets
  User ||--o{ PushSubscription : has
```

### What `memberships` means
`memberships` is the name of the relation from [User](#user) to [TeamMember](#teammember). It is not a column or a table: it means "all TeamMember rows of this user", one per batch the user had a team in.

```ts
memberships: { none: { cycleId } }   // this user has no team in this batch
```

In SQL that is `NOT EXISTS (SELECT 1 FROM "TeamMember" WHERE "userId" = "User".id AND "cycleId" = ?)`.

The same pattern appears elsewhere: `none` (no related row), `some` (at least one), `every` (all).

---

## People and login

### Department
A department, e.g. IT. The top boundary: data never crosses it.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| code | text | **UQ**, e.g. `IT`; used in group IDs |

**Children:** User, Cycle, Domain, Division (all *restrict*).
**Written by:** seed script only.

### User
Every person: student, mentor, admin.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** (made by Better Auth) |
| name | text | |
| email | text | **UQ** |
| emailVerified | bool | default false, not used yet |
| image | text? | unused by the app |
| role | enum `student`, `mentor`, `super_admin` | default student |
| departmentId | text | **FK** Department (*restrict*) |
| division | text? | students only |
| rollNumber | text? | **UQ** with cycleId |
| cycleId | text? | **FK** Cycle (*set null*): a student's current batch; empty for staff |
| isMentor | bool | an admin who also mentors |
| disabledAt | time? | set = cannot log in |
| createdAt, updatedAt | time | |

**Keys:** UQ(`email`), UQ(`cycleId`, `rollNumber`).
**Relations:** memberships, requests (as mentor), published, expertise, past, sessions, accounts, messages, topicEvents, notices, pushes.
**Written by:** [signup](API.md#2-auth-and-sign-up), [admin users](API.md#users), student details, promotion.

### Account
The password of a user. Managed by Better Auth.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| userId | text | **FK** User (*cascade*), **IX** |
| providerId | text | `credential` for email and password |
| accountId | text | same as userId here |
| password | text? | hash, never plain text |
| accessToken, refreshToken, idToken, accessTokenExpiresAt, refreshTokenExpiresAt, scope | ? | for social login; unused |
| createdAt, updatedAt | time | |

### Session
One logged-in device.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| userId | text | **FK** User (*cascade*), **IX** |
| token | text | **UQ**, the cookie value |
| expiresAt | time | |
| ipAddress, userAgent | text? | |
| createdAt, updatedAt | time | |

### Verification
Better Auth's table for email links and codes. Unused until email verification is built.
**PK** id · **IX** identifier · columns value, expiresAt, createdAt, updatedAt. No FK.

### PastEnrollment
A batch a student has left, with the division and roll number they had then.

| Column | Type | Notes |
|---|---|---|
| userId | text | **PK part**, **FK** User (*cascade*) |
| cycleId | text | **PK part**, **FK** Cycle (*cascade*), **IX** |
| division, rollNumber | text? | snapshot |

**Written by:** promotion only. **Read by:** anything showing an old batch (`asOf` in [history.ts](../src/modules/users/history.ts)).

---

## Batch setup

### Cycle
A batch, with all its settings.

| Column | Type | Default | Notes |
|---|---|---|---|
| id | text | | **PK** |
| name | text | | **UQ** with departmentId |
| departmentId | text | | **FK** Department (*restrict*) |
| active | bool | true | false = read-only |
| mentorsToRank | int | 8 | |
| mentorCapacity | int | 3 | 3 or 4 |
| minDomains | int | 3 | |
| formationDeadline | time? | | |
| rankingDeadline | time? | | |
| allocationStartedAt | time? | | empty = not started |
| marking | JSON? | | review categories; empty = defaults |
| updatedAt | time | now | also used as a **row lock** |

**The row lock:** allocation changes update this row first, so they run one at a time (`withCycle` in [store.ts](../src/modules/allocation/store.ts)).

### Round
| Column | Type | Notes |
|---|---|---|
| cycleId | text | **PK part**, **FK** Cycle (*cascade*) |
| number | int | **PK part**, 1, 2, 3… |
| deadline | time | |

**Written by:** `/api/admin/settings` (all rows replaced on save).

### CycleMentor
Mentors that teams of a batch may rank. A join table of Cycle and User.

| Column | Type | Notes |
|---|---|---|
| cycleId | text | **PK part**, **FK** Cycle (*cascade*) |
| mentorId | text | **PK part**, **FK** User (*restrict*) |

### FormWindow
Whether a form is open. No row means never opened.

| Column | Type | Notes |
|---|---|---|
| cycleId | text | **PK part**, **FK** Cycle (*cascade*) |
| form | text | **PK part**: `topic`, `review1`, `review2`, `review3` |
| open | bool | default false |
| deadline | time? | |

### Domain
| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| departmentId | text | **FK** Department (*restrict*) |
| name | text | **UQ** with departmentId |
| active | bool | false = kept but not offered |

**Many-to-many** through hidden join tables Prisma creates:

| Join table | A | B | Keys |
|---|---|---|---|
| `_DomainToTeam` | Domain.id | Team.id | PK(A, B), IX(B), both *cascade* |
| `_expertise` | Domain.id | User.id | PK(A, B), IX(B), both *cascade* |

### Division
| Column | Type | Notes |
|---|---|---|
| departmentId | text | **PK part**, **FK** Department (*restrict*) |
| name | text | **PK part**, e.g. `A` |

`User.division` stores the name as plain text; there is **no FK** to this table.

---

## Teams

### Team
| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| code | text | **UQ**, 6-character join code |
| cycleId | text | **FK** Cycle (*restrict*) |
| departmentId | text | copy, **no FK** |
| leaderId | text | a user id, **no FK** |
| lockedAt | time? | set = members fixed |
| approvedAt | time? | admin approved or created |
| groupId | text? | e.g. `IT10`; **UQ** with cycleId |
| githubUrl, meetLink | text? | |
| updatedAt | time | also used as a **row lock** |

**Children (all *cascade*):** TeamMember, TeamInvite, MentorPreference, AllocationRequest, Topic, Upload, Message, FormExtension, Review, domain links. So deleting a team deletes all of these.

### TeamMember
Links a student to a team. This is what `memberships` (from User) and `members` (from Team) read.

| Column | Type | Notes |
|---|---|---|
| teamId | text | **PK part**, **FK** Team (*cascade*) |
| userId | text | **PK part**, **FK** User (*restrict*) |
| cycleId | text | copy of the team's, **no FK** |
| departmentId | text | copy, **no FK** |

**UQ(`userId`, `cycleId`): one team per student per batch.** `cycleId` is copied here to make that rule possible.

### TeamInvite
| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*) |
| email | text | **IX**; an email, not a user id, so people without accounts can be invited |
| createdAt | time | |

**UQ(`teamId`, `email`).**

---

## Allocation

### MentorPreference
A team's ranked list.

| Column | Type | Notes |
|---|---|---|
| teamId | text | **PK part**, **FK** Team (*cascade*) |
| rank | int | **PK part**, 1 = first choice |
| mentorId | text | **no FK** |

**UQ(`teamId`, `mentorId`):** a mentor appears once.

### AllocationRequest
A team asking one mentor. This **is** the team-mentor link: there is no `mentorId` on Team.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*), **IX** |
| mentorId | text | **FK** User (*restrict*) |
| status | enum `pending`, `accepted`, `rejected`, `expired`, `cancelled` | default pending |
| rank | int? | empty for a manual match |
| round | int | default 1; 0 for a manual match |
| decidedAt, createdAt | time | decidedAt is nullable |
| cycleId, departmentId | text | copies, **no FK** |

**Indexes:** IX(`mentorId`, `cycleId`, `status`), IX(`cycleId`, `status`), IX(`teamId`).
**Partial UQ(`teamId`) where status is pending or accepted:** a team has at most one open or accepted request. Rows are never deleted by the app's allocation steps, so they are also the history.

---

## Topics, files and chat

### Topic
| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*), **IX** |
| title, description | text | |
| links | text[] | |
| status | enum `pending`, `changes_requested`, `rejected`, `approved` | |
| version | int | +1 on every edit; a decision must name it |
| createdAt | time | |

**Partial UQ(`teamId`) where status = approved:** one approved topic per team.

### TopicEvent
Append-only topic history and mentor feedback.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| topicId | text | **FK** Topic (*cascade*) |
| actorId | text | **FK** User (*restrict*) |
| action | text | `created`, `edited`, `approved`, `changes_requested`, `rejected`, `file_added`, `file_removed` |
| feedback | text? | |
| data | JSON? | before and after |
| createdAt | time | |

**IX(`topicId`, `createdAt`).**

### Upload
A file record. The file itself is in R2.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*), **IX** |
| topicId | text? | **FK** Topic (*cascade*) |
| contributionId | text? | **FK** Contribution (*cascade*) |
| project | bool | a project file |
| key | text | **UQ**, path in R2 (`teamId/uuid`) |
| name, type | text | |
| size | int | bytes |
| ready | bool | true once R2 confirms it |
| createdAt | time | |

**Kind:** `topicId` set = topic file; `contributionId` set = review file; `project` true = project file; none = signed approval form.
**Partial UQ(`teamId`) where topicId is null, contributionId is null and ready.**

> **Known bug.** The index was meant for the signed form only, but it also matches project files (`project` was added later, in migration 7). So a team can have only **one** ready file among all project files and the signed form, although the code allows 5 project files plus the form. The second one fails at `POST /api/files/{id}` with a server error. Fix: a new migration that recreates the index with `AND NOT "project"`.

### Message
| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*) |
| senderId | text | **FK** User (*restrict*) |
| body | text | |
| thread | text | `""`, `topic:<id>` or `review:<n>` |
| createdAt | time | |

**IX(`teamId`, `createdAt`).**

### FormExtension
Stored in the table **`Form_Extensions`**.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*) |
| form | text | `topic`, `review1`… |
| reason | text | |
| status | enum `pending`, `approved`, `rejected` | |
| newDeadline, decidedAt | time? | |
| createdAt | time | |

**IX(`teamId`, `form`).** **Partial UQ(`teamId`, `form`) where status = pending.**

---

## Reviews

### Review
One row per team per review. No row means not started.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| teamId | text | **FK** Team (*cascade*) |
| number | int | 1, 2, 3 |
| status | enum `in_progress`, `submitted`, `rejected`, `completed` | |
| completion | int? | percent |
| reason | text? | why it was sent back |
| feedback | text? | mentor comment |
| domain, qualityGrade, nature, category, projectType, remarks | text? | evaluation form |
| meetLink | text? | |
| submittedAt, completedAt | time? | |

**UQ(`teamId`, `number`).**

### Contribution
A member's written entry.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| reviewId | text | **FK** Review (*cascade*) |
| userId | text | **no FK** |
| text | text | |

**UQ(`reviewId`, `userId`).**

### Mark
| Column | Type | Notes |
|---|---|---|
| reviewId | text | **PK part**, **FK** Review (*cascade*) |
| userId | text | **PK part**, **no FK** |
| marks | JSON | `{"Tech": 4, "Innovation": 5}` |

Keys are category names from `Cycle.marking`.

---

## System

### Notification
| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| userId | text | **FK** User (*cascade*) |
| text | text | |
| link | text? | page to open |
| dedupeKey | text? | stops a reminder repeating |
| createdAt | time | |
| readAt | time? | empty = unread |

**UQ(`userId`, `dedupeKey`)**, **IX(`userId`, `createdAt`).**

### PushSubscription
| Column | Type | Notes |
|---|---|---|
| endpoint | text | **PK** |
| userId | text | **FK** User (*cascade*), **IX** |
| p256dh, auth | text | browser keys |

### AuditLog
Append-only record of important changes.

| Column | Type | Notes |
|---|---|---|
| id | text | **PK** |
| actorId | text? | empty when a deadline did it; **no FK** |
| action | text | e.g. `team.locked`, `request.accepted` |
| data | JSON | details |
| cycleId | text | **no FK** |
| createdAt | time | |

**IX(`cycleId`, `createdAt`).**

---

## Indexes at a glance

Primary keys are indexed automatically and are listed in each table above.

| Table | Unique | Plain index |
|---|---|---|
| Department | code | |
| User | email; (cycleId, rollNumber) | |
| Account | | userId |
| Session | token | userId |
| Verification | | identifier |
| PastEnrollment | | cycleId |
| Cycle | (departmentId, name) | |
| Domain | (departmentId, name) | |
| `_DomainToTeam`, `_expertise` | | B |
| Team | code; (cycleId, groupId) | |
| TeamMember | (userId, cycleId) | |
| TeamInvite | (teamId, email) | email |
| MentorPreference | (teamId, mentorId) | |
| AllocationRequest | teamId *if pending or accepted* | (mentorId, cycleId, status); (cycleId, status); teamId |
| Topic | teamId *if approved* | teamId |
| TopicEvent | | (topicId, createdAt) |
| Upload | key; teamId *if signed form* | teamId |
| Message | | (teamId, createdAt) |
| FormExtension | (teamId, form) *if pending* | (teamId, form) |
| Review | (teamId, number) | |
| Contribution | (reviewId, userId) | |
| Notification | (userId, dedupeKey) | (userId, createdAt) |
| PushSubscription | | userId |
| AuditLog | | (cycleId, createdAt) |

The partial ("*if*") indexes exist only in the migration SQL, not in `schema.prisma`. Keep them when writing new migrations.

---

## Later enhancements

Suggestions only; nothing here is built. At one department's size, performance is not a concern yet.

### 1. Data integrity (most worth doing)
| Gap | Change |
|---|---|
| `Team.leaderId`, `MentorPreference.mentorId`, `Contribution.userId`, `Mark.userId`, `AuditLog.actorId` and `cycleId` have no FK | Add foreign keys |
| Copied `cycleId` and `departmentId` (Team, TeamMember, AllocationRequest) can drift | Composite FKs, e.g. TeamMember(teamId, cycleId) to Team(id, cycleId) |
| **Bug:** the signed-form unique index also covers project files | Add `AND NOT "project"`, see [Upload](#upload) |
| `form` and `thread` are free text | Enum for `form`; separate columns for thread |
| Upload kind is spread over three columns | A `kind` enum, or a CHECK that at most one is set |
| No CHECK constraints | e.g. capacity 3 or 4, completion 0 to 100, review number 1 to 3 |

### 2. Indexes to add if queries get slow
| Index | For |
|---|---|
| User(departmentId, role) | user lists, admin lookups |
| Message(teamId, thread, createdAt) | chat polling every 4 seconds |
| Upload(topicId), Upload(contributionId) | loading attachments, cascades |
| MentorPreference(mentorId) | mentor statistics |

### 3. Features
| Need | Change |
|---|---|
| Email verification and password reset | Use `Verification` and `User.emailVerified` |
| Editable marking after marks exist, reports per category | `MarkCategory` table and one row per mark instead of JSON |
| Several mentors per team (co-guide) | A role column on AllocationRequest and a changed partial index |
| Review domain reports | `Review.domainId` FK to Domain instead of text |
| Audit screen | IX(actorId) and a departmentId column on AuditLog |
| Growth | Clean up old Session, Notification and unfinished Upload rows (and their R2 objects) |
