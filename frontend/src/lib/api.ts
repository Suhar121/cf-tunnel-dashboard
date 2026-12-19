export interface Machine {
  id: string;
  name: string;
  setup_token: string;
  tunnel_id: string | null;
  tunnel_name: string | null;
  tunnel_token?: string | null;
  zone_id: string | null;
  zone_name: string | null;
  status: "pending" | "online" | "offline" | "error";
  remote_ip: string | null;
  remote_hostname: string | null;
  os_info: string | null;
  local_ip?: string | null;
  nginx_status?: string | null;
  nginx_syntax_ok?: boolean;
  nginx_version_epoch?: number;
  setup_state?: "full_active" | "cf_only" | "nginx_only" | "pending";
  created_at: string;
  last_seen: string | null;
  routes_count?: number;
  discovered_count?: number;
}

export interface IngressRoute {
  id: string;
  machine_id: string;
  subdomain: string;
  hostname: string;
  service: string;
  dns_record_id: string | null;
  access_app_id?: string | null;
  is_protected: boolean;
  allowed_emails?: string | null;
  client_max_body_size?: string | null;
  websocket_enabled?: boolean;
  status: "synced" | "pending" | "dns_failed" | "config_failed";
  created_at: string;
}

export interface AddRouteResult {
  route_id: string;
  hostname: string;
  is_protected: boolean;
  status: IngressRoute["status"];
  /** set when the route was saved but nginx on this server could not be updated */
  nginx_error?: string | null;
}

export interface DiscoveredService {
  id: string;
  machine_id: string;
  name: string;
  port: number;
  protocol: string;
  source: "docker" | "system";
  suggested_subdomain: string;
  is_exposed: boolean;
  last_seen: string;
}

export interface CloudflareSettings {
  configured: boolean;
  account_id?: string;
  masked_token?: string;
  server_url?: string;
  admin_email?: string | null;
  detected_lan_ip?: string;
}

export interface NetworkInfo {
  local_ip: string;
  hostname: string;
  /** port the panel itself listens on */
  port: number;
  /** false when the panel runs somewhere it won't touch nginx/cloudflared (dev) */
  local_apply: boolean;
}

export interface CloudflareZone {
  id: string;
  name: string;
  status: string;
}

export interface AuditLog {
  id: number;
  timestamp: string;
  level: string;
  message: string;
}

const API_BASE = "";

/** Fired when the API says the session is gone; the auth gate shows the login page. */
export const UNAUTHORIZED_EVENT = "panel:unauthorized";

async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, { credentials: "same-origin", ...init });
  if (res.status === 401 && !input.includes("/api/auth/") && typeof window !== "undefined") {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return res;
}

export async function fetchSettings(): Promise<CloudflareSettings> {
  const res = await apiFetch(`${API_BASE}/api/cloudflare/config`);
  if (!res.ok) throw new Error("Failed to fetch settings");
  return res.json();
}

export async function fetchNetworkInfo(): Promise<NetworkInfo> {
  const res = await apiFetch(`${API_BASE}/api/system/network`);
  if (!res.ok) throw new Error("Failed to fetch network info");
  return res.json();
}

export async function saveSettings(data: {
  api_token: string;
  account_id: string;
  server_url?: string;
  admin_email?: string;
}): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch(`${API_BASE}/api/cloudflare/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to save settings");
  return json;
}

export async function testCloudflareToken(api_token: string) {
  const res = await apiFetch(`${API_BASE}/api/cloudflare/test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_token }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Token test failed");
  return json;
}

export async function fetchZones(): Promise<CloudflareZone[]> {
  const res = await apiFetch(`${API_BASE}/api/cloudflare/zones`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to fetch zones");
  return json.zones || [];
}

export async function fetchMachines(): Promise<Machine[]> {
  const res = await apiFetch(`${API_BASE}/api/machines`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to fetch machines");
  return json.machines || [];
}

export async function fetchMachineDetails(id: string): Promise<{
  machine: Machine;
  routes: IngressRoute[];
  discovered?: DiscoveredService[];
  nginx_config_path?: string;
}> {
  const res = await apiFetch(`${API_BASE}/api/machines/${id}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to fetch machine details");
  return json;
}

/** Set up this server: creates the tunnel and installs it here, then writes nginx. */
export async function createMachine(data: {
  name?: string;
  zone_id?: string;
  zone_name?: string;
}): Promise<{ machine: Machine; warnings: string[] }> {
  const res = await apiFetch(`${API_BASE}/api/machines`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to create machine");
  return json;
}

export async function deleteMachine(id: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/api/machines/${id}`, {
    method: "DELETE",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to delete machine");
}

export async function addRoute(
  machineId: string,
  data: {
    subdomain: string;
    service: string;
    protect?: boolean;
    allowed_emails?: string;
    client_max_body_size?: string;
    websocket_enabled?: boolean;
  }
): Promise<AddRouteResult> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/routes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to add route");
  return json;
}

export async function deleteRoute(machineId: string, routeId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/routes/${routeId}`, {
    method: "DELETE",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to delete route");
}

export async function toggleRouteProtection(
  machineId: string,
  routeId: string,
  data: {
    protect: boolean;
    allowed_emails?: string;
  }
): Promise<{ success: boolean; is_protected: boolean; allowed_emails?: string }> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/routes/${routeId}/toggle-protect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to toggle route protection");
  return json;
}

export async function fetchDiscoveredServices(machineId: string): Promise<DiscoveredService[]> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/discovered`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to fetch discovered services");
  return json.services || [];
}

export async function exposeDiscoveredService(
  machineId: string,
  data: {
    service_id: string;
    subdomain: string;
    protect?: boolean;
    allowed_emails?: string;
  }
): Promise<AddRouteResult> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/expose-discovered`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to expose service");
  return json;
}

export async function syncMachine(machineId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/sync`, {
    method: "POST",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to sync machine");
}

export async function fetchLogs(): Promise<AuditLog[]> {
  const res = await apiFetch(`${API_BASE}/api/logs`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to fetch logs");
  return json.logs || [];
}

export async function fetchNginxConfig(machineId: string): Promise<string> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/nginx-config`);
  if (!res.ok) throw new Error("Failed to fetch Nginx configuration");
  return res.text();
}

export async function reloadNginx(
  machineId: string
): Promise<{ success: boolean; nginx_version_epoch: number; message: string }> {
  const res = await apiFetch(`${API_BASE}/api/machines/${machineId}/nginx-reload`, {
    method: "POST",
  });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json.error || "Failed to trigger Nginx reload");
  return json;
}

export interface QuickTunnel {
  id: string;
  target: string;
  /** random https://….trycloudflare.com address; changes whenever the tunnel restarts */
  url: string | null;
  status: "starting" | "running" | "stopped" | "error";
  error: string | null;
  created_at: string;
}

export async function fetchQuickTunnels(): Promise<QuickTunnel[]> {
  const res = await apiFetch(`${API_BASE}/api/quick-tunnels`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to load quick tunnels");
  return json.tunnels || [];
}

export async function startQuickTunnel(target: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/api/quick-tunnels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to start quick tunnel");
}

export async function restartQuickTunnel(id: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/api/quick-tunnels/${id}/restart`, { method: "POST" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to restart quick tunnel");
}

export async function removeQuickTunnel(id: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/api/quick-tunnels/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to stop quick tunnel");
}

export interface AuthStatus {
  has_users: boolean;
  authenticated: boolean;
  username: string | null;
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const res = await apiFetch(`${API_BASE}/api/auth/status`);
  if (!res.ok) throw new Error("Panel is not reachable");
  return res.json();
}

async function postCredentials(path: string, username: string, password: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Request failed");
}

export const signup = (username: string, password: string) => postCredentials("/api/auth/signup", username, password);
export const login = (username: string, password: string) => postCredentials("/api/auth/login", username, password);

export async function logout(): Promise<void> {
  await apiFetch(`${API_BASE}/api/auth/logout`, { method: "POST" });
}
