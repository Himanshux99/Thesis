// The testing copies of the site, one database schema each. Shared with the switcher, so keep it free of server imports.
export const STAGES = {
  formation: "Team formation",
  topics: "Topic selection",
  review1: "Review 1",
  review2: "Review 2",
  final: "Final review",
};
export type Stage = keyof typeof STAGES;
export const isStage = (value: unknown): value is Stage => typeof value === "string" && Object.hasOwn(STAGES, value);
