import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { evaluate } from "@/modules/reviews";
import { id } from "@/modules/topics/schema";
import { percent, review } from "../schema";

const text = z.string().trim().min(1).max(100).optional();
const schema = z.strictObject({
  ...review,
  members: z.array(id).min(1).max(4),
  categories: z.array(z.string().max(60)).min(1).max(10),
  // A blank field must not count as zero.
  marks: z.array(z.string().regex(/^\d{1,3}$/).transform(Number)).max(40),
  completion: percent,
  domain: text,
  qualityGrade: text,
  nature: text,
});

export const POST = (request: Request) =>
  handle(request, "mentor", schema, async (viewer, { teamId, number, ...evaluation }) => {
    await evaluate(viewer, teamId, number, evaluation);
    return {};
  }, { onTeam: true });
