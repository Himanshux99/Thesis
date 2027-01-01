import pg from "pg";
import { describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { adminOverview } from "@/modules/allocation/admin";
import { analytics } from "@/modules/analytics";
import { listRequests } from "@/modules/allocation";
import { mentorOverview } from "@/modules/overview";
import { allMarks } from "@/modules/reviews";
import { approvalStatus } from "@/modules/topics";
import { listUsers } from "@/modules/users/admin";
import type { Viewer } from "@/modules/auth/guard";
import { createWorld } from "./world";

// A list that queries once per row gets slower with every team. These must not.
describe("query counts do not grow with the data", () => {
  it("reads every list in the same number of queries for 1 team as for 4", async () => {
    const world = await createWorld({ students: 4, mentors: 1 });
    const admin = await world.addAdmin();
    const scope = { cycleId: world.cycle.id, departmentId: world.department.id };
    const viewer = (id: string, role: string) => ({ user: { id, role }, scope, readOnly: false }) as unknown as Viewer;
    const office = viewer(admin.id, "super_admin");
    const mentor = viewer(world.mentors[0].id, "mentor");

    const addTeam = async (i: number) => {
      const userId = world.students[i].id;
      const team = await db.team.create({
        data: { ...scope, code: `Q${i}${world.department.code.slice(2)}`, leaderId: userId, lockedAt: new Date(), members: { create: { userId, ...scope } } },
      });
      await db.allocationRequest.create({ data: { ...scope, teamId: team.id, mentorId: world.mentors[0].id, status: "accepted" } });
      await db.topic.create({ data: { teamId: team.id, title: "T", description: "D", status: "approved" } });
      await db.review.create({ data: { teamId: team.id, number: 1, status: "completed" } });
    };

    const reads = {
      adminOverview: () => adminOverview(office),
      mentorOverview: () => mentorOverview(office),
      approvalStatus: () => approvalStatus(office),
      allMarks: () => allMarks(office),
      listUsers: () => listUsers(office),
      analytics: () => analytics(office),
      listRequests: () => listRequests(mentor),
    };
    const count = async () => {
      const spy = vi.spyOn(pg.Client.prototype, "query");
      const counts: Record<string, number> = {};
      for (const [name, read] of Object.entries(reads)) {
        spy.mockClear();
        await read();
        counts[name] = spy.mock.calls.length;
      }
      spy.mockRestore();
      return counts;
    };

    await addTeam(0);
    const one = await count();
    for (const i of [1, 2, 3]) await addTeam(i);
    expect(await count()).toEqual(one);
    for (const queries of Object.values(one)) expect(queries).toBeGreaterThan(0); // the spy sees them
    console.log(one);
  });
});
