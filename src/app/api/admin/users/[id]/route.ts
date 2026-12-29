import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { deleteUser, resetPassword, saveDetails, saveProfile, setAlsoMentor, setDisabled, setExpertise } from "@/modules/users/admin";

const schema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.enum(["disable", "enable", "addMentor", "removeMentor", "delete"]) }),
  z.strictObject({
    action: z.literal("profile"),
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().toLowerCase().max(200).pipe(z.email().endsWith("@vit.edu.in")),
  }),
  z.strictObject({ action: z.literal("password"), password: z.string().min(8).max(128) }),
  z.strictObject({ action: z.literal("details"), branch: z.string().trim().min(1).max(40), division: z.string().trim().min(1).max(10), rollNumber: z.string().trim().min(1).max(20) }),
  z.strictObject({ action: z.literal("expertise"), domainIds: z.array(z.string().max(100)).max(50).default([]) }),
]);

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "super_admin", schema, async (viewer, body) => {
    const { id } = await params;
    if (body.action === "password") await resetPassword(viewer, id, body.password);
    else if (body.action === "delete") await deleteUser(viewer, id);
    else if (body.action === "profile") await saveProfile(viewer, id, { name: body.name, email: body.email });
    else if (body.action === "details") await saveDetails(viewer, id, { branch: body.branch, division: body.division, rollNumber: body.rollNumber });
    else if (body.action === "expertise") await setExpertise(viewer, id, body.domainIds);
    else if (body.action === "disable" || body.action === "enable") await setDisabled(viewer, id, body.action === "disable");
    else await setAlsoMentor(viewer, id, body.action === "addMentor");
    return {};
  });
