import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

export function DetailsFields({
  id,
  divisions,
  division,
  rollNumber,
}: {
  id: string;
  divisions: { name: string }[];
  division: string | null;
  rollNumber: string | null;
}) {
  return (
    <>
      <Label htmlFor={`division-${id}`}>Division</Label>
      <NativeSelect id={`division-${id}`} name="division" required defaultValue={division ?? ""}>
        {divisions.map((d) => (
          <NativeSelectOption key={d.name} value={d.name}>
            {d.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Label htmlFor={`roll-${id}`}>Roll number</Label>
      <Input id={`roll-${id}`} name="rollNumber" required maxLength={20} defaultValue={rollNumber ?? ""} />
    </>
  );
}
