import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("z2m_topology", Path(__file__).resolve().parents[1] / "custom_components/zigbee_control_center/z2m_topology.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

A = "0x0011223344556677"
B = "0x0011223344556688"

def graph():
    return {"status": "ok", "data": {"type": "raw", "value": {
        "nodes": [{"ieeeAddr": A, "type": "Coordinator"}, {"ieeeAddr": B, "type": "Router"}],
        "links": [{"source": {"ieeeAddr": A}, "target": {"ieeeAddr": B}, "linkquality": 0}]}}}

class TopologyTests(unittest.TestCase):
    def test_normalization(self):
        result = module.normalize_topology(json.dumps(graph()), "home")
        self.assertEqual(result["network_id"], "home")
        self.assertEqual(result["links"], [{"source": A, "target": B, "link_quality": 0}])
        self.assertFalse(result["live_verified"])

    def test_invalid_links_and_duplicates(self):
        for change in ("duplicate", "missing", "self"):
            data = graph()
            value = data["data"]["value"]
            if change == "duplicate":
                value["nodes"].append(value["nodes"][0])
            elif change == "missing":
                value["nodes"].pop()
            else:
                value["links"][0]["target"]["ieeeAddr"] = A
            with self.assertRaises(ValueError):
                module.normalize_topology(json.dumps(data), "home")

    def test_unknown_lqi_and_empty_map(self):
        data = graph()
        data["data"]["value"]["links"][0]["linkquality"] = 256
        self.assertIsNone(module.normalize_topology(json.dumps(data), "home")["links"][0]["link_quality"])
        data["data"]["value"] = {"nodes": [], "links": []}
        self.assertEqual(module.normalize_topology(json.dumps(data), "garage")["links"], [])
