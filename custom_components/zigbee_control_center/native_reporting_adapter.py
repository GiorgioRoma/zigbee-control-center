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

    cluster, attr_def = resolve_attribute(hass, ieee, endpoint_id, cluster_id, cluster_type, attribute_id)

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


def resolve_attribute(hass, ieee, endpoint_id, cluster_id, cluster_type, attribute_id):
    """Resolve a known attribute through the version-pinned ZHA boundary."""
    ensure_reporting_supported_versions()
    if cluster_type not in ("in", "out") or not 1 <= endpoint_id <= 240 or not 0 <= cluster_id <= 65535 or not 0 <= attribute_id <= 65535:
        raise ValueError("Identificativo ZCL non valido")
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
    return cluster, cluster.find_attribute(attribute_id)



def validate_smart_switch(cluster, definition, value):
    """Validate a narrowly scoped Tuya capability against the live ZCL definition."""
    device = cluster.endpoint.device
    if (device.manufacturer, device.model) != ("_TZ3000_m8f3z8ju", "TS000F"):
        raise ValueError("Unsupported smart switch model")
    if cluster.cluster_id != 0xE001 or definition.id != 0xD030 or definition.name != "external_switch_type":
        raise ValueError("Unexpected smart switch attribute")
    expected = {"Toggle": 0, "State": 1, "Momentary": 2}
    if any(int(getattr(definition.type, name, -1)) != code for name, code in expected.items()):
        raise ValueError("Unexpected switch enum mapping")
    if type(value) is not int or value not in expected.values():
        raise ValueError("Invalid smart switch mode")
    return validate_integer_write(definition, value)


async def read_integer_attribute(cluster, definition):
    """Force an over-the-air read; never substitute a cached value."""
    values, failures = await cluster.read_attributes([definition], allow_cache=False, only_cache=False)
    value = values.get(definition)
    if definition in failures or not isinstance(value, int):
        raise ValueError("Lettura radio non riuscita o valore non intero")
    return int(value)


def validate_integer_write(definition, value):
    from zigpy.zcl.foundation import ZCLAttributeAccess
    if not definition.access & ZCLAttributeAccess.Read or not definition.access & (ZCLAttributeAccess.Write | ZCLAttributeAccess.Write_Optional):
        raise ValueError("Attributo non leggibile e scrivibile")
    if type(value) is not int or not -(2**53-1) <= value <= 2**53-1:
        raise ValueError("Valore intero fuori intervallo")
    if not issubclass(definition.type, int):
        raise ValueError("Tipo ZCL non intero")
    converted = definition.type(value)
    if int(converted) != value:
        raise ValueError("Conversione ZCL non esatta")
    return converted


async def write_integer_attribute(cluster, definition, value):
    converted = validate_integer_write(definition, value)
    result = await cluster.write_attributes({definition: converted}, update_cache=False)
    if not result or not result[0] or any(record.status.name != "SUCCESS" for record in result[0]):
        raise RuntimeError("Scrittura ZCL non confermata")
    return await read_integer_attribute(cluster, definition)


async def read_reporting(hass, ieee, endpoint_id, cluster_id, cluster_type, attribute_id):
    """Read the actual device reporting settings; reject ambiguous responses."""
    from zigpy.zcl import foundation
    if cluster_type != "in":
        raise ValueError("Reporting disponibile solo per cluster server")
    cluster, definition = resolve_attribute(hass, ieee, endpoint_id, cluster_id, cluster_type, attribute_id)
    request = foundation.ReadReportingConfigRecord(direction=foundation.ReportingDirection.SendReports, attrid=definition.id)
    response = await cluster.general_command(
        foundation.GeneralCommand.Read_Reporting_Configuration,
        [request], manufacturer=cluster._get_effective_manufacturer_code(definition),
    )
    if not response or not isinstance(response[0], list):
        raise ValueError("Risposta reporting non supportata")
    for record in response[0]:
        config = record.config
        if config.attrid != definition.id or config.direction != foundation.ReportingDirection.SendReports:
            continue
        if record.status != foundation.Status.SUCCESS:
            raise ValueError("Il dispositivo non consente la lettura del reporting")
        if config.datatype != definition.zcl_type:
            raise ValueError("Tipo reporting differente dalla definizione ZCL")
        datatype = foundation.DataType.from_type_id(config.datatype)
        change = getattr(config, "reportable_change", None)
        if datatype.type_class is foundation.Analog:
            if not isinstance(change, int) or not 0 <= change <= 0xFFFFFFFF:
                raise ValueError("Variazione reporting non supportata dall'editor intero")
        else:
            change = 0
        return {"min": int(config.min_interval), "max": int(config.max_interval), "change": int(change)}
    raise ValueError("Configurazione reporting non restituita dal dispositivo")
