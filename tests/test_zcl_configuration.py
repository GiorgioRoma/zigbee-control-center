"""Test the version-pinned attribute adapter without a coordinator."""
import asyncio
import importlib.util
import pathlib
import sys
import types
import unittest
from unittest.mock import AsyncMock, patch
from enum import Flag

root = pathlib.Path(__file__).parents[1] / "custom_components/zigbee_control_center"
pkg = types.ModuleType("zcl_test")
pkg.__path__ = [str(root)]
sys.modules[pkg.__name__] = pkg
spec = importlib.util.spec_from_file_location("zcl_test.native_reporting_adapter", root / "native_reporting_adapter.py")
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)


class Access(Flag):
    Read = 1
    Write = 2
    Write_Optional = 4


class Definition:
    access = Access.Read | Access.Write
    type = int


class AttributeTests(unittest.IsolatedAsyncioTestCase):
    async def test_radio_read_not_cached(self):
        definition = Definition()
        cluster = types.SimpleNamespace(read_attributes=AsyncMock(return_value=({definition: 42}, {})))
        self.assertEqual(await adapter.read_integer_attribute(cluster, definition), 42)
        cluster.read_attributes.assert_awaited_once_with([definition], allow_cache=False, only_cache=False)

    async def test_failed_radio_read(self):
        definition = Definition()
        cluster = types.SimpleNamespace(read_attributes=AsyncMock(return_value=({}, {definition: "FAIL"})))
        with self.assertRaises(ValueError):
            await adapter.read_integer_attribute(cluster, definition)

    async def test_write_readback(self):
        definition = Definition()
        record = types.SimpleNamespace(status=types.SimpleNamespace(name="SUCCESS"))
        cluster = types.SimpleNamespace(write_attributes=AsyncMock(return_value=[[record]]), read_attributes=AsyncMock(return_value=({definition: 7}, {})))
        with patch.dict(sys.modules, {"zigpy.zcl.foundation": types.SimpleNamespace(ZCLAttributeAccess=Access)}):
            self.assertEqual(await adapter.write_integer_attribute(cluster, definition, 8), 7)
        cluster.write_attributes.assert_awaited_once_with({definition: 8}, update_cache=False)

    async def test_failed_write_no_readback(self):
        definition = Definition()
        record = types.SimpleNamespace(status=types.SimpleNamespace(name="FAILURE"))
        cluster = types.SimpleNamespace(write_attributes=AsyncMock(return_value=[[record]]), read_attributes=AsyncMock())
        with patch.dict(sys.modules, {"zigpy.zcl.foundation": types.SimpleNamespace(ZCLAttributeAccess=Access)}):
            with self.assertRaises(RuntimeError):
                await adapter.write_integer_attribute(cluster, definition, 8)
        cluster.read_attributes.assert_not_awaited()

    def test_readonly_and_invalid_value(self):
        definition = Definition()
        with patch.dict(sys.modules, {"zigpy.zcl.foundation": types.SimpleNamespace(ZCLAttributeAccess=Access)}):
            for value in (True, 1.5, 2**53):
                with self.assertRaises(ValueError):
                    adapter.validate_integer_write(definition, value)
            definition.access = Access.Read
            with self.assertRaises(ValueError):
                adapter.validate_integer_write(definition, 1)


class ReportingTests(unittest.IsolatedAsyncioTestCase):
    async def test_reporting_read(self):
        definition = types.SimpleNamespace(id=1,zcl_type=33)
        cfg = types.SimpleNamespace(attrid=1,direction=0,datatype=33,min_interval=30,max_interval=300,reportable_change=10)
        cluster = types.SimpleNamespace(general_command=AsyncMock(return_value=[[types.SimpleNamespace(status=0,config=cfg)]]),_get_effective_manufacturer_code=lambda d:None)
        analog=object()
        foundation=types.SimpleNamespace(ReadReportingConfigRecord=lambda **kw:kw,ReportingDirection=types.SimpleNamespace(SendReports=0),GeneralCommand=types.SimpleNamespace(Read_Reporting_Configuration=8),Status=types.SimpleNamespace(SUCCESS=0),DataType=types.SimpleNamespace(from_type_id=lambda n:types.SimpleNamespace(type_class=analog)),Analog=analog)
        zcl=types.ModuleType("zigpy.zcl")
        zcl.foundation=foundation
        with patch.dict(sys.modules,{"zigpy":types.ModuleType("zigpy"),"zigpy.zcl":zcl}),patch.object(adapter,"resolve_attribute",return_value=(cluster,definition)):
            result=await adapter.read_reporting(None,"device",1,1026,"in",1)
            self.assertEqual(result,{"min":30,"max":300,"change":10})
            cfg.attrid=2
            with self.assertRaises(ValueError):
                await adapter.read_reporting(None,"device",1,1026,"in",1)
            cfg.attrid=1
            cluster.general_command.return_value=[[types.SimpleNamespace(status=1,config=cfg)]]
            with self.assertRaises(ValueError):
                await adapter.read_reporting(None,"device",1,1026,"in",1)


class SmartSwitchTests(unittest.TestCase):
    def setUp(self):
        from enum import IntEnum
        class Mode(IntEnum):
            Toggle = 0
            State = 1
            Momentary = 2
        self.mode = Mode
        self.definition = types.SimpleNamespace(id=0xD030, name="external_switch_type", type=Mode, access=Access.Read | Access.Write)
        self.device = types.SimpleNamespace(manufacturer="_TZ3000_m8f3z8ju", model="TS000F")
        self.cluster = types.SimpleNamespace(cluster_id=0xE001, endpoint=types.SimpleNamespace(device=self.device))
        mock = patch.dict(sys.modules, {"zigpy.zcl.foundation": types.SimpleNamespace(ZCLAttributeAccess=Access)})
        mock.start()
        self.addCleanup(mock.stop)

    def test_allowed_modes(self):
        for value in (0, 1, 2):
            with self.subTest(value=value):
                self.assertEqual(adapter.validate_smart_switch(self.cluster, self.definition, value), self.mode(value))

    def test_invalid_modes(self):
        for value in (-1, 3, 255, True, 1.0, "1", None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                adapter.validate_smart_switch(self.cluster, self.definition, value)

    def test_wrong_identity(self):
        for obj, key, wrong in (
            (self.device, "manufacturer", "_TZ3000_unknown"),
            (self.device, "model", "TS011F"),
            (self.cluster, "cluster_id", 6),
            (self.definition, "id", 0xD031),
            (self.definition, "name", "other"),
        ):
            with self.subTest(key=key), patch.object(obj, key, wrong), self.assertRaises(ValueError):
                adapter.validate_smart_switch(self.cluster, self.definition, 0)

    def test_mapping_mismatch(self):
        from enum import IntEnum
        class Wrong(IntEnum):
            Toggle = 0
            State = 2
            Momentary = 1
        self.definition.type = Wrong
        with self.assertRaises(ValueError):
            adapter.validate_smart_switch(self.cluster, self.definition, 0)

    def test_readonly(self):
        self.definition.access = Access.Read
        with self.assertRaises(ValueError):
            adapter.validate_smart_switch(self.cluster, self.definition, 0)
