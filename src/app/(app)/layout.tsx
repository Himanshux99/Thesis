import { Sidebar } from "@/components/shell";
import { HttpError } from "@/modules/auth/guard";
import { currentViewer } from "@/modules/auth/page-viewer";

// One sidebar for every signed-in page, so moving between them redraws only the content.
// Not a guard: each page checks who is asking, since this is not rendered again on navigation.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer().catch((error) => {
    if (error instanceof HttpError && error.status === 401) return null;
    throw error;
  });
  // The page sends them to log in, and keeps where they were going.
  if (!viewer) return children;
  return <Sidebar viewer={viewer}>{children}</Sidebar>;
}
