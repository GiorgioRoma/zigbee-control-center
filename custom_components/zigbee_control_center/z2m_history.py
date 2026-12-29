"""Bounded local history of fresh non-retained Zigbee2MQTT telemetry."""
import asyncio
import math
from copy import deepcopy
from homeassistant.helpers.storage import Store


class Z2MHistory:
    LIMIT = 5000

    def __init__(self, hass):
        self.store = Store(hass, 1, "zigbee_control_center.z2m_history", private=True)
        self.lock = asyncio.Lock()
        self.rows = []

    async def load(self):
        async with self.lock:
            data = await self.store.async_load()
            if data is not None:
                if not isinstance(data, list):
                    raise ValueError("Invalid history storage")
                self.rows = data[-self.LIMIT:]

    def snapshot(self):
        return deepcopy(self.rows)

    async def collect(self, networks, now):
        async with self.lock:
            rows = deepcopy(self.rows)
            latest = {}
            for row in rows:
                key = (row["network_id"], row["device_id"], row["field"])
                latest[key] = max(latest.get(key, -1), row["time"])
            for network in networks:
                for device in network.get("devices") or []:
                    for field, maximum in (("battery", 100), ("link_quality", 255)):
                        value = device.get(field)
                        meta = device.get("telemetry_metadata", {}).get(field, {})
                        freshness = device.get("telemetry_freshness", {}).get(field, {})
                        stamp = meta.get("received_at")
                        key = (network["network_id"], device["device_id"], field)
                        if (type(value) not in (int, float) or not math.isfinite(value)
                            or not 0 <= value <= maximum or meta.get("retained") is not False
                            or freshness.get("status") != "recent"
                            or type(stamp) not in (int, float) or not 0 <= stamp <= now
                            or stamp <= latest.get(key, -1)):
                            continue
                        rows.append({"network_id": key[0], "device_id": key[1],
                                     "field": field, "value": value, "time": stamp})
                        latest[key] = stamp
            rows = sorted(rows, key=lambda row: row["time"])[-self.LIMIT:]
            if rows != self.rows:
                await self.store.async_save(rows)
                self.rows = rows
            return self.snapshot()
