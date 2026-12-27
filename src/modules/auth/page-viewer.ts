import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getViewer, hasRole, HttpError, type Role } from "./guard";

export const homeFor = (role: Role) => ({ student: "/student", mentor: "/mentor", super_admin: "/admin" })[role];

// Same guard as the APIs, for pages: logged out goes to login, wrong role goes home.
export async function pageViewer(role: Role) {
  const viewer = await getViewer(await headers()).catch((error) => {
    if (error instanceof HttpError && error.status === 401) redirect("/login");
    throw error;
  });
  if (!hasRole(viewer.user, role)) redirect(homeFor(viewer.user.role));
  return viewer;
}
