import { db } from "@/lib/db";
import type { Viewer } from "@/modules/auth/guard";
import { adminOverview } from "@/modules/allocation/admin";
import { membersAsOf, pastIn } from "@/modules/users/history";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";

const topicText = { pending: "Waiting", changes_requested: "Changes requested", rejected: "Rejected", approved: "Approved" };
const reviewText = { in_progress: "In progress", submitted: "Submitted", rejected: "Sent back", completed: "Completed" };

// Every mentor of the batch with their teams, then the teams that have none.
export async function mentorOverview(viewer: Viewer) {
  const { scope } = viewer;
  const [{ mentors: active }, people, rows] = await Promise.all([
    adminOverview(viewer),
    db.user.findMany({
      where: { departmentId: scope.departmentId },
      select: { id: true, email: true, expertise: { where: { cycleId: scope.cycleId }, select: { name: true }, orderBy: { name: "asc" } } },
    }),
    db.team.findMany({
      where: scope,
      include: {
        members: { include: { user: { select: { id: true, name: true, email: true, rollNumber: true, branch: true, division: true, past: pastIn(scope.cycleId) } } } },
        requests: { where: { status: "accepted" }, select: { mentorId: true, mentor: { select: { name: true } } } },
        topics: { select: { title: true, status: true }, orderBy: { createdAt: "desc" } },
        reviews: { select: { number: true, status: true, completion: true } },
      },
      orderBy: [{ groupId: "asc" }, { code: "asc" }],
    }),
  ]);
  const teams = rows.map((team) => {
    const approved = team.topics.find((t) => t.status === "approved");
    const members = membersAsOf(team.members);
    return {
      id: team.id,
      code: team.code,
      groupId: team.groupId,
      mentorId: team.requests[0]?.mentorId,
      mentorName: team.requests[0]?.mentor.name,
      leader: members.find((m) => m.userId === team.leaderId)?.user.name ?? "",
      members: members.map((m) => m.user),
      topicStatus: approved ? "Approved" : team.topics[0] ? topicText[team.topics[0].status] : "Not submitted",
      title: approved?.title ?? "",
      reviews: REVIEWS.map((number) => {
        const review = team.reviews.find((r) => r.number === number);
        const text = !review ? "Not started" : reviewText[review.status] + (review.completion == null ? "" : `, ${review.completion}%`);
        return { name: reviewName(number), done: review?.status === "completed", text };
      }),
    };
  });
  // A mentor disabled after matching still has teams to account for.
  const gone = new Map(teams.flatMap((t) => (t.mentorId && !active.some((m) => m.id === t.mentorId) ? [[t.mentorId, t.mentorName!] as const] : [])));
  const mentors = [...active, ...[...gone].map(([id, name]) => ({ id, name: `${name} (disabled)`, first: 0, ranked: 0, declined: 0 }))];
  return {
    mentors: mentors.map((m) => {
      const person = people.find((p) => p.id === m.id);
      return {
        ...m,
        email: person?.email ?? "",
        domains: person?.expertise.map((d) => d.name).join("; ") ?? "",
        teams: teams.filter((t) => t.mentorId === m.id),
      };
    }),
    unmatched: teams.filter((t) => !t.mentorId),
  };
}

export type Overview = Awaited<ReturnType<typeof mentorOverview>>;

// Students type the names and titles, so a cell must not start a spreadsheet formula.
const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

export function overviewCsv({ mentors, unmatched }: Overview) {
  const header = ["Mentor", "Mentor email", "Domains", "Group ID", "Team code", "Leader", "Members", "Member count", "Topic status", "Topic title", ...REVIEWS.map(reviewName)];
  const row = (mentor: string[], team?: Overview["unmatched"][number]) =>
    team
      ? [
          ...mentor,
          team.groupId ?? "",
          team.code,
          team.leader,
          team.members.map((m) => (m.rollNumber ? `${m.name} (${m.rollNumber})` : m.name)).join("; "),
          String(team.members.length),
          team.topicStatus,
          team.title,
          ...team.reviews.map((r) => r.text),
        ]
      : [...mentor, ...Array<string>(header.length - mentor.length).fill("")];
  const rows = [
    header,
    ...mentors.flatMap((m) => {
      const who = [m.name, m.email, m.domains];
      return m.teams.length ? m.teams.map((t) => row(who, t)) : [row(who)];
    }),
    ...unmatched.map((t) => row(["No mentor", "", ""], t)),
  ];
  // The mark at the start makes Excel read it as UTF-8.
  return "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
