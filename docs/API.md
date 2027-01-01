# Project Hub: API reference

How the application works as a whole is in [HOW_IT_WORKS.md](HOW_IT_WORKS.md). The database is in [DB.md](DB.md).

## Contents
1. [Rules every API follows](#1-rules-every-api-follows)
2. [Auth and sign-up](#2-auth-and-sign-up)
3. [Teams](#3-teams)
4. [Mentor allocation](#4-mentor-allocation)
5. [Topics](#5-topics)
6. [Files](#6-files)
7. [Reviews](#7-reviews)
8. [Chat](#8-chat)
9. [Notifications](#9-notifications)
10. [Admin](#10-admin)
11. [System routes](#11-system-routes)
12. [Page routes](#12-page-routes)
13. [Packages](#13-packages)
14. [Environment variables](#14-environment-variables)
15. [Database tables](#15-database-tables)

---

## 1. Rules every API follows

Almost every route calls `handle()` in [guard.ts](../src/modules/auth/guard.ts). It does this, in order:

1. Reads the session cookie. No session, or a disabled account: **401**.
2. Works out the **batch** being acted on: the `batch` cookie if you may see that batch, otherwise your current one.
3. Checks the role: **403** if wrong. A super admin with `isMentor = true` also passes `mentor` checks.
4. If an `x-batch` header is sent and does not match that batch: **409** (stale tab).
5. If the batch is read-only (closed, or a student's earlier batch): **409**.
6. Parses the JSON body with Zod: **400** `Invalid request`.
7. Runs the service function.

**Requests**
- Every `POST` needs a JSON body, even an empty `{}`.
- Bodies are strict: an unknown field is a 400.
- Send `content-type: application/json` and the session cookie.
- Numbers may be sent as strings where the field says "number".

**Responses**
- Success: `200 {}`, or `201` where noted.
- Error: `{ "error": "message" }`.

| Code | Meaning |
|---|---|
| 400 | Bad body or bad value |
| 401 | Not logged in, or account disabled |
| 403 | Wrong role, or not the team leader |
| 404 | Not found, or you may not see it |
| 409 | Not allowed in the current state (locked, closed, full, too late) |
| 503 | File storage not configured, or database down (`/health/ready`) |

**Date fields** use the `datetime-local` format `YYYY-MM-DDTHH:mm`, always read as **IST**. An empty string `""` means "no date".

**Route options** (noted on a route when used)
- `reads`: also works on a closed batch.
- `noCycle`: works before any batch exists.
- `onTeam`: for mentors and admins, the team's own batch decides whether it is writable, not the batch on screen.

In the tables below, **R** = required, **O** = optional.

---

## 2. Auth and sign-up

### POST `/api/signup`: create a student account
**Login:** none. **Success:** 201. **Code:** [signup.ts](../src/modules/users/signup.ts)

| Field | | Type and rules |
|---|---|---|
| name | R | 1 to 100 characters |
| email | R | ends with `@vit.edu.in`, max 200, lowercased |
| password | R | 8 to 128 characters |
| departmentId | R | a department with an open batch |
| cycleId | O | required only if the department has more than one open batch |
| division | R | max 10, uppercased, must be on the department's division list |
| rollNumber | R | max 20, uppercased, unique within the batch |

```json
{ "name": "Asha Patil", "email": "asha.patil@vit.edu.in", "password": "longpassword",
  "departmentId": "clx...", "division": "A", "rollNumber": "IT001" }
```

**Does:** creates a `student` user and its password record. It does not log in; the page calls sign-in next.
**Errors:** 404 department not found, 400 choose your batch or division, 409 email or roll number already used.

### `/api/auth/*`: login and sessions (Better Auth)
Handled by the Better Auth library ([auth.ts](../src/lib/auth.ts)). Its own sign-up is switched off. The app uses:

| Route | Body | Does |
|---|---|---|
| POST `/api/auth/sign-in/email` | `email` R, `password` R | Sets the session cookie. Disabled accounts are refused. |
| POST `/api/auth/sign-out` | none | Ends the session |
| POST `/api/auth/change-password` | `currentPassword` R, `newPassword` R, `revokeOtherSessions` O | Changes your password |
| GET `/api/auth/get-session` | none | Current user |

### POST `/api/student/details`: fix your division and roll number
**Role:** student. **Function:** `saveOwnDetails`

| Field | | Rules |
|---|---|---|
| division | R | max 10, on the division list |
| rollNumber | R | max 20, unique in the batch |

Works only after you have been promoted at least once. Before that: 409 "Ask the admin".

### Data used

| API | Reads | Writes |
|---|---|---|
| `signup` | [Cycle](DB.md#cycle), [Division](DB.md#division) | [User](DB.md#user), [Account](DB.md#account) |
| `sign-in` | [User](DB.md#user), [Account](DB.md#account) | [Session](DB.md#session) |
| `sign-out` | [Session](DB.md#session) | [Session](DB.md#session) |
| `change-password` | [Account](DB.md#account) | [Account](DB.md#account), [Session](DB.md#session) |
| `get-session` | [Session](DB.md#session), [User](DB.md#user) | none |
| `student/details` | [PastEnrollment](DB.md#pastenrollment), [Division](DB.md#division) | [User](DB.md#user).division, [User](DB.md#user).rollNumber, [AuditLog](DB.md#auditlog) |

---

## 3. Teams

All are **student** routes. Code: [teams/index.ts](../src/modules/teams/index.ts).
Limits: maximum 4 members. Under 3 needs admin approval.
"Unlocked only" means it fails once the team is locked or the formation deadline has passed.

| Route (POST) | Body | Who | Function and effect |
|---|---|---|---|
| `/api/teams` | `{}` | student with no team | `createTeam`: new team, you lead, 6-character code. Returns **201** `{id, code}`. |
| `/api/teams/join` | `code` R (max 20, any case) | student with no team | `joinTeam`: adds you, notifies members |
| `/api/teams/leave` | `{}` | member, not leader | `leaveTeam`. Unlocked only. |
| `/api/teams/delete` | `{}` | leader | `deleteTeam`. Unlocked only. |
| `/api/teams/remove` | `userId` R | leader | `removeMember` (not yourself). Unlocked only. |
| `/api/teams/leader` | `userId` R | leader | `changeLeader` to another member. Unlocked only. |
| `/api/teams/lock` | `{}` | leader | `lockTeam`: permanent. Needs the batch's minimum domains. Assigns group ID (e.g. `IT3`), deletes invites. |
| `/api/teams/domains` | `domainIds` O (array, max 10, default `[]`) | leader | `saveDomains`: replaces the chosen domains. After lock, only if none were chosen. |
| `/api/teams/preferences` | `mentorIds` R (array, max 20, best first) | leader | `savePreferences`: see [section 4](#4-mentor-allocation) |
| `/api/teams/meet` | `teamId` R, `url` R, `number` O (1, 2 or 3) | leader | `saveMeetLink`: with `number` saves on that review, without it on the team. `url` must be http(s); `""` removes it. |

### Invites

| Route (POST) | Body | Who | Effect |
|---|---|---|---|
| `/api/teams/search` | `query` R (3 to 100) | leader | Up to 5 free students of the batch matching name, email or roll number. Returns `{students:[{name,email,rollNumber}]}`. Works on closed batches. |
| `/api/teams/invites` | `email` R (`@vit.edu.in`, max 200) | leader | `invite`: the person may not have an account yet; the invite waits for them. |
| `/api/teams/invites/{id}` | `action` R: `accept`, `decline`, `cancel` | invitee (accept, decline) or leader (cancel) | `answerInvite` |

**Common errors:** 409 already in a team, team full, team locked, deadline passed, already invited. 404 no team has that code.

### Data used

Writing `Domain` here means the `_DomainToTeam` join table, not the domain itself.

| API | Reads | Writes |
|---|---|---|
| `teams` (create) | [Cycle](DB.md#cycle), [Team](DB.md#team) | [Team](DB.md#team), [TeamMember](DB.md#teammember), [TeamInvite](DB.md#teaminvite) |
| `join` | [Team](DB.md#team), [Cycle](DB.md#cycle), [TeamMember](DB.md#teammember) | [TeamMember](DB.md#teammember), [TeamInvite](DB.md#teaminvite), [Team](DB.md#team).updatedAt, [Notification](DB.md#notification) |
| `leave`, `remove` | [Team](DB.md#team) | [TeamMember](DB.md#teammember), [Team](DB.md#team).updatedAt |
| `delete` | [Team](DB.md#team) | [Team](DB.md#team) |
| `leader` | [TeamMember](DB.md#teammember) | [Team](DB.md#team).leaderId |
| `lock` | [Cycle](DB.md#cycle), [Team](DB.md#team), [Department](DB.md#department), [Domain](DB.md#domain) | [Team](DB.md#team).lockedAt, [Team](DB.md#team).groupId, [TeamInvite](DB.md#teaminvite), [Cycle](DB.md#cycle).updatedAt, [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `domains` | [Domain](DB.md#domain), [Cycle](DB.md#cycle) | [Domain](DB.md#domain), [Team](DB.md#team).updatedAt |
| `preferences` | [Cycle](DB.md#cycle), [Round](DB.md#round), [CycleMentor](DB.md#cyclementor), [AllocationRequest](DB.md#allocationrequest) | [MentorPreference](DB.md#mentorpreference), [Cycle](DB.md#cycle).updatedAt |
| `meet` | [Team](DB.md#team) | [Team](DB.md#team).meetLink, [Review](DB.md#review).meetLink, [AuditLog](DB.md#auditlog) |
| `search` | [User](DB.md#user), [TeamMember](DB.md#teammember) | none |
| `invites` | [User](DB.md#user), [TeamMember](DB.md#teammember) | [TeamInvite](DB.md#teaminvite), [Team](DB.md#team).updatedAt, [Notification](DB.md#notification) |
| `invites/{id}` accept | [TeamInvite](DB.md#teaminvite) | [TeamMember](DB.md#teammember), [TeamInvite](DB.md#teaminvite), [Notification](DB.md#notification) |
| `invites/{id}` decline, cancel | [TeamInvite](DB.md#teaminvite) | [TeamInvite](DB.md#teaminvite) |

---

## 4. Mentor allocation

Code: [allocation/index.ts](../src/modules/allocation/index.ts), round rules in [engine.ts](../src/modules/allocation/engine.ts).

### POST `/api/teams/preferences`
**Role:** student leader. `mentorIds` R: exactly `mentorsToRank` different mentors, published for the batch and not full.
**Requires:** team locked, 3+ members or approved, allocation not started, ranking deadline not passed.

### POST `/api/mentor/requests/{id}/accept`
### POST `/api/mentor/requests/{id}/reject`
**Role:** mentor (own requests) or super_admin (any, acting for the mentor). **Body:** `{}`. **Function:** `decide`
- `accept`: request becomes `accepted`. If the mentor is now full, their other waiting teams are moved on automatically.
- `reject`: the team goes to its next choice, due at the next round's deadline.

**Errors:** 404 request not found. 409 no longer open, allocation not started, deadline passed, mentor full.

### POST `/api/mentor/remove`: take an accepted team off its mentor
**Role:** mentor or super_admin. **Function:** `removeTeam`

| Field | | Rules |
|---|---|---|
| teamId | R | a team you (or for admin, anyone) has accepted |

The team goes to its next choice if a round is still open, otherwise to manual matching. The team is notified.

### Data used

Missed deadlines are applied first, which can write `AllocationRequest` and `AuditLog` too.

| API | Reads | Writes |
|---|---|---|
| `preferences` | [Cycle](DB.md#cycle), [Round](DB.md#round), [CycleMentor](DB.md#cyclementor), [AllocationRequest](DB.md#allocationrequest) | [MentorPreference](DB.md#mentorpreference), [Cycle](DB.md#cycle).updatedAt |
| `accept`, `reject` | [Cycle](DB.md#cycle), [Round](DB.md#round), [CycleMentor](DB.md#cyclementor), [MentorPreference](DB.md#mentorpreference) | [AllocationRequest](DB.md#allocationrequest), [Cycle](DB.md#cycle).updatedAt, [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `mentor/remove` | [Cycle](DB.md#cycle), [Round](DB.md#round), [CycleMentor](DB.md#cyclementor), [MentorPreference](DB.md#mentorpreference) | [AllocationRequest](DB.md#allocationrequest), [Cycle](DB.md#cycle).updatedAt, [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |

---

## 5. Topics

Code: [topics/index.ts](../src/modules/topics/index.ts). The team must already have a mentor.
Students can add or edit only while the **topic form is open** and no topic is approved.

**Topic fields**

| Field | | Rules |
|---|---|---|
| title | R | 1 to 200 |
| description | R | 1 to 5000 |
| links | O | **one string**, links separated by spaces or new lines, max 10 links, http(s), max 3000 characters |

| Route (POST) | Role | Body | Effect |
|---|---|---|---|
| `/api/topics` | student | `teamId` R + topic fields | `addTopic`. Returns **201** `{id}`. |
| `/api/topics/{id}` | student | topic fields | `editTopic`: status returns to `pending`, `version` goes up. Rejected topics cannot be edited. |
| `/api/topics/{id}/decision` | mentor, super_admin (`onTeam`) | below | `decideTopic` |
| `/api/topics/github` | student | `teamId` R, `url` R (`https://github.com/owner/repo`, max 300) | `saveGithub`: needs an approved topic |
| `/api/topics/extension` | student leader | below | `requestExtension` |

**Decision body**

| Field | | Rules |
|---|---|---|
| decision | R | `approve`, `changes` or `reject` |
| version | R | number: the topic version you were looking at. 409 if the team edited since. |
| feedback | O | max 2000 |

**Extension body** (also used for reviews)

| Field | | Rules |
|---|---|---|
| teamId | R | |
| reason | R | 3 to 500 |
| form | O | `topic` (default), `review1`, `review2`, `review3` |

Allowed only after that form's deadline, one pending request at a time. Admins are notified.

### Data used

| API | Reads | Writes |
|---|---|---|
| `topics` (add) | [Team](DB.md#team), [FormWindow](DB.md#formwindow), [FormExtension](DB.md#formextension) | [Topic](DB.md#topic), [TopicEvent](DB.md#topicevent), [AuditLog](DB.md#auditlog), [Team](DB.md#team).updatedAt |
| `topics/{id}` (edit) | [Team](DB.md#team), [FormWindow](DB.md#formwindow), [FormExtension](DB.md#formextension), [Topic](DB.md#topic) | [Topic](DB.md#topic), [TopicEvent](DB.md#topicevent), [AuditLog](DB.md#auditlog), [Team](DB.md#team).updatedAt |
| `decision` | [Topic](DB.md#topic) | [Topic](DB.md#topic).status, [TopicEvent](DB.md#topicevent), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `github` | [Topic](DB.md#topic), [Team](DB.md#team) | [Team](DB.md#team).githubUrl, [AuditLog](DB.md#auditlog) |
| `extension` | [FormWindow](DB.md#formwindow), [FormExtension](DB.md#formextension), [Topic](DB.md#topic), [Review](DB.md#review) | [FormExtension](DB.md#formextension), [Notification](DB.md#notification) |

---

## 6. Files

Code: [files/index.ts](../src/modules/files/index.ts). Storage is Cloudflare R2; the file goes **from the browser straight to R2**, not through the server.

**Upload in 3 steps**
1. `POST /api/files` returns `{id, url}`.
2. `PUT url` with the file and its `content-type`. The link lasts 5 minutes.
3. `POST /api/files/{id}` confirms it.

### POST `/api/files`: start (role: student, **201**)

| Field | | Rules |
|---|---|---|
| teamId | R | |
| topicId | R | a topic id, or `null` |
| contributionId | O | a review entry id, default `null` |
| project | O | boolean, default `false` |
| name | R | 1 to 200 |
| type | R | MIME type from the allowed list |
| size | R | bytes, 1 to 10 MB |

**Which kind of file it is**

| Set | Kind | Who | Limit |
|---|---|---|---|
| `topicId` | topic attachment | any member, while the topic is editable | 5 per topic |
| `contributionId` | review entry file | entry owner or leader | 5 per entry |
| `project: true` | project file (ZIP and RAR allowed here only) | leader | 5 per team |
| none of these | signed approval form | leader, after a topic is approved | 1; a new one replaces it |

Set at most one of the three.

> **Known bug:** a database index allows only one ready file among project files and the signed form. See [Upload](DB.md#upload). **Allowed types:** pdf, doc(x), ppt(x), xls(x), odt, txt, png, jpg, gif, webp ([rules.ts](../src/modules/files/rules.ts)).

| Route | Role | Body | Effect |
|---|---|---|---|
| POST `/api/files/{id}` | student | `{}` | `finishUpload`: checks R2 has the file with the declared size and type |
| GET `/api/files/{id}` | team, its mentor, admin | none | 302 redirect to a short-lived download link |
| POST `/api/files/{id}/remove` | student | `{}` | `removeAttachment`. The signed form cannot be removed, only replaced. |

### Data used

`Topic` and `TopicEvent` change only for topic attachments.

| API | Reads | Writes |
|---|---|---|
| start upload | [Team](DB.md#team), [Topic](DB.md#topic), [Contribution](DB.md#contribution), [FormWindow](DB.md#formwindow), [Upload](DB.md#upload) | [Upload](DB.md#upload) |
| finish upload | [Upload](DB.md#upload) | [Upload](DB.md#upload).ready, [Topic](DB.md#topic), [TopicEvent](DB.md#topicevent), [AuditLog](DB.md#auditlog) |
| download | [Upload](DB.md#upload), [Team](DB.md#team) | none |
| remove | [Upload](DB.md#upload), [Team](DB.md#team) | [Upload](DB.md#upload), [Topic](DB.md#topic), [TopicEvent](DB.md#topicevent), [AuditLog](DB.md#auditlog) |

---

## 7. Reviews

Code: [reviews/index.ts](../src/modules/reviews/index.ts). Reviews are numbered **1, 2, 3** (3 = Final Review).

**Order:** Review 1 needs an approved topic and the signed form. Review 2 needs Review 1 completed. Review 3 needs Review 2 completed. The admin must also have opened that review's form.

**Status:** (none) → `in_progress` → `submitted` → `completed`, or `rejected` and submitted again.

Every body below has `teamId` R and `number` R (1, 2 or 3).

| Route (POST) | Role | Extra fields | Function and effect |
|---|---|---|---|
| `/api/reviews/entry` | student | `userId` R, `text` R (1 to 5000) | `saveEntry`: a member's contribution. Only the leader may write someone else's. |
| `/api/reviews/submit` | student leader | `completion` R (0 to 100) | `submitReview`: every member needs an entry. Mentor notified. |
| `/api/reviews/feedback` | mentor, super_admin (`onTeam`) | `feedback` R (1 to 2000) | `saveFeedback`: comment only, status unchanged |
| `/api/reviews/reject` | mentor, super_admin (`onTeam`) | `reason` R (3 to 2000) | `rejectReview`: sends a `submitted` review back |
| `/api/reviews/evaluate` | mentor, super_admin (`onTeam`) | below | `evaluate`: saves marks, completes the review. Send again to correct marks. |

### `/api/reviews/evaluate` body

| Field | | Rules |
|---|---|---|
| members | R | array of 1 to 4 user ids: exactly the team's members |
| categories | R | array of 1 to 10 names: exactly the batch's categories, in order |
| marks | R | flat array of digit **strings**, members × categories, row by row; each within that category's maximum |
| completion | R | 0 to 100 |
| domain, qualityGrade, nature | O for review 1, **R for 2 and 3** | max 100 |
| category, projectType | O | max 100 |
| remarks | O | max 2000 |

```json
{ "teamId": "t1", "number": 1, "members": ["u1","u2"],
  "categories": ["Progress of implementation","Individual contribution","Paper publication status"],
  "marks": ["9","8","4", "7","9","4"], "completion": "60" }
```

**Default categories** (25 marks each, editable by admin, [marking.ts](../src/modules/reviews/marking.ts))
- Review 1: Progress of implementation 10, Individual contribution 10, Paper publication status 5
- Reviews 2 and 3: Tech, Innovation, Presentation, Activity, Synopsis, 5 each

### Data used

| API | Reads | Writes |
|---|---|---|
| `entry` | [FormWindow](DB.md#formwindow), [FormExtension](DB.md#formextension), [Topic](DB.md#topic), [Upload](DB.md#upload), [Review](DB.md#review) | [Review](DB.md#review), [Contribution](DB.md#contribution) |
| `submit` | [Review](DB.md#review), [Contribution](DB.md#contribution), [TeamMember](DB.md#teammember) | [Review](DB.md#review), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `feedback` | [Review](DB.md#review) | [Review](DB.md#review).feedback, [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `reject` | [Review](DB.md#review) | [Review](DB.md#review).status, [Review](DB.md#review).reason, [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `evaluate` | [Cycle](DB.md#cycle).marking, [TeamMember](DB.md#teammember), [Review](DB.md#review) | [Mark](DB.md#mark), [Review](DB.md#review), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |

---

## 8. Chat

Code: [chat/index.ts](../src/modules/chat/index.ts). Roles: team members, the team's mentor, admin. The browser asks every 4 seconds.

| Field | | Rules |
|---|---|---|
| teamId | R | |
| thread | O | `""` general (default), `topic:<topicId>`, `review:1`, `review:2`, `review:3` |
| body | R on send | 1 to 2000 |

| Route (POST) | Body | Returns |
|---|---|---|
| `/api/chat/list` (`reads`) | `teamId`, `thread` | `{messages:[{id, body, createdAt, name, mine}]}`, latest 200 |
| `/api/chat/send` (`onTeam`) | `teamId`, `body`, `thread` | **201** `{}` |

### Data used

| API | Reads | Writes |
|---|---|---|
| `chat/list` | [Team](DB.md#team), [Topic](DB.md#topic), [Message](DB.md#message) | none |
| `chat/send` | [Team](DB.md#team), [Topic](DB.md#topic) | [Message](DB.md#message) |

---

## 9. Notifications

Any logged-in user. Both are `reads` and `noCycle`.

### POST `/api/notifications/read`
Body `{}`. Marks all your notifications read.

### POST `/api/push/subscribe` (**201**)

| Field | | Rules |
|---|---|---|
| endpoint | R | https URL, max 1000, must be a Google, Apple, Mozilla or Windows push host |
| p256dh | R | max 200 |
| auth | R | max 100 |

Saves this browser for push messages.

### Data used

| API | Reads | Writes |
|---|---|---|
| `notifications/read` | none | [Notification](DB.md#notification).readAt |
| `push/subscribe` | none | [PushSubscription](DB.md#pushsubscription) |

---

## 10. Admin

All need role **super_admin**, and act on the department and the selected batch.

### Batches

**POST `/api/admin/cycles`** (`noCycle`, `reads`). Send **exactly one** shape:

| Body | Effect |
|---|---|
| `{ "name": "..." }` (1 to 40) | New batch, copies the current batch's capacity, ranking count, minimum domains and marking. **201** |
| `{ "close": cycleId }` | Makes the batch read-only |
| `{ "reopen": cycleId }` | Opens it again |
| `{ "from": cycleId, "to": cycleId }` | **Promote:** moves all students to `to` and closes `from`. Old teams and marks stay. |

**POST `/api/admin/cycle-settings`**

| Field | | Rules |
|---|---|---|
| formationDeadline | R | date; `""` = none; a new one must be in the future |
| minDomains | R | 0 to 10, not above the number of active domains |

**POST `/api/admin/lists`**: domains and divisions

| Field | | Rules |
|---|---|---|
| list | R | `domain` or `division` |
| action | R | `add`, `remove`, `rename`, `activate`, `deactivate` (divisions: only add, remove) |
| value | R | on `add`: the new name. Otherwise a domain **id** or a division **name**. |
| name | O | new name, required for `rename` |

A domain that teams have chosen cannot be removed (deactivate it).

**POST `/api/admin/marking`**

| Field | | Rules |
|---|---|---|
| review | R | string `"1"`, `"2"` or `"3"` |
| categories | R | **one string**, one `Name: maximum` per line; 1 to 10 unique names, maximum 1 to 100 |

409 once any marks exist for that review.

### Mentor allocation

**POST `/api/admin/settings`**

| Field | | Rules |
|---|---|---|
| capacity | R | 3 or 4 |
| deadlines | R | array of up to 12 dates, round 1 first; blanks ignored; at least one; each later than the previous |
| mentorsToRank | O* | 1 to 20 |
| mentorIds | O* | published mentors, at least `mentorsToRank` |
| rankingDeadline | O | must be before round 1 ends; `""` removes, omitted keeps |

\* **Required before allocation starts, forbidden after.** After start you may only add or move future rounds and raise capacity.

**POST `/api/admin/start`**: body `{}`. Sends each eligible locked team's first choice a request. Needs future deadlines and enough published mentors.

**POST `/api/admin/reset`**

| `mode` (R) | Effect |
|---|---|
| `withdraw` | Cancels waiting requests; keeps rankings and matches; allocation can start again |
| `delete` | Also removes all rankings and accepted matches |

**POST `/api/admin/approve`**: `teamId` R. Approves a small or unlocked team and locks it.

**POST `/api/admin/match`**: `teamId` R, `mentorId` R. Manual match of a locked, unmatched team. Capacity is **not** enforced.

### Teams

**POST `/api/admin/teams`** (**201**). Send one of:
- `{ "students": ["id1","id2"] }`: one team, 1 to 4 ids, first one leads
- `{ "teams": ["id1,id2,id3", "id4,id5,id6"] }`: up to 200 teams, each a comma-separated string

Teams are created locked and approved. All or nothing.

### Forms and extensions

**POST `/api/admin/topic-form`** (opens or stops any student form, despite the name)

| Field | | Rules |
|---|---|---|
| form | O | `topic` (default), `review1`, `review2`, `review3` |
| open | R | `"yes"` or `"no"` |
| deadline | R | date or `""` |

**POST `/api/admin/extensions/{id}`**

| Field | | Rules |
|---|---|---|
| decision | R | `approve` or `reject` |
| deadline | R | future date when approving; `""` when rejecting |

### Users

**POST `/api/admin/users`** (**201**): create a mentor. `name` R (1 to 100), `email` R (`@vit.edu.in`), `password` R (8 to 128).

**POST `/api/admin/users/{id}`**: `action` R decides the other fields.

| action | Extra fields | Effect |
|---|---|---|
| `disable` / `enable` | none | Disable also logs them out; a mentor's waiting teams move on. Not yourself. |
| `addMentor` / `removeMentor` | none | Let an admin also mentor |
| `password` | `password` R (8 to 128) | Set a temporary password |
| `details` | `division` R, `rollNumber` R | Fix a student's details |
| `expertise` | `domainIds` O (max 50, default `[]`) | A mentor's domains |

### GET `/api/admin/export`
Downloads `mentor-overview.csv`: mentor, email, domains, group ID, team code, leader, members, topic, review status.

### Data used

Writing `Domain` under expertise means the `_expertise` join table.

| API | Reads | Writes |
|---|---|---|
| `cycles` new, close, reopen | [Cycle](DB.md#cycle) | [Cycle](DB.md#cycle), [AuditLog](DB.md#auditlog) |
| `cycles` promote | [Cycle](DB.md#cycle), [User](DB.md#user) | [Cycle](DB.md#cycle).active, [User](DB.md#user).cycleId, [PastEnrollment](DB.md#pastenrollment), [AuditLog](DB.md#auditlog) |
| `cycle-settings` | [Domain](DB.md#domain) | [Cycle](DB.md#cycle), [AuditLog](DB.md#auditlog) |
| `lists` | [Cycle](DB.md#cycle), [Team](DB.md#team) | [Domain](DB.md#domain), [Division](DB.md#division), [AuditLog](DB.md#auditlog) |
| `marking` | [Mark](DB.md#mark) | [Cycle](DB.md#cycle).marking, [AuditLog](DB.md#auditlog) |
| `settings` | [User](DB.md#user), [Round](DB.md#round) | [Cycle](DB.md#cycle), [CycleMentor](DB.md#cyclementor), [Round](DB.md#round), [AuditLog](DB.md#auditlog) |
| `start` | [Round](DB.md#round), [CycleMentor](DB.md#cyclementor), [MentorPreference](DB.md#mentorpreference), [Team](DB.md#team) | [AllocationRequest](DB.md#allocationrequest), [Cycle](DB.md#cycle).allocationStartedAt, [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `reset` | [Cycle](DB.md#cycle) | [AllocationRequest](DB.md#allocationrequest), [MentorPreference](DB.md#mentorpreference), [Cycle](DB.md#cycle).allocationStartedAt, [AuditLog](DB.md#auditlog) |
| `approve` | [Team](DB.md#team), [Department](DB.md#department) | [Team](DB.md#team), [TeamInvite](DB.md#teaminvite), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `match` | [Team](DB.md#team), [User](DB.md#user) | [AllocationRequest](DB.md#allocationrequest), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `teams` | [User](DB.md#user), [Department](DB.md#department) | [Team](DB.md#team), [TeamMember](DB.md#teammember), [TeamInvite](DB.md#teaminvite), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `topic-form` | [FormWindow](DB.md#formwindow) | [FormWindow](DB.md#formwindow), [AuditLog](DB.md#auditlog) |
| `extensions/{id}` | [FormExtension](DB.md#formextension) | [FormExtension](DB.md#formextension), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `users` (new mentor) | none | [User](DB.md#user), [Account](DB.md#account), [AuditLog](DB.md#auditlog) |
| `users/{id}` disable, enable | [User](DB.md#user) | [User](DB.md#user).disabledAt, [Session](DB.md#session), [AllocationRequest](DB.md#allocationrequest), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `users/{id}` mentor on, off | [CycleMentor](DB.md#cyclementor), [AllocationRequest](DB.md#allocationrequest) | [User](DB.md#user).isMentor, [AuditLog](DB.md#auditlog) |
| `users/{id}` password | [User](DB.md#user) | [Account](DB.md#account), [Session](DB.md#session), [AuditLog](DB.md#auditlog) |
| `users/{id}` details | [Division](DB.md#division) | [User](DB.md#user), [AuditLog](DB.md#auditlog) |
| `users/{id}` expertise | [User](DB.md#user), [Domain](DB.md#domain) | [Domain](DB.md#domain), [AuditLog](DB.md#auditlog) |
| `export` | [User](DB.md#user), [Team](DB.md#team), [TeamMember](DB.md#teammember), [AllocationRequest](DB.md#allocationrequest), [Topic](DB.md#topic), [Review](DB.md#review), [MentorPreference](DB.md#mentorpreference), [Domain](DB.md#domain) | none |

---

## 11. System routes

| Route | Auth | Does |
|---|---|---|
| GET `/api/health/live` | none | `{"status":"ok"}`: server is up |
| GET `/api/health/ready` | none | Also checks the database; 503 if down |
| GET `/api/cron/daily` | header `Authorization: Bearer <CRON_SECRET>` | Applies missed deadlines and sends 48-hour reminders for open batches. Vercel runs it at 02:30 UTC (8:00 IST). |
| GET `/api/dev/accounts` | development only | Lists accounts. 404 elsewhere. |
| POST `/api/dev/accounts` | development only | `email` R: logs in with the seed or faculty password |

### Data used

| API | Reads | Writes |
|---|---|---|
| `health/live` | none | none |
| `health/ready` | none | none |
| `cron/daily` | [Cycle](DB.md#cycle), [Round](DB.md#round), [FormWindow](DB.md#formwindow), [Team](DB.md#team), [User](DB.md#user) | [AllocationRequest](DB.md#allocationrequest), [AuditLog](DB.md#auditlog), [Notification](DB.md#notification) |
| `dev/accounts` | [User](DB.md#user), [Account](DB.md#account) | [Session](DB.md#session) |

---

## 12. Page routes

| URL | Who | Shows |
|---|---|---|
| `/` | public | Landing page; logged-in users are redirected home |
| `/login` | public | Log in (`?next=/join/CODE`) |
| `/signup` | public | Student sign-up |
| `/join/{code}` | student | Join a team from a shared link |
| `/account` | any | Change password |
| `/notifications` | any | Notifications, enable push |
| `/student` | student | Team, domains, lock, mentor ranking |
| `/student/topics` | student | Topics, files, GitHub link, chat |
| `/student/reviews` | student | The three reviews and marks |
| `/mentor` | mentor | Requests and accepted teams |
| `/mentor/teams/{id}` | mentor | One team's topics, reviews, chat |
| `/admin` | admin | All teams, approve, match, extensions |
| `/admin/mentors` | admin | Mentor load, CSV export |
| `/admin/timeline` | admin | Deadlines, allocation settings, open forms |
| `/admin/cycle` | admin | Batches, promotion, domains, divisions, marking |
| `/admin/users` | admin | Manage accounts |
| `/admin/students` | admin | Students without a team, random teams |
| `/admin/marks` | admin | All marks |
| `/admin/teams/{id}` | admin | One team, acting as its mentor |

Pages read the database directly on the server; they do not call the APIs for data. APIs are for **changes** (plus search and chat).

---

## 13. Packages

From [package.json](../package.json).

**Runtime**

| Package | Used for |
|---|---|
| `next` | Framework: pages, API routes, server rendering |
| `react`, `react-dom` | UI library |
| `@prisma/client` | Database queries |
| `@prisma/adapter-pg` | Connects Prisma to PostgreSQL |
| `better-auth` | Login, sessions, password hashing |
| `zod` | Validates request bodies |
| `aws4fetch` | Signs requests to Cloudflare R2 |
| `web-push` | Browser push messages |
| `dotenv` | Loads `.env` for scripts and tests |
| `@base-ui/react` | Accessible UI building blocks (dialogs and more) |
| `shadcn` | Component generator and its base CSS |
| `class-variance-authority` | Button and component style variants |
| `cn` | Joins CSS class names |
| `lucide-react` | Icons |
| `motion` | Animations (animated icons) |
| `tw-animate-css` | Tailwind animation classes |

**Development**

| Package | Used for |
|---|---|
| `typescript`, `@types/*` | Type checking |
| `prisma` | Migrations and client generation |
| `tailwindcss`, `@tailwindcss/turbopack` | Styling |
| `tsx` | Runs TypeScript scripts (seed, faculty) |
| `vitest` | Unit and integration tests |
| `@playwright/test` | Browser end-to-end tests |

---

## 14. Environment variables

| Name | | Purpose |
|---|---|---|
| `DATABASE_URL` | R | App database, with its own `?schema=` |
| `TEST_DATABASE_URL` | R for tests | Must use a different schema |
| `BETTER_AUTH_SECRET` | R | Signs sessions |
| `BETTER_AUTH_URL` | R | The app's address |
| `SEED_PASSWORD` | R for seed | Password of seeded accounts |
| `FACULTY_PASSWORD` | O | For `prisma/faculty.ts` |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | O | File uploads (off without all four) |
| `CRON_SECRET` | O | Daily cron (refused without it) |
| `EMAIL_ENABLED`, `RESEND_API_KEY`, `EMAIL_FROM` | O | Email (off without all three) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | O | Push (off without all three) |

---

## 15. Database tables

Columns, keys, indexes, relations and planned changes are in **[DB.md](DB.md)**.
The "Data used" table at the end of each section above links every API to its tables.

**Every logged-in request** also reads [Session](DB.md#session), [User](DB.md#user) and [Cycle](DB.md#cycle) (to work out who you are and which batch), plus [PastEnrollment](DB.md#pastenrollment) for students and [CycleMentor](DB.md#cyclementor), [Team](DB.md#team) and [AllocationRequest](DB.md#allocationrequest) for mentors.
