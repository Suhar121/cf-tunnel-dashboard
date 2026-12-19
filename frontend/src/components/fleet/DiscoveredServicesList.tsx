"use client";

import React, { useState } from "react";
import { Box, Cpu, Check } from "lucide-react";
import { AddRouteResult, DiscoveredService, exposeDiscoveredService } from "@/lib/api";
import { Button } from "@/components/ui/button";

interface DiscoveredServicesListProps {
  machineId: string;
  zoneName: string;
  services: DiscoveredService[];
  onExposed: (result: AddRouteResult) => void;
}

export const DiscoveredServicesList: React.FC<DiscoveredServicesListProps> = ({
  machineId,
  zoneName,
  services,
  onExposed,
}) => {
  const [activeExposingId, setActiveExposingId] = useState<string | null>(null);
  const [subdomainInputs, setSubdomainInputs] = useState<Record<string, string>>({});
  const [protectInputs, setProtectInputs] = useState<Record<string, boolean>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  if (!services || services.length === 0) return null;

  const handleExpose = async (svc: DiscoveredService) => {
    try {
      setLoadingId(svc.id);
      setError(null);
      const sub = subdomainInputs[svc.id] || svc.suggested_subdomain;
      const protect = protectInputs[svc.id] ?? false;

      const createdRoute = await exposeDiscoveredService(machineId, {
        service_id: svc.id,
        subdomain: sub,
        protect,
      });

      onExposed(createdRoute);
      setActiveExposingId(null);
    } catch (err: any) {
      setError(err.message || "Failed to expose service to Cloudflare Edge");
    } finally {
      setLoadingId(null);
    }
  };

  const unexposed = services.filter((s) => !s.is_exposed).length;
  // Unrouted services first; keep the list short until asked
  const ordered = [...services].sort((a, b) => Number(a.is_exposed) - Number(b.is_exposed));
  const LIMIT = 4;
  const visible = showAll ? ordered : ordered.slice(0, LIMIT);

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-medium text-fg">
          Detected on this machine
          <span className="ml-2 font-mono text-xs text-fg-3">{unexposed} not routed</span>
        </h3>
        <p className="mt-1 text-[13px] text-fg-2">Listening ports found on this server</p>
      </div>

      {error && <div className="rounded-lg border border-err/25 bg-err/5 px-3 py-2 text-[13px] text-err">{error}</div>}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map((svc) => {
          const isExposing = activeExposingId === svc.id;
          const currentSub = subdomainInputs[svc.id] || svc.suggested_subdomain;
          const isProtect = protectInputs[svc.id] ?? false;
          const SourceIcon = svc.source === "docker" ? Box : Cpu;

          return (
            <div
              key={svc.id}
              className={`rounded-xl border px-3.5 py-3 transition-colors ${
                isExposing ? "border-accent/50 bg-raised/40" : "border-line bg-surface hover:border-line-strong"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <SourceIcon className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1 font-mono text-[13px]">
                      <span className="truncate text-fg">{svc.name.replace(/^Service on Port \d+$/, "Port")}</span>
                      <span className="shrink-0 text-fg-3">:{svc.port}</span>
                    </div>
                    <div className="text-xs text-fg-3">
                      {svc.source === "docker" ? "Container" : "System port"} · {svc.protocol}
                    </div>
                  </div>
                </div>

                {svc.is_exposed ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ok">
                    <Check className="size-3.5" />
                    Routed
                  </span>
                ) : !isExposing ? (
                  <Button size="xs" variant="secondary" onClick={() => setActiveExposingId(svc.id)} className="shrink-0">
                    Expose
                  </Button>
                ) : null}
              </div>

              {isExposing && (
                <div className="mt-3 space-y-3 border-t border-line pt-3">
                  <div className="flex h-8 items-center rounded-lg border border-line bg-sunken font-mono text-[13px] focus-within:border-accent">
                    <input
                      type="text"
                      value={currentSub}
                      onChange={(e) => setSubdomainInputs({ ...subdomainInputs, [svc.id]: e.target.value })}
                      placeholder="subdomain"
                      className="h-full min-w-0 flex-1 bg-transparent pl-2.5 text-fg placeholder:text-fg-3 focus:outline-none"
                      autoFocus
                    />
                    <span className="truncate pr-2.5 text-fg-3">.{zoneName || "example.com"}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-2">
                      <input
                        type="checkbox"
                        checked={isProtect}
                        onChange={(e) => setProtectInputs({ ...protectInputs, [svc.id]: e.target.checked })}
                        className="size-3.5 accent-[var(--accent)]"
                      />
                      Require sign-in
                    </label>
                    <div className="flex items-center gap-1">
                      <Button size="xs" variant="ghost" onClick={() => setActiveExposingId(null)}>
                        Cancel
                      </Button>
                      <Button size="xs" isLoading={loadingId === svc.id} onClick={() => handleExpose(svc)}>
                        Create route
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {ordered.length > LIMIT && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="text-[13px] text-fg-2 transition-colors hover:text-fg"
        >
          {showAll ? "Show fewer" : `Show all ${ordered.length}`}
        </button>
      )}
    </section>
  );
};
