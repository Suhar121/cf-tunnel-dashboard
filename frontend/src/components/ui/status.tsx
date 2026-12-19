import * as React from "react";
import { cn } from "@/lib/utils";

export type NodeStatus = "online" | "pending" | "offline" | "error" | string;

const tone: Record<string, { dot: string; text: string; label: string }> = {
  online: { dot: "bg-ok signal-dot", text: "text-ok", label: "Connected" },
  pending: { dot: "bg-warn", text: "text-warn", label: "Not set up" },
  error: { dot: "bg-err", text: "text-err", label: "Error" },
  offline: { dot: "bg-fg-3", text: "text-fg-3", label: "Offline" },
};

export function statusTone(status: NodeStatus) {
  return tone[status] ?? tone.offline;
}

/** The live signal dot. Only animates for nodes that are actually connected. */
export function StatusDot({ status, className }: { status: NodeStatus; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", statusTone(status).dot, className)} />;
}

export function StatusLabel({ status, className }: { status: NodeStatus; className?: string }) {
  const t = statusTone(status);
  return (
    <span className={cn("inline-flex items-center gap-2 text-[13px]", t.text, className)}>
      <StatusDot status={status} />
      {t.label}
    </span>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-line border-b-line-strong bg-surface px-1 font-mono text-[11px] text-fg-3",
        className
      )}
    >
      {children}
    </kbd>
  );
}
