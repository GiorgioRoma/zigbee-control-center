"""Manage independent read-only Zigbee2MQTT subscriptions."""
import asyncio
from .z2m_mqtt import Z2MSubscription


class Z2MManager:
    def __init__(self, hass):
        self.hass = hass
        self._networks = {}
        self._lock = asyncio.Lock()

    async def add(self, network_id: str, base_topic: str):
        async with self._lock:
            if network_id in self._networks:
                raise ValueError("Network already configured")
            if any(adapter.base_topic == base_topic for adapter in self._networks.values()):
                raise ValueError("MQTT base topic already configured")
            adapter = Z2MSubscription(self.hass, network_id, base_topic)
            await adapter.start()
            self._networks[network_id] = adapter

    async def remove(self, network_id: str):
        async with self._lock:
            adapter = self._networks.pop(network_id, None)
            if adapter is not None:
                adapter.close()

    def snapshots(self):
        return [adapter.snapshot() for adapter in self._networks.values()]

    async def close(self):
        async with self._lock:
            for network_id in list(self._networks):
                self._networks.pop(network_id).close()
