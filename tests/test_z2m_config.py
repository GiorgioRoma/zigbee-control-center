"""Tests for persisted network configuration validation."""
import importlib.util
import sys
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "custom_components" / "zigbee_control_center" / "z2m_config.py"
spec = importlib.util.spec_from_file_location("zcc_z2m_config", path)
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)


class NetworkConfigTests(unittest.TestCase):
    def test_multiple_networks(self):
        raw = [{"network_id": "a", "base_topic": "zigbee2mqtt"},
               {"network_id": "b", "base_topic": "other/z2m"}]
        self.assertEqual([x.network_id for x in module.parse_networks(raw)], ["a", "b"])
        self.assertEqual(module.parse_networks([]), [])

    def test_invalid_networks(self):
        for raw in ({}, [None], [{}],
                    [{"network_id": "a", "base_topic": "a/#"}],
                    [{"network_id": "a", "base_topic": "a"}, {"network_id": "a", "base_topic": "b"}],
                    [{"network_id": "a", "base_topic": "a"}, {"network_id": "b", "base_topic": "a"}]):
            with self.assertRaises(ValueError):
                module.parse_networks(raw)
