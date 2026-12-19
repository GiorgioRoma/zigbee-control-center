"""Zigbee2MQTT normalization regression tests; no broker or HA installation."""
import asyncio
import ast
import logging
import sys
from datetime import timedelta
from types import ModuleType, SimpleNamespace
from unittest.mock import patch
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


class FakeMqtt:
    def __init__(self):
        self.callbacks = {}
        self.subscribed = []
        self.removed = []
        self.fail = set()
        self.retained = {}
        self.block_topic = None
        self.entered = asyncio.Event()
        self.release = asyncio.Event()

    async def subscribe(self, topic, receive):
        if topic in self.fail:
            raise RuntimeError("broker denied")
        if topic == self.block_topic:
            self.entered.set()
            await self.release.wait()
        self.subscribed.append(topic)
        self.callbacks[topic] = receive
        if topic in self.retained:
            receive(topic, json.dumps(self.retained[topic]), True)

        def remove():
            self.removed.append(topic)
            if self.callbacks.get(topic) is receive:
                del self.callbacks[topic]
        return remove

    def send(self, topic, value, retained=False):
        self.callbacks[topic](topic, json.dumps(value), retained)


class TestZigbee2MqttSubscriptions(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.mqtt = FakeMqtt()
        self.transport = adapter.Zigbee2MqttSubscriptions(self.mqtt.subscribe, "house/z2m")
        self.inventory, self.bridge = self.transport.inventory.bridge_topics
        self.state = "house/z2m/kitchen/plug"
        self.availability = self.state + "/availability"

    async def asyncTearDown(self):
        self.mqtt.release.set()
        await self.transport.close()

    async def connect(self):
        self.transport.set_connected(True)
        await self.transport.wait_idle()

    async def test_retained_discovery_and_exact_subscription(self):
        self.mqtt.retained = {
            self.inventory: [device()], self.bridge: {"state": "online"},
            self.state: {"battery": 77}, self.availability: {"state": "online"}}
        await self.connect()
        self.assertEqual(set(self.mqtt.callbacks), {self.inventory, self.bridge, self.state, self.availability})
        self.assertEqual(len(self.mqtt.subscribed), 4)
        result = self.transport.snapshot()
        self.assertTrue(result["detected"])
        self.assertEqual(result["registered_topics"], 4)
        self.assertEqual(result["devices"][0]["status"], "online")
        self.assertEqual(result["devices"][0]["battery"], 77)
        self.assertIsNone(result["devices"][0]["received_at"])
        self.mqtt.send(self.state, {"linkquality": 123})
        self.assertIsNotNone(self.transport.snapshot()["devices"][0]["received_at"])

    async def test_duplicate_inventory_and_rename(self):
        await self.connect()
        self.mqtt.send(self.inventory, [device()])
        await self.transport.wait_idle()
        previous = self.mqtt.callbacks[self.state]
        self.mqtt.send(self.inventory, [device()])
        await self.transport.wait_idle()
        self.assertEqual(len(self.mqtt.subscribed), 4)
        self.mqtt.send(self.inventory, [device(name="new/name")])
        previous(self.state, '{"battery":99}')
        await self.transport.wait_idle()
        self.assertNotIn(self.state, self.mqtt.callbacks)
        self.assertIn("house/z2m/new/name", self.mqtt.callbacks)
        self.assertIsNone(self.transport.snapshot()["devices"][0]["battery"])

    async def test_reassigned_topic_rejects_stale_callback_and_retained_value(self):
        await self.connect()
        self.mqtt.send(self.inventory, [device()])
        await self.transport.wait_idle()
        old_callback = self.mqtt.callbacks[self.state]
        self.mqtt.retained[self.state] = {"battery": 88}
        self.mqtt.send(self.inventory, [device("0x00158d00018255bb")])
        old_callback(self.state, '{"battery":70}')
        await self.transport.wait_idle()
        self.assertIsNone(self.transport.snapshot()["devices"][0]["battery"])
        self.mqtt.send(self.state, {"battery": 22})
        self.assertEqual(self.transport.snapshot()["devices"][0]["battery"], 22)

    async def test_disconnect_reconnect_requires_new_inventory(self):
        await self.connect()
        self.mqtt.send(self.inventory, [device()])
        self.mqtt.send(self.bridge, {"state": "online"})
        await self.transport.wait_idle()
        previous = self.mqtt.callbacks[self.inventory]
        self.transport.set_connected(False)
        previous(self.inventory, json.dumps([device()]))
        await self.transport.wait_idle()
        self.assertFalse(self.transport.snapshot()["detected"])
        self.assertEqual(self.mqtt.callbacks, {})
        await self.connect()
        previous(self.inventory, json.dumps([device()]))
        self.assertFalse(self.transport.snapshot()["detected"])
        self.mqtt.send(self.inventory, [device()])
        await self.transport.wait_idle()
        self.assertTrue(self.transport.snapshot()["detected"])

    async def test_invalid_inventory_removes_device_subscriptions(self):
        await self.connect()
        self.mqtt.send(self.inventory, [device()])
        await self.transport.wait_idle()
        self.mqtt.send(self.inventory, [device(), device()])
        await self.transport.wait_idle()
        self.assertEqual(set(self.mqtt.callbacks), {self.inventory, self.bridge})
        self.assertFalse(self.transport.snapshot()["detected"])

    async def test_retry_partial_subscribe_failure(self):
        self.mqtt.fail.add(self.bridge)
        await self.connect()
        self.assertEqual(self.transport.snapshot()["subscription_error"], "subscribe_failed")
        self.assertEqual(self.transport.snapshot()["registered_topics"], 1)
        self.mqtt.fail.clear()
        self.transport.reconcile()
        await self.transport.wait_idle()
        self.assertIsNone(self.transport.snapshot()["subscription_error"])
        self.assertEqual(self.transport.snapshot()["registered_topics"], 2)

    async def test_close_while_subscription_is_pending(self):
        self.mqtt.block_topic = self.inventory
        self.transport.set_connected(True)
        await self.mqtt.entered.wait()
        task = asyncio.create_task(self.transport.close())
        await asyncio.sleep(0)
        self.mqtt.release.set()
        await task
        self.assertEqual(self.mqtt.callbacks, {})
        self.assertTrue(self.transport.snapshot()["closed"])
        self.transport.set_connected(True)
        self.assertEqual(self.transport.snapshot()["registered_topics"], 0)


class TestHomeAssistantMqttWiring(unittest.IsolatedAsyncioTestCase):
    async def test_optional_mqtt_lifecycle_and_read_only_websocket(self):
        # Execute the actual integration hooks with a minimal HA API double.
        # Full runtime compatibility is a separate physical HA acceptance test.
        names = {"_async_start_zigbee2mqtt", "_async_stop_zigbee2mqtt", "websocket_zigbee2mqtt_inventory"}
        source = ast.parse(PATH.with_name("__init__.py").read_text())
        selected = [node for node in source.body if isinstance(node, ast.AsyncFunctionDef) and node.name in names]
        self.assertEqual(len(selected), 3)
        websocket = next(node for node in selected if node.name == "websocket_zigbee2mqtt_inventory")
        self.assertTrue(any("require_admin" in ast.unparse(d) for d in websocket.decorator_list))
        websocket.decorator_list = []
        ticks, tasks, signals, results = [], [], [], []
        fake = FakeMqtt()
        async def subscribe(_hass, topic, handler, **kwargs):
            self.assertEqual(kwargs, {"qos": 0, "encoding": None})
            return await fake.subscribe(topic, lambda name, payload, retained: handler(
                SimpleNamespace(topic=name, payload=payload, retain=retained)))
        async def ready(_hass):
            return True
        def dispatch(_hass, _signal, handler):
            signals.append(handler)
            return lambda: signals.remove(handler)
        def interval(_hass, tick, duration):
            self.assertEqual(duration, timedelta(seconds=30))
            ticks.append(tick)
            return lambda: ticks.remove(tick)
        modules = {}
        for name in ("homeassistant", "homeassistant.components", "homeassistant.components.mqtt",
                     "homeassistant.components.mqtt.const", "homeassistant.core",
                     "homeassistant.helpers", "homeassistant.helpers.dispatcher", "zcc_test_package"):
            modules[name] = ModuleType(name)
        modules["homeassistant.components"].mqtt = mqtt = modules["homeassistant.components.mqtt"]
        mqtt.async_subscribe, mqtt.async_wait_for_mqtt_client = subscribe, ready
        mqtt.is_connected = lambda _hass: True
        modules["homeassistant.components.mqtt.const"].MQTT_CONNECTION_STATE = "mqtt_state"
        modules["homeassistant.core"].callback = lambda handler: handler
        modules["homeassistant.helpers.dispatcher"].async_dispatcher_connect = dispatch
        modules["zcc_test_package.zigbee2mqtt_adapter"] = adapter
        ns = {"__package__": "zcc_test_package", "__name__": "zcc_test_package",
              "asyncio": asyncio, "logging": logging, "timedelta": timedelta, "DOMAIN": "zigbee_control_center",
              "async_track_time_interval": interval}
        exec(compile(ast.Module(body=selected, type_ignores=[]), str(PATH), "exec"), ns)
        components = {"zha"}
        state = {}
        hass = SimpleNamespace(config=SimpleNamespace(components=components),
                               data={"zigbee_control_center": state},
                               config_entries=SimpleNamespace(async_entries=lambda name: [name] if name in components else []))
        entry = SimpleNamespace(options={"zigbee2mqtt_base_topic": "my/z2m"}, async_on_unload=lambda cb: None,
                                async_create_background_task=lambda _hass, coro, name: tasks.append(asyncio.create_task(coro)))
        conn = SimpleNamespace(send_result=lambda _id, value: results.append(value))
        with patch.dict(sys.modules, modules):
            await ns["_async_start_zigbee2mqtt"](hass, entry, state)
            await asyncio.gather(*tasks)
            runtime = state["z2m_transport"]
            await runtime.wait_idle()
            self.assertEqual(fake.callbacks, {})
            self.assertEqual(signals, [])
            components.add("mqtt")
            await ticks[0]()
            await runtime.wait_idle()
            self.assertEqual(set(fake.callbacks), {"my/z2m/bridge/devices", "my/z2m/bridge/state"})
            fake.send("my/z2m/bridge/devices", [device()])
            await runtime.wait_idle()
            await ns["websocket_zigbee2mqtt_inventory"](hass, conn, {"id": 1})
            self.assertTrue(results[-1]["detected"])
            self.assertTrue(results[-1]["read_only"])
            self.assertTrue(results[-1]["zha_loaded"])
            signals[0](False)
            await runtime.wait_idle()
            self.assertFalse(runtime.snapshot()["detected"])
            await ns["_async_stop_zigbee2mqtt"](state)
            self.assertEqual(fake.callbacks, {})
            self.assertEqual(signals, [])
            self.assertNotIn("z2m_transport", state)


if __name__ == "__main__":
    unittest.main()
