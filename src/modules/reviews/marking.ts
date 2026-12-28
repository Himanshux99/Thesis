export type Category = { name: string; max: number };
export type Marking = Record<"1" | "2" | "3", Category[]>;

const five = (...names: string[]) => names.map((name) => ({ name, max: 5 }));

// The old site's schemes, 25 marks each.
export const DEFAULT_MARKING: Marking = {
  "1": [
    { name: "Progress of implementation", max: 10 },
    { name: "Individual contribution", max: 10 },
    { name: "Paper publication status", max: 5 },
  ],
  "2": five("Tech", "Innovation", "Presentation", "Activity", "Synopsis"),
  "3": five("Tech", "Innovation", "Presentation", "Activity", "Synopsis"),
};

// Merged, so a batch saved before the final review existed still has its categories.
export const markingOf = (cycle: { marking: unknown }): Marking => ({ ...DEFAULT_MARKING, ...(cycle.marking as Partial<Marking> | null) });

// The old site's choices. Offered as suggestions, so other wording is still accepted.
export const CHOICES = {
  category: ["A - Very Good", "B - Good", "C - Satisfactory"],
  projectType: ["Research", "Application", "Product", "Industry", "Social Cause"],
  domain: ["AI / Machine Learning", "Natural Language Processing", "Web Development", "Mobile App Development", "Cyber Security", "Big Data", "Internet of Things", "Blockchain", "Cloud Computing", "Other"],
  qualityGrade: ["A - Excellent", "B - Good", "C - Satisfactory"],
  nature: ["Research", "Application Based", "Product Based", "Social"],
};
