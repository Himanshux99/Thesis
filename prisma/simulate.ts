// Wipes and reseeds the testing copies the dev switcher opens: `npx tsx prisma/simulate.ts [stage ...]`, all by default.
// Each copy is its own schema, named after the app's plus _sim_<stage>. The app's schema is never written to.
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import type { Prisma, ReviewStatus, TopicStatus } from "../src/generated/prisma/client";
import { auth } from "../src/lib/auth";
import { db } from "../src/lib/db";
import { isStage, STAGES, type Stage } from "../src/lib/sim-stages";
import { stageUrl } from "../src/lib/sim";
import { DEFAULT_MARKING } from "../src/modules/reviews/marking";

const app = process.env.DATABASE_URL;
if (!app) throw new Error("DATABASE_URL is not set");
const password = process.env.SEED_PASSWORD ?? "";
if (password.length < 8) throw new Error("SEED_PASSWORD must be at least 8 characters");
const asked = process.argv.slice(2);
if (!asked.every(isStage)) throw new Error(`Stages are: ${Object.keys(STAGES).join(", ")}`);
const schemaOf = (url: string) => new URL(url).searchParams.get("schema") ?? "public";

// What a team has reached. A number is that review: "2:submitted" means earlier reviews are completed.
type State =
  | "solo" | "pair" | "full" | "locked" | "domains" | "ranked"
  | "unmatched"
  | "no-topic" | "draft" | "pending" | "changes" | "rejected-topic" | "approved" | "signed"
  | `${1 | 2 | 3}:${"not-started" | "in-progress" | "submitted" | "sent-back" | "completed"}`;

const times = (count: number, state: State) => Array<State>(count).fill(state);
const review = (n: 1 | 2 | 3): State[] => [
  ...times(3, `${n}:not-started`),
  ...times(3, `${n}:in-progress`),
  ...times(5, `${n}:submitted`),
  ...times(2, `${n}:sent-back`),
  ...times(5, `${n}:completed`),
];

const PLAN: Record<Stage, State[]> = {
  formation: [...times(3, "solo"), ...times(3, "pair"), ...times(4, "full"), ...times(3, "locked"), ...times(3, "domains"), ...times(5, "ranked")],
  topics: [...times(3, "unmatched"), ...times(3, "no-topic"), ...times(2, "draft"), ...times(5, "pending"), ...times(3, "changes"), ...times(2, "rejected-topic"), ...times(2, "approved"), ...times(3, "signed")],
  review1: ["pending", "approved", ...review(1)],
  review2: ["signed", "1:submitted", "1:sent-back", ...review(2)],
  final: ["1:completed", "2:submitted", "2:sent-back", ...review(3)],
};

// Not `migrate deploy`: it runs 10_batch_domains before 2_topics, which fails on an empty schema.
async function rebuild(url: string, schema: string) {
  const folder = "prisma/migrations";
  const names = readdirSync(folder).filter((name) => !name.endsWith(".toml")).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  // Schema changes need a session, on 5432.
  const client = new pg.Client({ connectionString: url.replace(":6543/", ":5432/") });
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE; CREATE SCHEMA "${schema}"; SET search_path TO "${schema}"`);
    for (const name of names) await client.query(readFileSync(`${folder}/${name}/migration.sql`, "utf8"));
  } finally {
    await client.end();
  }
}

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const ahead = (days: number) => ago(-days);

async function seed(stage: Stage, hash: string) {
  const departmentId = "dept-it";
  const cycleId = "cycle-sim";
  await db.department.create({ data: { id: departmentId, code: "IT" } });
  const formation = stage === "formation";
  await db.cycle.create({
    data: {
      id: cycleId,
      departmentId,
      name: "2026-27",
      mentorsToRank: 3,
      divisions: { IT: ["A", "B"] },
      formationDeadline: formation ? ahead(14) : ago(90),
      rankingDeadline: formation ? ahead(18) : ago(80),
      allocationStartedAt: formation ? null : ago(75),
      rounds: { create: [1, 2, 3].map((number) => ({ number, deadline: formation ? ahead(18 + number * 3) : ago(75 - number * 3) })) },
    },
  });

  const names = ["Web Development", "Machine Learning", "Cyber Security", "IoT", "Mobile Apps"];
  const domains = names.map((name, i) => ({ id: `domain-${i}`, cycleId, name }));
  await db.domain.createMany({ data: domains });

  const users: Prisma.UserCreateManyInput[] = [];
  const addUser = (id: string, email: string, name: string, data: Partial<Prisma.UserCreateManyInput> = {}) => {
    // Spaced out, so the switcher lists accounts in the order made.
    users.push({ id, email, name, departmentId, createdAt: new Date(ago(100).getTime() + users.length * 1000), ...data });
    return id;
  };
  addUser("admin", "admin@vit.edu.in", "Super Admin", { role: "super_admin" });
  const mentors = Array.from({ length: 10 }, (_, i) => addUser(`mentor-${i}`, `mentor${i + 1}@vit.edu.in`, `Mentor ${i + 1}`, { role: "mentor" }));

  let students = 0;
  const addStudent = (name: string) => {
    const n = ++students;
    return addUser(`student-${n}`, `student${n}@vit.edu.in`, name, {
      cycleId,
      branch: "IT",
      division: n % 2 ? "A" : "B",
      rollNumber: `IT${String(n).padStart(3, "0")}`,
    });
  };
  const teams = PLAN[stage].map((state, i) => {
    const size = state === "solo" ? 1 : state === "pair" ? 2 : i % 4 === 3 ? 3 : 4;
    const label = `T${String(i + 1).padStart(2, "0")}`;
    // The leader's name says what the team is there to test.
    const ids = Array.from({ length: size }, (_, m) => addStudent(m ? `${label} member ${m + 1}` : `${label} leader (${state})`));
    return { state, label, ids };
  });
  for (let i = 1; i <= 6; i++) addStudent(`No team ${i}`);

  await db.user.createMany({ data: users });
  await db.account.createMany({ data: users.map((u) => ({ id: `account-${u.id}`, accountId: u.id, providerId: "credential", userId: u.id, password: hash })) });
  await db.cycleMentor.createMany({ data: mentors.map((mentorId) => ({ cycleId, mentorId })) });
  for (const [i, id] of mentors.entries()) {
    await db.user.update({ where: { id }, data: { expertise: { connect: [{ id: domains[i % 5].id }, { id: domains[(i + 1) % 5].id }] } } });
  }

  const forms = { topics: ["topic"], review1: ["topic", "review1"], review2: ["topic", "review1", "review2"], final: ["topic", "review1", "review2", "review3"], formation: [] }[stage];
  await db.formWindow.createMany({
    // The newest form is the one in progress; the earlier ones are past their deadlines.
    data: forms.map((form, i) => ({ cycleId, form, open: true, deadline: i === forms.length - 1 ? ahead(21) : ago((forms.length - 1 - i) * 14) })),
  });

  let group = 0;
  for (const [i, { state, label, ids }] of teams.entries()) {
    const teamId = `team-${i + 1}`;
    const scope = { cycleId, departmentId };
    const early = ["solo", "pair", "full"].includes(state);
    const picked = !early && state !== "locked";
    const ranked = picked && state !== "domains";
    const mentorId = mentors[i % 10];
    const choices = [0, 1, 2].map((n) => mentors[(i + n) % 10]);
    const request = { ...scope, mentorId, rank: 1, round: 1 };
    const matched = !formation && state !== "unmatched";

    const [at, progress] = state.includes(":") ? state.split(":") : [];
    const number = Number(at ?? 0);
    const approved = matched && (number > 0 || state === "approved" || state === "signed");
    const topicStatus: TopicStatus | null = approved
      ? "approved"
      : (({ pending: "pending", changes: "changes_requested", "rejected-topic": "rejected" } as Record<string, TopicStatus>)[state] ?? null);
    const feedback = topicStatus === "changes_requested" ? "Narrow the scope and say which data you will use." : topicStatus === "rejected" ? "Too close to last year's project." : undefined;
    const title = `${label}: ${names[i % 5]} project`;
    const upload = (name: string, extra: object = {}) => ({ name, key: `sim/${stage}/${teamId}/${name}`, type: "application/pdf", size: 1024, ready: true, ...extra });

    const reviews = [1, 2, 3].slice(0, number).flatMap((n) => {
      const where = n < number ? "completed" : progress;
      if (where === "not-started") return [];
      const status = ({ "in-progress": "in_progress", submitted: "submitted", "sent-back": "rejected", completed: "completed" } as Record<string, ReviewStatus>)[where];
      const done = status === "completed";
      // Only some have written their entry while a review is still in progress.
      const written = status === "in_progress" ? ids.slice(0, 2) : ids;
      const when = ago((number - n) * 14 + 3);
      return [{
        number: n,
        status,
        completion: status === "in_progress" ? null : n * 30,
        submittedAt: status === "in_progress" ? null : when,
        reason: status === "rejected" ? "Add screenshots of the working modules." : null,
        ...(done && {
          completedAt: when,
          domain: "Web Development",
          qualityGrade: "B - Good",
          nature: "Application Based",
          category: n === 1 ? "B - Good" : null,
          projectType: n === 1 ? "Application" : null,
          remarks: "Good progress.",
          marks: { create: ids.map((userId, m) => ({ userId, marks: Object.fromEntries(DEFAULT_MARKING[`${n}` as "1"].map((c, k) => [c.name, c.max - ((i + m + k) % 3)])) })) },
        }),
        contributions: { create: written.map((userId, m) => ({ userId, text: `Built module ${m + 1} and tested it.` })) },
      }];
    });

    await db.team.create({
      data: {
        id: teamId,
        code: `SIM${String(i + 1).padStart(3, "0")}`,
        ...scope,
        leaderId: ids[0],
        lockedAt: early ? null : ago(85),
        groupId: early ? null : `IT${++group}`,
        members: { create: ids.map((userId) => ({ userId, ...scope })) },
        domains: picked ? { connect: [0, 1, 2].map((n) => ({ id: domains[(i + n) % 5].id })) } : undefined,
        preferences: ranked ? { create: choices.map((id, n) => ({ rank: n + 1, mentorId: id })) } : undefined,
        invites: formation && ids.length < 4 && early ? { create: { email: `student${students - (i % 6)}@vit.edu.in` } } : undefined,
        requests: formation
          ? undefined
          : matched
            ? { create: { ...request, status: "accepted", decidedAt: ago(73) } }
            : // Turned down in every round: waiting for the admin to match it.
              { create: choices.map((id, n) => ({ ...scope, mentorId: id, rank: n + 1, round: n + 1, status: "rejected" as const, decidedAt: ago(72 - n * 3) })) },
        topicDrafts: state === "draft" ? { create: { title, description: "Still writing this.", links: [] } } : undefined,
        topics: topicStatus
          ? {
              create: {
                title,
                description: "A system that helps the department track this work from start to finish.",
                links: ["https://github.com/"],
                status: topicStatus,
                events: {
                  create: [
                    { actorId: ids[0], action: "created", createdAt: ago(40) },
                    ...(topicStatus === "pending" ? [] : [{ actorId: mentorId, action: topicStatus, feedback, createdAt: ago(38) }]),
                  ],
                },
              },
            }
          : undefined,
        uploads: state === "signed" || number > 0 ? { create: upload("signed-approval-form.pdf") } : undefined,
        reviews: reviews.length ? { create: reviews } : undefined,
      },
    });
    if (progress === "sent-back") {
      await db.auditLog.create({ data: { cycleId, actorId: mentorId, action: "review.rejected", data: { teamId, number, reason: "Add screenshots of the working modules." } } });
    }
  }
  console.log(`${STAGES[stage]}: ${teams.length} teams, ${students} students`);
}

const hash = await (await auth.$context).password.hash(password);
for (const stage of asked.length ? asked : (Object.keys(STAGES) as Stage[])) {
  const url = stageUrl(app, stage);
  const schema = schemaOf(url);
  const test = process.env.TEST_DATABASE_URL;
  if (!/^\w+_sim_[a-z0-9]+$/.test(schema) || (test && schema === schemaOf(test))) throw new Error(`Refusing to wipe "${schema}"`);
  await rebuild(url, schema);
  process.env.DATABASE_URL = url; // db now talks to this copy
  await seed(stage, hash);
  await db.$disconnect();
}
