"use client";

import React, { useState, useEffect } from "react";
import {
  Key,
  Shield,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Save,
  Globe,
  Radio,
  Server,
  RefreshCw,
} from "lucide-react";
import {
  CloudflareSettings,
  CloudflareZone,
  fetchSettings,
  fetchZones,
  saveSettings,
  testCloudflareToken,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Input } from "@/components/ui/input";

interface SettingsViewProps {
  onConfigured: () => void;
}

function Section({ title, description, children }: { title: string; description: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-4 border-t border-line py-8 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 className="text-sm font-medium text-fg">{title}</h2>
        <p className="mt-1 text-[13px] text-fg-2">{description}</p>
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

function Label({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <span className="text-[13px] font-medium text-fg">{children}</span>
      {hint && <span className="text-xs text-fg-3">{hint}</span>}
    </div>
  );
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onConfigured }) => {
  const [apiToken, setApiToken] = useState("");
  const [accountId, setAccountId] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [currentConfig, setCurrentConfig] = useState<CloudflareSettings | null>(null);
  const [zones, setZones] = useState<CloudflareZone[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [, setTestResult] = useState<{
    valid: boolean;
    accounts?: Array<{ id: string; name: string }>;
    error?: string;
  } | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await fetchSettings();
      setCurrentConfig(data);
      if (data.account_id) setAccountId(data.account_id);
      if (data.admin_email) setAdminEmail(data.admin_email);

      if (data.configured) {
        try {
          const z = await fetchZones();
          setZones(z);
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleTestToken = async () => {
    if (!apiToken.trim() && !currentConfig?.configured) {
      setMessage({ type: "error", text: "Please enter an API token to verify" });
      return;
    }

    try {
      setTesting(true);
      setTestResult(null);
      const res = await testCloudflareToken(apiToken.trim());
      setTestResult({
        valid: res.valid,
        accounts: res.accounts,
      });

      if (res.accounts && res.accounts.length === 1 && !accountId) {
        setAccountId(res.accounts[0].id);
      }
      setMessage({ type: "success", text: "Token verified successfully." });
    } catch (err: any) {
      setTestResult({
        valid: false,
        error: err.message || "Failed to verify token",
      });
      setMessage({ type: "error", text: err.message || "Failed to verify token" });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiToken.trim() && !currentConfig?.configured) {
      setMessage({ type: "error", text: "API Token is required" });
      return;
    }
    if (!accountId.trim()) {
      setMessage({ type: "error", text: "Account ID is required" });
      return;
    }

    try {
      setSaving(true);
      setMessage(null);
      await saveSettings({
        api_token: apiToken.trim() || "",
        account_id: accountId.trim(),
        admin_email: adminEmail.trim() || undefined,
      });

      setMessage({ type: "success", text: "Cloudflare credentials saved and verified." });
      await loadSettings();
      onConfigured();
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Failed to save settings" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-fg-2">
        <RefreshCw className="size-4 animate-spin text-fg-3" />
        Loading settings
      </div>
    );
  }

  return (
    <div className="rise mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-[28px] font-medium leading-tight">Settings</h1>
        <p className="mt-1 text-sm text-fg-2">Cloudflare account for this server, and appearance</p>
      </header>

      {message && (
        <div
          className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] ${
            message.type === "success" ? "border-ok/25 bg-ok/5 text-ok" : "border-err/25 bg-err/5 text-err"
          }`}
        >
          {message.type === "success" ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertTriangle className="size-4 shrink-0" />}
          {message.text}
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-xl border border-line bg-surface p-6 sm:p-8">
        <Section
          title="Cloudflare account"
          description={
            <>
              The token needs three permissions: Account · Cloudflare Tunnel: Edit, Zone · DNS: Edit, and Account · Access: Apps and Policies: Edit
            </>
          }
        >
          <div>
            <Label
              hint={
                <a
                  href="https://dash.cloudflare.com/profile/api-tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-accent-ink hover:underline"
                >
                  Create a token
                  <ExternalLink className="size-3" />
                </a>
              }
            >
              API token
            </Label>
            <div className="flex gap-2">
              <Input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder={currentConfig?.masked_token ? `Current: ${currentConfig.masked_token}` : "Paste a Cloudflare API token"}
                className="font-mono"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleTestToken}
                disabled={testing || (!apiToken && !currentConfig?.configured)}
                isLoading={testing}
                className="shrink-0"
              >
                {!testing && <Radio />}
                Verify
              </Button>
            </div>
            {currentConfig?.configured && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-fg-3">
                <CheckCircle2 className="size-3.5 text-ok" />
                A token is saved. Leave this empty to keep it.
              </p>
            )}
          </div>

          <div>
            <Label>Account ID</Label>
            <Input
              type="text"
              required
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="32-character account ID"
              className="font-mono"
            />
            <p className="mt-2 text-xs text-fg-3">Shown in the sidebar of any domain overview in the Cloudflare dashboard</p>
          </div>

          <div>
            <Label hint="Optional">Default sign-in email</Label>
            <Input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@example.com" />
            <p className="mt-2 text-xs text-fg-3">Pre-filled when you protect a route with Zero Trust</p>
          </div>
        </Section>

        {zones.length > 0 && (
          <Section title="Domains" description="Zones this token can manage. Routes are created as CNAME records on them.">
            <ul className="divide-y divide-line rounded-lg border border-line">
              {zones.map((z) => (
                <li key={z.id} className="flex h-11 items-center justify-between px-4">
                  <span className="font-mono text-[13px] text-fg">{z.name}</span>
                  <span className={`flex items-center gap-1.5 text-xs ${z.status === "active" ? "text-ok" : "text-fg-3"}`}>
                    <span className={`size-1.5 rounded-full ${z.status === "active" ? "bg-ok" : "bg-fg-3"}`} />
                    {z.status === "active" ? "Active" : z.status}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Appearance" description="Stored in this browser only">
          <ThemeToggle className="max-w-[240px]" />
        </Section>

        <div className="flex items-center justify-end gap-3 border-t border-line pt-6">
          <Button type="submit" disabled={saving} isLoading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  );
};
