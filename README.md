# Zigbee Control Center

![Zigbee Control Center](https://raw.githubusercontent.com/GiorgioRoma/zigbee-control-center/main/custom_components/zigbee_control_center/brand/icon.png)

Home Assistant custom integration · **1.0.0-rc.15 development candidate (native reporting controls require Core 2026.10.4, ZHA 2.3.1 and zigpy 2.3.0; other stacks fail closed)** · Shared UI 4.11.0 · MIT

Monitor ZHA devices, batteries, observed mesh links and LQI history. Zigbee2MQTT is not supported.

## Install / Installazione

1. Back up Home Assistant / Esegui un backup di Home Assistant.
2. HACS → Custom repositories / Repository personalizzati → `https://github.com/GiorgioRoma/zigbee-control-center` → Integration / Integrazione.
3. Enable pre-releases and download the latest tagged version / Abilita le pre-release e scarica la versione numerica.
4. Restart Home Assistant / Riavvia Home Assistant.
5. Settings → Devices & services → Add integration / Impostazioni → Dispositivi e servizi → Aggiungi integrazione.

For upgrades do not delete the existing entry. / Per aggiornare non eliminare la configurazione esistente.

## Compatibility / Compatibilità

Minimum declared Core version: 2026.10.4. This is a pre-release, not a guarantee of compatibility with all later versions. The panel requires administrator access.

Managed radio scans are deliberately restricted to Core 2026.10.4, ZHA 2.3.1 and zigpy 2.3.0. Other combinations are not certified; inventory reads and radio scans must be tested separately. Do not upgrade Core solely to test this integration.

## Documentation / Documentazione

- [Guida utente / User guide](docs/USER_GUIDE.md)
- [Compatibility and testing](docs/COMPATIBILITY.md)
- [Security / Sicurezza](SECURITY.md)
- [Changelog](CHANGELOG.md)

Home Assistant local brand assets are bundled. HACS update icons may still use the central brands service. Developer-only controls are no longer exposed in the public panel. The configuration wizard has Italian and English translations; some dashboard and protocol messages remain Italian.

Report bugs via [Issues](https://github.com/GiorgioRoma/zigbee-control-center/issues). Never attach raw configuration backups, IP/MAC addresses, credentials or private logs to public issues.
