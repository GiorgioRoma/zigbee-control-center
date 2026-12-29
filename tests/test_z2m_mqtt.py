"""Exercise MQTT subscription lifecycle without a broker."""
import importlib.util
import asyncio
import json
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "zigbee_control_center"


class SubscriptionTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        package = types.ModuleType("zcc_mqtt_test")
        package.__path__ = [str(ROOT)]
        ha = types.ModuleType("homeassistant")
        components = types.ModuleType("homeassistant.components")
        self.unsubscribe = [Mock(), Mock(), Mock()]
        self.subscribe = AsyncMock(side_effect=self.unsubscribe)
        components.mqtt = types.SimpleNamespace(async_subscribe=self.subscribe)
        self.modules = patch.dict(sys.modules, {
            "zcc_mqtt_test": package, "homeassistant": ha,
            "homeassistant.components": components,
        })
        self.modules.start()
        self.addCleanup(self.modules.stop)
        spec = importlib.util.spec_from_file_location("zcc_mqtt_test.z2m_mqtt", ROOT / "z2m_mqtt.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.cls = module.Z2MSubscription
        self.adapter = self.cls(object(), "network", "custom/z2m")

    async def test_lifecycle_and_snapshot(self):
        await self.adapter.start()
        await self.adapter.start()
        self.assertEqual(self.subscribe.await_count, 3)
        self.assertEqual(self.subscribe.call_args_list[0].args[1], "custom/z2m/bridge/devices")
        await self.adapter._on_devices(types.SimpleNamespace(payload="[]"))
        await self.adapter._on_state(types.SimpleNamespace(payload='{"state":"online"}'))
        self.assertEqual(self.adapter.snapshot()["devices"], [])
        self.assertEqual(self.adapter.snapshot()["bridge_reported_state"], "online")
        self.assertFalse(self.adapter.snapshot()["live_verified"])
        await self.adapter._on_devices(types.SimpleNamespace(payload="invalid"))
        self.assertEqual(self.adapter.snapshot()["devices"], [])
        self.assertEqual(self.adapter.snapshot()["inventory_error"], "invalid_inventory")
        self.adapter.close()
        self.adapter.close()
        for callback in self.unsubscribe:
            callback.assert_called_once()
        self.assertFalse(self.adapter.snapshot()["subscribed"])
        await self.adapter._on_state(types.SimpleNamespace(payload="online"))
        self.assertIsNone(self.adapter.snapshot()["bridge_reported_state"])

    async def test_telemetry_known_device(self):
        await self.adapter.start()
        self.assertEqual(self.subscribe.call_args_list[2].args[1], "custom/z2m/#")
        await self.adapter._on_devices(types.SimpleNamespace(payload='[{"ieee_address":"0x0011223344556677","friendly_name":"room/sensor"}]'))
        for topic, payload in (("room/sensor", '{"battery":42,"linkquality":100}'),
                               ("room/sensor/availability", '{"state":"online"}'),
                               ("unknown", '{"battery":99}')):
            await self.adapter._on_telemetry(types.SimpleNamespace(
                topic="custom/z2m/"+topic, payload=payload, retain=True))
        device = self.adapter.snapshot()["devices"][0]
        self.assertEqual(device["battery"], 42)
        self.assertEqual(device["link_quality"], 100)
        self.assertEqual(device["availability"], "online")
        self.assertTrue(device["telemetry_metadata"]["battery"]["retained"])
        self.assertFalse(self.adapter.snapshot()["live_verified"])
        self.adapter.close()

    async def test_inventory_refresh_preserves_identity(self):
        await self.adapter.start()
        ieee = "0x0011223344556677"
        async def inventory(name):
            await self.adapter._on_devices(types.SimpleNamespace(
                payload='[{"ieee_address":"'+ieee+'","friendly_name":"'+name+'"}]'))
        await inventory("old")
        await self.adapter._on_telemetry(types.SimpleNamespace(
            topic="custom/z2m/old", payload='{"battery":42}', retain=False))
        before = self.adapter.snapshot()["devices"][0]
        await inventory("new")
        after = self.adapter.snapshot()["devices"][0]
        self.assertEqual(after["name"], "new")
        self.assertEqual(after["battery"], 42)
        self.assertEqual(after["telemetry_metadata"], before["telemetry_metadata"])
        await self.adapter._on_telemetry(types.SimpleNamespace(
            topic="custom/z2m/old", payload='{"battery":99}', retain=False))
        self.assertEqual(self.adapter.snapshot()["devices"][0]["battery"], 42)
        await self.adapter._on_devices(types.SimpleNamespace(payload="[]"))
        await inventory("new")
        self.assertIsNone(self.adapter.snapshot()["devices"][0]["battery"])
        self.adapter.close()

    async def test_partial_failure_cleanup(self):
        self.subscribe.side_effect = [self.unsubscribe[0], RuntimeError("failure")]
        with self.assertRaises(RuntimeError):
            await self.adapter.start()
        self.unsubscribe[0].assert_called_once()
        self.assertFalse(self.adapter.snapshot()["subscribed"])

    def test_invalid_topics(self):
        for topic in ("", "a/#", "a/+", "/a", "a/"):
            with self.assertRaises(ValueError):
                self.cls(object(), "network", topic)

    async def test_correlated_map_and_cooldown(self):
        cleanup = Mock()
        self.subscribe.side_effect = [*self.unsubscribe, cleanup]
        await self.adapter.start()
        async def publish(*args, **kwargs):
            callback = self.subscribe.call_args.args[2]
            transaction = json.loads(args[2])["transaction"]
            payload = {"transaction": transaction, "status": "ok",
                       "data": {"type": "raw", "value": {"nodes": [], "links": []}}}
            await callback(types.SimpleNamespace(payload=json.dumps(payload), retain=True))
            self.assertFalse(self.adapter._map_future.done())
            await callback(types.SimpleNamespace(payload=json.dumps({**payload, "transaction": "other"}), retain=False))
            self.assertFalse(self.adapter._map_future.done())
            with self.assertRaises(RuntimeError):
                await self.adapter.request_topology()
            await callback(types.SimpleNamespace(payload=json.dumps(payload), retain=False))
        mqtt = sys.modules["homeassistant.components"].mqtt
        mqtt.async_publish = AsyncMock(side_effect=publish)
        result = await self.adapter.request_topology()
        self.assertEqual(result["network_id"], "network")
        self.assertFalse(self.adapter.topology_snapshot()["busy"])
        cleanup.assert_called_once()
        with self.assertRaises(RuntimeError):
            await self.adapter.request_topology()
        mqtt.async_publish.assert_awaited_once()
        self.adapter.close()

    async def test_close_cancels_map(self):
        cleanup = Mock()
        self.subscribe.side_effect = [*self.unsubscribe, cleanup]
        await self.adapter.start()
        published = asyncio.Event()
        async def publish(*args, **kwargs):
            published.set()
        sys.modules["homeassistant.components"].mqtt.async_publish = AsyncMock(side_effect=publish)
        task = asyncio.create_task(self.adapter.request_topology())
        await asyncio.wait_for(published.wait(), 1)
        self.adapter.close()
        with self.assertRaises(asyncio.CancelledError):
            await task
        cleanup.assert_called_once()
        self.assertFalse(self.adapter.topology_snapshot()["busy"])

    async def test_map_timeout(self):
        cleanup = Mock()
        self.subscribe.side_effect = [*self.unsubscribe, cleanup]
        await self.adapter.start()
        sys.modules["homeassistant.components"].mqtt.async_publish = AsyncMock()
        original_timeout = asyncio.timeout
        with patch("asyncio.timeout", side_effect=lambda _: original_timeout(0.01)):
            with self.assertRaises(TimeoutError):
                await self.adapter.request_topology()
        cleanup.assert_called_once()
        self.assertFalse(self.adapter.topology_snapshot()["busy"])
        self.assertIsNone(self.adapter.topology_snapshot()["map"])
        self.adapter.close()
