"""Read-only Zigbee2MQTT inventory normalization (no MQTT or HA dependency).

The transport must supply the documented bridge/devices, bridge/state and exact
device state/availability topics. No command topics are generated.
"""
from __future__ import annotations

import asyncio
import json
import math
import re
import time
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


class Zigbee2MqttSubscriptions:
    """Transport-agnostic, exact-topic subscription lifecycle on one event loop.

    subscribe(topic, receive) is async and returns a synchronous unsubscribe
    callback. receive(topic, payload, retained) must run on the event loop.
    Registration is not acknowledgement from the MQTT broker.
    """

    def __init__(self, subscribe, base_topic: str = "zigbee2mqtt") -> None:
        self.inventory = Zigbee2MqttInventory(base_topic)
        self._subscribe = subscribe
        self._registered = {}
        self._tokens = {}
        self._owners = {}
        self._retained_blocked = set()
        self._worker = None
        self._dirty = False
        self._epoch = 0
        self._closed = False
        self.connected = False
        self.subscription_error = None

    def _binding(self, topic):
        if not self.connected or self._closed:
            return None
        if topic in self.inventory.bridge_topics:
            return ("bridge", topic)
        return self.inventory._topics.get(topic) if self.inventory.inventory_valid else None

    def _desired(self):
        if not self.connected or self._closed:
            return {}
        return {topic: self._binding(topic) for topic in (
            *self.inventory.bridge_topics, *self.inventory.device_topics
        )}

    def set_connected(self, connected: bool) -> None:
        if self._closed:
            return
        if self.connected != connected:
            self.connected = connected
            self._epoch += 1
            if not connected:
                # A disconnected MQTT client cannot attest to any cached availability.
                self.inventory = Zigbee2MqttInventory(self.inventory.base_topic)
                self._tokens.clear()
        self.reconcile()

    def reconcile(self) -> None:
        if self._closed:
            return
        self._dirty = True
        if self._worker is None or self._worker.done():
            self._worker = asyncio.create_task(self._run())

    def _remove(self, topic):
        self._tokens.pop(topic, None)
        registered = self._registered.pop(topic, None)
        if registered:
            try:
                registered[2]()
            except Exception:
                self.subscription_error = "unsubscribe_failed"

    async def _run(self):
        while self._dirty and not self._closed:
            self._dirty = False
            self.subscription_error = None
            desired = self._desired()
            for topic, (binding, epoch, _) in list(self._registered.items()):
                if epoch != self._epoch or desired.get(topic) != binding or topic not in self._tokens:
                    self._remove(topic)
            for topic, binding in desired.items():
                if self._closed:
                    break
                if topic in self._registered or self._binding(topic) != binding:
                    continue
                epoch, token = self._epoch, object()
                self._tokens[topic] = token

                def receive(actual_topic, payload, retained=False, *,
                            expected=topic, expected_binding=binding,
                            expected_epoch=epoch, expected_token=token):
                    if (actual_topic != expected or self._closed
                            or self._epoch != expected_epoch
                            or self._tokens.get(expected) is not expected_token
                            or self._binding(expected) != expected_binding):
                        return
                    if retained and expected in self._retained_blocked:
                        return
                    # A retained message has no trustworthy receive/sample time.
                    self.inventory.ingest(expected, payload, None if retained else time.time())
                    if expected == self.inventory.bridge_topics[0]:
                        current = self.inventory._topics if self.inventory.inventory_valid else {}
                        for device_topic, owner in current.items():
                            if device_topic in self._owners and self._owners[device_topic] != owner:
                                # Never attribute retained data from a known previous owner.
                                self._retained_blocked.add(device_topic)
                            self._owners[device_topic] = owner
                        for device_topic, (old_binding, _, _) in self._registered.items():
                            if device_topic not in self.inventory.bridge_topics and current.get(device_topic) != old_binding:
                                self._tokens.pop(device_topic, None)
                        self.reconcile()

                try:
                    remove = await self._subscribe(topic, receive)
                except Exception:
                    self._tokens.pop(topic, None)
                    self.subscription_error = "subscribe_failed"
                    continue
                if (self._closed or self._epoch != epoch
                        or self._binding(topic) != binding or self._tokens.get(topic) is not token):
                    self._tokens.pop(topic, None)
                    try:
                        remove()
                    except Exception:
                        self.subscription_error = "unsubscribe_failed"
                    continue
                self._registered[topic] = (binding, epoch, remove)

    async def wait_idle(self) -> None:
        """Wait for pending reconciliation (used during lifecycle tests)."""
        if self._worker:
            await self._worker

    async def close(self) -> None:
        self._closed = True
        self.connected = False
        self._epoch += 1
        self._tokens.clear()
        self.inventory = Zigbee2MqttInventory(self.inventory.base_topic)
        try:
            await self.wait_idle()
        finally:
            for topic in list(self._registered):
                self._remove(topic)

    def snapshot(self):
        result = self.inventory.snapshot()
        return {**result, "mqtt_connected": self.connected,
                "registered_topics": len(self._registered),
                "desired_topics": len(self._desired()),
                "subscription_error": self.subscription_error,
                "detected": result["inventory_received"] and result["inventory_valid"],
                "closed": self._closed}
