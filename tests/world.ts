import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { createUser } from "@/modules/auth/create-user";

export const PASSWORD = "test-password-123";

// A fresh department and cycle per call, so tests never share or delete data.
export async function createWorld({ students = 0, mentors = 0 } = {}) {
  const tag = randomUUID().slice(0, 8);
  const department = await db.department.create({ data: { code: `T-${tag}` } });
  // No domain minimum, so tests about other rules can lock a team directly.
  const cycle = await db.cycle.create({ data: { name: "2026-27", departmentId: department.id, minDomains: 0 } });
  await db.division.create({ data: { departmentId: department.id, name: "A" } });

  const make = async (role: "student" | "mentor" | "super_admin", n: number) => {
    const email = `${role}${n}.${tag}@vit.edu.in`;
    const user = await createUser({
      email,
      name: `${role} ${n} ${tag}`,
      password: PASSWORD,
      role,
      departmentId: department.id,
      ...(role === "student" && { cycleId: cycle.id, division: "A" }),
    });
    return { id: user.id, name: user.name, email };
  };
  const many = async (role: "student" | "mentor", count: number) => {
    const users = [];
    for (let i = 1; i <= count; i++) users.push(await make(role, i));
    return users;
  };

  const world = { students: await many("student", students), mentors: await many("mentor", mentors) };
  await db.cycleMentor.createMany({ data: world.mentors.map((m) => ({ cycleId: cycle.id, mentorId: m.id })) });

  return {
    department,
    cycle,
    ...world,
    addAdmin: () => make("super_admin", 1),
  };
}
