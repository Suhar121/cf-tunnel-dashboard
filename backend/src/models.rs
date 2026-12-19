use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloudflareSettings {
    pub api_token: String,
    pub account_id: String,
    pub server_url: Option<String>, // e.g. http://192.168.1.50:8080 or public IP/domain
    pub admin_email: Option<String>, // Default email for Zero Trust Access policies
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Machine {
    pub id: String,
    pub name: String,
    pub setup_token: String,
    pub tunnel_id: Option<String>,
    pub tunnel_name: Option<String>,
    pub tunnel_token: Option<String>,
    pub zone_id: Option<String>,
    pub zone_name: Option<String>,
    pub status: String, // "pending", "online", "offline", "error"
    pub remote_ip: Option<String>,
    pub remote_hostname: Option<String>,
    pub os_info: Option<String>,
    pub local_ip: Option<String>,
    pub nginx_status: Option<String>, // "active", "inactive", "error"
    pub nginx_syntax_ok: bool,
    pub nginx_version_epoch: u64,
    pub created_at: String,
    pub last_seen: Option<String>,
}

impl Machine {
    pub fn get_setup_state(&self) -> &'static str {
        let cf_active = self.status == "online";
        let nginx_active = self.nginx_status.as_deref() == Some("active");
        if cf_active && nginx_active {
            "full_active"
        } else if cf_active && !nginx_active {
            "cf_only"
        } else if !cf_active && nginx_active {
            "nginx_only"
        } else {
            "pending"
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngressRoute {
    pub id: String,
    pub machine_id: String,
    pub subdomain: String, // e.g. "api", "grafana", or "@" for root
    pub hostname: String,  // full FQDN: "api.domain.com"
    pub service: String,   // "http://localhost:8000" or "ssh://localhost:22"
    pub dns_record_id: Option<String>,
    pub access_app_id: Option<String>,
    pub is_protected: bool,
    pub allowed_emails: Option<String>,
    pub client_max_body_size: Option<String>,
    pub websocket_enabled: bool,
    pub status: String,    // "synced", "pending", "failed"
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoveredService {
    pub id: String,
    pub machine_id: String,
    pub name: String,
    pub port: u16,
    pub protocol: String,
    pub source: String, // "docker" | "system"
    pub suggested_subdomain: String,
    pub is_exposed: bool,
    pub last_seen: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateMachineRequest {
    #[serde(default)]
    pub name: String, // empty = use this server's hostname
    pub zone_id: Option<String>,
    pub zone_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateRouteRequest {
    pub subdomain: String,
    pub service: String,
    pub protect: Option<bool>,
    pub allowed_emails: Option<String>,
    pub client_max_body_size: Option<String>,
    pub websocket_enabled: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct ToggleRouteProtectRequest {
    pub protect: bool,
    pub allowed_emails: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct DiscoveredServiceItem {
    pub name: String,
    pub port: u16,
    pub protocol: Option<String>,
    pub source: Option<String>,
    pub suggested_subdomain: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ExposeDiscoveredRequest {
    pub service_id: String,
    pub subdomain: String,
    pub protect: Option<bool>,
    pub allowed_emails: Option<String>,
    pub client_max_body_size: Option<String>,
    pub websocket_enabled: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CloudflareZone {
    pub id: String,
    pub name: String,
    pub status: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CloudflareAccount {
    pub id: String,
    pub name: String,
}
