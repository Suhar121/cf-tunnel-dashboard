"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DocsModalProps {
  onClose: () => void;
}

const path = [
  { label: "Visitor", value: "HTTPS request" },
  { label: "Cloudflare", value: "TLS + Access" },
  { label: "Tunnel", value: "cloudflared" },
  { label: "Nginx", value: "127.0.0.1:80" },
  { label: "Origin", value: ":3000, :8000" },
];

const steps = [
  {
    title: "Install on the server",
    body: "Copy this project to the server and run sudo ./install.sh. It installs nginx and cloudflared, builds the panel and runs it as the cf-tunnel-panel service on 127.0.0.1:8080.",
  },
  {
    title: "Open the panel",
    body: "From your computer: ssh -L 8080:localhost:8080 you@server, then browse to http://localhost:8080.",
  },
  {
    title: "No domain? Start a quick tunnel",
    body: "Enter a port such as 3000 under Quick tunnels. You get a random trycloudflare.com address straight away, no account or token needed.",
  },
  {
    title: "Own domain: connect Cloudflare",
    body: "In Settings, add your account ID and an API token with Tunnel: Edit, DNS: Edit and Access: Apps and Policies: Edit.",
  },
  {
    title: "Set up this server",
    body: "Pick the domain and a panel address. The panel creates its tunnel, installs it here and writes its nginx site. Routes you add go live immediately.",
  },
];

const commands = [
  ["sudo systemctl status cloudflared", "Tunnel daemon"],
  ["sudo systemctl status nginx", "Nginx"],
  ["sudo systemctl status cf-tunnel-panel", "This panel"],
  ["sudo journalctl -u cf-tunnel-panel -f", "Follow panel logs"],
  ["sudo cat /etc/nginx/sites-available/cf-tunnel-panel.conf", "Generated nginx site"],
];

export const DocsModal: React.FC<DocsModalProps> = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-labelledby="docs-title"
        className="rise flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-overlay shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h3 id="docs-title" className="text-base font-medium">
              Setup guide
            </h3>
            <p className="mt-1 text-[13px] text-fg-2">How a request reaches this server, and how the panel manages it</p>
          </div>
          <button
            onClick={onClose}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-raised hover:text-fg"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-8 overflow-y-auto p-6">
          <section>
            <div className="relative rounded-xl border border-line bg-sunken px-4 py-4">
              <span aria-hidden className="absolute left-[19px] right-10 top-[25px] border-t border-ok/60" />
              <ol className="relative grid grid-cols-5 gap-3">
                {path.map((s) => (
                  <li key={s.label} className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="size-2 shrink-0 rounded-full bg-ok ring-4 ring-sunken" />
                      <span className="truncate bg-sunken pr-2 text-xs text-fg-3">{s.label}</span>
                    </div>
                    <div className="mt-1.5 truncate font-mono text-[13px] text-fg">{s.value}</div>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-3 text-[13px] leading-[1.6] text-fg-2">
              Cloudflare terminates TLS and checks Access policies, then forwards the request through an outbound QUIC tunnel to
              Nginx on 127.0.0.1:80. Nginx handles WebSocket upgrades and large uploads before proxying to the app. TCP and SSH routes
              skip Nginx and go straight through cloudflared.
            </p>
          </section>

          <section>
            <h4 className="text-sm font-medium">Getting started</h4>
            <ol className="mt-3 space-y-4">
              {steps.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[24px_minmax(0,1fr)] gap-3">
                  <span className="flex size-6 items-center justify-center rounded-md border border-line bg-surface font-mono text-xs text-fg-2">
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-sm text-fg">{s.title}</div>
                    <p className="mt-0.5 text-[13px] text-fg-2">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h4 className="text-sm font-medium">Troubleshooting on the server</h4>
            <dl className="mt-3 divide-y divide-line rounded-xl border border-line">
              {commands.map(([cmd, what]) => (
                <div key={cmd} className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="truncate font-mono text-[13px] text-fg">{cmd}</dt>
                  <dd className="shrink-0 text-xs text-fg-3">{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <div className="flex justify-end border-t border-line px-6 py-4">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};
