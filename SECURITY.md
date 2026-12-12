# Security policy

The current pre-release is intended for testing. Keep Home Assistant and the integration updated on supported versions. Do not expose device HTTP interfaces to the internet. Administrative access is required for the panel and operational WebSocket commands.

Use [private vulnerability reporting](https://github.com/GiorgioRoma/zigbee-control-center/security) if enabled; otherwise open a non-sensitive issue requesting a private contact channel. Do not include credentials, full device backups, identifiers or private network details. Standard Home Assistant integration diagnostics omit device identifiers and raw payloads.

The legacy cleanup WebSocket endpoints are not registered in public releases. Do not manually delete ZHA or its storage.
