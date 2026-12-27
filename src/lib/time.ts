import { z } from "zod";

// The college is in India: deadlines are typed and shown in IST wherever the server runs.
export const fromInput = (value: string) => {
  const date = new Date(`${value}:00+05:30`);
  if (Number.isNaN(date.getTime())) throw new RangeError("Bad date");
  return date;
};

export const toInput = (date: Date) => new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 16);

export const showTime = (date: Date) =>
  date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

// What a datetime-local field sends; blank is allowed.
export const dateTimeInput = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/)
  .refine((v) => !v || !Number.isNaN(Date.parse(`${v}:00+05:30`)));
