# Zigbee Control Center — Guida utente / User guide

## Installazione / Installation

1. Eseguire un backup completo di Home Assistant. / Create a full Home Assistant backup.
2. In HACS aggiungere `https://github.com/GiorgioRoma/zigbee-control-center` come repository personalizzato di tipo integrazione. / Add the URL as a custom Integration repository in HACS.
3. Scaricare la versione pubblicata desiderata, abilitando le prerelease solo per collaudo. / Download the desired published version; enable prereleases only for testing.
4. Riavviare Home Assistant e aggiungere l'integrazione da Impostazioni → Dispositivi e servizi. / Restart Home Assistant and add the integration under Settings → Devices & services.
5. Aprire il pannello dalla barra laterale con un account amministratore. / Open the sidebar panel as an administrator.

## Uso quotidiano / Daily use

| Sezione | Italiano | English |
|---|---|---|
| Panoramica | Controllare anomalie, batterie e disponibilità. | Review issues, batteries and availability. |
| Dispositivi | Cercare, filtrare e aprire i dettagli di ciascun dispositivo. | Search, filter and open device details. |
| Mesh | Esaminare vicini, collegamenti osservati e rotte dichiarate. | Inspect neighbors, observed links and reported routes. |
| Configurazioni | Modificare le entità ZHA di configurazione supportate; verificare lo stato HA. | Edit supported ZHA configuration entities and verify HA state. |
| Attributi ZCL | Rilevare cluster, aprire dettagli, leggere e scrivere valori interi supportati. | Discover clusters, expand details, read and write supported integer values. |
| Reporting | Impostare intervalli min/max/change solo su stack e cluster supportati. | Set intervals only on supported stacks and clusters. |
| Storico | Consultare operazioni su entità e reporting; ripristinare entità solo con confronto del valore attuale. | Review entity and reporting operations; restore entities only after matching current state. |
| Diagnostica | Consultare registro scansioni e report assistenza. | Review scan history and support reports. |

Risvegliare i dispositivi a batteria prima delle operazioni radio. La conferma HA non equivale a conferma fisica. I dati mancanti non sono valori zero. / Wake battery devices before radio operations. HA state is not physical confirmation. Missing readings are not zero.

## Aggiornamento e rollback / Upgrade and rollback

Non eliminare la config entry durante un aggiornamento. Conservare un backup completo, scaricare la versione desiderata in HACS, riavviare e verificare inventario e storico. Per rollback ripristinare la versione precedente compatibile e, se necessario, il backup HA. / Keep the configuration entry, back up HA, download the desired version, restart and verify inventory and history. Roll back to a compatible prior version and restore HA backup if necessary.

## Disinstallazione / Uninstall

Esportare i dati necessari e fare un backup HA. Rimuovere la voce dell'integrazione da Dispositivi e servizi, quindi il pacchetto da HACS e riavviare. Non cancellare manualmente lo storage senza backup. / Export required data, back up HA, remove the integration entry, remove its HACS package and restart. Do not manually delete storage without backup.

## Sicurezza e problemi / Security and troubleshooting

Consultare [compatibilità](COMPATIBILITY.md) e [sicurezza](../SECURITY.md). In caso di errore di scrittura non confermato, rileggere il parametro prima di riprovare. Non inviare backup, credenziali o identificativi reali in issue pubbliche. / Check compatibility and security. After an unconfirmed write, read the current value before retrying. Never publish backups, credentials or real identifiers.


## Monitoraggio e assistenza / Monitoring and support

Aprire Diagnostica → Monitoraggio anomalie. Abilitare il monitoraggio e, facoltativamente, le notifiche locali. Il backend controlla ogni cinque minuti e conferma le transizioni dopo due rilevazioni consecutive. Il registro conserva 200 eventi. Le automazioni HA possono ascoltare l'evento `zigbee_control_center_anomaly`, con campi `code`, `state`, `count`, `time`. Il report JSON aggregato non include nomi, indirizzi, credenziali o testi originali degli errori. Nessun caricamento esterno automatico.

Open Diagnostics → Anomaly monitoring. Enable monitoring and optionally local notifications. Checks run in the backend every five minutes; transitions require two consecutive observations. The journal retains 200 events. HA automations can subscribe to the event above. The aggregate support JSON excludes identifiers, credentials and raw error text. No automatic external upload.

[Dashboard gallery](screenshots/). Screenshots use synthetic data, not a physical-device acceptance test.
