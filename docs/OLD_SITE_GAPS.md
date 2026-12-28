# Old website features missing from the current one

Compared `old_website/` with `src/` by reading the code and docs. Neither site was run.

**Status: all 21 are now built.** The tables describe the gaps as they were found. PDF export is the browser's "Save as PDF" on Admin > Mentors. Review 1 options from the old form are offered as suggestions.

## Missing completely

| # | Feature in the old site | Who used it |
|---|---|---|
| 1 | **Final Review**: a third stage after Review 2 (the current site stops at Review 2) | All |
| 2 | **Export to CSV and PDF**: mentors, their teams, members, topic and review progress (planned as v2.0, not scheduled) | Admin |
| 3 | **Change password** from inside the app (now only the admin can set one) | All |
| 4 | **Blank topic approval form** to download (`client/public/assets/TE Major Project Topic Approval Form.docx`) | Students |
| 5 | **Project attachments**: a general file area per team (5 files, 5 MB each, including ZIP and RAR), with delete. Files now attach only to topics, review entries and the signed form; ZIP and RAR are refused | Team leader |
| 6 | **Google Meet link** pinned on the topic discussion and on each review | Team leader |
| 7 | **Mentor & group overview**: teams grouped under each mentor, with members, topic status and review progress | Admin |
| 8 | **Act as mentor for any team**: the admin had full mentor access (decide topics, chat, give feedback, mark reviews). Now the admin sees only the approved title, signed form and GitHub link; `docs/PLAN.md` decided this | Admin |
| 9 | **Withdraw or delete the mentor form** and roll it out again. Allocation now cannot be undone once started | Admin |
| 10 | **Counts of declined and total requests**, and a list of unavailable requests | Mentor |
| 11 | **Remove an accepted team** so it moves to its next choice. Existed in the old backend; no button found. A match now cannot be undone | Mentor, admin |

## Partly missing

| # | Area | What the current site lacks |
|---|---|---|
| 12 | Evaluation form | **Remarks** box; Review 1 **project category** (A/B/C) and **project type**; ready-made choices for type, domain, grade and nature (now free text, or absent for Review 1) |
| 13 | Admin marks page | Search, filter by review, summary numbers (teams evaluated, average completion). Review 2's domain, grade and nature are saved but not shown; no evaluation date or guide |
| 14 | Review discussion | A separate thread per review and per topic, and **mentor feedback** without sending the review back. There is now one chat per team, and feedback only on topic decisions or a rejection |
| 15 | Mentor's team list | Approved topic, Review 1 and 2 progress bars, and the group ID on each card |
| 16 | Manual allocation | Search for teams and mentors, and each mentor's demand (first choices, total choices, rejections). Only teams taken per mentor is shown |
| 17 | Admin acting for a mentor | Accept works through "Match manually" (recorded as manual). There is no **reject** on the mentor's behalf |
| 18 | Domain list | **Rename**, **deactivate** without deleting, and how many topics use each |
| 19 | Chat links | A field for adding links to a message (now plain text only) |
| 20 | Home page | A public landing page introducing the site (`/` now goes straight to login) |
| 21 | Editing a submitted review | The leader could update progress until the review was completed. Now it is frozen after submit until the mentor sends it back |

## Replaced on purpose (not gaps)

- Teams of 3 are now 4; five-letter codes are now six.
- Topic domains are now chosen once per team, before locking, not per topic.
- Semester field and semester filter are replaced by batches.
- Admin access codes are replaced by seeded admin accounts.
- Onboarding page is merged into sign-up, limited to `@vit.edu.in`.
- Three fixed mentor choices are now a number the admin sets, with timed rounds.

The old evaluation form (`client/components/review-evaluation-form.tsx`) has the Review 1 fields and the grade and nature options that `docs/PLAN.md` lists as "Still missing".
