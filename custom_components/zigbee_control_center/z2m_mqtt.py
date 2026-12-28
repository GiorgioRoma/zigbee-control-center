"""Read-only Zigbee2MQTT subscriptions using Home Assistant MQTT."""
import json
from copy import deepcopy
import time
from homeassistant.components import mqtt
from .z2m_inventory import normalize_inventory
from .z2m_telemetry import normalize_telemetry, telemetry_freshness


class Z2MSubscription:
    """One explicitly configured bridge; never publishes MQTT messages."""

    def __init__(self, hass, network_id: str, base_topic: str):
        if not isinstance(base_topic, str) or not base_topic or any(
            c in base_topic for c in ("+", "#", "\x00")
        ) or base_topic.startswith("/") or base_topic.endswith("/"):
            raise ValueError("Invalid MQTT base topic")
        if not isinstance(network_id, str) or not network_id.strip():
            raise ValueError("Invalid network identifier")
        self.hass = hass
        self.network_id = network_id
        self.base_topic = base_topic
        self._unsub = []
        self._active = False
        self._devices = None
        self._bridge_state = None
        self._error = None

    def snapshot(self):
        devices = deepcopy(self._devices)
        now = time.time()
        for device in devices or []:
            device["telemetry_freshness"] = telemetry_freshness(device.get("telemetry_metadata", {}), now)
        return {
            "network_id": self.network_id,
            "subscribed": self._active,
            "bridge_reported_state": self._bridge_state,
            "devices": devices,
            "inventory_error": self._error,
            # Retained MQTT messages do not prove live connectivity.
            "live_verified": False,
        }

    async def start(self):
        if self._active:
            return
        self._active = True
        self._bridge_state = None
        try:
            self._unsub.append(await mqtt.async_subscribe(
                self.hass, f"{self.base_topic}/bridge/devices",
                self._on_devices, qos=0,
            ))
            self._unsub.append(await mqtt.async_subscribe(
                self.hass, f"{self.base_topic}/bridge/state",
                self._on_state, qos=0,
            ))
            self._unsub.append(await mqtt.async_subscribe(
                self.hass, f"{self.base_topic}/#",
                self._on_telemetry, qos=0,
            ))
        except BaseException:
            self.close()
            raise

    async def _on_devices(self, message):
        if not self._active:
            return
        try:
            devices = normalize_inventory(message.payload, self.network_id)
            previous = {d["device_id"]: d for d in self._devices or []}
            for device in devices:
                old = previous.get(device["device_id"], {})
                for field in ("battery", "link_quality", "availability", "last_seen_reported", "telemetry_metadata"):
                    if field in old:
                        device[field] = deepcopy(old[field])
            self._devices = devices
            self._error = None
        except (ValueError, TypeError):
            self._error = "invalid_inventory"

    async def _on_telemetry(self, message):
        if not self._active or not self._devices:
            return
        prefix = self.base_topic + "/"
        topic = getattr(message, "topic", "")
        if not topic.startswith(prefix):
            return
        relative = topic[len(prefix):]
        if relative == "bridge" or relative.startswith("bridge/"):
            return
        matches = [(device, availability) for device in self._devices
                   for availability in (False, True)
                   if relative == device["name"] + ("/availability" if availability else "")]
        if len(matches) != 1:
            return
        device, availability = matches[0]
        try:
            fields = normalize_telemetry(message.payload, availability=availability)
        except (ValueError, TypeError):
            return
        if fields:
            device.update(fields)
            metadata = device.setdefault("telemetry_metadata", {})
            for field in fields:
                metadata[field] = {"received_at": time.time(),
                                   "retained": getattr(message, "retain", None)}

    async def _on_state(self, message):
        if not self._active:
            return
        payload = message.payload
        if not isinstance(payload, str) or len(payload) > 1024:
            self._bridge_state = None
            return
        try:
            parsed = json.loads(payload)
        except ValueError:
            parsed = payload
        state = parsed.get("state") if isinstance(parsed, dict) else parsed
        self._bridge_state = state if state in ("online", "offline") else None

    def close(self):
        self._active = False
        self._bridge_state = None
        callbacks, self._unsub = self._unsub, []
        for unsubscribe in callbacks:
            unsubscribe()
