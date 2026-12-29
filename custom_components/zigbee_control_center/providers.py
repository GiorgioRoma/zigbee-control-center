"""Provider identifiers and capability contract for independent Zigbee networks.

No MQTT subscription or ZHA behavior change is introduced by this module.
"""
from dataclasses import dataclass
from enum import Enum


class Provider(str, Enum):
    ZHA = "zha"
    ZIGBEE2MQTT = "zigbee2mqtt"


@dataclass(frozen=True)
class DeviceIdentity:
    """Namespace device identifiers by provider and network."""

    provider: Provider
    network_id: str
    device_id: str

    def __post_init__(self):
        if not isinstance(self.provider, Provider):
            raise ValueError("Unknown provider")
        for value in (self.network_id, self.device_id):
            if not isinstance(value, str) or not value.strip():
                raise ValueError("Network and device identifiers must be nonempty")

    @property
    def key(self) -> tuple[str, str, str]:
        return self.provider.value, self.network_id, self.device_id


@dataclass(frozen=True)
class ProviderCapabilities:
    """Default-deny capability flags; enable only after provider validation."""

    inventory: bool = False
    availability: bool = False
    battery: bool = False
    link_quality: bool = False
    topology: bool = False
    configuration_write: bool = False
    reporting_write: bool = False
    ota: bool = False


def discover_providers(config_entries):
    """Report configured integrations without claiming network connectivity."""
    zha = bool(config_entries.async_entries("zha"))
    mqtt = bool(config_entries.async_entries("mqtt"))
    return {
        "zha": {"configured": zha, "network_verified": False},
        "zigbee2mqtt": {
            "mqtt_configured": mqtt,
            "network_verified": False,
            "supported": False,
        },
    }
