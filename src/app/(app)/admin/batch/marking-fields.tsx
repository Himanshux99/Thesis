"use client";

import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// Title and maximum per row, posted as the "Name: max" lines the marking API reads.
export function MarkingFields({ initial }: { initial: { name: string; max: number }[] }) {
  const [rows, setRows] = useState(() => initial.map((c, id) => ({ id, name: c.name, max: String(c.max) })));
  const edit = (id: number, change: { name?: string; max?: string }) => setRows(rows.map((r) => (r.id === id ? { ...r, ...change } : r)));
  return (
    <>
      <input type="hidden" name="categories" value={rows.map((r) => `${r.name}: ${r.max}`).join("\n")} />
      <div className="flex gap-2 text-sm font-medium" aria-hidden>
        <span className="flex-1">Title</span>
        <span className="w-20">Max marks</span>
        <span className="w-20" />
      </div>
      {rows.map((row, i) => (
        <div key={row.id} className="flex gap-2">
          <Input className="min-w-0 flex-1" aria-label={`Title ${i + 1}`} placeholder="What is marked" value={row.name} onChange={(e) => edit(row.id, { name: e.target.value })} required maxLength={60} />
          <Input className="w-20" aria-label={`Max marks ${i + 1}`} placeholder="Marks" type="number" min={1} max={100} value={row.max} onChange={(e) => edit(row.id, { max: e.target.value })} required />
          <Button type="button" variant="danger" className="w-20" aria-label={`Remove row ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((r) => r.id !== row.id))}>
            <Trash2Icon aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={rows.length >= 10} onClick={() => setRows([...rows, { id: Math.max(...rows.map((r) => r.id)) + 1, name: "", max: "" }])}>
        Add more
      </Button>
    </>
  );
}
