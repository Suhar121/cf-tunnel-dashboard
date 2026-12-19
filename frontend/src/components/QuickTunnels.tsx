"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, RotateCw, Trash2, Zap } from "lucide-react";
import {
  QuickTunnel,
  fetchQuickTunnels,
  removeQuickTunnel,
  restartQuickTunnel,
  startQuickTunnel,
} from "@/lib/api";
import { copyTextToClipboard } from "@/lib/clipboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const dot: Record<QuickTunnel["status"], string> = {
  running: "bg-ok",
  starting: "bg-warn animate-pulse",
  stopped: "bg-fg-3",
  error: "bg-err",
};

/** Publish a local service with no Cloudflare account or API token. */
export function QuickTunnels() {
  const [tunnels, setTunnels] = useState<QuickTunnel[]>([]);
  const [target, setTarget] = useState("http://localhost:3000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = () =>
    fetchQuickTunnels()
      .then(setTunnels)
      .catch(() => {});

  const anyStarting = tunnels.some((t) => t.status === "starting");
  useEffect(() => {
    load();
    const iv = setInterval(load, anyStarting ? 1500 : 5000);
    return () => clearInterval(iv);
  }, [anyStarting]);

  const onStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await startQuickTunnel(target);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (err: any) {
      setError(err.message);
    }
    load();
  };

  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <div className="flex items-start gap-3">
        <Zap className="mt-0.5 size-4 shrink-0 text-accent" />
        <div>
          <h2 className="text-sm font-medium">Quick tunnels</h2>
          <p className="mt-0.5 text-[13px] text-fg-2">
            No Cloudflare account or API token needed. Each gets a random <span className="font-mono">trycloudflare.com</span>{" "}
            address that changes if the tunnel restarts, and anyone with the link can open it. Use your own domain for anything
            permanent or private.
          </p>
        </div>
      </div>

      <form onSubmit={onStart} className="mt-4 flex gap-2">
        <Input
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="http://localhost:3000 or just 3000"
          className="font-mono"
          aria-label="Service to publish"
        />
        <Button type="submit" size="sm" isLoading={busy} disabled={busy} className="h-9 shrink-0">
          Start tunnel
        </Button>
      </form>

      {error && <div className="mt-3 rounded-lg border border-err/25 bg-err/5 px-3 py-2.5 text-[13px] text-err">{error}</div>}

      {tunnels.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
          {tunnels.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <span className={cn("size-1.5 shrink-0 rounded-full", dot[t.status])} title={t.status} />
              <div className="min-w-0 flex-1">
                {t.url ? (
                  <a
                    href={t.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1 truncate font-mono text-[13px] text-fg hover:text-accent"
                  >
                    <span className="truncate">{t.url.replace("https://", "")}</span>
                    <ExternalLink className="size-3 shrink-0" />
                  </a>
                ) : (
                  <span className="text-[13px] text-fg-2">
                    {t.status === "starting" ? "Getting an address from Cloudflare" : t.error || "Stopped"}
                  </span>
                )}
                <div className="truncate font-mono text-xs text-fg-3">→ {t.target}</div>
              </div>
              <div className="flex items-center gap-1">
                {t.url && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={async () => {
                      await copyTextToClipboard(t.url!);
                      setCopiedId(t.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    title="Copy address"
                  >
                    {copiedId === t.id ? <Check className="text-ok" /> : <Copy />}
                  </Button>
                )}
                {(t.status === "stopped" || t.status === "error") && (
                  <Button size="xs" variant="ghost" onClick={() => act(() => restartQuickTunnel(t.id))} title="Start again">
                    <RotateCw />
                  </Button>
                )}
                <Button size="xs" variant="ghost" onClick={() => act(() => removeQuickTunnel(t.id))} title="Stop and remove">
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
