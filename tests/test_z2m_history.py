import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch
from copy import deepcopy


class FakeStore:
    def __init__(self, *args, **kwargs):
        self.data = None

    async def async_load(self):
        return deepcopy(self.data)

    async def async_save(self, data):
        self.data = deepcopy(data)


storage = types.ModuleType("homeassistant.helpers.storage")
storage.Store = FakeStore
with patch.dict(sys.modules, {"homeassistant": types.ModuleType("homeassistant"),
                             "homeassistant.helpers": types.ModuleType("homeassistant.helpers"),
                             "homeassistant.helpers.storage": storage}):
    spec = importlib.util.spec_from_file_location("z2m_history",
        Path(__file__).resolve().parents[1] / "custom_components/zigbee_control_center/z2m_history.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)


def network(name="home", stamp=1, value=0, retained=False, freshness="recent"):
    return {"network_id": name, "devices": [{"device_id": "device", "battery": value,
        "telemetry_metadata": {"battery": {"received_at": stamp, "retained": retained}},
        "telemetry_freshness": {"battery": {"status": freshness}}}]}


class HistoryTests(unittest.IsolatedAsyncioTestCase):
    async def test_deduplication_restart_and_network_isolation(self):
        history = module.Z2MHistory(None)
        await history.collect([network(), network("garage")], 2)
        await history.collect([network()], 3)
        self.assertEqual(len(history.snapshot()), 2)
        self.assertEqual(history.snapshot()[0]["value"], 0)
        restored = module.Z2MHistory(None)
        restored.store = history.store
        await restored.load()
        await restored.collect([network(stamp=2, value=100)], 3)
        self.assertEqual(len(restored.snapshot()), 3)
        self.assertEqual(restored.snapshot()[-1]["value"], 100)

    async def test_invalid_and_retained_samples(self):
        history = module.Z2MHistory(None)
        for sample in [network(retained=True), network(freshness="stale"),
                       network(value=101), network(value=True), network(value=float("nan")),
                       network(stamp=99)]:
            await history.collect([sample], 2)
        self.assertEqual(history.snapshot(), [])

    async def test_bounded_history(self):
        history = module.Z2MHistory(None)
        history.LIMIT = 2
        for stamp in range(1, 4):
            await history.collect([network(stamp=stamp)], stamp)
        self.assertEqual([r["time"] for r in history.snapshot()], [2, 3])
