# Zigbee Control Center

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="custom_components/zigbee_control_center/brand/dark_logo.png">
  <img alt="Zigbee Control Center" src="custom_components/zigbee_control_center/brand/logo.png" width="370">
</picture>

Custom integration for Home Assistant — Shared UI 2.5.0 RC. Version 0.10.27.

## Install with HACS
1. Open HACS → Custom repositories.
2. Add `https://github.com/GiorgioRoma/zigbee-control-center` with type **Integration**.
3. Download Zigbee Control Center, restart Home Assistant.
4. Open Settings → Devices & services → Add integration → Zigbee Control Center.

Requirements: Home Assistant 2026.10.4 or newer (newer versions not yet certified); ZHA. The sidebar panel requires an administrator. Existing configuration entries and stored history are retained when updating; back up Home Assistant before updating. Do not remove the existing integration entry.

## Installazione italiana
HACS → Repository personalizzati → aggiungere `https://github.com/GiorgioRoma/zigbee-control-center` come **Integrazione**. Scaricare, riavviare HA, quindi aggiungere l’integrazione da Impostazioni → Dispositivi e servizi se non già configurata.

## UI 3.0
Responsive inventory tables, compact navigation, simplified device dialogs and developer tools hidden behind an advanced disclosure. Native HA controls are retained where compatible. Local brand images are included for Home Assistant 2026.3+; HACS may use a separate icon source.

## Status
Release candidate. Native HA widgets are used when available, with fallback controls. Real HA frontend compatibility still needs validation. No Zigbee2MQTT support.

## Issues
Report issues at https://github.com/GiorgioRoma/zigbee-control-center/issues. Do not publish private diagnostics, credentials or network addresses.
