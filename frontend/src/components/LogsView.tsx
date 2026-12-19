"use client";

import React, { useState, useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { AuditLog, fetchLogs } from "@/lib/api";
import { Button } from "@/components/ui/button";

export const LogsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    try {
      setLoading(true);
      const data = await fetchLogs();
      setLogs(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    const interval = setInterval(loadLogs, 5000);
    return () => clearInterval(interval);
  }, []);

  // Group events by calendar day, newest first
  const groups: { day: string; items: AuditLog[] }[] = [];
  for (const log of logs) {
    const d = new Date(log.timestamp);
    const day = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(log);
    else groups.push({ day, items: [log] });
  }

  return (
    <div className="rise mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-medium leading-tight">Activity</h1>
          <p className="mt-1 text-sm text-fg-2">Tunnel connections, DNS changes and Nginx reloads, newest first</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-[13px] text-fg-3">
            <span className="size-1.5 rounded-full bg-ok" />
            Updates every 5s
          </span>
          <Button variant="ghost" size="sm" onClick={loadLogs} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} />
            Refresh
          </Button>
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        {loading && logs.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-fg-2">
            <RefreshCw className="size-4 animate-spin text-fg-3" />
            Loading activity
          </div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-fg">Nothing recorded yet</p>
            <p className="mt-1 text-[13px] text-fg-2">Events appear here as nodes connect and routes change</p>
          </div>
        ) : (
          <div className="max-h-[calc(100vh-14rem)] overflow-y-auto">
            {groups.map((g) => (
              <section key={g.day}>
                <div className="sticky top-0 z-10 border-b border-line bg-sunken/95 px-5 py-2 text-xs text-fg-3 backdrop-blur">
                  {g.day}
                </div>
                <ol className="divide-y divide-line">
                  {g.items.map((log) => {
                    const isError = log.level === "ERROR";
                    const isWarn = log.level === "WARN" || log.level === "WARNING";
                    return (
                      <li key={log.id} className="grid grid-cols-[72px_12px_minmax(0,1fr)] items-baseline gap-3 px-5 py-3 transition-colors hover:bg-raised/40">
                        <time className="font-mono text-xs tabular-nums text-fg-3">
                          {new Date(log.timestamp).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}
                        </time>
                        <span
                          className={`size-1.5 translate-y-[-1px] rounded-full ${isError ? "bg-err" : isWarn ? "bg-warn" : "bg-fg-3/50"}`}
                          title={log.level}
                        />
                        <p className={`break-words text-[13px] ${isError ? "text-err" : "text-fg"}`}>{log.message}</p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
