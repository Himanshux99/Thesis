"use client";

import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Divisions } from "@/modules/workflow/divisions";

// Branches down, divisions across. Posted as JSON in one hidden field.
export function DivisionTable({ initial }: { initial: Divisions }) {
  const [table, setTable] = useState(initial);
  const [branch, setBranch] = useState("");
  const columns = [...new Set(["A", "B", "C", ...Object.values(initial).flat()])].sort();
  const add = () => {
    const name = branch.trim();
    if (!name || table[name]) return;
    setTable({ ...table, [name]: [] });
    setBranch("");
  };
  return (
    <>
      <input type="hidden" name="table" value={JSON.stringify(table)} />
      {Object.keys(table).length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="py-1 pr-3 text-left">Branch</th>
                {columns.map((c) => (
                  <th key={c} className="px-3">{c}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {Object.entries(table).map(([name, has]) => (
                <tr key={name} className="border-t">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">{name}</th>
                  {columns.map((c) => (
                    <td key={c} className="px-3 text-center">
                      <input
                        type="checkbox"
                        className="size-4"
                        aria-label={`${name} division ${c}`}
                        checked={has.includes(c)}
                        onChange={(e) => setTable({ ...table, [name]: e.target.checked ? [...has, c].sort() : has.filter((d) => d !== c) })}
                      />
                    </td>
                  ))}
                  <td className="text-right">
                    <Button type="button" variant="danger" size="sm" aria-label={`Remove ${name}`} onClick={() => setTable(Object.fromEntries(Object.entries(table).filter(([b]) => b !== name)))}>
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-2">
        <Input
          aria-label="New branch"
          placeholder="Branch name, such as IT"
          value={branch}
          maxLength={40}
          onChange={(e) => setBranch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            add();
          }}
        />
        <Button type="button" variant="outline" onClick={add}>
          Add branch
        </Button>
      </div>
    </>
  );
}
