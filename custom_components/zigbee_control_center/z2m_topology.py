"""Normalize Zigbee2MQTT raw network-map responses without inventing links."""
import json
import re

IEEE = re.compile(r"0x[0-9a-f]{16}", re.IGNORECASE)


def _address(value):
    if not isinstance(value, str) or not IEEE.fullmatch(value):
        raise ValueError("Invalid IEEE address")
    return value.lower()


def normalize_topology(payload, network_id):
    """Accept raw map response only; no MQTT publication or scan side effects."""
    if not isinstance(network_id, str) or not network_id.strip():
        raise ValueError("Invalid network identity")
    if not isinstance(payload, str) or len(payload.encode("utf-8")) > 4 * 1024 * 1024:
        raise ValueError("Invalid topology payload")
    response = json.loads(payload)
    if not isinstance(response, dict) or response.get("status") != "ok":
        raise ValueError("Network map unavailable")
    data = response.get("data")
    if not isinstance(data, dict) or data.get("type") != "raw":
        raise ValueError("Expected raw network map")
    graph = data.get("value")
    if not isinstance(graph, dict) or not isinstance(graph.get("nodes"), list) or not isinstance(graph.get("links"), list):
        raise ValueError("Invalid network map")
    nodes = {}
    for node in graph["nodes"]:
        if not isinstance(node, dict):
            raise ValueError("Invalid node")
        address = _address(node.get("ieeeAddr"))
        if address in nodes:
            raise ValueError("Duplicate node")
        nodes[address] = {"device_id": address, "role": node.get("type") if isinstance(node.get("type"), str) else None}
    links = []
    for link in graph["links"]:
        if not isinstance(link, dict):
            raise ValueError("Invalid link")
        source, target = link.get("source"), link.get("target")
        if not isinstance(source, dict) or not isinstance(target, dict):
            raise ValueError("Invalid link endpoints")
        source_id, target_id = _address(source.get("ieeeAddr")), _address(target.get("ieeeAddr"))
        if source_id not in nodes or target_id not in nodes or source_id == target_id:
            raise ValueError("Unresolved link endpoint")
        lqi = link.get("linkquality")
        links.append({"source": source_id, "target": target_id,
                      "link_quality": lqi if type(lqi) is int and 0 <= lqi <= 255 else None})
    return {"provider": "zigbee2mqtt", "network_id": network_id,
            "nodes": list(nodes.values()), "links": links, "live_verified": False}
