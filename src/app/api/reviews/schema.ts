import { z } from "zod";
import { id } from "@/modules/topics/schema";

export const review = { teamId: id, number: z.coerce.number().pipe(z.union([z.literal(1), z.literal(2), z.literal(3)])) };
export const percent = z.coerce.number().int().min(0).max(100);
