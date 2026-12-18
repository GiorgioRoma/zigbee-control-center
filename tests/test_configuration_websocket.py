"""Exercise the actual ZCL websocket handler without importing Home Assistant."""
import ast
import asyncio
import logging
import pathlib
import time
import unittest
import uuid
from unittest.mock import AsyncMock, Mock

SOURCE = pathlib.Path(__file__).parents[1] / "custom_components/zigbee_control_center/__init__.py"
TREE = ast.parse(SOURCE.read_text(encoding="utf-8"))
HANDLER = next(node for node in TREE.body if isinstance(node, ast.AsyncFunctionDef) and node.name == "websocket_configuration_attribute")
HANDLER.decorator_list = []
NAMESPACE = {
    "asyncio": asyncio, "logging": logging, "time": time, "uuid": uuid,
    "DOMAIN": "zigbee_control_center",
}
exec(compile(ast.Module(body=[HANDLER], type_ignores=[]), str(SOURCE), "exec"), NAMESPACE)


class Journal:
    def __init__(self, rows=None):
        self.rows = list(rows or [])
        self.writes = []

    async def list(self):
        return list(self.rows)

    async def put(self, row):
        self.writes.append(dict(row))
        self.rows = [dict(row), *[item for item in self.rows if item["id"] != row["id"]]]


class Connection:
    def __init__(self):
        self.result = None
        self.error = None

    def send_result(self, msg_id, result):
        self.result = (msg_id, result)

    def send_error(self, msg_id, code, message):
        self.error = (msg_id, code, message)


class HandlerTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.journal = Journal()
        self.hass = type("Hass", (), {"data": {"zigbee_control_center": {"configuration_journal": self.journal}}})()
        self.connection = Connection()
        self.cluster = object()
        self.definition = type("Definition", (), {"name": "external_switch_type"})()
        self.resolve = Mock(return_value=(self.cluster, self.definition))
        self.validate_write = Mock()
        self.validate_smart = Mock()
        self.read = AsyncMock(return_value=1)
        self.write = AsyncMock(return_value=2)
        NAMESPACE.update({
            "configuration_journal": lambda hass: hass.data["zigbee_control_center"]["configuration_journal"],
            "resolve_attribute": self.resolve,
            "validate_integer_write": self.validate_write,
            "validate_smart_switch": self.validate_smart,
            "read_integer_attribute": self.read,
            "write_integer_attribute": self.write,
        })
        self.handler = NAMESPACE["websocket_configuration_attribute"]
        self.msg = {
            "id": 9, "ieee": "00:11:22:33:44:55:66:77", "endpoint_id": 1,
            "cluster_id": 0xE001, "cluster_type": "in", "attribute_id": 0xD030,
            "value": 2, "confirm": True, "smart_switch": True, "expected_before": 1,
        }

    async def invoke(self, msg=None):
        await self.handler(self.hass, self.connection, msg or dict(self.msg))

    async def test_stale_expected_before_blocks_radio_write(self):
        self.read.return_value = 0
        await self.invoke()
        self.assertIsNotNone(self.connection.error)
        self.assertIn("changed", self.connection.error[2])
        self.write.assert_not_awaited()
        self.assertEqual(self.journal.writes, [])

    async def test_valid_precondition_writes_and_records_radio_verification(self):
        await self.invoke()
        self.write.assert_awaited_once_with(self.cluster, self.definition, 2)
        self.assertEqual(self.connection.result[1]["status"], "radio_verified")
        self.assertEqual(self.connection.result[1]["before"], 1)
        self.assertEqual(self.connection.result[1]["after"], 2)

    async def test_readback_mismatch_is_unconfirmed_not_success(self):
        self.write.return_value = 1
        await self.invoke()
        self.assertEqual(self.connection.result[1]["status"], "unconfirmed")
        self.assertNotEqual(self.connection.result[1]["after"], self.msg["value"])

    async def test_smart_switch_requires_server_cluster_and_precondition(self):
        msg = dict(self.msg, cluster_type="out")
        await self.invoke(msg)
        self.assertIsNotNone(self.connection.error)
        self.write.assert_not_awaited()

    async def test_restore_refused_when_live_radio_value_differs_from_journal(self):
        self.journal.rows = [{
            "id": "prior", "kind": "attribute", "status": "radio_verified",
            "ieee": self.msg["ieee"], "endpoint_id": 1, "cluster_id": 0xE001,
            "cluster_type": "in", "attribute_id": 0xD030,
            "before": 2, "after": 0,
        }]
        msg = dict(self.msg, restore_id="prior", expected_before=1)
        self.read.return_value = 1
        await self.invoke(msg)
        self.assertIsNotNone(self.connection.error)
        self.write.assert_not_awaited()


    async def test_unexpected_precondition_is_rejected_for_generic_attribute_write(self):
        msg = dict(self.msg, smart_switch=False)
        await self.invoke(msg)
        self.assertIsNotNone(self.connection.error)
        self.write.assert_not_awaited()

    async def test_configuration_write_lock_serializes_radio_operations(self):
        entered = asyncio.Event()
        release = asyncio.Event()
        calls = 0

        async def gated_read(cluster, definition):
            nonlocal calls
            calls += 1
            if calls == 1:
                entered.set()
                await release.wait()
            return 1

        self.read.side_effect = gated_read
        second_connection = Connection()
        first = asyncio.create_task(self.handler(self.hass, self.connection, dict(self.msg)))
        await asyncio.wait_for(entered.wait(), timeout=1)
        second = asyncio.create_task(self.handler(self.hass, second_connection, dict(self.msg, id=10)))
        await asyncio.sleep(0)
        self.assertEqual(self.resolve.call_count, 1)
        release.set()
        await asyncio.gather(first, second)
        self.assertEqual(self.resolve.call_count, 2)
        self.assertEqual(self.write.await_count, 2)
        self.assertEqual(self.connection.result[1]["status"], "radio_verified")
        self.assertEqual(second_connection.result[1]["status"], "radio_verified")


if __name__ == "__main__":
    unittest.main(verbosity=2)
