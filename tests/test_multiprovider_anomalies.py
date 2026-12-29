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
    spec = importlib.util.spec_from_file_location("multiprovider_anomalies",
        Path(__file__).resolve().parents[1] / "custom_components/zigbee_control_center/multiprovider_anomalies.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)


class LifecycleTests(unittest.IsolatedAsyncioTestCase):
    async def test_confirmation_restart_and_recovery(self):
        monitor = module.MultiproviderAnomalies(None)
        key = "zigbee2mqtt/home/device/low_battery"
        await monitor.observe({key: (1, True)}, 1)
        await monitor.observe({key: (1, True)}, 2)
        self.assertFalse(monitor.snapshot()["active"])
        restarted = module.MultiproviderAnomalies(None)
        restarted.store = monitor.store
        await restarted.load()
        await restarted.observe({key: (3, True)}, 3)
        self.assertIn(key, restarted.snapshot()["active"])
        await restarted.observe({}, 4)
        await restarted.observe({key: (5, None)}, 5)
        self.assertIn(key, restarted.snapshot()["active"])
        await restarted.observe({key: (6, False)}, 6)
        await restarted.observe({key: (7, False)}, 7)
        self.assertFalse(restarted.snapshot()["active"])
        self.assertEqual([r["state"] for r in restarted.snapshot()["history"]], ["opened", "resolved"])

    async def test_network_isolation_and_unknown_interrupts(self):
        monitor = module.MultiproviderAnomalies(None)
        a, b = "zha/home/device/low_battery", "zigbee2mqtt/home/device/low_battery"
        await monitor.observe({a: (1, True), b: (1, True)}, 1)
        await monitor.observe({a: (2, None), b: (2, True)}, 2)
        await monitor.observe({a: (3, True)}, 3)
        self.assertEqual(set(monitor.snapshot()["active"]), {b})
        self.assertEqual(monitor.snapshot()["pending"][a]["count"], 1)

    async def test_opt_in_notifications_only_on_transitions(self):
        monitor = module.MultiproviderAnomalies(None)
        events = []
        async def notify(event):
            events.append(event)
        await monitor.observe({"a": (1, True)}, 1, notify)
        await monitor.observe({"a": (2, True)}, 2, notify)
        self.assertEqual(events, [])
        await monitor.configure_notifications(True)
        await monitor.observe({"a": (3, True)}, 3, notify)
        await monitor.observe({"a": (4, False)}, 4, notify)
        await monitor.observe({"a": (5, False)}, 5, notify)
        await monitor.observe({"a": (6, False)}, 6, notify)
        self.assertEqual([e["state"] for e in events], ["resolved"])
        await monitor.observe({"a": (7, True)}, 7, notify)
        await monitor.observe({"a": (8, True)}, 8, notify)
        await monitor.observe({"a": (9, True)}, 9, notify)
        self.assertEqual([e["state"] for e in events], ["resolved", "opened"])
