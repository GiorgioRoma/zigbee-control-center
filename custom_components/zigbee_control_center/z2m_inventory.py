"""Read-only normalization of Zigbee2MQTT bridge/devices payloads."""
import json
import re

_IEEE = re.compile(r"0x[0-9a-fA-F]{16}\Z")
MAX_PAYLOAD = 4 * 1024 * 1024


def normalize_inventory(payload: str, network_id: str) -> list[dict]:
    """Parse a complete snapshot; reject malformed or ambiguous identities."""
    if not isinstance(network_id, str) or not network_id.strip():
        raise ValueError("Network identifier required")
    if not isinstance(payload, str) or len(payload.encode("utf-8")) > MAX_PAYLOAD:
        raise ValueError("Invalid inventory payload")
    devices = json.loads(payload)
    if not isinstance(devices, list):
        raise ValueError("Expected device array")
    result = []
    seen = set()
    for device in devices:
        if not isinstance(device, dict):
            raise ValueError("Invalid device")
        ieee = device.get("ieee_address")
        if not isinstance(ieee, str) or not _IEEE.fullmatch(ieee):
            raise ValueError("Invalid IEEE address")
        ieee = ieee.lower()
        if ieee in seen:
            raise ValueError("Duplicate IEEE address")
        seen.add(ieee)
        definition = device.get("definition")
        if not isinstance(definition, dict):
            definition = {}
        def optional_text(value):
            return value if isinstance(value, str) else None
        result.append({
            "provider": "zigbee2mqtt",
            "network_id": network_id,
            "device_id": ieee,
            "name": optional_text(device.get("friendly_name")) or ieee,
            "role": optional_text(device.get("type")),
            "model": optional_text(definition.get("model")),
            "manufacturer": optional_text(definition.get("vendor")),
            "availability": None,
            "battery": None,
            "link_quality": None,
        })
    return result
