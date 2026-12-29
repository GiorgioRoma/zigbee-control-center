import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch
from copy import deepcopy

ROOT = Path(__file__).resolve().parents[1] / "custom_components/zigbee_control_center"

class FakeStore:
    def __init__(self, *args, **kwargs):
        self.data = None
    async def async_load(self):
        return deepcopy(self.data)
    async def async_save(self, data):
        self.data = deepcopy(data)

def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

storage = types.ModuleType("homeassistant.helpers.storage")
storage.Store = FakeStore
with patch.dict(sys.modules, {"homeassistant": types.ModuleType("homeassistant"),
                             "homeassistant.helpers": types.ModuleType("homeassistant.helpers"),
                             "homeassistant.helpers.storage": storage}):
    archive = load("z2m_topology_history")
topology = load("z2m_topology")

def graph(stamp, network="home", nodes=("a", "b"), lqi=100):
    return {"network_id": network, "received_at": stamp,
            "nodes": [{"device_id": n} for n in nodes],
            "links": [{"source": nodes[0], "target": nodes[1], "link_quality": lqi}]}

class ArchiveTests(unittest.IsolatedAsyncioTestCase):
    async def test_persistence_limit_and_isolation(self):
        history = archive.TopologyHistory(None)
        history.LIMIT = 2
        await history.append(graph(1))
        await history.append(graph(1))
        self.assertEqual(len(history.snapshot("home")), 1)
        await history.append(graph(2, "garage"))
        await history.append(graph(3))
        restored = archive.TopologyHistory(None)
        restored.store = history.store
        await restored.load()
        self.assertEqual(restored.snapshot("home"), [graph(3)])
        self.assertEqual(restored.snapshot("garage"), [graph(2, "garage")])

    def test_comparison(self):
        previous = graph(1)
        current = graph(2, nodes=("a", "b", "c"), lqi=60)
        result = topology.compare_topology(previous, current)
        self.assertEqual(result["nodes_added"], ["c"])
        self.assertEqual(result["lqi_changes"][0]["delta"], -40)
        current = graph(3, nodes=("a", "c"))
        result = topology.compare_topology(previous, current)
        self.assertEqual(result["nodes_no_longer_reported"], ["b"])
        self.assertEqual(result["links_no_longer_reported"], [{"source":"a","target":"b"}])
        with self.assertRaises(ValueError):
            topology.compare_topology(previous, graph(4, "garage"))
