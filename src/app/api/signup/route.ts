import { errorResponse, readBody } from "@/modules/auth/guard";
import { signUp, signupSchema } from "@/modules/users/signup";

// The one API with no login, so it does not use handle().
export async function POST(request: Request) {
  try {
    await signUp(await readBody(request, signupSchema));
    return Response.json({}, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
