import { z } from "zod";
import { DESCRIPTION_WORDS, tooLong } from "@/lib/words";

const isWeb = (link: string) => ["http:", "https:"].includes(URL.parse(link)?.protocol ?? "");

export const id = z.string().min(1).max(100);

// Links arrive as one string, one per line.
export const topicFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(5000).refine((text) => !tooLong(text, DESCRIPTION_WORDS)),
  links: z
    .string()
    .max(3000)
    .transform((text) => text.split(/\s+/).filter(Boolean))
    .refine((links) => links.length <= 10 && links.every(isWeb))
    .default([]),
};

// A draft may be half written, so only the sizes are checked.
export const draftFields = {
  title: z.string().trim().max(200),
  description: z.string().trim().max(5000),
  links: z
    .string()
    .max(3000)
    .transform((text) => text.split(/\s+/).filter(Boolean))
    .refine((links) => links.length <= 10)
    .default([]),
};
