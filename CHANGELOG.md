# Changelog

## 1.1.2 — development candidate

- Exclude offline and unavailable entities from compatible bulk configuration groups.
- Fix diagnostic view selection and compact diagnostic metrics.
- Configure automatic scans with one interval dialog; validate 0 or 15–1440 minutes.
- Sort battery inventory by charge and overview priorities by severity.
- Manual ZHA scan and preservation of existing LQI samples confirmed on a real installation of 1.1.1; automatic scheduling and 1.1.2 acceptance remain pending.
- No new Zigbee2MQTT write capabilities.

## 1.1.1 — development candidate

- Consolidate navigation into eight sections for ZHA and coexistence; hide unsupported ZHA configuration in MQTT-only mode.
- Preserve native ZHA-only inventory and battery views; use unified tables and provider-aware counters when MQTT networks are configured.
- Discover configured MQTT networks on inventory load and synchronize settings changes.
- Contextual provider selection for topology and history; retain provider-specific operations and anomaly history.
- Centralize inventory refresh and preserve original ZHA detail identifiers.
- Automated Chromium and responsive validation passed for the UI changes; physical bridge, Safari, visual acceptance and upgrade/rollback remain unverified.
- Zigbee2MQTT remains experimental and primarily read-only.

## 1.1.0 — official release

- Maintainer-authorized promotion of 1.1.0-beta.1; physical bridge, Safari and upgrade/rollback acceptance remain pending.
- Zigbee2MQTT support remains experimental and primarily read-only.

## 1.1.0-beta.1 — published prerelease

- Experimental ZHA and Zigbee2MQTT coexistence, MQTT-only setup, independent network identities and unified inventory.
- MQTT telemetry freshness, battery dashboard, persistent anomaly observations and opt-in notifications.
- Bounded telemetry history, time filters, statistics and explicit correlated mesh scans.
- Persistent topology archive and comparison of observed map differences.
- Zigbee2MQTT configuration writes, reporting and OTA excluded; physical bridge and upgrade acceptance pending.

## 1.0.0 — 2026-12-17

- First stable release, based on the validated RC19.
- Native ZHA inventory, topology, battery and LQI history, configuration and guarded ZCL reporting, diagnostics and anomaly monitoring.
- Italian/English dashboard and 16 English documentation screenshots (candidate captures with synthetic data).
- Stable publication authorized by the maintainer; physical-device acceptance and Safari testing remain unverified. Existing radio stack version guards remain enforced.

## 1.0.0-rc.19

- English and Italian dashboard localization, including inventory, device configuration, shared controls, history and diagnostics.
- Register the localization module with Home Assistant's versioned frontend assets; bump panel and asset cache identity.
- Refresh the 16-image English documentation gallery using real Chromium rendering with demo data.
- Extend release validation to cover all dashboard sections, Italian fallback and frontend asset registration.
- Pre-release for hardware acceptance; not the stable 1.0.0 release.

## 1.0.0-rc.18

- Final candidate for hardware acceptance; not a stable release.
- Backend anomaly monitoring every five minutes, two-sample confirmation, persistent 200-event history, optional local notifications and Home Assistant automation events.
- Diagnostics center with aggregate support export designed to exclude identifiers, credentials and raw error text.
- Compatible-group configuration edits; guarded journaled integer ZCL writes and reporting readback/restoration when previous values are known, subject to the documented stack guards.
- Managed topology scan guards for the two documented stacks.
- Dashboard gallery generated from the actual panel in Chromium with synthetic data; expanded bilingual user guide and dependency documentation.
- Physical-device, Safari and upgrade acceptance remain required before 1.0.0.

## 1.0.0-rc.17

- Persistent reporting and configuration-entity journal (last 500 operations).
- Guarded restoration of ZHA configuration entity state; state verification is not radio confirmation.
- Reporting restore and direct ZCL audit are not yet implemented.
- Expanded public feature and dependency documentation.
- Candidate for hardware testing; not a stable release.

## 1.0.0-rc.15 (development candidate; not published)

- Correct ZHA native WebSocket endpoints for device clusters, attribute metadata and live attribute reads.
- Numeric ZCL attribute writes through the documented `zha.set_zigbee_cluster_attribute` action, followed by a fresh read-back.
- Device reconfiguration subscribes to ZHA binding and reporting result events; displays configured min/max/change values and completion state.
- Added discovery of configuration-category entity registry entries and controls for supported number/select/switch entities.
- Added custom per-attribute ZCL reporting configuration (min/max interval and reportable change) through a version-pinned ZHA/zigpy adapter; the device must be available and the ZCL response must return SUCCESS.
- Standard ZHA reconfiguration still re-applies quirk/entity-defined reporting; custom reporting operations fail closed outside Core 2026.12.2 / ZHA 2.5.2 / zigpy 2.5.2.
- Shared UI 4.11.0. No release tag created; Home Assistant device-level validation remains pending.

## 1.0.0-rc.5

- Mobile inventory diagnostics, firmware availability filters, compact controls and unpaginated inventory.
- Shared UI 4.3.0; live HA validation pending.

## 1.0.0-rc.4

- Compact mobile inventory and diagnostic cards, clearer settings and labels, keyboard focus refinement.
- Shared UI 4.2.0. Live iOS validation pending.

## 1.0.0-rc.3

- Shared UI 4.1.0: mobile detail layout, action menu, device icons and technical labels.
- Expanded responsive UI regression tests. Live Home Assistant validation pending.


## 1.0.0-rc.2

- Shared UI 4.0: compact mobile inventory, optional grouping, section selector, collapsible filters and full-height details.
- Responsive charts and touch-friendly mesh; shared HA theme styling.
- Browser inventory regression matrix: seven viewport sizes, light/dark, Chromium with synthetic data.
- No backend or storage schema changes. Real HA/Safari acceptance remains pending.

## 1.0.0-rc.1

- Freeze features for final acceptance testing.
- Versioned frontend assets and prerelease publication support.
- Add explicit installation, upgrade, rollback and hardware acceptance checklist.
- Add automated diagnostic privacy regression tests.
- Runtime certification remains pending.

## 0.11.0 (pre-release)

- Remove developer audit/collaboration controls from public panel.
- Add privacy-minimised HA diagnostics and bilingual user documentation.
- Gate publication on regression tests, UI adapter tests, Hassfest and HACS (including local brands).
- Retain Shared UI 3.2, persistent data and explicit device-operation confirmation.
- Translate principal navigation and inventory labels; radio scan version guard remains.
- Real HA/mobile and hardware validation remain open.
