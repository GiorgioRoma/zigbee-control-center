# Zigbee Control Center

![Zigbee Control Center](https://raw.githubusercontent.com/GiorgioRoma/zigbee-control-center/main/custom_components/zigbee_control_center/brand/icon.png)

Home Assistant custom integration · **1.1.2 development candidate (native reporting controls require Core 2026.12.2, ZHA 2.5.2 and zigpy 2.5.2; other stacks fail closed)** · Shared UI 4.11.0 · MIT

Monitor ZHA and Zigbee2MQTT networks independently or together. Zigbee2MQTT support is experimental and primarily read-only, with explicit network-map requests.

## Funzionalità / Features

| Sezione | Funzionalità |
|---|---|
| Panoramica | Disponibilità, anomalie, batterie basse, qualità radio |
| Inventario ZHA | Ricerca, filtri, aree, ruoli, dettaglio dispositivo, modello e produttore, ultimo contatto |
| Rete mesh | Collegamenti osservati, topologia, vicini, router, rotte dichiarate e filtri LQI |
| Radio | LQI diretto e disponibile con fonte, RSSI quando disponibile, storico LQI persistente |
| Batteria | Percentuale, entità e ultimo aggiornamento quando disponibili |
| Scansioni | Scansione gestita, pianificazione server, registro, annullamento ove supportato; compatibilità radio limitata |
| Configurazioni | Entità ZHA number/select/switch di categoria config, validazione, conferma e modifica multipla per gruppi compatibili |
| Attributi ZCL | Cluster per endpoint e direzione, pannelli espandibili, lettura, scrittura intera e rilettura |
| Reporting | Riconfigurazione standard ZHA, lettura e modifica degli intervalli min/max/change su cluster server compatibili |
| Storico configurazioni (RC17) | Registro persistente per entità, attributi interi ZCL e reporting; ripristino condizionato alla rilettura e al valore precedente noto |
| Diagnostica | Registro scansioni, report assistenza, dati di disponibilità e topologia |
| Manutenzione | Rimozione da rete ZHA con conferma, importazione storico legacy |
| Monitoraggio anomalie | Controlli backend ogni 5 minuti, conferma su due campioni, storico persistente di 200 eventi, notifiche locali opzionali, eventi HA per automazioni |
| Centro diagnostico | Riepilogo anomalie, stato delle sorgenti, esportazione JSON aggregata senza identificativi o testi originali degli errori |
| Interfaccia | Tema Home Assistant, desktop e mobile, dialog condivisi, accesso amministratore |

Zigbee2MQTT supportato in modalità sperimentale per inventario, telemetria, anomalie e mappe; configurazione avanzata, reporting e OTA restano esclusi. La conferma dello stato Home Assistant non equivale alla conferma radio. 

## Zigbee2MQTT experimental setup / Configurazione

Configure Home Assistant MQTT and a working Zigbee2MQTT bridge. Add Zigbee Control Center, open Settings, load MQTT networks, enter a unique network ID and the exact bridge base topic (for example zigbee2mqtt), and save. ZHA is optional. Do not reuse network IDs for different physical networks or configure overlapping base topics.

Inventory, battery, LQI, availability and last-seen values are reported by MQTT; retained or stale data does not establish live connectivity. Telemetry history samples the latest valid data every five minutes (5,000 samples total). Explicit mesh scans use a 90-second timeout and 120-second per-network cooldown; the archive retains 20 maps total. Notifications are opt-in. No Zigbee2MQTT configuration writes, reporting or OTA are supported.

Back up Home Assistant before upgrading. Keep the stable 1.0.0 release available for rollback. Real bridge, physical-device, Safari and upgrade/rollback acceptance are not yet verified.

## Install / Installazione

1. Back up Home Assistant / Esegui un backup di Home Assistant.
2. HACS → Custom repositories / Repository personalizzati → `https://github.com/GiorgioRoma/zigbee-control-center` → Integration / Integrazione.
3. Download the latest stable version / Scarica l’ultima versione stabile.
4. Restart Home Assistant / Riavvia Home Assistant.
5. Settings → Devices & services → Add integration / Impostazioni → Dispositivi e servizi → Aggiungi integrazione.

For upgrades do not delete the existing entry. / Per aggiornare non eliminare la configurazione esistente.

## Dependencies / Dipendenze

| Dependency | Requirement |
|---|---|
| Home Assistant Core | Declared minimum 2026.10.4; runtime compatibility must be tested separately |
| frontend, http, panel_custom | Built-in HA dependencies |
| ZHA | Configured and running, with a compatible coordinator; necessary for ZHA functionality only |
| zigpy | Provided by ZHA; do not install or upgrade independently |
| HACS | Recommended installation/update method; not a runtime dependency |

No extra Python requirements are declared by this integration. ZHA Toolkit is not required. Zigbee2MQTT requires a configured Home Assistant MQTT integration and a working bridge; support is experimental and primarily read-only. Native managed topology scanning accepts Core 2026.10.4 / ZHA 2.3.1 / zigpy 2.3.0 and Core 2026.12.2 / ZHA 2.5.2 / zigpy 2.5.2; custom reporting and journaled integer ZCL writes require the latter stack. These are code-level version guards, not hardware certification. No separate Control Center Suite installation is required.

## Compatibility / Compatibilità

Minimum declared Core version: 2026.10.4. This stable release is not a guarantee of compatibility with all later versions. Physical-device acceptance has not been independently certified. The panel requires administrator access.

Managed scans accept both explicitly listed stacks; custom reporting and journaled ZCL writes require Core 2026.12.2, ZHA 2.5.2 and zigpy 2.5.2. Other combinations are not certified; inventory reads and radio scans must be tested separately. Do not upgrade Core solely to test this integration.

## Screenshot / Dashboard gallery

Screenshots generated by Chromium from the actual panel using synthetic data. / Immagini del codice effettivo con dati dimostrativi.

![Desktop overview](docs/screenshots/overview-1440-light.png)

![Desktop inventory](docs/screenshots/devices-1440-dark.png)

![Configuration](docs/screenshots/configuration-1440-light.png)

![Diagnostics](docs/screenshots/diagnostics-1440-light.png)

| Mobile — light | Mobile — dark |
|---|---|
| ![Mobile overview](docs/screenshots/overview-390-light.png) | ![Mobile inventory](docs/screenshots/devices-390-dark.png) |

[Full gallery / Galleria completa](docs/screenshots/).

## Control Center Suite

Installazione indipendente: [Tasmota Control Center](https://github.com/GiorgioRoma/tasmota-control-center).

## Documentation / Documentazione

- [Guida utente / User guide](docs/USER_GUIDE.md)
- [Compatibility and testing](docs/COMPATIBILITY.md)
- [Security / Sicurezza](SECURITY.md)
- [Changelog](CHANGELOG.md)

Home Assistant local brand assets are bundled. HACS update icons may still use the central brands service. Developer-only controls are no longer exposed in the public panel. The configuration wizard and dashboard support Italian and English; some device or protocol messages may remain in their original language.

Report bugs via [Issues](https://github.com/GiorgioRoma/zigbee-control-center/issues). Use the aggregate support JSON from Diagnostics. Never attach raw configuration backups, IP/MAC addresses, credentials or private logs to public issues.
