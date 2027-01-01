import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { parseCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { audit, withCycle } from "@/modules/allocation/store";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { hasDivision } from "@/modules/workflow/divisions";
import { isMentor } from "./roles";
import { signupSchema } from "./signup";

const COLUMNS = {
  student: ["first_name", "last_name", "email", "birth_date", "branch", "division", "roll_number"],
  mentor: ["first_name", "last_name", "email", "birth_date"],
};
// The settings form can publish 200 mentors at most. Hashing 1000 passwords takes 90s on one core, so students are kept well inside one request.
const LIMIT = { student: 500, mentor: 200 };

export type ImportResult = {
  created: number;
  added: string[]; // mentors who had an account and joined this batch
  skipped: string[];
  errors: { row: number; reason: string }[];
};

const TITLE = /^\s*(?:(?:dr|prof|mr|mrs|ms)\b\.?\s*)+/i;
const letters = (name: string) => name.replace(TITLE, "").replace(/[^a-z]/gi, "").slice(0, 2);

// Day first, or year-month-day. Gives "DDMM".
function birthday(text: string) {
  const dayFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(text);
  const yearFirst = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (!dayFirst && !yearFirst) return null;
  const [day, month, year] = dayFirst ? [+dayFirst[1], +dayFirst[2], +dayFirst[3]] : [+yearFirst![3], +yearFirst![2], +yearFirst![1]];
  const date = new Date(Date.UTC(year < 100 ? 2000 + year : year, month - 1, day));
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1) return null;
  return [day, month].map((n) => String(n).padStart(2, "0")).join("");
}

// First two letters of the first name and of the last, then day and month of birth: ASPA2111.
export function firstPassword(first: string, last: string, born: string) {
  const [f, l, date] = [letters(first), letters(last), birthday(born)];
  return f.length === 2 && l.length === 2 && date ? (f + l).toUpperCase() + date : null;
}

type Person = { row: number; email: string; name: string; password: string; branch: string; division: string; rollNumber: string };

function readFile(role: "student" | "mentor", csv: string) {
  const [header = [], ...lines] = parseCsv(csv);
  const at = new Map(header.map((name, i) => [name.trim().toLowerCase(), i]));
  const missing = COLUMNS[role].filter((name) => !at.has(name));
  const errors: ImportResult["errors"] = [];
  const people: Person[] = [];
  if (missing.length) return { people, errors: [{ row: 1, reason: `The first line must name the columns. Missing: ${missing.join(", ")}` }] };

  const filled = lines.map((cells, i) => ({ cells, row: i + 2 })).filter(({ cells }) => cells.some((c) => c.trim()));
  if (!filled.length) return { people, errors: [{ row: 2, reason: "The file has no rows" }] };
  if (filled.length > LIMIT[role]) return { people, errors: [{ row: 1, reason: `Import at most ${LIMIT[role]} rows at a time` }] };

  for (const { cells, row } of filled) {
    const get = (name: string) => (cells[at.get(name)!] ?? "").trim().replace(/\s+/g, " ");
    const [first, last] = [get("first_name"), get("last_name")];
    const fields = {
      name: signupSchema.shape.name.safeParse(`${first} ${last}`.trim()),
      email: signupSchema.shape.email.safeParse(get("email")),
      ...(role === "student" && {
        branch: signupSchema.shape.branch.safeParse(get("branch")),
        division: signupSchema.shape.division.safeParse(get("division")),
        roll_number: signupSchema.shape.rollNumber.safeParse(get("roll_number")),
      }),
    };
    const reasons = Object.entries(fields).flatMap(([name, value]) =>
      value.success ? [] : [name === "email" ? "Use an @vit.edu.in email" : `Check ${name}`],
    );
    if (letters(first).length < 2 || letters(last).length < 2) reasons.push("First and last name need two letters each");
    if (!birthday(get("birth_date"))) reasons.push("Write birth_date as DD-MM-YYYY");
    if (reasons.length) errors.push({ row, reason: reasons.join(". ") });
    else {
      people.push({
        row,
        name: fields.name.data!,
        email: fields.email.data!,
        password: firstPassword(first, last, get("birth_date"))!,
        branch: fields.branch?.data ?? "",
        division: fields.division?.data ?? "",
        rollNumber: fields.roll_number?.data ?? "",
      });
    }
  }
  return { people, errors };
}

// A few at a time: each hash takes memory and a thread.
async function hashAll(passwords: string[]) {
  const { password } = await auth.$context;
  const hashes: string[] = [];
  for (let i = 0; i < passwords.length; i += 8) hashes.push(...(await Promise.all(passwords.slice(i, i + 8).map((p) => password.hash(p)))));
  return hashes;
}

const fixed = () => new HttpError(409, "Allocation has started in this batch, so its mentors are fixed");

// All or nothing: one bad row and nothing is written. Existing accounts are never changed.
export async function importUsers({ user, scope }: Viewer, role: "student" | "mentor", csv: string): Promise<ImportResult> {
  const { cycleId, departmentId } = scope;
  const { people, errors } = readFile(role, csv);
  const none = { created: 0, added: [], skipped: [] };
  if (!people.length) return { ...none, errors };

  const cycle = await db.cycle.findUniqueOrThrow({ where: { id: cycleId } });
  if (role === "mentor" && cycle.allocationStartedAt) throw fixed();

  const students = role === "student";
  const [accounts, rolls] = await Promise.all([
    db.user.findMany({
      where: { email: { in: people.map((p) => p.email) } },
      select: { id: true, email: true, role: true, isMentor: true, disabledAt: true, departmentId: true, cycleId: true, cycle: { select: { name: true } }, published: { where: { cycleId } } },
    }),
    students ? db.user.findMany({ where: { cycleId, rollNumber: { in: people.map((p) => p.rollNumber) } }, select: { email: true, rollNumber: true } }) : [],
  ]);
  const existing = new Map(accounts.map((a) => [a.email, a]));
  const takenRoll = new Map(rolls.map((r) => [r.rollNumber, r.email]));

  const fresh: Person[] = [];
  const add: { id: string; email: string }[] = [];
  const skipped: string[] = [];
  const seenEmails = new Set<string>();
  const seenRolls = new Set<string>();
  for (const person of people) {
    const { row, email, rollNumber } = person;
    const refuse = (reason: string) => errors.push({ row, reason });
    if (seenEmails.has(email)) {
      refuse(`${email} is in the file twice`);
      continue;
    }
    seenEmails.add(email);
    if (students) {
      if (!hasDivision(cycle, person.branch, person.division)) refuse(`This batch has no division ${person.branch} ${person.division}`);
      if (seenRolls.has(rollNumber)) refuse(`Roll number ${rollNumber} is in the file twice`);
      seenRolls.add(rollNumber);
    }
    const account = existing.get(email);
    if (!account) {
      if (students && takenRoll.has(rollNumber)) refuse(`Roll number ${rollNumber} already belongs to ${takenRoll.get(rollNumber)}`);
      fresh.push(person);
    } else if (account.departmentId !== departmentId) refuse(`${email} belongs to another department`);
    else if (account.disabledAt) refuse(`The account for ${email} is disabled`);
    else if (students ? account.role !== "student" : !isMentor(account)) refuse(`${email} is already an account that is not a ${role}`);
    else if (students) skipped.push(account.cycleId === cycleId ? email : `${email} (in batch ${account.cycle?.name ?? "none"}, not moved)`);
    else if (account.published.length) skipped.push(email);
    else add.push({ id: account.id, email });
  }
  if (errors.length) return { ...none, errors: errors.sort((a, b) => a.row - b.row) };
  if (!fresh.length && !add.length) return { ...none, skipped, errors };

  const hashes = await hashAll(fresh.map((p) => p.password));
  const users = fresh.map((p) => ({
    id: randomUUID(),
    name: p.name,
    email: p.email,
    role,
    departmentId,
    mustChangePassword: true,
    ...(students && { cycleId, branch: p.branch, division: p.division, rollNumber: p.rollNumber }),
  }));
  try {
    await withCycle(cycleId, async (tx, locked) => {
      await tx.user.createMany({ data: users });
      // The account Better Auth looks for at login, as `createUser` makes it.
      await tx.account.createMany({ data: users.map((u, i) => ({ id: randomUUID(), userId: u.id, accountId: u.id, providerId: "credential", password: hashes[i] })) });
      if (!students) {
        if (locked.allocationStartedAt) throw fixed();
        const mentorIds = [...users, ...add].map((m) => m.id);
        if ((await tx.cycleMentor.count({ where: { cycleId } })) + mentorIds.length > LIMIT.mentor) {
          throw new HttpError(409, `A batch holds at most ${LIMIT.mentor} mentors`);
        }
        await tx.cycleMentor.createMany({ data: mentorIds.map((mentorId) => ({ cycleId, mentorId })), skipDuplicates: true });
      }
      await audit(tx, cycleId, user.id, "users.imported", { role, created: users.length, added: add.length });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "An account was made while importing. Import the file again");
    throw error;
  }
  return { created: users.length, added: add.map((m) => m.email), skipped, errors };
}
