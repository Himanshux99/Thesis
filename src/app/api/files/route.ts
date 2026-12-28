import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { startUpload } from "@/modules/files";
import { ARCHIVE_TYPES, FILE_TYPES, MAX_BYTES } from "@/modules/files/rules";
import { id } from "@/modules/topics/schema";

const schema = z.strictObject({
  teamId: id,
  topicId: id.nullable(),
  contributionId: id.nullable().default(null),
  name: z.string().trim().min(1).max(200),
  type: z.enum(Object.values({ ...FILE_TYPES, ...ARCHIVE_TYPES })),
  project: z.boolean().default(false),
  size: z.number().int().min(1).max(MAX_BYTES),
});

export const POST = (request: Request) =>
  handle(request, "student", schema, async (viewer, file) => ({ status: 201, data: await startUpload(viewer, file) }));
