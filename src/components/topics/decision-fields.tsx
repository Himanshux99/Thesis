"use client";

import { useState } from "react";
import { CHECK_ROW } from "@/components/blocks";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function DecisionFields({ topicId }: { topicId: string }) {
  const [decision, setDecision] = useState("");
  const needsFeedback = decision === "changes" || decision === "reject";
  return (
    <>
      <fieldset className="flex flex-col gap-2 sm:flex-row">
        <legend className="sr-only">Decision</legend>
        {[
          ["approve", "Approve"],
          ["changes", "Request changes"],
          ["reject", "Reject"],
        ].map(([value, text]) => (
          <label key={value} className={cn(CHECK_ROW, "flex-1")}>
            <input type="radio" name="decision" value={value} required onChange={() => setDecision(value)} className="size-4 accent-brand" />
            {text}
          </label>
        ))}
      </fieldset>
      <Label htmlFor={`feedback-${topicId}`}>Feedback ({needsFeedback ? "required" : "optional"})</Label>
      <Textarea id={`feedback-${topicId}`} name="feedback" placeholder="What should the team change, or why is it rejected?" required={needsFeedback} maxLength={2000} />
    </>
  );
}
