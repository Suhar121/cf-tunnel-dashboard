"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, LogOut, ScrollText, Server, Settings } from "lucide-react";
import { useAuth } from "@/components/AuthGate";
import { fetchNetworkInfo } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/ThemeToggle";

export type AppTab = "machines" | "settings" | "logs";

interface SidebarProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  onOpenDocs: () => void;
  isConfigured: boolean;
  /** null when this server is not set up yet */
  serverOnline: boolean | null;
}

/** Flat brand mark: a tunnel arch. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-6 shrink-0", className)} aria-hidden>
      <rect width="24" height="24" rx="6" className="fill-accent" />
      <path d="M6.5 18v-5a5.5 5.5 0 0 1 11 0v5" fill="none" strokeWidth="2.25" strokeLinecap="round" className="stroke-accent-fg" />
      <path d="M10 18v-4.5a2 2 0 0 1 4 0V18" fill="none" strokeWidth="2.25" strokeLinecap="round" className="stroke-accent-fg/45" />
    </svg>
  );
}

function useHostname() {
  const [name, setName] = useState<string>("");
  useEffect(() => {
    fetchNetworkInfo()
      .then((net) => setName(net.hostname))
      .catch(() => setName(window.location.hostname));
  }, []);
  return name;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenDocs,
  isConfigured,
  serverOnline,
}) => {
  const hostname = useHostname();
  const { username, signOut } = useAuth();

  const items: { id: AppTab; label: string; Icon: typeof Server; meta?: React.ReactNode }[] = [
    {
      id: "machines",
      label: "This server",
      Icon: Server,
      meta:
        serverOnline === null ? null : (
          <span
            className={cn("size-1.5 rounded-full", serverOnline ? "bg-ok" : "bg-warn")}
            title={serverOnline ? "Tunnel connected" : "Tunnel not connected"}
          />
        ),
    },
    { id: "logs", label: "Activity", Icon: ScrollText },
    {
      id: "settings",
      label: "Settings",
      Icon: Settings,
      meta: !isConfigured ? <span className="size-1.5 rounded-full bg-warn" title="Not configured" /> : null,
    },
  ];

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-[248px] flex-col border-r border-line bg-sunken">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <BrandMark />
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-semibold text-fg">Tunnels</div>
            {hostname && <div className="font-mono text-[11px] text-fg-3 truncate">{hostname}</div>}
          </div>
        </div>

        <nav className="mt-4 px-3">
          <div className="px-2 pb-2 text-xs text-fg-3">Workspace</div>
          <ul className="space-y-0.5">
            {items.map(({ id, label, Icon, meta }) => {
              const active = activeTab === id;
              return (
                <li key={id}>
                  <button
                    onClick={() => setActiveTab(id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-sm transition-colors",
                      active ? "bg-raised text-fg shadow-highlight" : "text-fg-2 hover:bg-raised/60 hover:text-fg"
                    )}
                  >
                    <Icon className={cn("size-4", active ? "text-fg" : "text-fg-3 group-hover:text-fg-2")} strokeWidth={1.75} />
                    <span className="flex-1 text-left">{label}</span>
                    {meta}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="px-2 pb-2 pt-6 text-xs text-fg-3">Help</div>
          <button
            onClick={onOpenDocs}
            className="group flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-sm text-fg-2 transition-colors hover:bg-raised/60 hover:text-fg"
          >
            <BookOpen className="size-4 text-fg-3 group-hover:text-fg-2" strokeWidth={1.75} />
            <span>Setup guide</span>
          </button>
        </nav>

        <div className="mt-auto space-y-3 border-t border-line p-3">
          {username && (
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="truncate text-[13px] text-fg-2" title="Logged in">
                {username}
              </span>
              <button
                onClick={signOut}
                className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] text-fg-3 transition-colors hover:bg-raised hover:text-fg"
              >
                <LogOut className="size-3.5" />
                Log out
              </button>
            </div>
          )}
          <ThemeToggle />
        </div>
      </aside>

      {/* Compact top bar below lg */}
      <header className="lg:hidden sticky top-0 z-30 border-b border-line bg-sunken/95 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <BrandMark />
          <span className="text-[15px] font-semibold">Tunnels</span>
          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={onOpenDocs}
              className="flex size-8 items-center justify-center rounded-lg text-fg-2 hover:bg-raised"
              aria-label="Setup guide"
            >
              <BookOpen className="size-4" />
            </button>
            {username && (
              <button
                onClick={signOut}
                className="flex size-8 items-center justify-center rounded-lg text-fg-2 hover:bg-raised"
                aria-label="Log out"
              >
                <LogOut className="size-4" />
              </button>
            )}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
          {items.map(({ id, label, meta }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={cn(
                "flex h-8 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors",
                activeTab === id ? "bg-raised text-fg" : "text-fg-2"
              )}
            >
              {label}
              {meta}
            </button>
          ))}
        </nav>
      </header>
    </>
  );
};
