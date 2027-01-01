"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// One box per link. They are posted as one "links" field, a link per line.
export function LinkFields({ id, links }: { id: string; links?: string[] }) {
  const [rows, setRows] = useState(() => (links?.length ? links : [""]).map((value, key) => ({ key, value })));

  return (
    <>
      <Label htmlFor={`${id}-${rows[0].key}`}>Links (optional)</Label>
      {rows.map((row, i) => (
        <div key={row.key} className="flex gap-2">
          <Input
            id={`${id}-${row.key}`}
            type="url"
            aria-label={`Link ${i + 1}`}
            placeholder="https://"
            value={row.value}
            onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, value: e.target.value } : r)))}
          />
          {rows.length > 1 && (
            <Button type="button" variant="danger" aria-label={`Remove link ${i + 1}`} onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>
              <Trash2Icon aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
      {rows.length < 10 && (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setRows([...rows, { key: rows[rows.length - 1].key + 1, value: "" }])}>
          <PlusIcon aria-hidden="true" />
          Add another link
        </Button>
      )}
      <input type="hidden" name="links" value={rows.map((r) => r.value).join("\n")} />
    </>
  );
}
