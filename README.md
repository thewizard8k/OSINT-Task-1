# TheWizard8k OSINT

TheWizard8k is a local open-source intelligence workspace for IP addresses and domain names. A Flask backend enriches one indicator at a time through up to ten provider APIs. The browser shows individual provider results, summarizes threat intelligence signals, and exports completed investigations to Excel.

- **Investigations** accepts IPv4, IPv6, domains, and URLs. URL inputs are reduced to the host.
- **Threat Intelligence** groups provider-specific reputation and context signals and preserves access errors and coverage gaps.
- **Reports** keeps up to 25 completed investigations in the browser. Excel exports contain **Executive Summary** and **Provider Details** sheets.

## Get started

On Windows, open PowerShell in the folder containing `app.py`. Python 3.12 was used to verify this build.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe app.py
```

Open [the local dashboard](http://127.0.0.1:5000). In `.env`, enter credentials only for the providers you plan to use. Restart Flask after changing the file. The dashboard runs with an empty configuration and displays **NO KEY** for adapters that lack credentials.

- [Local setup and credential configuration](docs/SETUP.md)
- [Architecture, providers and result states](docs/ARCHITECTURE.md)
- [Publish this repository to GitHub](docs/PUBLISHING.md)

## Project files

| Path | Purpose |
| --- | --- |
| `app.py` | Flask server, input validation, provider orchestration and Excel export |
| `backend/` | Provider adapters and supported input types |
| `frontend/` | Dashboard HTML, styles and JavaScript |
| `requirements.txt` | Python dependencies |
| `.env.example` | Blank provider credential template |
| `.gitignore` | Excludes local credentials, Python environments and generated reports |
| `docs/` | Setup, publishing and technical references |

## Data handling

The application listens on `127.0.0.1:5000`. Applicable providers receive the indicator when their credentials are configured. Use indicators approved for sharing with these services. Provider permissions, observation dates and dataset coverage affect results. Treat missing records and failed requests as coverage gaps.

Keep real credentials in the ignored `.env` file. Browser history and exported workbooks can contain investigation data.
