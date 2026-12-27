// Shared with pages and routes, so keep it free of server imports.
export const FORMS = ["topic", "review1", "review2"] as const;
export type Form = (typeof FORMS)[number];
export const FORM_LABELS: Record<Form, string> = { topic: "Topic form", review1: "Review 1", review2: "Review 2" };
