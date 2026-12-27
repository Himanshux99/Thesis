export type Category = { name: string; max: number };
export type Marking = Record<"1" | "2", Category[]>;

const five = (...names: string[]) => names.map((name) => ({ name, max: 5 }));

// The old site's schemes, 25 marks each.
export const DEFAULT_MARKING: Marking = {
  "1": [
    { name: "Progress of implementation", max: 10 },
    { name: "Individual contribution", max: 10 },
    { name: "Paper publication status", max: 5 },
  ],
  "2": five("Tech", "Innovation", "Presentation", "Activity", "Synopsis"),
};

export const markingOf = (cycle: { marking: unknown }) => (cycle.marking as Marking | null) ?? DEFAULT_MARKING;
