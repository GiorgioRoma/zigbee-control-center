"""Unit tests for provider identity and default-deny capabilities."""
import importlib.util
import sys
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "custom_components" / "zigbee_control_center" / "providers.py"
spec = importlib.util.spec_from_file_location("zcc_provider_contract", path)
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)


class ProviderTests(unittest.TestCase):
    def test_discovery_does_not_claim_mqtt_network(self):
        class Entries:
            def async_entries(self, domain):
                return [object()] if domain == "mqtt" else []

        status = module.discover_providers(Entries())
        self.assertFalse(status["zha"]["configured"])
        self.assertTrue(status["zigbee2mqtt"]["mqtt_configured"])
        self.assertFalse(status["zigbee2mqtt"]["network_verified"])
        self.assertFalse(status["zigbee2mqtt"]["supported"])

    def test_identity_is_namespaced(self):
        zha = module.DeviceIdentity(module.Provider.ZHA, "one", "device")
        z2m = module.DeviceIdentity(module.Provider.ZIGBEE2MQTT, "one", "device")
        other = module.DeviceIdentity(module.Provider.ZHA, "two", "device")
        self.assertEqual(len({zha.key, z2m.key, other.key}), 3)

    def test_invalid_identity(self):
        for provider, network, device in [
            (module.Provider.ZHA, "", "device"),
            (module.Provider.ZHA, "one", " "),
            ("unknown", "one", "device"),
        ]:
            with self.assertRaises(ValueError):
                module.DeviceIdentity(provider, network, device)

    def test_capabilities_default_to_disabled(self):
        self.assertFalse(any(vars(module.ProviderCapabilities()).values()))


if __name__ == "__main__":
    unittest.main()
