"""Zigbee2MQTT normalization regression tests; no broker or HA installation."""
import importlib.util
import json
from pathlib import Path
import unittest

PATH = Path(__file__).resolve().parents[1] / "custom_components/zigbee_control_center/zigbee2mqtt_adapter.py"
spec = importlib.util.spec_from_file_location("zcc_zigbee2mqtt_adapter", PATH)
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)


def device(ieee="0x00158d00018255df", name="kitchen/plug", **extra):
    return {"ieee_address": ieee, "friendly_name": name, "type": "Router",
            "network_address": 1234, "supported": True, "definition": {
                "vendor": "Tuya", "model": "TS000F",
                "exposes": [{"type": "switch", "endpoint": "l1", "features": [
                    {"property": "state_l1", "type": "binary", "access": 7},
                    {"property": "power_on_behavior", "type": "enum", "access": 3,
                     "values": ["off", "on", "previous"]}]}],
                "options": [{"secret": "not exported"}]}, **extra}


class TestZigbee2MqttInventory(unittest.TestCase):
    def setUp(self):
        self.cache = adapter.Zigbee2MqttInventory()
        self.inventory, self.bridge = self.cache.bridge_topics

    def send(self, topic, data, received_at=None):
        return self.cache.ingest(topic, json.dumps(data), received_at)

    def test_default_and_custom_topics(self):
        self.assertEqual(self.cache.bridge_topics, ("zigbee2mqtt/bridge/devices", "zigbee2mqtt/bridge/state"))
        self.assertEqual(adapter.Zigbee2MqttInventory("home/z2m").bridge_topics[0], "home/z2m/bridge/devices")
        for topic in ("", "a/#", "a/+", "/a", "a/", "a//b"):
            with self.subTest(topic=topic), self.assertRaises(ValueError):
                adapter.Zigbee2MqttInventory(topic)

    def test_no_false_detection(self):
        self.assertFalse(self.cache.snapshot()["inventory_received"])
        self.assertFalse(self.send("zigbee2mqtt/other", {"battery": 99}))
        self.assertTrue(self.send(self.bridge, {"state": "online"}))
        self.assertFalse(self.cache.snapshot()["inventory_received"])
        self.assertEqual(self.cache.snapshot()["devices"], [])
        self.assertTrue(self.send(self.inventory, []))
        self.assertTrue(self.cache.snapshot()["inventory_valid"])

    def test_metadata_and_exact_topics(self):
        coordinator = device("0x00158d00018255aa", "Coordinator", type="Coordinator")
        disabled = device("0x00158d00018255bb", "disabled", disabled=True)
        self.assertTrue(self.send(self.inventory, [device(), coordinator, disabled]))
        self.assertEqual(self.cache.device_topics, ("zigbee2mqtt/kitchen/plug", "zigbee2mqtt/kitchen/plug/availability"))
        plug = next(d for d in self.cache.snapshot()["devices"] if d["role"] == "Router" and not d["disabled"])
        self.assertEqual(plug["status"], "unknown")
        self.assertEqual(plug["model"], "TS000F")
        self.assertEqual(plug["exposes"][0]["endpoint"], "l1")
        self.assertEqual(plug["exposes"][1]["values"], ["off", "on", "previous"])
        self.assertNotIn("not exported", json.dumps(self.cache.snapshot()))
        self.assertTrue(self.cache.snapshot()["read_only"])

    def test_availability_separate_from_telemetry(self):
        self.send(self.inventory, [device()])
        self.send(self.bridge, {"state": "online"})
        self.send("zigbee2mqtt/kitchen/plug", {"linkquality": 0, "battery": 0, "last_seen": "2026-12-19T10:00:00Z", "state": "ON"}, 123)
        plug = self.cache.snapshot()["devices"][0]
        self.assertEqual(plug["status"], "unknown")
        self.assertEqual(plug["linkquality"], 0)
        self.assertEqual(plug["battery"], 0)
        self.assertEqual(plug["received_at"], 123)
        self.assertNotIn("state", plug)
        self.send("zigbee2mqtt/kitchen/plug/availability", {"state": "online"})
        self.assertEqual(self.cache.snapshot()["devices"][0]["status"], "online")
        self.send(self.bridge, {"state": "offline"})
        self.assertEqual(self.cache.snapshot()["devices"][0]["status"], "unknown")
        self.send(self.bridge, {"state": "online"})
        self.assertEqual(self.cache.snapshot()["devices"][0]["status"], "unknown")

    def test_invalid_values_no_fabricated_measurement(self):
        self.send(self.inventory, [device()])
        self.send("zigbee2mqtt/kitchen/plug", {"battery": True, "linkquality": 256, "last_seen": {"bad": 1}})
        plug = self.cache.snapshot()["devices"][0]
        for field in ("battery", "linkquality", "last_seen"):
            self.assertIsNone(plug[field])
        self.assertFalse(self.cache.ingest("zigbee2mqtt/kitchen/plug", "bad JSON"))
        self.assertFalse(self.send("zigbee2mqtt/kitchen/plug/set", {"linkquality": 200}))
        self.assertFalse(self.send("zigbee2mqtt/kitchen/plug", {"state": "on"}))

    def test_update_remove_rename_does_not_transfer_state(self):
        self.send(self.inventory, [device()])
        self.send("zigbee2mqtt/kitchen/plug", {"battery": 70})
        self.send(self.inventory, [device()])
        self.assertEqual(self.cache.snapshot()["devices"][0]["battery"], 70)
        self.send(self.inventory, [device(name="new/name")])
        self.assertFalse(self.send("zigbee2mqtt/kitchen/plug", {"battery": 44}))
        self.assertIsNone(self.cache.snapshot()["devices"][0]["battery"])
        self.send(self.inventory, [])
        self.assertEqual(self.cache.device_topics, ())
        self.assertEqual(self.cache.snapshot()["devices"], [])

    def test_invalid_inventory_fails_closed(self):
        self.send(self.inventory, [device()])
        self.send(self.bridge, {"state": "online"})
        self.send("zigbee2mqtt/kitchen/plug/availability", {"state": "online"})
        self.assertFalse(self.send(self.inventory, [device(), device()]))
        self.assertFalse(self.cache.snapshot()["inventory_valid"])
        self.assertEqual(self.cache.snapshot()["devices"][0]["status"], "unknown")
        self.assertEqual(self.cache.device_topics, ())
        self.assertFalse(self.send("zigbee2mqtt/kitchen/plug", {"battery": 99}))
        self.assertTrue(self.send(self.inventory, [device()]))
        self.assertEqual(self.cache.snapshot()["devices"][0]["status"], "unknown")

    def test_ambiguous_and_reserved_topics(self):
        for name in ("bridge/state", "foo/set", "foo/availability", "foo/#", "foo/+"):
            with self.subTest(name=name):
                self.assertFalse(self.send(self.inventory, [device(name=name)]))
        self.assertFalse(self.send(self.inventory, [device(), device("0x00158d00018255bb")]))
        self.assertFalse(self.send(self.inventory, [device(ieee="not-an-ieee")]))
        self.assertFalse(self.cache.ingest(self.inventory, "x" * (2 * 1024 * 1024 + 1)))

    def test_snapshot_independent(self):
        self.send(self.inventory, [device()])
        view = self.cache.snapshot()
        view["devices"][0]["exposes"].clear()
        self.assertEqual(len(self.cache.snapshot()["devices"][0]["exposes"]), 2)


if __name__ == "__main__":
    unittest.main()
