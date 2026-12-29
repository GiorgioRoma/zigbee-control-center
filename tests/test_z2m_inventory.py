"""Synthetic bridge inventory contract tests."""
import importlib.util
import json
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "custom_components" / "zigbee_control_center" / "z2m_inventory.py"
spec = importlib.util.spec_from_file_location("zcc_z2m_inventory", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class InventoryTests(unittest.TestCase):
    def test_normalize(self):
        raw = {"ieee_address": "0x00124B0000000001", "friendly_name": "sensor",
               "type": "EndDevice", "definition": {"model": "demo", "vendor": "demo"}}
        result = module.normalize_inventory(json.dumps([raw]), "network-a")[0]
        self.assertEqual(result["device_id"], "0x00124b0000000001")
        self.assertEqual(result["network_id"], "network-a")
        self.assertEqual(result["model"], "demo")
        self.assertIsNone(result["battery"])
        self.assertIsNone(result["availability"])
        self.assertIsNone(result["link_quality"])

    def test_invalid_snapshots(self):
        for payload in ("{}", "[null]", "[{}]", "not json",
                        '[{"ieee_address":"0x00124b0000000001"},{"ieee_address":"0x00124B0000000001"}]'):
            with self.assertRaises(ValueError):
                module.normalize_inventory(payload, "network-a")

    def test_empty_snapshot(self):
        self.assertEqual(module.normalize_inventory("[]", "network-a"), [])
