import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveDraft } from "@/modules/topics/drafts";
import { draftFields, id } from "@/modules/topics/schema";

const body = z
  .strictObject({ teamId: id, id: id.optional(), ...draftFields })
  .refine((draft) => draft.title || draft.description || draft.links.length);

export const POST = (request: Request) =>
  handle(request, "student", body, async (viewer, { teamId, id, ...input }) => ({ data: await saveDraft(viewer, teamId, id, input) }));
