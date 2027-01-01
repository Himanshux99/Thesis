import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Initials, Stat, Status, SURFACE, type Tone } from "@/components/blocks";
import { Folder, Gauge } from "@/components/dashboard";
import { Brand } from "@/components/frame";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { PANE, PublicNav, SERIF } from "@/components/public";
import { buttonVariants } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { homeFor } from "@/modules/auth/page-viewer";
import type { Role } from "@/modules/auth/guard";

const LINE = "flex items-center gap-2.5 rounded-[7px] bg-white px-2.5 py-2 text-sm shadow-soft";

const FEATURES = [
  {
    id: "team",
    title: "Form your team",
    text: "Create a team, share its code and lock it when everyone is in.",
    mini: (
      <>
        <div className={LINE}>
          Team code<span className="ml-auto font-semibold">A1B2C3</span>
        </div>
        <div className={LINE}>
          <span className="flex -space-x-2">
            {["A B", "C D", "E F", "G H"].map((n) => (
              <Initials key={n} name={n} className="size-7 border-2 border-white text-[11px]" />
            ))}
          </span>
          <span className="ml-auto text-muted-foreground">4 of 4</span>
        </div>
        <div className={cn(LINE, "justify-between")}>
          Team locked<Status tone="done">Done</Status>
        </div>
      </>
    ),
  },
  {
    id: "mentor",
    title: "Get a mentor",
    text: "Rank the mentors you want, by their expertise. They answer round by round.",
    mini: ["Image Processing", "AI, ML & NLP", "Web Development"].map((domain, i) => (
      <div key={domain} className={LINE}>
        <span className="flex size-[26px] items-center justify-center rounded-full bg-[#cfe3fb] text-xs font-semibold text-[#004a99]">{i + 1}</span>
        {domain}
        <span className="ml-auto text-muted-foreground">Choice {i + 1}</span>
      </div>
    )),
  },
  {
    id: "reviews",
    title: "Topics and reviews",
    text: "Agree a topic with your mentor, then follow each review and your marks.",
    mini: ["Topic form", "Review 1", "Review 2", "Final Review"].map((name) => (
      <div key={name} className={cn(LINE, "py-1")}>
        <ClipboardCheckIcon size={16} aria-hidden="true" />
        {name}
      </div>
    )),
  },
];

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect(homeFor(session.user.role as Role));
  return (
    <div className="mx-auto grid w-full max-w-[1240px] gap-2.5 p-2.5">
      <div className={cn(PANE, "min-w-0")}>
        <PublicNav>
          <nav aria-label="Page" className="flex gap-6 text-[14.5px] max-md:hidden">
            <a href="#team" className="hover:text-brand-ink">Team</a>
            <a href="#mentor" className="hover:text-brand-ink">Mentor</a>
            <a href="#reviews" className="hover:text-brand-ink">Reviews</a>
          </nav>
        </PublicNav>
        <main className="px-4 pt-[clamp(28px,5vw,56px)] text-center">
          <span className="inline-block rounded-md border border-[#d5d5d5] bg-[#efefef] px-3 py-1 text-sm text-muted-foreground">For final-year students</span>
          <h1 className="mx-auto my-4 max-w-[15ch] text-[clamp(38px,6vw,62px)] leading-[1.04] font-medium tracking-[-0.045em]">
            Run your final-year <em className={SERIF}>project</em> in one place
          </h1>
          <p className="mx-auto mb-6 max-w-[46ch] text-[17px] text-[#484848]">Team, mentor, topic and reviews, from the first form to your final marks.</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link href="/login" className={buttonVariants()}>
              Log in
            </Link>
            <Link href="/signup" className={buttonVariants({ variant: "outline" })}>
              Create a student account
            </Link>
          </div>
          <Preview />
        </main>
      </div>

      <section className={cn(PANE, "min-w-0 px-4 py-[clamp(28px,5vw,60px)] md:px-11")}>
        <h2 className="mb-7 max-w-[16ch] text-[clamp(28px,4vw,42px)] leading-[1.08] font-medium tracking-[-0.04em]">
          Three steps to your <em className={SERIF}>final review</em>
        </h2>
        <ul className="grid gap-3.5 md:grid-cols-3">
          {FEATURES.map(({ id, title, text, mini }) => (
            <li key={id} id={id} className={cn(SURFACE, "flex flex-col gap-1.5 p-4")}>
              <div aria-hidden="true" className="grid h-[178px] content-center gap-[7px] rounded-[9px] bg-[#ededed] p-4">
                {mini}
              </div>
              <h3 className="mt-3 text-lg font-medium">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="m-2 flex flex-wrap items-end justify-between gap-6 rounded-[10px] bg-[#181818] px-4 py-[clamp(32px,5vw,60px)] text-white outline-8 -outline-offset-1 outline-white md:px-11">
        <h2 className="max-w-[15ch] text-[clamp(30px,4.4vw,46px)] leading-[1.06] font-medium tracking-[-0.04em]">
          Start with your <em className={SERIF}>team</em>
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/signup" className={buttonVariants()}>
            Create a student account
          </Link>
          <Link href="/login" className={buttonVariants({ variant: "outline" })}>
            Log in
          </Link>
        </div>
      </footer>
    </div>
  );
}

// A picture of the admin's screen, with made-up numbers. Fixed width and zoomed to fit.
function Preview() {
  return (
    <div inert aria-hidden="true" className="relative mx-1 mt-11 h-[clamp(300px,42vw,500px)] overflow-hidden rounded-t-[14px] border border-b-0 border-white bg-app text-left md:mx-6">
      <div className="grid w-[1180px] grid-cols-[216px_minmax(0,1fr)] [zoom:0.62] md:[zoom:0.68] lg:[zoom:0.85] xl:[zoom:0.96]">
        <div className="flex flex-col gap-1 px-3 py-4 text-[14.5px]">
          <Brand className="mb-4 px-2" />
          {["Teams", "Mentors", "Forms & timeline", "Batches", "Users", "Marks"].map((name, i) => (
            <span key={name} className={cn("rounded-lg px-2.5 py-2", !i && "bg-white font-medium shadow-lift")}>
              {name}
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-4 border-l border-white bg-canvas p-6">
          <p className="text-[25px] font-medium tracking-tight">Teams</p>
          <div className="grid grid-cols-[minmax(0,1fr)_270px] items-start gap-4">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-4 gap-3">
                <Stat label="Total teams" value={24} icon={UsersRoundIcon} />
                <Stat label="With a mentor" value={15} icon={GraduationCapIcon} />
                <Stat label="Ranked mentors" value={21} icon={ClipboardCheckIcon} />
                <Stat label="Unteamed" value={5} icon={UsersRoundIcon} />
              </div>
              <div className="grid grid-cols-3 gap-3.5">
                <Folder title="Team formation" color="#12a5b8" when="Ended" done={91} all={96} what="students in teams" />
                <Folder title="Mentor ranking" color="#8f74e0" when="Ended" done={21} all={24} what="teams ranked" />
                <Folder title="Allocation round 1" color="#2f7bf6" when="In progress" done={15} all={24} what="teams matched" />
              </div>
              <div className={cn(SURFACE, "flex flex-col p-5")}>
                <p className="mb-2 text-[17px] font-medium tracking-tight">Teams overview</p>
                {[
                  ["IT1", "A1B2C3", "done", "Has a mentor"],
                  ["IT2", "D4E5F6", "wait", "Ranked, ready"],
                  ["IT3", "G7H8J9", "neutral", "Has not ranked mentors"],
                ].map(([group, code, tone, status]) => (
                  <div key={code} className="grid grid-cols-[80px_120px_1fr] border-t py-3 text-sm">
                    <span>{group}</span>
                    <span className="font-semibold">{code}</span>
                    <span>
                      <Status tone={tone as Tone}>{status}</Status>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <Gauge
              total={24}
              segments={[
                { label: "Has not ranked", value: 3, color: "#d2d2d2" },
                { label: "Ranked, ready", value: 6, color: "#2f7bf6" },
                { label: "Has a mentor", value: 15, color: "#0b9d58" },
              ]}
            />
          </div>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[110px] bg-linear-to-b from-transparent to-panel" />
    </div>
  );
}
