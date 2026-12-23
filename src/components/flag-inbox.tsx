import Link from "next/link";
import { ResolveButton } from "@/components/flag-button";
import { FlagIcon } from "@/components/icons";
import { TimeAgo } from "@/components/time-ago";
import type { Flag } from "@/lib/types";

/** Kotak "Perlu diperbaiki" di beranda. */
export function FlagInbox({ flags, title }: { flags: Flag[]; title: string }) {
  if (flags.length === 0) return null;
  return (
    <section className="card border-red-200 bg-red-50/50 p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-red-800">
        <FlagIcon width={16} height={16} />
        {title} ({flags.length})
      </h2>
      <div className="space-y-2">
        {flags.map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-3 text-sm">
            <Link
              href={`/projects/${f.project_id}#${f.target_type}-${f.target_id}`}
              className="min-w-0 py-1 hover:underline"
            >
              <div className="font-bold">{f.reason}</div>
              <div className="text-xs text-muted">
                {f.project?.name} · {f.target_type === "update" ? "update" : "foto"} · <TimeAgo iso={f.created_at} />
              </div>
            </Link>
            <ResolveButton flagId={f.id} />
          </div>
        ))}
      </div>
    </section>
  );
}
