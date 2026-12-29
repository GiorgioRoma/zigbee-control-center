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


def compare_topology(previous, current):
    """Report differences in observed maps, never infer device connectivity."""
    if previous["network_id"] != current["network_id"]:
        raise ValueError("Cannot compare different networks")
    old_nodes = {n["device_id"] for n in previous["nodes"]}
    new_nodes = {n["device_id"] for n in current["nodes"]}
    def edges(graph):
        result = {}
        for link in graph["links"]:
            key = (link["source"], link["target"])
            result.setdefault(key, []).append(link["link_quality"])
        return result
    old, new = edges(previous), edges(current)
    changes = []
    for key in sorted(old.keys() & new.keys()):
        if len(old[key]) != 1 or len(new[key]) != 1:
            continue
        a, b = old[key][0], new[key][0]
        if a is not None and b is not None and a != b:
            changes.append({"source": key[0], "target": key[1], "previous": a,
                            "current": b, "delta": b-a})
    def pairs(keys):
        return [{"source": a, "target": b} for a, b in sorted(keys)]
    return {"network_id": current["network_id"],
            "nodes_added": sorted(new_nodes-old_nodes),
            "nodes_no_longer_reported": sorted(old_nodes-new_nodes),
            "links_added": pairs(new.keys()-old.keys()),
            "links_no_longer_reported": pairs(old.keys()-new.keys()),
            "lqi_changes": changes}
