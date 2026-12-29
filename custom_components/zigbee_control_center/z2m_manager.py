"""Manage independent read-only Zigbee2MQTT subscriptions."""
import asyncio
from .z2m_mqtt import Z2MSubscription
from .z2m_config import parse_networks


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

    def topology_snapshots(self):
        return [adapter.topology_snapshot() for adapter in self._networks.values()]

    async def request_topology(self, network_id):
        adapter = self._networks.get(network_id)
        if adapter is None:
            raise ValueError("Unknown network")
        return await adapter.request_topology()

    async def close(self):
        async with self._lock:
            for network_id in list(self._networks):
                self._networks.pop(network_id).close()

    async def replace(self, raw, store):
        """Stage subscriptions, persist, then replace the active configuration."""
        configs = parse_networks(raw)
        async with self._lock:
            staged = {}
            created = []
            try:
                for config in configs:
                    old = self._networks.get(config.network_id)
                    if old is not None and old.base_topic == config.base_topic:
                        staged[config.network_id] = old
                        continue
                    adapter = Z2MSubscription(self.hass, config.network_id, config.base_topic)
                    created.append(adapter)
                    await adapter.start()
                    staged[config.network_id] = adapter
                await store.save(raw)
            except BaseException:
                for adapter in created:
                    adapter.close()
                raise
            previous = self._networks
            self._networks = staged
            for key, adapter in previous.items():
                if staged.get(key) is not adapter:
                    adapter.close()
            return self.snapshots()
