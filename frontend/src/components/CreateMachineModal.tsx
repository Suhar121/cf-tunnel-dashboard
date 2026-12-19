"use client";

import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { CloudflareZone, addRoute, createMachine, fetchNetworkInfo, Machine } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface CreateMachineModalProps {
  zones: CloudflareZone[];
  adminEmail?: string | null;
  initialZoneId?: string;
  onClose: () => void;
  onCreated: (machine: Machine, warnings: string[]) => void;
}

/** Sets up the server this panel runs on: tunnel, cloudflared service, nginx site. */
export const CreateMachineModal: React.FC<CreateMachineModalProps> = ({
  zones,
  adminEmail,
  initialZoneId,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState("");
  const [selectedZoneId, setSelectedZoneId] = useState(initialZoneId || zones[0]?.id || "");
  const [panelSubdomain, setPanelSubdomain] = useState("panel");
  const [panelEmails, setPanelEmails] = useState(adminEmail || "");
  const [panelPort, setPanelPort] = useState(8080);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchNetworkInfo()
      .then((net) => {
        setName((prev) => prev || net.hostname);
        if (net.port) setPanelPort(net.port);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedZoneId && zones.length > 0) {
      setSelectedZoneId(initialZoneId || zones[0].id);
    }
  }, [zones, selectedZoneId, initialZoneId]);

  const activeZoneId = selectedZoneId || zones[0]?.id;
  const zone = zones.find((z) => z.id === activeZoneId) || zones[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sub = panelSubdomain.trim();
    if (sub && !panelEmails.trim()) {
      setError("Add at least one email that may open the panel, or leave the panel address empty");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await createMachine({
        name: name.trim() || undefined,
        zone_id: zone?.id,
        zone_name: zone?.name,
      });
      const warnings = [...(res.warnings || [])];

      if (sub) {
        try {
          const panel = await addRoute(res.machine.id, {
            subdomain: sub,
            service: `http://localhost:${panelPort}`,
            protect: true,
            allowed_emails: panelEmails.trim(),
          });
          if (panel.nginx_error) warnings.push(`Panel route nginx: ${panel.nginx_error}`);
        } catch (err: any) {
          warnings.push(`Panel address was not created: ${err.message}`);
        }
      }

      onCreated(res.machine, warnings);
    } catch (err: any) {
      setError(err.message || "Failed to set up this server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-labelledby="create-node-title"
        className="rise flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-overlay shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h3 id="create-node-title" className="text-base font-medium text-fg">
              Set up this server
            </h3>
            <p className="mt-1 text-[13px] text-fg-2">
              Creates a Cloudflare tunnel, installs it here as a service and writes this server&rsquo;s nginx site
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-raised hover:text-fg"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 overflow-y-auto p-6">
          {error && <div className="rounded-lg border border-err/25 bg-err/5 px-3 py-2.5 text-[13px] text-err">{error}</div>}

          <label className="block">
            <span className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-fg">Name</span>
              <span className="text-xs text-fg-3">Defaults to the hostname</span>
            </span>
            <Input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="homelab" className="font-mono" />
          </label>

          <fieldset>
            <legend className="mb-1.5 flex w-full items-baseline justify-between">
              <span className="text-[13px] font-medium text-fg">Domain</span>
              <span className="text-xs text-fg-3">Routes become CNAME records here</span>
            </legend>
            {zones.length === 0 ? (
              <div className="rounded-lg border border-line bg-sunken px-3 py-3 text-[13px] text-fg-2">Loading domains from Cloudflare</div>
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                {zones.map((z) => {
                  const checked = activeZoneId === z.id;
                  return (
                    <label
                      key={z.id}
                      className={`flex h-11 cursor-pointer items-center gap-3 px-3 transition-colors ${checked ? "bg-raised/60" : "hover:bg-raised/40"}`}
                    >
                      <input
                        type="radio"
                        name="zone"
                        value={z.id}
                        checked={checked}
                        onChange={() => setSelectedZoneId(z.id)}
                        className="size-4 accent-[var(--accent)]"
                      />
                      <span className="flex-1 font-mono text-[13px] text-fg">{z.name}</span>
                      <span className="text-xs text-fg-3">{z.status.toLowerCase()}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border border-line p-4">
            <legend className="px-1 text-[13px] font-medium text-fg">Panel address</legend>
            <p className="text-xs text-fg-3">
              Publishes this panel through the tunnel, behind a Cloudflare Access email code. Leave empty to keep using an SSH
              port-forward only.
            </p>
            <div className="flex items-center gap-2">
              <Input
                type="text"
                value={panelSubdomain}
                onChange={(e) => setPanelSubdomain(e.target.value)}
                placeholder="panel"
                className="font-mono"
              />
              <span className="shrink-0 font-mono text-[13px] text-fg-3">.{zone?.name || "domain"}</span>
            </div>
            {panelSubdomain.trim() && (
              <label className="block">
                <span className="mb-1.5 block text-[13px] text-fg">Allowed emails</span>
                <Input
                  type="text"
                  value={panelEmails}
                  onChange={(e) => setPanelEmails(e.target.value)}
                  placeholder="you@example.com, teammate@example.com"
                />
              </label>
            )}
          </fieldset>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-5">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={loading || zones.length === 0} isLoading={loading}>
              Set up this server
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
