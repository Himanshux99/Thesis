import { expect, test } from "vitest";
import { plainText } from "@/components/markdown";
import { turn } from "@/components/topics/turn";

test("says whose move the topic is", () => {
  const open = { state: "open" as const, deadline: null };
  const locked = { state: "locked" as const, deadline: new Date(0) };
  const closed = { state: "closed" as const, deadline: null };
  const t = (status: "pending" | "changes_requested" | "rejected" | "approved") => ({ title: "A", status });
  const who = (args: Partial<Parameters<typeof turn>[0]>) => turn({ topics: [], form: open, canAct: true, ...args })[1];

  expect(who({})).toBe("Your turn");
  expect(who({ topics: [t("rejected")] })).toBe("Your turn");
  expect(who({ topics: [t("pending")] })).toBe("With your mentor");
  expect(who({ topics: [t("pending"), t("changes_requested")] })).toBe("Your turn");
  expect(who({ topics: [t("changes_requested")], form: locked })).toBe("Deadline passed");
  expect(who({ form: closed })).toBe("Not open yet");
  expect(who({ topics: [t("approved")], canAct: false })).toBe("Approved");
  expect(who({ canAct: false })).toBe("Closed");
  expect(who({ mentor: true, topics: [t("pending")] })).toBe("Your turn");
  expect(who({ mentor: true, topics: [t("pending")], canAct: false })).toBe("Closed");
});

test("previews drop Markdown marks but keep the words", () => {
  expect(plainText("## Aim\n- A **bold** [link](https://a.in) for snake_case")).toBe("Aim\nA bold link for snake_case");
});
