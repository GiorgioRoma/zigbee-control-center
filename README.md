# Zigbee Control Center

![Zigbee Control Center](https://raw.githubusercontent.com/GiorgioRoma/zigbee-control-center/main/custom_components/zigbee_control_center/brand/icon.png)

Home Assistant custom integration · **1.0.0-rc.17 development candidate (native reporting controls require Core 2026.12.2, ZHA 2.5.2 and zigpy 2.5.2; other stacks fail closed)** · Shared UI 4.11.0 · MIT

Monitor ZHA devices, batteries, observed mesh links and LQI history. Zigbee2MQTT is not supported.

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
| Interfaccia | Tema Home Assistant, desktop e mobile, dialog condivisi, accesso amministratore |

Zigbee2MQTT non supportato. La conferma dello stato Home Assistant non equivale alla conferma radio. 

## Install / Installazione

1. Back up Home Assistant / Esegui un backup di Home Assistant.
2. HACS → Custom repositories / Repository personalizzati → `https://github.com/GiorgioRoma/zigbee-control-center` → Integration / Integrazione.
3. Enable pre-releases and download the latest tagged version / Abilita le pre-release e scarica la versione numerica.
4. Restart Home Assistant / Riavvia Home Assistant.
5. Settings → Devices & services → Add integration / Impostazioni → Dispositivi e servizi → Aggiungi integrazione.

For upgrades do not delete the existing entry. / Per aggiornare non eliminare la configurazione esistente.

## Dependencies / Dipendenze

| Dependency | Requirement |
|---|---|
| Home Assistant Core | Declared minimum 2026.10.4; runtime compatibility must be tested separately |
| frontend, http, panel_custom | Built-in HA dependencies |
| ZHA | Configured and running, with a compatible coordinator; necessary for Zigbee functionality |
| zigpy | Provided by ZHA; do not install or upgrade independently |
| HACS | Recommended installation/update method; not a runtime dependency |

No extra Python requirements are declared by this integration. ZHA Toolkit is not required. Zigbee2MQTT is not supported. Native managed topology scanning accepts Core 2026.10.4 / ZHA 2.3.1 / zigpy 2.3.0 and Core 2026.12.2 / ZHA 2.5.2 / zigpy 2.5.2; custom reporting and journaled integer ZCL writes require the latter stack. These are code-level version guards, not hardware certification. No separate Control Center Suite installation is required.

## Compatibility / Compatibilità

Minimum declared Core version: 2026.10.4. This is a pre-release, not a guarantee of compatibility with all later versions. The panel requires administrator access.

Managed scans accept both explicitly listed stacks; custom reporting and journaled ZCL writes require Core 2026.12.2, ZHA 2.5.2 and zigpy 2.5.2. Other combinations are not certified; inventory reads and radio scans must be tested separately. Do not upgrade Core solely to test this integration.

## Screenshot / Dashboard gallery

Le immagini della versione stabile saranno acquisite dalla dashboard effettiva con dati dimostrativi o anonimizzati. / Stable-release screenshots will use the actual dashboard with demo or anonymized data.

## Control Center Suite

Installazione indipendente: [Tasmota Control Center](https://github.com/GiorgioRoma/tasmota-control-center).

## Documentation / Documentazione

- [Guida utente / User guide](docs/USER_GUIDE.md)
- [Compatibility and testing](docs/COMPATIBILITY.md)
- [Security / Sicurezza](SECURITY.md)
- [Changelog](CHANGELOG.md)

Home Assistant local brand assets are bundled. HACS update icons may still use the central brands service. Developer-only controls are no longer exposed in the public panel. The configuration wizard has Italian and English translations; some dashboard and protocol messages remain Italian.

Report bugs via [Issues](https://github.com/GiorgioRoma/zigbee-control-center/issues). Never attach raw configuration backups, IP/MAC addresses, credentials or private logs to public issues.
