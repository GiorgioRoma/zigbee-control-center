"""Validate serializable network configuration before starting subscriptions."""
from dataclasses import dataclass


@dataclass(frozen=True)
class NetworkConfig:
    network_id: str
    base_topic: str


def parse_networks(raw):
    """Return validated configurations; never silently discard invalid entries."""
    if not isinstance(raw, list):
        raise ValueError("Expected network configuration list")
    result = []
    ids, topics = set(), set()
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError("Invalid network configuration")
        network_id = item.get("network_id")
        topic = item.get("base_topic")
        if not isinstance(network_id, str) or not network_id.strip():
            raise ValueError("Invalid network identifier")
        if not isinstance(topic, str) or not topic.strip() or any(
            c in topic for c in ("+", "#", "\x00")
        ) or topic.startswith("/") or topic.endswith("/"):
            raise ValueError("Invalid MQTT base topic")
        if len(topic.encode("utf-8")) + len("/bridge/devices") > 65535:
            raise ValueError("MQTT topic too long")
        if network_id in ids or topic in topics:
            raise ValueError("Duplicate network identifier or topic")
        ids.add(network_id)
        topics.add(topic)
        result.append(NetworkConfig(network_id, topic))
    return result
