# 1.0.0-rc.1 acceptance checklist

Record Core version, browser, date and PASS/FAIL for each check. Do not publish private device identifiers.

- [ ] Back up HA and record installed integration version.
- [ ] Clean installation on a separate test instance via HACS, then restart and configure.
- [ ] Upgrade from 0.11.0 via HACS without removing configuration; verify history and settings.
- [ ] Verify desktop and iPhone, light/dark themes, Italian/English; report untranslated labels.
- [ ] Verify panel, filters, pagination, dialogs and diagnostics export.
- [ ] Verify inventory, LQI history, scheduled scans with browser closed, cancellation and restart persistence on a supported coordinator. Do not bypass radio version guard.
- [ ] Verify rollback to 0.11.0 via HACS and restore HA backup if needed.

Core 2026.10.4 and 2026.12.2 must be tested separately. Automated CI is not hardware certification. Stable release requires recorded acceptance results.
