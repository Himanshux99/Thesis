"use client";

import { UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useHydrated } from "@/components/use-hydrated";

// The leader's way to write for teammates who have not: one form at a time, as asked. Written ones are listed above.
export function MemberPicker({ id, members }: { id: string; members: { userId: string; name: string; form: React.ReactNode }[] }) {
  const hydrated = useHydrated();
  const [picking, setPicking] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const left = members.filter((m) => !added.includes(m.userId));

  return (
    <>
      {added.map((userId) => {
        // Gone once saved: it is then listed with the written ones.
        const member = members.find((m) => m.userId === userId);
        return member && <div key={userId}>{member.form}</div>;
      })}
      {left.length > 0 &&
        (picking ? (
          <div className="flex flex-col gap-2 border-t pt-3">
            <Label htmlFor={id}>Whose contribution?</Label>
            <NativeSelect
              id={id}
              className="w-full"
              autoFocus
              value=""
              onChange={(e) => {
                setAdded([...added, e.target.value]);
                setPicking(false);
              }}
            >
              <NativeSelectOption value="" disabled>
                Choose a member
              </NativeSelectOption>
              {left.map((m) => (
                <NativeSelectOption key={m.userId} value={m.userId}>
                  {m.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : (
          <Button variant="outline" disabled={!hydrated} className="w-full sm:w-fit" onClick={() => setPicking(true)}>
            <UserPlusIcon aria-hidden="true" />
            Add contribution of another member
          </Button>
        ))}
    </>
  );
}
