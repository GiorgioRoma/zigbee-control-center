"""Read-only Zigbee2MQTT inventory normalization (no MQTT or HA dependency).

The transport must supply the documented bridge/devices, bridge/state and exact
device state/availability topics. No command topics are generated.
"""
from __future__ import annotations

import json
import math
import re
from copy import deepcopy
from typing import Any

_IEEE = re.compile(r"0x[0-9a-fA-F]{16}\Z")
_MAX_PAYLOAD = 2 * 1024 * 1024
_MAX_DEVICES = 5000


def _topic_part(value: Any) -> bool:
    return (
        isinstance(value, str) and 0 < len(value) <= 512
        and not value.startswith("/") and not value.endswith("/")
        and all(part for part in value.split("/"))
        and not any(ch in value for ch in ("+", "#", "\x00"))
    )


def _string(value: Any) -> str | None:
    return value if isinstance(value, str) and len(value) <= 512 else None


def _number(value: Any, minimum: float, maximum: float) -> int | float | None:
    if type(value) not in (int, float) or not minimum <= value <= maximum:
        return None
    return value if math.isfinite(value) else None


def _decode(payload: str | bytes) -> Any:
    if not isinstance(payload, (str, bytes)) or len(payload) > _MAX_PAYLOAD:
        raise ValueError("Invalid MQTT payload size or type")
    return json.loads(payload, parse_constant=lambda value: None)


def _availability(value: Any) -> str:
    state = value.get("state") if isinstance(value, dict) else None
    return state if state in ("online", "offline") else "unknown"


def _exposes(definition: Any) -> list[dict[str, Any]]:
    """Expose only capability metadata, not raw definition/options or state values."""
    if not isinstance(definition, dict):
        return []
    root = definition.get("exposes")
    if not isinstance(root, list):
        return []
    rows = []
    stack = [(item, None, 0) for item in reversed(root[:512])]
    visited = 0
    while stack and len(rows) < 512 and visited < 2048:
        item, inherited_endpoint, depth = stack.pop()
        visited += 1
        if not isinstance(item, dict):
            continue
        endpoint = _string(item.get("endpoint")) or inherited_endpoint
        children = item.get("features")
        if isinstance(children, list) and depth < 8:
            stack.extend((child, endpoint, depth + 1) for child in reversed(children[:512]))
        prop = _string(item.get("property"))
        if not prop:
            continue
        access = item.get("access")
        access = access if type(access) is int and 0 <= access <= 7 else None
        row = dict(property=prop, name=_string(item.get("name")), type=_string(item.get("type")),
                   endpoint=endpoint, access=access, unit=_string(item.get("unit")))
        for key in ("value_min", "value_max", "value_step"):
            value = _number(item.get(key), -1e15, 1e15)
            if value is not None:
                row[key] = value
        values = item.get("values")
        if isinstance(values, list):
            row["values"] = [v for v in values[:128] if _string(v) is not None]
        rows.append(row)
    return rows


class Zigbee2MqttInventory:
    """In-memory inventory; never publish, persist raw state or infer availability."""

    def __init__(self, base_topic: str = "zigbee2mqtt") -> None:
        if not _topic_part(base_topic):
            raise ValueError("Invalid Zigbee2MQTT base topic")
        self.base_topic = base_topic
        self.bridge_state = "unknown"
        self.inventory_received = False
        self.inventory_valid = False
        self.inventory_error: str | None = None
        self._devices: dict[str, dict[str, Any]] = {}
        self._topics: dict[str, tuple[str, str]] = {}
        self._telemetry: dict[str, dict[str, Any]] = {}

    @property
    def bridge_topics(self) -> tuple[str, str]:
        return (f"{self.base_topic}/bridge/devices", f"{self.base_topic}/bridge/state")

    @property
    def device_topics(self) -> tuple[str, ...]:
        """Exact topics only; a transport can reconcile subscriptions after inventory changes."""
        return tuple(sorted(self._topics)) if self.inventory_valid else ()

    def _inventory(self, value: Any) -> None:
        if not isinstance(value, list) or len(value) > _MAX_DEVICES:
            raise ValueError("Invalid device inventory")
        devices: dict[str, dict[str, Any]] = {}
        topics: dict[str, tuple[str, str]] = {}
        for raw in value:
            if not isinstance(raw, dict):
                raise ValueError("Invalid device entry")
            ieee = raw.get("ieee_address")
            name = raw.get("friendly_name")
            if not isinstance(ieee, str) or not _IEEE.fullmatch(ieee) or not _topic_part(name):
                raise ValueError("Invalid device identity or friendly name")
            ieee = ieee.lower()
            if ieee in devices:
                raise ValueError("Duplicate IEEE address")
            role = raw.get("type")
            role = role if role in ("Coordinator", "Router", "EndDevice") else "Unknown"
            definition = raw.get("definition")
            definition = definition if isinstance(definition, dict) else {}
            devices[ieee] = {
                "ieee": ieee, "name": name, "role": role,
                "network_address": _number(raw.get("network_address"), 0, 65535) if type(raw.get("network_address")) is int else None,
                "vendor": _string(definition.get("vendor")),
                "model": _string(definition.get("model")),
                "model_id": _string(raw.get("model_id")),
                "power_source": _string(raw.get("power_source")),
                "supported": raw.get("supported") if type(raw.get("supported")) is bool else None,
                "disabled": raw.get("disabled") is True,
                "exposes": _exposes(definition), "source": "zigbee2mqtt",
            }
            # Coordinator/disabled nodes must never generate device subscriptions.
            if role == "Coordinator" or raw.get("disabled") is True:
                continue
            if name == "bridge" or name.startswith("bridge/") or any(part in ("set", "get", "availability") for part in name.split("/")[1:]):
                raise ValueError("Reserved MQTT topic used as a device name")
            for topic, kind in ((f"{self.base_topic}/{name}", "state"),
                                (f"{self.base_topic}/{name}/availability", "availability")):
                if topic in topics:
                    raise ValueError("Ambiguous device topics")
                topics[topic] = (ieee, kind)
        # Preserve state only for identities with unchanged names and subscription eligibility.
        telemetry = {
            ieee: state for ieee, state in self._telemetry.items()
            if ieee in devices and self._devices[ieee]["name"] == devices[ieee]["name"]
            and not devices[ieee]["disabled"] and devices[ieee]["role"] != "Coordinator"
        } if self.inventory_valid else {}
        self._devices, self._topics, self._telemetry = devices, topics, telemetry
        self.inventory_received = self.inventory_valid = True
        self.inventory_error = None

    def ingest(self, topic: str, payload: str | bytes, received_at: float | None = None) -> bool:
        """Return whether a recognized, valid message changed/updated the cache."""
        inventory_topic, bridge_topic = self.bridge_topics
        if topic not in (inventory_topic, bridge_topic) and (
            not self.inventory_valid or topic not in self._topics
        ):
            return False
        try:
            value = _decode(payload)
            if topic == inventory_topic:
                self._inventory(value)
                return True
            if topic == bridge_topic:
                state = _availability(value)
                if state != "online":
                    # Measurements can remain as cached values, but availability must be renewed.
                    for data in self._telemetry.values():
                        data.pop("availability", None)
                self.bridge_state = state
                return state != "unknown"
            ieee, kind = self._topics[topic]
            if not isinstance(value, dict):
                return False
            state = self._telemetry.setdefault(ieee, {})
            if kind == "availability":
                state["availability"] = _availability(value)
                return state["availability"] != "unknown"
            if not any(field in value for field in ("linkquality", "battery", "last_seen")):
                return False
            for field, upper in (("linkquality", 255), ("battery", 100)):
                if field in value:
                    state[field] = _number(value[field], 0, upper)
            if "last_seen" in value:
                last = value["last_seen"]
                state["last_seen"] = _string(last) if isinstance(last, str) else _number(last, 0, 1e15)
            stamp = _number(received_at, 0, 1e15)
            if stamp is not None:
                state["received_at"] = stamp
            return True
        except (ValueError, TypeError, RecursionError):
            if topic == inventory_topic:
                self.inventory_valid = False
                self.inventory_error = "invalid_inventory"
            elif topic == bridge_topic:
                self.bridge_state = "unknown"
                for data in self._telemetry.values():
                    data.pop("availability", None)
            return False

    def snapshot(self) -> dict[str, Any]:
        """Return source-specific copies; unknown values are never invented."""
        devices = []
        for ieee, device in sorted(self._devices.items()):
            data = self._telemetry.get(ieee, {})
            availability = data.get("availability", "unknown")
            status = "disabled" if device["disabled"] else (
                availability if self.inventory_valid and self.bridge_state == "online" else "unknown"
            )
            if device["role"] == "Coordinator" and not device["disabled"]:
                status = self.bridge_state if self.inventory_valid else "unknown"
            devices.append({**deepcopy(device), "status": status, "reported_availability": availability,
                            "linkquality": data.get("linkquality"), "battery": data.get("battery"),
                            "last_seen": data.get("last_seen"), "received_at": data.get("received_at")})
        return {"source": "zigbee2mqtt", "base_topic": self.base_topic,
                "bridge_state": self.bridge_state, "inventory_received": self.inventory_received,
                "inventory_valid": self.inventory_valid, "inventory_error": self.inventory_error,
                "read_only": True, "devices": devices}
