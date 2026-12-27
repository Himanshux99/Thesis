import { z } from "zod";
import { errorResponse, getViewer, handle } from "@/modules/auth/guard";
import { fileUrl, finishUpload } from "@/modules/files";

type Context = { params: Promise<{ id: string }> };

// Download: checks access, then hands over a short-lived link.
export async function GET(request: Request, { params }: Context) {
  try {
    return Response.redirect(await fileUrl(await getViewer(request.headers), (await params).id), 302);
  } catch (error) {
    return errorResponse(error);
  }
}

// The browser has finished sending the file to storage.
export const POST = (request: Request, { params }: Context) =>
  handle(request, "student", z.strictObject({}), async (viewer) => {
    await finishUpload(viewer, (await params).id);
    return {};
  });
