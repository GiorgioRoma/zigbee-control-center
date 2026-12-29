"""Persistent configuration for explicitly configured Zigbee2MQTT networks."""
import asyncio
from dataclasses import asdict

from homeassistant.helpers.storage import Store

from .z2m_config import parse_networks

STORE_VERSION = 1
STORE_KEY = "zigbee_control_center_z2m_networks"


class Z2MConfigStore:
    """Store network configuration separately from ZHA history."""

    def __init__(self, hass):
        self._store = Store(hass, STORE_VERSION, STORE_KEY)
        self._lock = asyncio.Lock()

    async def load(self):
        async with self._lock:
            data = await self._store.async_load()
            if data is None:
                return []
            if not isinstance(data, dict) or "networks" not in data:
                raise ValueError("Invalid stored Z2M configuration")
            return parse_networks(data["networks"])

    async def save(self, raw):
        networks = parse_networks(raw)
        async with self._lock:
            await self._store.async_save({
                "networks": [asdict(network) for network in networks],
            })
        return networks
