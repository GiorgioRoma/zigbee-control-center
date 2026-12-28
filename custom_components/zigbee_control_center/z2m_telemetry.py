"""Normalize reported Zigbee2MQTT telemetry without inferring connectivity."""
import json
import math


def normalize_telemetry(payload: str, *, availability: bool = False) -> dict:
    """Return only valid reported fields; absent fields remain unchanged."""
    if not isinstance(payload, str) or len(payload) > 65536:
        raise ValueError("Invalid telemetry payload")
    try:
        data = json.loads(payload)
    except ValueError:
        if availability and payload in ("online", "offline"):
            data = payload
        else:
            raise ValueError("Invalid telemetry JSON") from None
    if availability:
        state = data.get("state") if isinstance(data, dict) else data
        if state not in ("online", "offline"):
            raise ValueError("Invalid availability")
        return {"availability": state}
    if not isinstance(data, dict):
        raise ValueError("Invalid telemetry object")
    result = {}
    for source, target, maximum in (
        ("battery", "battery", 100), ("linkquality", "link_quality", 255)
    ):
        value = data.get(source)
        if type(value) in (int, float) and 0 <= value <= maximum and math.isfinite(value):
            result[target] = value
    last_seen = data.get("last_seen")
    if isinstance(last_seen, str) and 0 < len(last_seen) <= 64:
        result["last_seen_reported"] = last_seen
    elif type(last_seen) in (int, float) and 0 <= last_seen <= 10**15 and math.isfinite(last_seen):
        result["last_seen_reported"] = last_seen
    return result


# Provisional display thresholds, not device availability timeouts.
FRESHNESS_SECONDS = {"battery": 86400, "link_quality": 3600,
                     "availability": 3600, "last_seen_reported": 3600}


def telemetry_freshness(metadata: dict, now: float) -> dict:
    """Classify receipt freshness independently of reported device state."""
    result = {}
    for field, threshold in FRESHNESS_SECONDS.items():
        item = metadata.get(field, {})
        received = item.get("received_at")
        if type(received) not in (int, float) or not math.isfinite(received) or received > now:
            result[field] = {"status": "unknown", "age_seconds": None}
            continue
        age = max(0, now - received)
        retained = item.get("retained")
        status = ("retained" if retained is True else "unknown" if retained is not False
                  else "stale" if age >= threshold else "recent")
        result[field] = {"status": status, "age_seconds": int(age)}
    return result
