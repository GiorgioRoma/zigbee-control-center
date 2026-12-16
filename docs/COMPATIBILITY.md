# Compatibility and release gates

| Core | ZHA | zigpy | Managed topology scan | Direct ZCL integer write and custom reporting |
|---|---|---|---|---|
| 2026.10.4 | 2.3.1 | 2.3.0 | Allowed by version guard | Blocked |
| 2026.12.2 | 2.5.2 | 2.5.2 | Allowed by version guard; upstream source reviewed | Allowed by version guard; upstream source reviewed |
| Other combinations | — | — | Blocked | Blocked |

These are code-level compatibility guards, not hardware certification. Inventory via ZHA WebSocket is separate. A completed scan does not establish that every router responded or every cached LQI is fresh. Missing LQI remains missing. Integer ZCL writes require readable and writable attributes and verified radio readback. Reporting restoration requires a known previous configuration and matching current readback.

GitHub runs unit tests with mocked objects, UI tests, syntax checks, Hassfest and HACS. Real coordinator and device tests, clean install, upgrade persistence and mobile review remain mandatory acceptance gates before stable release. See [release checklist](RELEASE_CHECKLIST.md).
