"use client";

import { BoldIcon, EyeIcon, HeadingIcon, ItalicIcon, LinkIcon, ListIcon, PencilIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const TOOLS = [
  { name: "Bold", icon: BoldIcon, before: "**", after: "**", sample: "bold text", key: "b" },
  { name: "Italic", icon: ItalicIcon, before: "*", after: "*", sample: "italic text", key: "i" },
  { name: "Heading", icon: HeadingIcon, before: "## ", after: "", sample: "Heading", key: "" },
  { name: "List", icon: ListIcon, before: "- ", after: "", sample: "Item", key: "" },
  { name: "Link", icon: LinkIcon, before: "[", after: "](https://)", sample: "link text", key: "k" },
];

export function MarkdownField({ id, name, defaultValue = "" }: { id: string; name: string; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [preview, setPreview] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  function insert({ before, after, sample }: (typeof TOOLS)[number]) {
    const area = box.current!;
    const { selectionStart: start, selectionEnd: end } = area;
    // Headings and lists only work at the start of a line.
    const lead = !after && start && value[start - 1] !== "\n" ? "\n" : "";
    const picked = value.slice(start, end) || sample;
    area.setRangeText(lead + before + picked + after, start, end);
    setValue(area.value);
    area.focus();
    const from = start + lead.length + before.length;
    area.setSelectionRange(from, from + picked.length);
  }

  return (
    <>
      <Label htmlFor={id}>Description</Label>
      <div className="flex flex-wrap items-center gap-1">
        {TOOLS.map((tool) => (
          <Button key={tool.name} type="button" variant="ghost" size="sm" aria-label={tool.name} title={tool.name} disabled={preview} onClick={() => insert(tool)}>
            <tool.icon aria-hidden="true" />
          </Button>
        ))}
        <Button type="button" variant="outline" size="sm" className="ml-auto" disabled={!value.trim()} onClick={() => setPreview(!preview)}>
          {preview ? <PencilIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
          {preview ? "Write" : "Preview"}
        </Button>
      </div>
      {/* Hidden, not removed, so the form still sends it. */}
      <Textarea
        ref={box}
        id={id}
        name={name}
        required
        maxLength={5000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          const tool = (e.ctrlKey || e.metaKey) && TOOLS.find((t) => t.key === e.key.toLowerCase());
          if (!tool) return;
          e.preventDefault();
          insert(tool);
        }}
        className={preview ? "hidden" : "min-h-64 md:text-base"}
      />
      {preview && (
        <div className="min-h-64 rounded-lg border bg-white p-3">
          <Markdown>{value}</Markdown>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Markdown works: **bold**, *italic*, lists, headings, links and tables.</p>
    </>
  );
}
