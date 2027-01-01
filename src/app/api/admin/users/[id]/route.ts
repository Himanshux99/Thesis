import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { deleteUser, resetPassword, saveAccount, setAlsoMentor, setDisabled, setExpertise, setMentorBatches } from "@/modules/users/admin";

const text = (max: number) => z.string().trim().min(1).max(max);

const schema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.enum(["disable", "enable", "addMentor", "removeMentor", "delete"]) }),
  z.strictObject({
    action: z.literal("account"),
    name: text(100),
    email: z.string().trim().toLowerCase().max(200).pipe(z.email().endsWith("@vit.edu.in")),
    role: z.enum(["student", "mentor", "super_admin"]),
    cycleId: text(100).optional(),
    branch: text(40).optional(),
    division: text(10).optional(),
    rollNumber: text(20).optional(),
  }),
  z.strictObject({ action: z.literal("password"), password: z.string().min(8).max(128) }),
  z.strictObject({ action: z.literal("expertise"), domainIds: z.array(z.string().max(100)).max(50).default([]) }),
  z.strictObject({ action: z.literal("batches"), cycleIds: z.array(z.string().max(100)).max(50).default([]) }),
]);

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "super_admin", schema, async (viewer, body) => {
    const { id } = await params;
    if (body.action === "password") await resetPassword(viewer, id, body.password);
    else if (body.action === "delete") await deleteUser(viewer, id);
    else if (body.action === "account") {
      const { action: _, ...account } = body;
      await saveAccount(viewer, id, account);
    } else if (body.action === "expertise") await setExpertise(viewer, id, body.domainIds);
    else if (body.action === "batches") await setMentorBatches(viewer, id, body.cycleIds);
    else if (body.action === "disable" || body.action === "enable") await setDisabled(viewer, id, body.action === "disable");
    else await setAlsoMentor(viewer, id, body.action === "addMentor");
    return {};
  });
