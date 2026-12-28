import { ExternalLinkIcon } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

export const BLUE_LINK = "font-medium text-[#1a56c4] underline decoration-[#1a56c4]/40 underline-offset-4 hover:decoration-[#1a56c4]";

export function ExternalLink({ href, children }: { href?: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn(BLUE_LINK, "break-all")}>
      <ExternalLinkIcon aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px]" />
      {children}
    </a>
  );
}

// Raw HTML stays text, and images are not loaded: both would let an author run or track things on a reader.
export function Markdown({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-3 break-words leading-relaxed [&_blockquote]:rounded-lg [&_blockquote]:bg-muted [&_blockquote]:p-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em] [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={{ a: ({ href, children }) => <ExternalLink href={href}>{children}</ExternalLink> }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

// For a short preview, without the marks.
export const plainText = (markdown: string) =>
  markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "").replace(/\*+|__|~~|`/g, "");
