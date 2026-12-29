"""Bounded private archive of explicitly acquired network maps."""
import asyncio
from copy import deepcopy
from homeassistant.helpers.storage import Store


class TopologyHistory:
    LIMIT = 20

    def __init__(self, hass):
        self.store = Store(hass, 1, "zigbee_control_center.z2m_topology_history", private=True)
        self.lock = asyncio.Lock()
        self.maps = []

    async def load(self):
        async with self.lock:
            data = await self.store.async_load()
            if data is not None:
                if not isinstance(data, list) or any(
                    not isinstance(row, dict) or not isinstance(row.get("network_id"), str)
                    or not isinstance(row.get("nodes"), list) or not isinstance(row.get("links"), list)
                    or type(row.get("received_at")) not in (int, float) for row in data
                ):
                    raise ValueError("Invalid topology history")
                self.maps = deepcopy(data[-self.LIMIT:])

    def snapshot(self, network_id):
        return deepcopy([row for row in self.maps if row["network_id"] == network_id])

    async def append(self, network_map):
        async with self.lock:
            rows = deepcopy(self.maps)
            if any(row["network_id"] == network_map["network_id"] and
                   row["received_at"] == network_map["received_at"] for row in rows):
                return
            rows.append(deepcopy(network_map))
            rows = rows[-self.LIMIT:]
            await self.store.async_save(rows)
            self.maps = rows
