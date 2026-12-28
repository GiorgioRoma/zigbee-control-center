# Roadmap: ZHA and Zigbee2MQTT

Status: development plan, not implemented or released. Maintainer direction: add Zigbee2MQTT support in the next evolution while retaining ZHA.

## 1.0.1 — baseline and preparation
- Verify existing CI, HACS/Hassfest, installation, upgrade, persistence and Safari/iPhone acceptance.
- Audit ZHA dependencies in config flow, backend setup, inventory, panel, scans, history and diagnostics.
- Preserve existing config entries, storage, radio guards and Shared UI 4.11.0 behavior.

## 1.1 development — provider architecture and read-only Zigbee2MQTT
- Define a provider contract for inventory, availability, topology, metrics and capabilities; isolate ZHA-specific calls behind it.
- Support ZHA-only, Zigbee2MQTT-only and simultaneous independent networks. Use provider/network/device identity, not IEEE alone, for storage and routing.
- Use Home Assistant MQTT integration for Zigbee2MQTT; configurable base topic, explicit connection state and subscription cleanup. Validate supported Zigbee2MQTT API versions against upstream documentation before implementation.
- Normalize inventory and exposed properties; distinguish unknown values from zero and stale data from live data.
- Add read-only inventory, availability, battery, link quality and topology where supported. Do not equate different providers' radio measurements.
- Expose provider/network selection and capability-aware controls; keep unsupported actions disabled.
- Test malformed messages, retained data, disconnect/reconnect, multiple networks, migration and ZHA regressions.

## Subsequent increments
- Add managed network-map requests with correlation, timeout and rate limits.
- Add capability-validated configuration writes with acknowledgments and readback where available; journal operations and only restore known previous values.
- Evaluate reporting, OTA, backup and maintenance independently per provider. No assumed parity with ZHA or direct zigpy access for Zigbee2MQTT.
- Extend mesh analytics, reporting analysis and battery history after the provider foundation.

## Release gates
No stable release until automated tests and recorded real-device acceptance for both providers, including ZHA-only and Zigbee2MQTT-only installations. No raw identifiers, credentials or MQTT payloads in public diagnostics. Do not remove existing version guards or claim hardware certification from mocked tests.
