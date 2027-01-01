"use client";

import Link from "next/link";
import { useState } from "react";
import { Status, SURFACE } from "@/components/blocks";
import { matches, SearchBox, useQuery } from "@/components/live-search";
import { buttonVariants } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

export type Row = {
  id: string;
  name: string;
  email: string;
  role: string;
  roleText: string;
  batchIds: string[];
  pastIds: string[]; // batches a student was promoted out of
  batches: string;
  branch: string;
  division: string;
  rollNumber: string;
  disabled: boolean;
};

export type Filters = { q: string; role: string; batch: string; division: string };

const COLUMNS = ["Name", "Email", "Role", "Batch", "Branch", "Division", "Roll number", "Status"];

export function UserTable({ rows, batches, roles, initial }: { rows: Row[]; batches: { id: string; name: string }[]; roles: string[][]; initial: Filters }) {
  const [query, setQuery] = useQuery(initial.q);
  const [filter, setFilter] = useState(initial);
  // Kept in the address, so coming back from a person's page shows the same list.
  const pick = (key: "role" | "batch" | "division") => (event: React.ChangeEvent<HTMLSelectElement>) => {
    const { value } = event.target;
    setFilter((old) => ({ ...old, [key]: value }));
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
  };
  const divisions = [...new Set(rows.map((r) => `${r.branch} ${r.division}`.trim()).filter(Boolean))].sort();
  const shown = rows.filter(
    (r) =>
      matches(`${r.name} ${r.email} ${r.rollNumber} ${r.roleText} ${r.batches}`, query) &&
      (!filter.role || r.role === filter.role || (filter.role === "mentor" && r.roleText.includes("mentor"))) &&
      // Someone in no batch (an admin, a mentor added too late) is listed with every one, or they would seem to be missing.
      (filter.batch === "all" || !r.batchIds.length || r.batchIds.includes(filter.batch) || r.pastIds.includes(filter.batch)) &&
      (!filter.division || `${r.branch} ${r.division}`.trim() === filter.division),
  );
  const selects = [
    { key: "role" as const, label: "Role", all: ["", "All roles"], options: roles },
    { key: "batch" as const, label: "Batch", all: ["all", "All batches"], options: batches.map((b) => [b.id, b.name]) },
    { key: "division" as const, label: "Division", all: ["", "All divisions"], options: divisions.map((d) => [d, d]) },
  ];

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <SearchBox value={query} onValue={setQuery} className="min-w-48 flex-1" aria-label="Find people" placeholder="Name, email, roll number or role" />
        {selects.map(({ key, label, all, options }) => (
          <NativeSelect key={key} value={filter[key]} onChange={pick(key)} aria-label={label} className="w-full sm:w-auto">
            {[all, ...options].map(([value, text]) => (
              <NativeSelectOption key={value} value={value}>
                {text}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ))}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {shown.length} of {rows.length} people
      </p>
      {!shown.length ? (
        <p>Nobody matches. Try another batch, or part of a name, email or roll number.</p>
      ) : (
        <div className={cn(SURFACE, "min-w-0 overflow-x-auto")}>
          <table className="w-full text-left text-[13.5px] max-lg:block">
            <thead className="max-lg:sr-only">
              <tr className="border-b">
                {COLUMNS.map((name) => (
                  <th key={name} scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">
                    {name}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2.5">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y max-lg:block">
              {shown.map((r) => (
                <tr key={r.id} data-testid={`user-${r.email}`} className="max-lg:block max-lg:p-3">
                  {[r.name, r.email, r.roleText, r.batches, r.branch, r.division, r.rollNumber, r.disabled ? "Disabled" : "Active"].map((value, i) => (
                    <td key={COLUMNS[i]} className={cn("px-3 py-2.5 align-top max-lg:flex max-lg:gap-2.5 max-lg:px-0 max-lg:py-0.5", !value && "max-lg:hidden")}>
                      <span aria-hidden="true" className="w-[90px] shrink-0 text-muted-foreground lg:hidden">
                        {COLUMNS[i]}
                      </span>
                      <span className={cn("min-w-0", i === 0 && "font-medium break-words", i === 1 && "break-all")}>
                        {i === 7 ? <Status tone={r.disabled ? "bad" : "done"}>{value}</Status> : value}
                      </span>
                    </td>
                  ))}
                  <td className="px-3 py-1.5 align-top max-lg:block max-lg:px-0 max-lg:pt-2">
                    <Link href={`/admin/users/${r.id}`} aria-label={`Edit ${r.name}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
