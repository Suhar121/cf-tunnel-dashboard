import sqlite3, requests, json
conn = sqlite3.connect('backend/cf_dashboard.db')
c = conn.cursor()
s = dict(c.execute('SELECT key, value FROM settings').fetchall())
headers = {'Authorization': f"Bearer {s['cf_api_token']}", 'Content-Type': 'application/json'}

payload = {
    "name": "Access - grid.suharcloud.dpdns.org",
    "domain": "grid.suharcloud.dpdns.org",
    "type": "self_hosted",
    "session_duration": "24h",
    "auto_redirect_to_identity": False
}
res = requests.post(
    f"https://api.cloudflare.com/client/v4/accounts/{s['cf_account_id']}/access/apps",
    headers=headers,
    json=payload
)
print("Response status:", res.status_code)
print(json.dumps(res.json(), indent=2))
