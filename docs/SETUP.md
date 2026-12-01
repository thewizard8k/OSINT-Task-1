# Local setup on Windows

## Prerequisites

Use PowerShell, a web browser and Python 3.12, the version verified for this project. The `python` command should resolve in PowerShell. Internet access is used to install dependencies and reach configured provider APIs. [Python for Windows](https://www.python.org/downloads/windows/)

Open PowerShell in the extracted repository folder containing `app.py`, `requirements.txt` and `.env.example`.

## 1. Install the dependencies

```powershell
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

These commands use the repository's virtual environment directly.

## 2. Configure providers

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `.env` locally. Enter a provider's key or token after the equals sign on its line. Leave unused providers blank. The template includes variables for VirusTotal, Shodan, IPinfo, AbuseIPDB, urlscan.io, AlienVault OTX, GreyNoise, ViewDNS, Pulsedive and DNSDumpster.

The server reads the file at startup. The dashboard's **Key Configured** indicator shows that a credential is present. Provider permissions are evaluated during a lookup. Git includes the blank template and ignores the local configuration.

## 3. Start and verify

```powershell
.\.venv\Scripts\python.exe app.py
```

Keep PowerShell open while the server runs. Open [the dashboard](http://127.0.0.1:5000) and check that **Investigations** loads. The [local health endpoint](http://127.0.0.1:5000/api/health) reports `status: ok` and a configured flag for each provider.

A blank credential configuration is enough to verify the local workflow. With all providers unconfigured, run the built-in `example.com` sample. All provider cards should show **NO KEY**, and **Export Excel** should download a workbook with two sheets. For live data, configure the relevant providers and restart the server. Press **Ctrl+C** in the server terminal to stop it.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| PowerShell cannot find `python` | Install Python 3.12, make it available on PATH, and reopen PowerShell. |
| Flask import is missing | Install the requirements using the interpreter inside `.venv`. |
| The dashboard does not open | Confirm the server is running and check the terminal for a port error. Close an older instance of the app if it already occupies port 5000. |
| A provider shows **NO KEY** | Confirm the variable name in `.env.example`, save the local `.env`, and restart Flask. |
| A provider returns HTTP 403 or 429 | Check endpoint access for 403. For 429, check the account's quota or rate limit. |
