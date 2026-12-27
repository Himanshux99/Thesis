import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { resetPassword, setAlsoMentor, setDisabled } from "@/modules/users/admin";

const schema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.enum(["disable", "enable", "addMentor", "removeMentor"]) }),
  z.strictObject({ action: z.literal("password"), password: z.string().min(8).max(128) }),
]);

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "super_admin", schema, async (viewer, body) => {
    const { id } = await params;
    if (body.action === "password") await resetPassword(viewer, id, body.password);
    else if (body.action === "disable" || body.action === "enable") await setDisabled(viewer, id, body.action === "disable");
    else await setAlsoMentor(viewer, id, body.action === "addMentor");
    return {};
  });
