# TheWizard8k architecture and provider reference

## Investigation flow

1. The browser sends the indicator to Flask. Flask validates it and extracts the host from URL input. The full URL path and query string are outside the provider indicator.
2. The backend runs the registered provider adapters concurrently. Results carry a status, short summary, returned fields, and a UTC retrieval timestamp. Errors remain attached to the corresponding provider.
3. The frontend receives progress through server-sent events and can retry eligible stream errors with the JSON investigation route. **Investigations** shows provider cards and expandable data.
4. **Threat Intelligence** groups the active report by provider-specific rules. Its counts summarize display categories. Informational successes can contribute to the **Clean / Benign** count.
5. The browser stores up to 25 completed reports in local storage per profile and origin. Opening or exporting a saved report reuses its result. Flask generates the Excel workbook in memory.

## Local endpoints

| Method and path | Role |
| --- | --- |
| `GET /` | Dashboard |
| `GET /api/health` | Application status and credential-presence flags |
| `GET /api/investigate/stream` | Streaming investigation using the `target` query value |
| `POST /api/investigate` | JSON investigation using a `target` field |
| `POST /api/export` | Converts the supplied investigation result to an Excel workbook |

## Provider coverage

Input routing is defined by the local adapters. Provider support for IPv6, account permissions and record availability vary by service.

| Provider | Routed input | Evidence returned |
| --- | --- | --- |
| VirusTotal | Domain, IP | Last-analysis counts, reputation and related metadata |
| Shodan | Domain, IP | Domain records or previously indexed host exposure data |
| IPinfo | IP | Network and location metadata |
| AbuseIPDB | IP | Abuse confidence and reports for a 90-day query |
| urlscan.io | Domain, IP | Matches from existing scans |
| AlienVault OTX | Domain, IP | Pulse counts and threat-feed context |
| GreyNoise | IPv4 | Community classification and observation metadata |
| ViewDNS | Domain | Reverse-IP records |
| Pulsedive | Domain, IP | Risk classification and related indicator data |
| DNSDumpster | Domain | DNS records, including A, NS and MX counts |

## Result states and exported evidence

| Status | Meaning |
| --- | --- |
| **RUN / OK** | The adapter returned successfully. A successful result may contain zero matches. |
| **FAIL** | The adapter or provider request failed. Details appear when available. |
| **NO KEY** | The required credential is missing. |
| **NO DATA** | The adapter reported no matching record. |
| **N/A** | The adapter does not support this input in the current build. |

**Executive Summary** contains one row per provider with status, summary, retrieval time and errors. **Provider Details** contains the returned fields, with nested values serialized as JSON. Retrieval times describe when the application recorded a result. Observation times can differ and may appear in provider data.

A missing record, access error or old observation limits what can be inferred. Provider findings can draw on overlapping sources.
