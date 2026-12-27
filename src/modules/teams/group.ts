import { randomInt } from "node:crypto";
import type { Cycle } from "@/generated/prisma/client";
import type { Tx } from "@/modules/allocation/store";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no O, 0, I or 1

export const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");

// Department code and sequence, e.g. IT10. Locked teams cannot be deleted, so counting is enough.
// Call inside withCycle, so two locks cannot take the same number.
export const nextGroupId = async (tx: Tx, cycle: Cycle) => (await nextGroupIds(tx, cycle, 1))[0];

export async function nextGroupIds(tx: Tx, cycle: Cycle, count: number) {
  const { code } = await tx.department.findUniqueOrThrow({ where: { id: cycle.departmentId } });
  const taken = await tx.team.count({ where: { cycleId: cycle.id, groupId: { not: null } } });
  return Array.from({ length: count }, (_, i) => `${code}${taken + i + 1}`);
}
