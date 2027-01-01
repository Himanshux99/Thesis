"use client";

import { jsonHeaders } from "@/lib/json-headers";
import { LoaderCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useHydrated } from "@/components/use-hydrated";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ARCHIVE_TYPES, FILE_TYPES, MAX_BYTES } from "@/modules/files/rules";

export async function post(url: string, body: object) {
  const response = await fetch(url, { method: "POST", headers: jsonHeaders(), body: JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Something went wrong");
  return data;
}

// What is wrong with a chosen file, or "" if it may be sent.
export function fileError(file: File, project = false) {
  const types = project ? { ...FILE_TYPES, ...ARCHIVE_TYPES } : FILE_TYPES;
  if (!types[extension(file)]) return project ? "Only documents, PDFs, images, ZIP and RAR are allowed" : "Only documents, PDFs and images are allowed";
  return !file.size || file.size > MAX_BYTES ? "Files must be 10 MB or less, and not empty" : "";
}

const extension = (file: File) => file.name.slice(file.name.lastIndexOf(".")).toLowerCase();

export async function uploadFile(file: File, target: { teamId: string; topicId: string | null; contributionId?: string | null; project?: boolean }) {
  const type = { ...FILE_TYPES, ...ARCHIVE_TYPES }[extension(file)];
  const { id, url } = await post("/api/files", { ...target, name: file.name, type, size: file.size });
  // A blocked or dropped request throws; say the same as for a refused one.
  const put = await fetch(url, { method: "PUT", headers: { "content-type": type }, body: file }).catch(() => null);
  if (!put?.ok) throw new Error("The file could not be uploaded. Try again, or tell the admin.");
  await post(`/api/files/${id}`, {});
}

// The file goes from the browser straight to storage; the API only issues the URL and records it.
export function Upload({
  id,
  label,
  teamId,
  topicId,
  contributionId = null,
  project = false,
}: {
  id: string;
  label: string;
  teamId: string;
  topicId: string | null;
  contributionId?: string | null;
  project?: boolean;
}) {
  const types = project ? { ...FILE_TYPES, ...ARCHIVE_TYPES } : FILE_TYPES;
  const router = useRouter();
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  async function send(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const problem = fileError(file, project);
    setError(problem);
    if (!problem) {
      setSending(true);
      try {
        await uploadFile(file, { teamId, topicId, contributionId, project });
        startRefresh(() => router.refresh());
      } catch (error) {
        setError((error as Error).message);
      } finally {
        setSending(false);
      }
    }
    input.value = ""; // so the same file can be chosen again
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="file"
        accept={Object.keys(types).join(",")}
        disabled={!hydrated || sending || refreshing}
        onChange={(e) => send(e.currentTarget)}
      />
      {(sending || refreshing) && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" />
          Uploading…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
