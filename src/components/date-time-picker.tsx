"use client";

import { format, parseISO } from "date-fns";
import { CalendarIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// A date and a time, sent as one "YYYY-MM-DDTHH:mm" field (read as IST by the server).
export function DateTimePicker({
  id,
  name,
  label,
  defaultValue = "",
  defaultTime = "23:59",
  className,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  defaultTime?: string; // used until a time is typed
  className?: string;
}) {
  const [date, setDate] = useState(defaultValue.slice(0, 10));
  const [time, setTime] = useState(defaultValue.slice(11) || defaultTime);
  const [open, setOpen] = useState(false);
  const day = date ? parseISO(date) : undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {/* Up here so it takes no width from the fields; the negative margin keeps the row's height. */}
        {date && (
          <Button variant="ghost" size="icon-sm" className="-my-1.5" aria-label={`Clear ${label}`} onClick={() => setDate("")}>
            <XIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <input type="hidden" name={name} value={date ? `${date}T${time || defaultTime}` : ""} />
      <div className="flex items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger id={id} aria-describedby={`${id}-value`} render={<Button variant="outline" className="shrink-0 gap-2 border-input px-3.5 font-normal" />}>
            <CalendarIcon aria-hidden="true" />
            <span id={`${id}-value`} className={cn("truncate", !day && "text-muted-foreground")}>
              {day ? format(day, "d MMM yyyy") : "Pick a date"}
            </span>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar
              mode="single"
              selected={day}
              defaultMonth={day}
              onSelect={(picked) => {
                setDate(picked ? format(picked, "yyyy-MM-dd") : "");
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        <Input type="time" aria-label={`${label} time`} className="h-[42px] w-[6.5rem] shrink-0 appearance-none pr-3 pl-5 text-sm [&::-webkit-calendar-picker-indicator]:hidden" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
    </div>
  );
}
