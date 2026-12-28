import { SearchIcon } from "@/components/icons/search";
import Link from "next/link";
import { Empty } from "@/components/blocks";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-3 p-4 pt-16">
      <Empty icon={SearchIcon} title="Page not found">
        The link may be old, or this belongs to another team.
      </Empty>
      <Link href="/" className={buttonVariants({ className: "w-full" })}>
        Go to your home page
      </Link>
    </main>
  );
}
