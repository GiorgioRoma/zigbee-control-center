"""Unit tests for reported MQTT telemetry."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location(
    "z2m_telemetry", Path(__file__).resolve().parents[1]
    / "custom_components/zigbee_control_center/z2m_telemetry.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
normalize = module.normalize_telemetry


class TelemetryTests(unittest.TestCase):
    def test_valid_and_zero(self):
        self.assertEqual(normalize('{"battery":0,"linkquality":255,"last_seen":123}'),
                         {"battery":0,"link_quality":255,"last_seen_reported":123})
        self.assertEqual(normalize('{"battery":100,"linkquality":0}'),
                         {"battery":100,"link_quality":0})

    def test_missing_and_invalid_fields(self):
        for payload in ('{}', '{"battery":true,"linkquality":false}',
                        '{"battery":101,"linkquality":-1}',
                        '{"battery":"50","linkquality":NaN}',
                        '{"battery":Infinity,"linkquality":256}'):
            with self.subTest(payload=payload):
                self.assertEqual(normalize(payload), {})

    def test_partial_update(self):
        self.assertEqual(normalize('{"battery":42,"linkquality":null}'), {"battery":42})

    def test_availability(self):
        for payload in ('online', '"online"', '{"state":"online"}'):
            self.assertEqual(normalize(payload, availability=True), {"availability":"online"})
        self.assertEqual(normalize('{"state":"offline"}', availability=True), {"availability":"offline"})
        for payload in ('unknown', '{}', '{"state":true}', 'null'):
            with self.assertRaises(ValueError):
                normalize(payload, availability=True)

    def test_invalid_payload(self):
        for payload in ('broken', '[]', 'null', '1', 'x'*65537, None):
            with self.assertRaises(ValueError):
                normalize(payload)
