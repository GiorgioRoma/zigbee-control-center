"""Persistent anomaly lifecycle for explicitly observed, independent device samples."""
import asyncio
from copy import deepcopy
from homeassistant.helpers.storage import Store


class MultiproviderAnomalies:
    """Missing or repeated samples never confirm an opening or a recovery."""

    def __init__(self, hass):
        self.store = Store(hass, 1, "zigbee_control_center.multiprovider_anomalies", private=True)
        self.lock = asyncio.Lock()
        self.state = {"active": {}, "pending": {}, "history": [], "last_samples": {}}

    async def load(self):
        async with self.lock:
            data = await self.store.async_load()
            if data is not None:
                if not isinstance(data, dict) or any(
                    not isinstance(data.get(k), type(v)) for k, v in self.state.items()
                ):
                    raise ValueError("Invalid anomaly storage")
                self.state = deepcopy(data)

    def snapshot(self):
        return deepcopy(self.state)

    async def observe(self, observations, now):
        """Mapping key -> (sample timestamp, True/False/None).

        Callers must supply fresh independent samples; None is unknown.
        Omitted keys and unknown values interrupt confirmation, not active state.
        """
        async with self.lock:
            state = deepcopy(self.state)
            active, pending = state["active"], state["pending"]
            history, last = state["history"], state["last_samples"]
            for key in set(pending) - set(observations):
                pending.pop(key)
            for key, (sample, present) in observations.items():
                if present is None:
                    pending.pop(key, None)
                    continue
                if type(present) is not bool or not isinstance(sample, (int, float)):
                    raise ValueError("Invalid observation")
                if not 0 <= sample <= now or sample <= last.get(key, -1):
                    continue
                last[key] = sample
                if present == (key in active):
                    pending.pop(key, None)
                    if present:
                        active[key]["last_seen"] = now
                    continue
                previous = pending.get(key)
                count = previous["count"] + 1 if previous and previous["present"] == present else 1
                if count < 2:
                    pending[key] = {"present": present, "count": count}
                    continue
                pending.pop(key, None)
                if present:
                    active[key] = {"opened_at": now, "last_seen": now}
                else:
                    active.pop(key, None)
                history.append({"key": key, "time": now, "state": "opened" if present else "resolved"})
            state["history"] = history[-200:]
            if state != self.state:
                await self.store.async_save(state)
                self.state = state
            return self.snapshot()
