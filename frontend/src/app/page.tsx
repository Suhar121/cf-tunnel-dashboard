"use client";

import React, { useState, useEffect } from "react";
import { RefreshCw, ArrowRight, KeyRound, ServerCog, TriangleAlert, X } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { CreateMachineModal } from "@/components/CreateMachineModal";
import { DocsModal } from "@/components/DocsModal";
import { SettingsView } from "@/components/SettingsView";
import { LogsView } from "@/components/LogsView";
import { NodeInspector } from "@/components/fleet/NodeInspector";
import { QuickTunnels } from "@/components/QuickTunnels";
import { AuthGate } from "@/components/AuthGate";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Machine,
  CloudflareZone,
  CloudflareSettings,
  fetchMachines,
  fetchZones,
  fetchSettings,
  deleteMachine,
} from "@/lib/api";

/**
 * The panel runs on the server it manages. There is at most one machine:
 * this server. Setting it up creates the tunnel and installs it here; routes
 * are written straight into this server's nginx.
 */
export default function Page() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}

function Dashboard() {
  const [activeTab, setActiveTab] = useState<"machines" | "settings" | "logs">("machines");
  const [server, setServer] = useState<Machine | null>(null);
  const [zones, setZones] = useState<CloudflareZone[]>([]);
  const [settings, setSettings] = useState<CloudflareSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSetup, setShowSetup] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [setupWarnings, setSetupWarnings] = useState<string[]>([]);

  const loadAll = async () => {
    try {
      setLoading(true);
      const conf = await fetchSettings();
      setSettings(conf);
      if (conf.configured) {
        const [machines, zonesData] = await Promise.all([fetchMachines().catch(() => []), fetchZones().catch(() => [])]);
        setServer(machines[0] || null);
        setZones(zonesData);
      }
    } catch {
      // backend not reachable; the UI shows the empty state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const interval = setInterval(() => {
      if (settings?.configured) {
        fetchMachines()
          .then((data) => setServer(data[0] || null))
          .catch(() => {});
      }
    }, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.configured]);

  const handleRemove = async (id: string) => {
    if (
      !confirm(
        "Remove this server's setup? The Cloudflare tunnel, its DNS records and access rules are deleted, and cloudflared is uninstalled here."
      )
    ) {
      return;
    }
    try {
      await deleteMachine(id);
      setServer(null);
      await loadAll();
    } catch (err: any) {
      alert(`Could not remove the setup: ${err.message}`);
    }
  };

  const configured = !!settings?.configured;

  return (
    <div className="min-h-screen bg-canvas text-fg">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenDocs={() => setShowDocs(true)}
        isConfigured={configured}
        serverOnline={server ? server.status === "online" : null}
      />

      <main className="lg:pl-[248px]">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8 sm:py-8">
          {activeTab === "settings" && (
            <SettingsView
              onConfigured={() => {
                loadAll();
                setActiveTab("machines");
              }}
            />
          )}

          {activeTab === "logs" && <LogsView />}

          {activeTab === "machines" && (
            <div className="rise space-y-6">
              <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-[28px] font-medium leading-tight">{server?.name || "This server"}</h1>
                  <p className="mt-1 text-sm text-fg-2">
                    This server manages its own Cloudflare tunnel and nginx. Changes here are applied on this machine right away.
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={loadAll} title="Refresh">
                  <RefreshCw className={cn(loading && "animate-spin")} />
                  Refresh
                </Button>
              </header>

              {!configured && !loading && (
                <div className="flex flex-col gap-4 rounded-xl border border-warn/25 bg-warn/5 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <KeyRound className="mt-0.5 size-4 shrink-0 text-warn" />
                    <div>
                      <h3 className="text-sm font-medium">Want your own domain?</h3>
                      <p className="mt-0.5 text-[13px] text-fg-2">
                        Add a Cloudflare account ID and API token to put services on your domain, with DNS and email-code
                        sign-in handled for you. Without one, use quick tunnels below.
                      </p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setActiveTab("settings")}>
                    Open settings
                    <ArrowRight />
                  </Button>
                </div>
              )}

              {setupWarnings.length > 0 && (
                <div className="rounded-xl border border-warn/25 bg-warn/5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                      <div>
                        <h3 className="text-sm font-medium">Set up, with problems</h3>
                        <ul className="mt-1 space-y-0.5 text-[13px] text-fg-2">
                          {setupWarnings.map((w) => (
                            <li key={w}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <button onClick={() => setSetupWarnings([])} className="text-fg-3 hover:text-fg" aria-label="Dismiss">
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
              )}

              {!server && !loading && <QuickTunnels />}

              {loading && !server ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface py-20 text-center">
                  <RefreshCw className="size-5 animate-spin text-fg-3" />
                  <p className="text-sm text-fg-2">Loading</p>
                </div>
              ) : !server ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong py-20 text-center">
                  <ServerCog className="size-6 text-fg-3" />
                  <h3 className="mt-3 text-base font-medium">Your own domain isn&rsquo;t set up yet</h3>
                  <p className="mt-1 max-w-md text-sm text-fg-2">
                    Setting it up creates a Cloudflare tunnel, installs cloudflared here as a service and writes an nginx site. After
                    that, every route you add goes live on this server.
                  </p>
                  <Button size="sm" className="mt-5" onClick={() => setShowSetup(true)} disabled={!configured}>
                    Set up this server
                  </Button>
                </div>
              ) : (
                <div className="h-[calc(100vh-12rem)] min-h-[640px]">
                  <NodeInspector machine={server} onMachineUpdated={loadAll} onDeleteMachine={handleRemove} />
                </div>
              )}

              {server && <QuickTunnels />}
            </div>
          )}
        </div>
      </main>

      {showSetup && (
        <CreateMachineModal
          zones={zones}
          adminEmail={settings?.admin_email}
          onClose={() => setShowSetup(false)}
          onCreated={(machine, warnings) => {
            setServer(machine);
            setSetupWarnings(warnings);
            setShowSetup(false);
            loadAll();
          }}
        />
      )}

      {showDocs && <DocsModal onClose={() => setShowDocs(false)} />}
    </div>
  );
}
