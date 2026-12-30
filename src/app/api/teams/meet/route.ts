import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveMeetLink } from "@/modules/teams/meet";
import { id } from "@/modules/topics/schema";
import { review } from "../../reviews/schema";

const isWeb = (link: string) => ["http:", "https:"].includes(URL.parse(link)?.protocol ?? "");
// Blank removes the link.
const url = z.string().trim().max(500).refine((link) => !link || isWeb(link));

export const POST = (request: Request) =>
  handle(request, ["student", "mentor", "super_admin"], z.strictObject({ teamId: id, number: review.number.optional(), url }), async (viewer, body) => {
    await saveMeetLink(viewer, body.teamId, body.number, body.url);
    return {};
  }, { onTeam: true });
