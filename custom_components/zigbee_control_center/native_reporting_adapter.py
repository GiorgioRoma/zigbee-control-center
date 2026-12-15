"""Version-pinned ZHA reporting configuration adapter.

This module deliberately uses the same Core/ZHA/zigpy versions validated by
native_scan_adapter. It fails closed rather than touching private objects on
an untested Home Assistant release.
"""
from __future__ import annotations

from .native_scan_adapter import ensure_reporting_supported_versions


async def configure_reporting(
    hass,
    ieee: str,
    endpoint_id: int,
    cluster_id: int,
    cluster_type: str,
    attribute_id: int,
    min_interval: int,
    max_interval: int,
    reportable_change: int,
) -> dict:
    """Configure one ZCL attribute's reporting and return the device response."""
    ensure_reporting_supported_versions()

    if cluster_type != "in":
        raise ValueError("Il reporting ZCL è configurabile sui cluster server (input) del dispositivo")
    if not 1 <= endpoint_id <= 240 or not 0 <= cluster_id <= 0xFFFF:
        raise ValueError("Endpoint o cluster fuori intervallo")
    if not 0 <= attribute_id <= 0xFFFF:
        raise ValueError("Attributo fuori intervallo")
    if not 0 <= min_interval <= 0xFFFF or not 0 <= max_interval <= 0xFFFF:
        raise ValueError("Gli intervalli ZCL devono essere compresi tra 0 e 65535 secondi")
    if max_interval < min_interval:
        raise ValueError("L'intervallo massimo non può essere inferiore al minimo")
    if not 0 <= reportable_change <= 0xFFFFFFFF:
        raise ValueError("Variazione reportabile fuori intervallo")

    from homeassistant.components.zha.helpers import get_zha_gateway_proxy
    from zha.zigbee.device import ZigbeeDevice as ZhaZigbeeDevice
    from zigpy.types.named import EUI64

    gateway_proxy = get_zha_gateway_proxy(hass)
    device_proxy = gateway_proxy.device_proxies.get(EUI64.convert(ieee))
    if device_proxy is None:
        raise ValueError("Dispositivo ZHA non trovato")
    zha_device = device_proxy.device
    if not isinstance(zha_device, ZhaZigbeeDevice):
        raise ValueError("Tipo dispositivo non supportato per il reporting ZCL")
    if not zha_device.available:
        raise ValueError("Dispositivo non disponibile: risvegliare il dispositivo a batteria e riprovare")

    zigpy_device = zha_device.device
    endpoint = zigpy_device.endpoints.get(endpoint_id)
    if endpoint is None:
        raise ValueError("Endpoint non presente sul dispositivo")
    clusters = endpoint.in_clusters if cluster_type == "in" else endpoint.out_clusters
    cluster = clusters.get(cluster_id)
    if cluster is None:
        raise ValueError("Cluster non presente sull'endpoint")
    attr_def = cluster.find_attribute(attribute_id)

    # The zigpy API returns a per-attribute ZCL status. Do not treat a sent
    # request as success unless the device confirms SUCCESS.
    result = await cluster.configure_reporting(
        attr_def, min_interval, max_interval, reportable_change
    )
    status = result.get(attr_def)
    if status is None:
        raise RuntimeError("Il dispositivo non ha restituito lo stato del reporting")
    return {
        "ieee": str(ieee),
        "endpoint_id": endpoint_id,
        "cluster_id": cluster_id,
        "cluster_type": cluster_type,
        "attribute_id": attr_def.id,
        "attribute_name": attr_def.name,
        "min_interval": min_interval,
        "max_interval": max_interval,
        "reportable_change": reportable_change,
        "status": status.name,
        "success": status.name == "SUCCESS",
    }
