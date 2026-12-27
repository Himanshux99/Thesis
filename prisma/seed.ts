import "dotenv/config";
import { db } from "../src/lib/db";
import { createUser } from "../src/modules/auth/create-user";

// Placeholder accounts for development. Safe to repeat: existing rows are left alone.
const password = process.env.SEED_PASSWORD ?? "";
if (password.length < 8) throw new Error("SEED_PASSWORD must be at least 8 characters");

const department = await db.department.upsert({ where: { code: "IT" }, update: {}, create: { code: "IT" } });
const departmentId = department.id;
const cycle = await db.cycle.upsert({
  where: { departmentId_name: { departmentId, name: "2026-27" } },
  update: {},
  create: { departmentId, name: "2026-27", mentorsToRank: 3 },
});

for (const name of ["A", "B"]) {
  await db.division.upsert({ where: { departmentId_name: { departmentId, name } }, update: {}, create: { departmentId, name } });
}
for (const name of ["Web Development", "Machine Learning", "Cyber Security", "IoT", "Mobile Apps"]) {
  await db.domain.upsert({ where: { departmentId_name: { departmentId, name } }, update: {}, create: { departmentId, name } });
}

type Account = Omit<Parameters<typeof createUser>[0], "password" | "departmentId">;
async function ensure(account: Account) {
  const found = await db.user.findUnique({ where: { email: account.email } });
  if (found) return found.id;
  console.log(`created ${account.email}`);
  return (await createUser({ ...account, password, departmentId })).id;
}
const student = (n: number) =>
  ensure({ role: "student", cycleId: cycle.id, email: `student${n}@vit.edu.in`, name: `Student ${n}`, division: "A", rollNumber: `IT${String(n).padStart(3, "0")}` });

await ensure({ role: "super_admin", email: "admin@vit.edu.in", name: "Super Admin" });
const mentors = [];
for (let n = 1; n <= 10; n++) mentors.push(await ensure({ role: "mentor", email: `mentor${n}@vit.edu.in`, name: `Mentor ${n}` }));

// Two domains of expertise each, for mentors that have none.
const domains = await db.domain.findMany({ where: { departmentId }, orderBy: { name: "asc" } });
for (const [i, id] of mentors.entries()) {
  if (await db.domain.count({ where: { mentors: { some: { id } } } })) continue;
  const picked = [domains[i % domains.length], domains[(i + 1) % domains.length]];
  await db.user.update({ where: { id }, data: { expertise: { connect: picked.map((d) => ({ id: d.id })) } } });
}

// Students 1 to 6 have no team, for trying out teams and invites.
for (let n = 1; n <= 6; n++) await student(n);

// Five locked teams of four (students 11 to 30), ready to rank mentors.
for (const [i, code] of ["SEEDA2", "SEEDB2", "SEEDC2", "SEEDD2", "SEEDE2"].entries()) {
  const ids = [];
  for (let n = 0; n < 4; n++) ids.push(await student(11 + i * 4 + n));
  if (await db.teamMember.count({ where: { cycleId: cycle.id, userId: { in: ids } } })) continue;
  const scope = { cycleId: cycle.id, departmentId };
  await db.team.create({
    data: {
      ...scope,
      code,
      leaderId: ids[0],
      lockedAt: new Date(),
      groupId: `IT${(await db.team.count({ where: { cycleId: cycle.id, groupId: { not: null } } })) + 1}`,
      members: { create: ids.map((userId) => ({ userId, ...scope })) },
    },
  });
  console.log(`created team ${code}`);
}

if (!(await db.cycleMentor.count({ where: { cycleId: cycle.id } }))) {
  await db.cycleMentor.createMany({ data: mentors.map((mentorId) => ({ cycleId: cycle.id, mentorId })) });
  await db.cycle.update({ where: { id: cycle.id }, data: { mentorsToRank: 3 } });
}
if (!(await db.round.count({ where: { cycleId: cycle.id } }))) {
  // Three rounds, three days apart, on whole minutes so the admin form keeps them as they are.
  const minute = Math.floor(Date.now() / 60_000) * 60_000;
  await db.round.createMany({
    data: [1, 2, 3].map((number) => ({ cycleId: cycle.id, number, deadline: new Date(minute + number * 3 * 86_400_000) })),
  });
}
await db.$disconnect();
