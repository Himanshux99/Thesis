import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LinkFields } from "./link-fields";
import { MarkdownField } from "./markdown-field";

export type TopicText = { title: string; description: string; links: string[] };

export function TopicFields({ prefix, topic }: { prefix: string; topic?: TopicText }) {
  return (
    <>
      <Label htmlFor={`${prefix}-title`}>Title</Label>
      <Input id={`${prefix}-title`} name="title" placeholder="For example: Attendance system using face recognition" className="md:text-base" required maxLength={200} defaultValue={topic?.title} />
      <MarkdownField id={`${prefix}-description`} name="description" defaultValue={topic?.description} />
      <LinkFields id={`${prefix}-links`} links={topic?.links} />
    </>
  );
}
