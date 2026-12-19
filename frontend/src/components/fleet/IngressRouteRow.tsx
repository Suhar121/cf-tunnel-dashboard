"use client";

import React, { useState } from "react";
import {
  ExternalLink,
  Lock,
  Unlock,
  Trash2,
  Loader2,
  Shield,
} from "lucide-react";
import { IngressRoute } from "@/lib/api";

interface IngressRouteRowProps {
  route: IngressRoute;
  onToggleProtect: (route: IngressRoute) => void;
  onDelete: (routeId: string) => void;
  isToggling?: boolean;
  isDeleting?: boolean;
}

export const IngressRouteRow: React.FC<IngressRouteRowProps> = ({
  route,
  onToggleProtect,
  onDelete,
  isToggling,
  isDeleting,
}) => {
  const isHttps = !route.service.startsWith("tcp://") && !route.service.startsWith("ssh://");
  const publicUrl = isHttps ? `https://${route.hostname}` : undefined;

  const sync =
    route.status === "synced"
      ? { cls: "bg-ok", label: "Live" }
      : route.status === "pending"
      ? { cls: "bg-warn", label: "Propagating" }
      : { cls: "bg-err", label: route.status };

  return (
    <div className="group flex flex-col gap-3 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {/* Signature: hostname → origin */}
        <div className="flex min-w-0 items-center gap-2 font-mono text-[13px]">
          <span className={`size-1.5 shrink-0 rounded-full ${sync.cls}`} title={sync.label} />
          {publicUrl ? (
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1 truncate text-fg hover:text-accent-ink"
              title="Open in a new tab"
            >
              <span className="truncate">{route.hostname}</span>
              <ExternalLink className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
            </a>
          ) : (
            <span className="truncate text-fg">{route.hostname}</span>
          )}
          <span className="shrink-0 text-fg-3">→</span>
          <span className="truncate text-fg-2">{route.service}</span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-3.5 text-xs text-fg-3">
          <span>{sync.label}</span>
          {route.is_protected && (
            <span className="inline-flex items-center gap-1 text-accent-ink" title={route.allowed_emails || undefined}>
              <Lock className="size-3" />
              Sign-in required
            </span>
          )}
          {route.websocket_enabled && <span>WebSockets</span>}
          {route.client_max_body_size && <span>Body limit {route.client_max_body_size}</span>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
        <button
          onClick={() => onToggleProtect(route)}
          disabled={isToggling}
          className={`flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors ${
            route.is_protected
              ? "border-accent/25 bg-accent/10 text-accent-ink hover:bg-accent/15"
              : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
          }`}
          title={route.is_protected ? `Allowed: ${route.allowed_emails || "any verified email"}` : "Require email sign-in for this hostname"}
        >
          {isToggling ? <Loader2 className="size-3.5 animate-spin" /> : route.is_protected ? <Shield className="size-3.5" /> : <Unlock className="size-3.5" />}
          {route.is_protected ? "Protected" : "Protect"}
        </button>
        <button
          onClick={() => onDelete(route.id)}
          disabled={isDeleting}
          className="flex size-7 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-err/10 hover:text-err"
          title="Delete route and its DNS record"
          aria-label="Delete route"
        >
          {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
        </button>
      </div>
    </div>
  );
};
