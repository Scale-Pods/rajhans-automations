import Link from "next/link";
import type { ReactNode } from "react";

// The small subset of Markdown the assistant writes. Renders React nodes, never raw HTML.

function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\bRM-\d{4}\b|\bINQ-\d{4}\b)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i} className="font-bold text-ink">{inline(p.slice(2, -2))}</strong>;
    if (p.startsWith("`") && p.endsWith("`")) return <code key={i} className="rounded bg-canvas px-1 text-[12px]">{p.slice(1, -1)}</code>;
    if (/^RM-\d{4}$/.test(p)) return <Link key={i} href={`/orders/${p}`} className="link">{p}</Link>;
    if (/^INQ-\d{4}$/.test(p)) return <Link key={i} href={`/inquiries/${p}`} className="link">{p}</Link>;
    return p;
  });
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.trim().startsWith("|") && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(cells(lines[i]));
      blocks.push(
        <div key={i} className="overflow-x-auto rounded border border-line">
          <table className="tbl !text-[12px]">
            <thead><tr>{head.map((h, k) => <th key={k}>{inline(h)}</th>)}</tr></thead>
            <tbody>{rows.map((r, n) => <tr key={n}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (/^\s*([-*•]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      for (; i < lines.length && /^\s*([-*•]|\d+\.)\s+/.test(lines[i]); i++) items.push(lines[i].replace(/^\s*([-*•]|\d+\.)\s+/, ""));
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={i} className={`space-y-1 pl-4 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((t, k) => <li key={k}>{inline(t)}</li>)}
        </List>,
      );
    } else if (/^#{1,4}\s+/.test(line)) {
      blocks.push(<p key={i} className="font-bold text-ink">{inline(line.replace(/^#{1,4}\s+/, ""))}</p>);
      i++;
    } else {
      blocks.push(<p key={i}>{inline(line)}</p>);
      i++;
    }
  }
  return <div className="space-y-2 break-words">{blocks}</div>;
}
