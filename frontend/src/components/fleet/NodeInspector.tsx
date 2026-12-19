"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  RefreshCw,
  Server,
  Network,
  Terminal,
  FileCode,
  Shield,
  Plus,
  Trash2,
  Copy,
  Check,
  Zap,
  ExternalLink,
  ChevronRight,
  Loader2,
  AlertTriangle,
  RotateCw,
  Maximize2,
  Minimize2,
} from "lucide-react";
import {
  Machine,
  IngressRoute,
  DiscoveredService,
  fetchMachineDetails,
  fetchDiscoveredServices,
  fetchSettings,
  addRoute,
  deleteRoute,
  toggleRouteProtection,
  syncMachine,
  fetchNginxConfig,
  reloadNginx,
} from "@/lib/api";
import { copyTextToClipboard } from "@/lib/clipboard";
import { Button } from "@/components/ui/button";
import { DiscoveredServicesList } from "./DiscoveredServicesList";
import { IngressRouteRow } from "./IngressRouteRow";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { StatusDot, statusTone } from "@/components/ui/status";

interface NodeInspectorProps {
  machine: Machine | null;
  onClose?: () => void;
  onMachineUpdated: () => void;
  onDeleteMachine: (id: string) => void;
  isDocked?: boolean;
  onToggleDock?: () => void;
}

export const NodeInspector: React.FC<NodeInspectorProps> = ({
  machine,
  onClose,
  onMachineUpdated,
  onDeleteMachine,
  isDocked = true,
  onToggleDock,
}) => {
  const [activeTab, setActiveTab] = useState<"routes" | "nginx" | "settings">("routes");
  const [routes, setRoutes] = useState<IngressRoute[]>([]);
  const [discovered, setDiscovered] = useState<DiscoveredService[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Ingress Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [subdomain, setSubdomain] = useState("");
  const [service, setService] = useState("http://localhost:8000");
  const [protectWithAccess, setProtectWithAccess] = useState(false);
  const [allowedEmails, setAllowedEmails] = useState("");
  const [defaultAdminEmail, setDefaultAdminEmail] = useState("");
  const [clientMaxBodySize, setClientMaxBodySize] = useState("500M");
  const [websocketEnabled, setWebsocketEnabled] = useState(true);
  const [addingRoute, setAddingRoute] = useState(false);

  // Nginx Config State
  const [nginxConfig, setNginxConfig] = useState<string>("");
  const [nginxLoading, setNginxLoading] = useState(false);
  const [nginxReloading, setNginxReloading] = useState(false);
  const [nginxCopied, setNginxCopied] = useState(false);

  // Zero Trust Dialog State
  const [zeroTrustDialogRoute, setZeroTrustDialogRoute] = useState<IngressRoute | null>(null);
  const [dialogEmails, setDialogEmails] = useState("");
  const [savingZeroTrust, setSavingZeroTrust] = useState(false);

  const loadData = async () => {
    if (!machine) return;
    try {
      setLoading(true);
      setError(null);
      const [details, discList, conf] = await Promise.all([
        fetchMachineDetails(machine.id),
        fetchDiscoveredServices(machine.id).catch(() => []),
        fetchSettings().catch(() => null),
      ]);

      setRoutes(details.routes || []);
      setDiscovered(discList || []);

      if (conf?.admin_email) {
        setDefaultAdminEmail(conf.admin_email);
        if (!allowedEmails) setAllowedEmails(conf.admin_email);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load node telemetry");
    } finally {
      setLoading(false);
    }
  };

  const loadNginx = async () => {
    if (!machine) return;
    try {
      setNginxLoading(true);
      const conf = await fetchNginxConfig(machine.id);
      setNginxConfig(conf);
    } catch (err: any) {
      setError(err.message || "Failed to load Nginx config");
    } finally {
      setNginxLoading(false);
    }
  };

  useEffect(() => {
    if (machine) {
      loadData();
    }
  }, [machine?.id]);

  useEffect(() => {
    if (machine && activeTab === "nginx") {
      loadNginx();
    }
  }, [machine?.id, activeTab]);

  if (!machine) return null;

  const isOnline = machine.status === "online";
  const zoneName = machine.zone_name || "domain.com";

  const handleSync = async () => {
    try {
      setSyncing(true);
      await syncMachine(machine.id);
      await loadData();
      onMachineUpdated();
      setSuccessNotice("Machine ingress & tunnel synchronized with Cloudflare Edge");
      setTimeout(() => setSuccessNotice(null), 3000);
    } catch (err: any) {
      setError(err.message || "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subdomain.trim() || !service.trim()) return;

    try {
      setAddingRoute(true);
      setError(null);
      const created = await addRoute(machine.id, {
        subdomain: subdomain.trim(),
        service: service.trim(),
        protect: protectWithAccess,
        allowed_emails: protectWithAccess ? allowedEmails : undefined,
        client_max_body_size: clientMaxBodySize,
        websocket_enabled: websocketEnabled,
      });

      await loadData();
      setSubdomain("");
      setShowAddForm(false);
      onMachineUpdated();
      if (created.nginx_error) {
        setError(`Route saved, but nginx on this server was not updated: ${created.nginx_error}`);
      } else {
        setSuccessNotice(`${created.hostname} is live and nginx on this server is updated`);
        setTimeout(() => setSuccessNotice(null), 3000);
      }
    } catch (err: any) {
      setError(err.message || "Failed to add route");
    } finally {
      setAddingRoute(false);
    }
  };

  const handleDeleteRoute = async (routeId: string) => {
    if (!confirm("Are you sure you want to delete this route and its DNS CNAME record?")) return;
    try {
      await deleteRoute(machine.id, routeId);
      setRoutes((prev) => prev.filter((r) => r.id !== routeId));
      onMachineUpdated();
    } catch (err: any) {
      setError(err.message || "Failed to delete route");
    }
  };

  const handleOpenProtectDialog = (route: IngressRoute) => {
    if (route.is_protected) {
      // Toggle off immediately
      toggleRouteProtection(machine.id, route.id, { protect: false })
        .then(() => {
          setRoutes((prev) =>
            prev.map((r) => (r.id === route.id ? { ...r, is_protected: false } : r))
          );
          onMachineUpdated();
        })
        .catch((err) => setError(err.message));
    } else {
      setZeroTrustDialogRoute(route);
      setDialogEmails(route.allowed_emails || defaultAdminEmail || "");
    }
  };

  const handleSaveZeroTrust = async () => {
    if (!zeroTrustDialogRoute) return;
    try {
      setSavingZeroTrust(true);
      await toggleRouteProtection(machine.id, zeroTrustDialogRoute.id, {
        protect: true,
        allowed_emails: dialogEmails.trim(),
      });
      setRoutes((prev) =>
        prev.map((r) =>
          r.id === zeroTrustDialogRoute.id
            ? { ...r, is_protected: true, allowed_emails: dialogEmails.trim() }
            : r
        )
      );
      setZeroTrustDialogRoute(null);
      onMachineUpdated();
    } catch (err: any) {
      setError(err.message || "Failed to configure Zero Trust");
    } finally {
      setSavingZeroTrust(false);
    }
  };

  const handleReloadNginx = async () => {
    try {
      setNginxReloading(true);
      await reloadNginx(machine.id);
      await loadNginx();
      onMachineUpdated();
      setSuccessNotice("nginx config written and reloaded on this server");
      setTimeout(() => setSuccessNotice(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to reload Nginx");
    } finally {
      setNginxReloading(false);
    }
  };

  const tabs: { id: typeof activeTab; label: string; count?: number }[] = [
    { id: "routes", label: "Routes", count: routes.length },
    { id: "nginx", label: "Nginx" },
    { id: "settings", label: "Details" },
  ];

  const fieldCls =
    "h-9 w-full rounded-lg border border-line bg-surface px-3 font-mono text-[13px] text-fg placeholder:text-fg-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-surface">
      {/* Header */}
      <div className="border-b border-line px-5 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <StatusDot status={machine.status} />
              <h2 className="truncate text-lg font-medium text-fg">{machine.name}</h2>
            </div>
            <p className="mt-1 pl-[18px] text-[13px] text-fg-2">
              <span className={statusTone(machine.status).text}>{statusTone(machine.status).label}</span>
              <span className="text-fg-3"> · </span>
              {isOnline ? `seen ${timeAgo(machine.last_seen)}` : `added ${timeAgo(machine.created_at)}`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button size="xs" variant="secondary" onClick={handleSync} disabled={syncing} title="Push routes to Cloudflare again">
              <RotateCw className={syncing ? "animate-spin" : ""} />
              Sync
            </Button>
            {onToggleDock && (
              <button
                onClick={onToggleDock}
                className="flex size-7 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-raised hover:text-fg"
                title={isDocked ? "Float window" : "Dock to right pane"}
              >
                {isDocked ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="flex size-7 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-raised hover:text-fg"
                title="Close"
                aria-label="Close inspector"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>

        {/* The path a request takes to reach this machine */}
        <PathStrip
          online={isOnline}
          stops={[
            { label: "Cloudflare", value: machine.zone_name || "No domain" },
            { label: "Tunnel", value: machine.tunnel_id ? machine.tunnel_id.slice(0, 8) : "Not created" },
            { label: "Nginx", value: machine.nginx_status === "active" ? ":80" : "Off", muted: machine.nginx_status !== "active" },
            { label: "Origin", value: machine.local_ip || machine.remote_ip || "Unknown" },
          ]}
        />

        {/* Tabs */}
        <nav className="-mb-px mt-5 flex gap-5 overflow-x-auto" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "flex h-10 shrink-0 items-center gap-1.5 border-b-2 text-sm transition-colors",
                activeTab === t.id ? "border-accent text-fg" : "border-transparent text-fg-2 hover:text-fg"
              )}
            >
              {t.label}
              {t.count !== undefined && <span className="font-mono text-xs text-fg-3">{t.count}</span>}
            </button>
          ))}
        </nav>
      </div>

      {/* Feedback */}
      {error && (
        <div className="mx-5 mt-4 flex items-start justify-between gap-3 rounded-lg border border-err/25 bg-err/5 px-3 py-2.5 text-[13px] text-err">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 hover:opacity-70" aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </div>
      )}
      {successNotice && (
        <div className="mx-5 mt-4 rounded-lg border border-ok/25 bg-ok/5 px-3 py-2.5 text-[13px] text-ok">{successNotice}</div>
      )}

      {/* Tab content */}
      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        {activeTab === "routes" && (
          <>
            <DiscoveredServicesList
              machineId={machine.id}
              zoneName={zoneName}
              services={discovered}
              onExposed={async (result) => {
                await loadData();
                onMachineUpdated();
                if (result.nginx_error) {
                  setError(`Route saved, but nginx on this server was not updated: ${result.nginx_error}`);
                } else {
                  setSuccessNotice(`Now serving ${result.hostname}`);
                  setTimeout(() => setSuccessNotice(null), 3000);
                }
              }}
            />

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-fg">
                  Public routes <span className="ml-1 font-mono text-xs text-fg-3">{routes.length}</span>
                </h3>
                {!showAddForm && (
                  <Button size="xs" variant="secondary" onClick={() => setShowAddForm(true)}>
                    <Plus />
                    Add route
                  </Button>
                )}
              </div>

              {showAddForm && (
                <form onSubmit={handleAddRoute} className="space-y-4 rounded-xl border border-line bg-sunken p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] text-fg-2">Hostname</span>
                      <div className="flex h-9 items-center rounded-lg border border-line bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
                        <input
                          type="text"
                          value={subdomain}
                          onChange={(e) => setSubdomain(e.target.value)}
                          placeholder="api"
                          required
                          className="h-full min-w-0 flex-1 bg-transparent pl-3 font-mono text-[13px] text-fg placeholder:text-fg-3 focus:outline-none"
                        />
                        <span className="truncate pr-3 font-mono text-[13px] text-fg-3">.{zoneName}</span>
                      </div>
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] text-fg-2">Forward to</span>
                      <input
                        type="text"
                        value={service}
                        onChange={(e) => setService(e.target.value)}
                        placeholder="http://localhost:8000"
                        required
                        className={fieldCls}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-5">
                    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fg-2">
                      <input
                        type="checkbox"
                        checked={protectWithAccess}
                        onChange={(e) => setProtectWithAccess(e.target.checked)}
                        className="size-4 accent-[var(--accent)]"
                      />
                      Require email sign-in (Zero Trust)
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fg-2">
                      <input
                        type="checkbox"
                        checked={websocketEnabled}
                        onChange={(e) => setWebsocketEnabled(e.target.checked)}
                        className="size-4 accent-[var(--accent)]"
                      />
                      WebSockets
                    </label>
                  </div>

                  {protectWithAccess && (
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] text-fg-2">Allowed emails, comma separated</span>
                      <input
                        type="text"
                        value={allowedEmails}
                        onChange={(e) => setAllowedEmails(e.target.value)}
                        placeholder="admin@example.com, dev@example.com"
                        className={fieldCls}
                      />
                    </label>
                  )}

                  <div className="flex justify-end gap-2 border-t border-line pt-4">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddForm(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" isLoading={addingRoute}>
                      Create route
                    </Button>
                  </div>
                </form>
              )}

              {routes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
                  <p className="text-sm text-fg">No public routes yet</p>
                  <p className="mt-1 text-[13px] text-fg-2">Add a route to give a local service a public hostname</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {routes.map((route) => (
                    <IngressRouteRow
                      key={route.id}
                      route={route}
                      onToggleProtect={handleOpenProtectDialog}
                      onDelete={handleDeleteRoute}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === "nginx" && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3 className="text-sm font-medium">Generated config</h3>
                {machine.nginx_status === "active" ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-ok">
                    <span className="size-1.5 rounded-full bg-ok" />
                    Running on 127.0.0.1:80
                  </span>
                ) : (
                  <span className="text-[13px] text-fg-3">Not running</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button size="xs" variant="ghost" onClick={handleReloadNginx} disabled={nginxReloading}>
                  <RotateCw className={nginxReloading ? "animate-spin" : ""} />
                  Reload
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={async () => {
                    await copyTextToClipboard(nginxConfig);
                    setNginxCopied(true);
                    setTimeout(() => setNginxCopied(false), 2000);
                  }}
                >
                  {nginxCopied ? <Check className="text-ok" /> : <Copy />}
                  {nginxCopied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
            <pre className="max-h-[28rem] overflow-auto rounded-xl border border-line bg-sunken p-4 font-mono text-[13px] leading-[1.6] text-fg-2">
              {nginxConfig || "# No server blocks yet. Add a route to generate one."}
            </pre>
          </section>
        )}

        {activeTab === "settings" && (
          <>
            <section>
              <h3 className="text-sm font-medium">Identifiers</h3>
              <dl className="mt-3 divide-y divide-line rounded-xl border border-line">
                {[
                  ["Tunnel ID", machine.tunnel_id || "—"],
                  ["Zone ID", machine.zone_id || "—"],
                  ["System", machine.os_info || "—"],
                  ["Created", new Date(machine.created_at).toLocaleString()],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[120px_minmax(0,1fr)] gap-4 px-4 py-3">
                    <dt className="text-[13px] text-fg-3">{k}</dt>
                    <dd className="break-all font-mono text-[13px] text-fg">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="rounded-xl border border-err/25 p-4">
              <h3 className="flex items-center gap-2 text-sm font-medium text-err">
                <AlertTriangle className="size-4" />
                Remove setup
              </h3>
              <p className="mt-1 text-[13px] text-fg-2">
                Deletes the Cloudflare tunnel, its DNS records and access rules, uninstalls the cloudflared service on this server and removes the panel's nginx site. This cannot be undone.
              </p>
              <Button size="sm" variant="destructive" className="mt-4" onClick={() => onDeleteMachine(machine.id)}>
                <Trash2 />
                Remove setup
              </Button>
            </section>
          </>
        )}
      </div>

      {/* Zero Trust dialog */}
      {zeroTrustDialogRoute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-[2px]">
          <div className="rise w-full max-w-md rounded-2xl border border-line bg-overlay p-6 shadow-float">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-medium">Require sign-in</h3>
                <p className="mt-1 text-[13px] text-fg-2">
                  Visitors to <span className="font-mono text-fg">{zeroTrustDialogRoute.hostname}</span> must confirm a one-time code
                  sent to an allowed email
                </p>
              </div>
              <button
                onClick={() => setZeroTrustDialogRoute(null)}
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-fg-3 hover:bg-raised hover:text-fg"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <label className="mt-5 block">
              <span className="mb-1.5 block text-[13px] text-fg-2">Allowed emails</span>
              <textarea
                value={dialogEmails}
                onChange={(e) => setDialogEmails(e.target.value)}
                placeholder="alice@example.com, bob@example.com"
                rows={3}
                className="w-full rounded-lg border border-line bg-sunken px-3 py-2 font-mono text-[13px] text-fg placeholder:text-fg-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setZeroTrustDialogRoute(null)}>
                Cancel
              </Button>
              <Button size="sm" isLoading={savingZeroTrust} onClick={handleSaveZeroTrust}>
                Save policy
              </Button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

function PathStrip({ stops, online }: { stops: { label: string; value: string; muted?: boolean }[]; online: boolean }) {
  return (
    <div className="relative mt-5 rounded-xl border border-line bg-sunken px-4 py-3.5">
      {/* The route line every request travels along */}
      <span
        aria-hidden
        className={cn(
          "absolute left-[19px] right-8 top-[21px] border-t",
          online ? "border-ok/60" : "border-dashed border-fg-3/40"
        )}
      />
      <ol className="relative grid gap-3" style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}>
        {stops.map((s) => (
          <li key={s.label} className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full ring-4 ring-sunken",
                  s.muted ? "bg-fg-3/40" : online ? "bg-ok" : "bg-fg-3"
                )}
              />
              <span className="truncate bg-sunken pr-2 text-xs text-fg-3">{s.label}</span>
            </div>
            <div className={cn("mt-1.5 truncate font-mono text-[13px]", s.muted ? "text-fg-3" : "text-fg")} title={s.value}>
              {s.value}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
