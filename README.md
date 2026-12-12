# Zigbee Control Center

![Zigbee Control Center](https://raw.githubusercontent.com/GiorgioRoma/zigbee-control-center/v0.10.27/custom_components/zigbee_control_center/brand/icon.png)

Custom integration for Home Assistant — Shared UI 3.2.0 RC. Version 0.10.33.

## Install with HACS
1. Open HACS → Custom repositories.
2. Add `https://github.com/GiorgioRoma/zigbee-control-center` with type **Integration**.
3. Download Zigbee Control Center, restart Home Assistant.
4. Open Settings → Devices & services → Add integration → Zigbee Control Center.

Requirements: Home Assistant 2026.10.4 or newer (newer versions not yet certified); ZHA. The sidebar panel requires an administrator. Existing configuration entries and stored history are retained when updating; back up Home Assistant before updating. Do not remove the existing integration entry.

## Installazione italiana
HACS → Repository personalizzati → aggiungere `https://github.com/GiorgioRoma/zigbee-control-center` come **Integrazione**. Scaricare, riavviare HA, quindi aggiungere l’integrazione da Impostazioni → Dispositivi e servizi se non già configurata.

## UI 3.2
Paginated inventory (10/20/50/100 rows), sticky desktop headers, consistent filters, responsive inventory tables, compact navigation, simplified device dialogs and developer tools hidden behind an advanced disclosure. Native HA controls are retained where compatible. Local brand images are included for Home Assistant 2026.3+; HACS may use a separate icon source.

## Interactive charts
Shared history charts show sample counts, min/mean/max, sample inspection and gaps. Zigbee adds period filters and an interactive mesh with zoom, pan, node selection and link-quality filters.

## Reliability
Improved background scanning, persistence and recovery from transient failures. No changes to the UI 3.2 layout. Device firmware and restore operations still require explicit confirmation and real-device validation.

## Performance and recovery
Dashboard polling pauses when the browser tab is hidden. Idle reads are less frequent, with bounded timeouts and retry backoff. Server-side scans continue independently. Managed ZHA radio scans remain restricted to the explicitly validated Core/ZHA/zigpy combination.

## Status
Release candidate. Native HA widgets are used when available, with fallback controls. Real HA frontend compatibility still needs validation. No Zigbee2MQTT support.

## Issues
Report issues at https://github.com/GiorgioRoma/zigbee-control-center/issues. Do not publish private diagnostics, credentials or network addresses.
