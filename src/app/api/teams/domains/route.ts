import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveDomains } from "@/modules/teams";
import { id } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ domainIds: z.array(id).max(10).default([]) }), async (viewer, { domainIds }) => {
    await saveDomains(viewer, domainIds);
    return {};
  });
