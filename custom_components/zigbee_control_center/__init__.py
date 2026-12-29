"""Zigbee Control Center backed by ZHA and a persistent local history store."""
import asyncio
import time
import uuid
import logging
from pathlib import Path
from typing import Any

import probatio

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.exceptions import ConfigEntryNotReady

from .providers import discover_providers
from .z2m_manager import Z2MManager
from .z2m_store import Z2MConfigStore
from .z2m_history import Z2MHistory
from .z2m_topology_history import TopologyHistory
from .z2m_topology import compare_topology
from .scan_manager import ScanManager
from .anomaly_monitor import AnomalyMonitor
from .multiprovider_anomalies import MultiproviderAnomalies
import json
from datetime import timedelta
from homeassistant.helpers.event import async_track_time_interval
from .history_store import ZigbeeHistoryStore
from .native_reporting_adapter import (configure_reporting, read_reporting, resolve_attribute, read_integer_attribute, validate_integer_write, write_integer_attribute)

DOMAIN = "zigbee_control_center"
PANEL_PATH = "zigbee-control-center-native"
LEGACY_PANEL_PATH = "zigbee-control-center"
ASSET_PREFIX = "/zcc-assets-v1101"
LEGACY_HISTORY_ENTITY = "sensor.zigbee_monitor_inventory"


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/providers"})
@websocket_api.async_response
async def websocket_providers(hass, connection, msg):
    """Expose prerequisite status without probing or changing radio networks."""
    result = discover_providers(hass.config_entries)
    data = hass.data.get(DOMAIN, {})
    manager = data.get("z2m_manager")
    result["zigbee2mqtt"]["networks"] = manager.snapshots() if manager else []
    result["zigbee2mqtt"]["startup_error"] = data.get("z2m_startup_error")
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/z2m/networks/get"})
@websocket_api.async_response
async def websocket_z2m_networks_get(hass, connection, msg):
    data = hass.data.get(DOMAIN, {})
    if not data.get("z2m_manager"):
        connection.send_error(msg["id"], "not_ready", "Z2M manager not ready")
        return
    try:
        networks = await data["z2m_store"].load()
    except Exception:
        connection.send_error(msg["id"], "storage_error", "Unable to load network configuration")
        return
    connection.send_result(msg["id"], {
        "networks": [{"network_id": n.network_id, "base_topic": n.base_topic} for n in networks],
        "status": data["z2m_manager"].snapshots(),
        "startup_error": data.get("z2m_startup_error"),
    })


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/z2m/networks/save",
    probatio.Required("networks"): list,
})
@websocket_api.async_response
async def websocket_z2m_networks_save(hass, connection, msg):
    data = hass.data.get(DOMAIN, {})
    manager = data.get("z2m_manager")
    if manager is None:
        connection.send_error(msg["id"], "not_ready", "Z2M manager not ready")
        return
    if msg["networks"] and not hass.config_entries.async_entries("mqtt"):
        connection.send_error(msg["id"], "mqtt_not_configured", "MQTT integration required")
        return
    try:
        snapshots = await manager.replace(msg["networks"], data["z2m_store"])
    except ValueError:
        connection.send_error(msg["id"], "invalid_configuration", "Invalid network configuration")
        return
    except Exception:
        connection.send_error(msg["id"], "update_failed", "Unable to update network configuration")
        return
    data["z2m_startup_error"] = None
    connection.send_result(msg["id"], {"status": snapshots})


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/z2m/networks/status"})
@websocket_api.async_response
async def websocket_z2m_networks_status(hass, connection, msg):
    data = hass.data.get(DOMAIN, {})
    manager = data.get("z2m_manager")
    if manager is None:
        connection.send_error(msg["id"], "not_ready", "Z2M manager not ready")
        return
    connection.send_result(msg["id"], {"status": manager.snapshots(),
                                      "startup_error": data.get("z2m_startup_error")})


def _history_store(hass: HomeAssistant) -> ZigbeeHistoryStore:
    return hass.data[DOMAIN]["history_store"]


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/history/get"})
@websocket_api.async_response
async def websocket_history_get(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return locally stored LQI history."""
    connection.send_result(msg["id"], await _history_store(hass).async_get())


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/history/migrate"})
@websocket_api.async_response
async def websocket_history_migrate(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Perform/retry the one-time import from the old monitor sensor."""
    entity_id = hass.data[DOMAIN].get("legacy_entity_id", LEGACY_HISTORY_ENTITY)
    async with hass.data[DOMAIN]["history_lock"]:
        result = await _history_store(hass).async_migrate_legacy(entity_id)
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/history/append",
        probatio.Required("timestamp"): float,
        probatio.Required("devices"): list,
    }
)
@websocket_api.async_response
async def websocket_history_append(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Persist a manually requested cached ZHA snapshot, not a radio scan result."""
    try:
        if hass.data[DOMAIN]["scan_manager"].snapshot().get("active"):
            raise ValueError("Attendere la fine della scansione prima di salvare un campione cache")
        async with hass.data[DOMAIN]["history_lock"]:
            result = await _history_store(hass).async_append(msg["timestamp"], msg["devices"], source="zha_cache_manual")
    except ValueError as err:
        connection.send_error(msg["id"], websocket_api.ERR_INVALID_FORMAT, str(err))
        return
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/scan/start", probatio.Required("diagnostic"): bool})
@websocket_api.async_response
async def websocket_scan_start(hass, connection, msg):
    try:
        if "zha" not in hass.config.components:
            raise RuntimeError("ZHA non disponibile")
        result = hass.data[DOMAIN]["scan_manager"].start(msg["diagnostic"])
        connection.send_result(msg["id"], result)
    except Exception as exc:
        connection.send_error(msg["id"], "scan_unavailable", str(exc))


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/scan/status"})
@websocket_api.async_response
async def websocket_scan_status(hass, connection, msg):
    connection.send_result(msg["id"], hass.data[DOMAIN]["scan_manager"].snapshot())


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/scan/cancel", probatio.Required("job_id"): str})
@websocket_api.async_response
async def websocket_scan_cancel(hass, connection, msg):
    try:
        connection.send_result(msg["id"], await hass.data[DOMAIN]["scan_manager"].cancel(msg["job_id"]))
    except RuntimeError as exc:
        connection.send_error(msg["id"], "scan_changed", str(exc))


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/configure_reporting",
    probatio.Required("ieee"): str,
    probatio.Required("endpoint_id"): int,
    probatio.Required("cluster_id"): int,
    probatio.Required("cluster_type"): str,
    probatio.Required("attribute_id"): int,
    probatio.Required("min_interval"): int,
    probatio.Required("max_interval"): int,
    probatio.Required("reportable_change"): int,
    probatio.Required("confirm"): bool,
    probatio.Optional("restore_id"): str,
})
@websocket_api.async_response
async def websocket_configure_reporting(hass, connection, msg):
    """Apply reporting and verify the actual settings, not merely the ACK."""
    event = None
    journal = configuration_journal(hass)
    lock = hass.data[DOMAIN].setdefault("configuration_write_lock", asyncio.Lock())
    try:
        if not msg["confirm"]:
            raise ValueError("Explicit confirmation required")
        async with lock:
            address = {key: msg[key] for key in ("ieee", "endpoint_id", "cluster_id", "cluster_type", "attribute_id")}
            requested = {"min":msg["min_interval"],"max":msg["max_interval"],"change":msg["reportable_change"]}
            restore_id = msg.get("restore_id")
            try:
                before = await read_reporting(hass, **address)
            except Exception:
                if restore_id:
                    raise
                before = None
            if restore_id:
                source = next((r for r in await journal.list() if r["id"] == restore_id), None)
                if not source or source.get("kind") != "reporting" or source.get("status") != "reporting_verified" or any(source.get(k) != v for k,v in address.items()) or source.get("before") != requested or source.get("after") != before:
                    raise ValueError("Restore refused: reporting settings or identity differ")
            event = dict(id=uuid.uuid4().hex,time=time.time(),kind="reporting",**address,before=before,requested=requested,after=None,status="pending",restore_id=restore_id)
            await journal.put(event)
            result = await configure_reporting(hass, **address, min_interval=requested["min"], max_interval=requested["max"], reportable_change=requested["change"])
            if result.get("success"):
                event["status"] = "acknowledged"
                try:
                    event["after"] = await read_reporting(hass, **address)
                except Exception:
                    pass
                else:
                    event["status"] = "reporting_verified" if event["after"] == requested else "unconfirmed"
            else:
                event["status"] = "unconfirmed"
            await journal.put(event)
            connection.send_result(msg["id"], {**result, "journal_status":event["status"],"before":before,"after":event["after"]})
    except Exception as exc:
        if event is not None:
            event["status"] = "unconfirmed"
            try:
                await journal.put(event)
            except Exception:
                logging.getLogger(__name__).exception("Configuration journal unavailable")
        connection.send_error(msg["id"], "reporting_config_error", str(exc))


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/read_reporting",
    probatio.Required("ieee"): str,
    probatio.Required("endpoint_id"): int,
    probatio.Required("cluster_id"): int,
    probatio.Required("cluster_type"): str,
    probatio.Required("attribute_id"): int,
})
@websocket_api.async_response
async def websocket_read_reporting(hass, connection, msg):
    try:
        async with hass.data[DOMAIN].setdefault("configuration_write_lock", asyncio.Lock()):
            result = await read_reporting(hass, **{k:msg[k] for k in ("ieee","endpoint_id","cluster_id","cluster_type","attribute_id")})
        connection.send_result(msg["id"], result)
    except Exception as exc:
        connection.send_error(msg["id"], "reporting_read_error", str(exc))


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/scan/configure", probatio.Required("enabled"): bool, probatio.Required("minutes"): int})
@websocket_api.async_response
async def websocket_scan_configure(hass, connection, msg):
    try:
        if msg["enabled"] and not hass.config_entries.async_entries("zha"):
            connection.send_error(msg["id"], "scan_unavailable", "ZHA not configured")
            return
        manager = hass.data[DOMAIN]["scan_manager"]
        entry = hass.data[DOMAIN]["entry"]
        await manager.configure(msg["enabled"], msg["minutes"])
        hass.config_entries.async_update_entry(entry, options={**entry.options, "auto_scan": msg["enabled"], "scan_minutes": msg["minutes"]})
        connection.send_result(msg["id"], manager.snapshot())
    except Exception as exc:
        connection.send_error(msg["id"], "scan_config_error", str(exc))


class ConfigurationJournal:
    """Persistent audit trail of operations performed by this integration."""
    def __init__(self, hass):
        self.store = Store(hass, 1, DOMAIN + ".configuration_history", private=True)
        self.lock = asyncio.Lock()

    async def list(self):
        async with self.lock:
            return (await self.store.async_load() or {}).get("records", [])

    async def put(self, row):
        async with self.lock:
            rows = (await self.store.async_load() or {}).get("records", [])
            await self.store.async_save({"records": [dict(row), *[r for r in rows if r["id"] != row["id"]]][:500]})


def configuration_journal(hass):
    return hass.data[DOMAIN]["configuration_journal"]


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/configuration_history"})
@websocket_api.async_response
async def websocket_configuration_history(hass, connection, msg):
    connection.send_result(msg["id"], await configuration_journal(hass).list())


def _configuration_state(hass, entity_id):
    """Only allow writable ZHA configuration-category entities."""
    from homeassistant.helpers import entity_registry as er
    registry = er.async_get(hass)
    entry = registry.async_get(entity_id)
    state = hass.states.get(entity_id)
    if entry is None or entry.platform != "zha" or str(entry.entity_category) not in ("config", "EntityCategory.CONFIG"):
        raise ValueError("Entity is not a ZHA configuration parameter")
    if state is None or state.state in ("unknown", "unavailable"):
        raise ValueError("Configuration entity unavailable")
    return state


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/configuration_entity",
    probatio.Required("entity_id"): str,
    probatio.Required("value"): str,
    probatio.Required("confirm"): bool,
    probatio.Optional("restore_id"): str,
})
@websocket_api.async_response
async def websocket_configuration_entity(hass, connection, msg):
    """Write supported configuration entities and verify HA state."""
    event = None
    journal = configuration_journal(hass)
    lock = hass.data[DOMAIN].setdefault("configuration_write_lock", asyncio.Lock())
    try:
        if not msg["confirm"]:
            raise ValueError("Explicit confirmation required")
        async with lock:
            entity_id = msg["entity_id"]
            state = _configuration_state(hass, entity_id)
            before = state.state
            value = msg["value"]
            domain = entity_id.split(".", 1)[0]
            payload = {"entity_id": entity_id}
            if domain == "number":
                import math
                n = float(value)
                low, high, step = (float(state.attributes[k]) for k in ("min", "max", "step"))
                if not math.isfinite(n) or not low <= n <= high or step <= 0 or abs((n-low)/step-round((n-low)/step)) > 1e-6:
                    raise ValueError("Invalid numeric configuration value")
                service = "set_value"
                payload["value"] = n
            elif domain == "select":
                if value not in state.attributes.get("options", []):
                    raise ValueError("Invalid option")
                service = "select_option"
                payload["option"] = value
            elif domain == "switch" and value in ("on", "off"):
                service = "turn_" + value
            else:
                raise ValueError("Unsupported configuration entity")
            restore_id = msg.get("restore_id")
            if restore_id:
                source = next((r for r in await journal.list() if r["id"] == restore_id), None)
                if not source or source.get("kind") != "entity" or source.get("status") != "state_verified" or source.get("entity_id") != entity_id or source.get("before") != value or source.get("after") != before:
                    raise ValueError("Restore refused: current value differs from recorded state")
            event = dict(id=uuid.uuid4().hex,time=time.time(),kind="entity",entity_id=entity_id,name=state.name,before=before,requested=value,after=None,status="pending",restore_id=restore_id)
            await journal.put(event)
            await hass.services.async_call(domain, service, payload, blocking=True)
            for _ in range(10):
                await asyncio.sleep(.5)
                current = hass.states.get(entity_id)
                actual = current.state if current else None
                event["after"] = actual
                try:
                    matched = float(actual) == float(value) if domain == "number" else actual == value
                except (TypeError, ValueError):
                    matched = False
                if matched:
                    event["status"] = "state_verified"
                    break
            if event["status"] != "state_verified":
                event["status"] = "unconfirmed"
            await journal.put(event)
            connection.send_result(msg["id"], event)
    except Exception as exc:
        if event is not None:
            event["status"] = "unconfirmed"
            try:
                await journal.put(event)
            except Exception:
                logging.getLogger(__name__).exception("Configuration journal unavailable")
        connection.send_error(msg["id"], "configuration_error", str(exc))


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/configuration_attribute",
    probatio.Required("ieee"): str,
    probatio.Required("endpoint_id"): int,
    probatio.Required("cluster_id"): int,
    probatio.Required("cluster_type"): str,
    probatio.Required("attribute_id"): int,
    probatio.Required("value"): int,
    probatio.Required("confirm"): bool,
    probatio.Optional("restore_id"): str,
})
@websocket_api.async_response
async def websocket_configuration_attribute(hass, connection, msg):
    """Record the real previous radio value before any write."""
    event = None
    journal = configuration_journal(hass)
    lock = hass.data[DOMAIN].setdefault("configuration_write_lock", asyncio.Lock())
    try:
        if not msg["confirm"]:
            raise ValueError("Explicit confirmation required")
        async with lock:
            address = {key: msg[key] for key in ("ieee", "endpoint_id", "cluster_id", "cluster_type", "attribute_id")}
            cluster, definition = resolve_attribute(hass, **address)
            value = msg["value"]
            validate_integer_write(definition, value)
            before = await read_integer_attribute(cluster, definition)
            validate_integer_write(definition, before)
            restore_id = msg.get("restore_id")
            if restore_id:
                source = next((r for r in await journal.list() if r["id"] == restore_id), None)
                if not source or source.get("kind") != "attribute" or source.get("status") != "radio_verified" or any(source.get(k) != v for k,v in address.items()) or source.get("before") != value or source.get("after") != before:
                    raise ValueError("Restore refused: attribute identity or current radio value differs")
            event = dict(id=uuid.uuid4().hex,time=time.time(),kind="attribute",**address,name=definition.name,before=before,requested=value,after=None,status="pending",restore_id=restore_id)
            await journal.put(event)
            event["after"] = await write_integer_attribute(cluster, definition, value)
            event["status"] = "radio_verified" if event["after"] == value else "unconfirmed"
            await journal.put(event)
            connection.send_result(msg["id"], event)
    except Exception as exc:
        if event is not None:
            event["status"] = "unconfirmed"
            try:
                await journal.put(event)
            except Exception:
                logging.getLogger(__name__).exception("Configuration journal unavailable")
        connection.send_error(msg["id"], "configuration_error", str(exc))


async def collect_anomalies(hass):
    from homeassistant.helpers import entity_registry as er
    registry=er.async_get(hass)
    entries=[e for e in registry.entities.values() if e.platform=="zha" and not e.disabled_by]
    # Battery sensors and unavailable entities, not a radio-level device count.
    batteries=set()
    unavailable=set()
    for entry in entries:
        state=hass.states.get(entry.entity_id)
        if state is None:
            continue
        if state.state=="unavailable" and entry.device_id:
            unavailable.add(entry.device_id)
        if state.attributes.get("device_class")=="battery" and entry.device_id:
            try:
                if 0<=float(state.state)<=20:
                    batteries.add(entry.device_id)
            except (TypeError,ValueError):
                pass
    journal=await configuration_journal(hass).list()
    manager=hass.data[DOMAIN]["scan_manager"]
    return {
        "zha_unavailable_entities":len(unavailable) if entries else None,
        "battery_low":len(batteries) if entries else None,
        "scan_failed":int(manager.state.get("status")=="failed") if not manager.snapshot()["active"] else None,
        "configuration_unconfirmed":sum(r.get("status")=="unconfirmed" and time.time()-r.get("time",0)<86400 for r in journal),
    }


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"):f"{DOMAIN}/anomalies",probatio.Optional("enabled"):bool,probatio.Optional("notify"):bool})
@websocket_api.async_response
async def websocket_anomalies(hass,connection,msg):
    monitor=hass.data.get(DOMAIN,{}).get("anomaly_monitor")
    if monitor is None or monitor.closed:
        return connection.send_error(msg["id"],"unavailable","Integration unavailable")
    try:
        if "enabled" in msg or "notify" in msg:
            await monitor.configure(msg.get("enabled",monitor.enabled),msg.get("notify",monitor.notify))
        connection.send_result(msg["id"],monitor.snapshot())
    except Exception as exc:
        connection.send_error(msg["id"],"anomaly_error",str(exc))


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/multiprovider/anomalies", probatio.Optional("notify"): bool})
@websocket_api.async_response
async def websocket_multiprovider_anomalies(hass, connection, msg):
    monitor = hass.data.get(DOMAIN, {}).get("multiprovider_anomalies")
    if monitor is None:
        connection.send_error(msg["id"], "not_ready", "Multiprovider anomaly monitor unavailable")
        return
    if "notify" in msg:
        await monitor.configure_notifications(msg["notify"])
    snapshot = monitor.snapshot()
    connection.send_result(msg["id"], {
        "active": snapshot["active"], "history": snapshot["history"],
        "pending": snapshot["pending"], "notify": snapshot["notify"],
    })


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/z2m/history"})
@websocket_api.async_response
async def websocket_z2m_history(hass, connection, msg):
    history = hass.data.get(DOMAIN, {}).get("z2m_history")
    if history is None:
        connection.send_error(msg["id"], "not_ready", "Telemetry history unavailable")
        return
    connection.send_result(msg["id"], {"rows": history.snapshot(), "limit": history.LIMIT})


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/z2m/topology"})
@websocket_api.async_response
async def websocket_z2m_topology(hass, connection, msg):
    manager = hass.data.get(DOMAIN, {}).get("z2m_manager")
    if manager is None:
        connection.send_error(msg["id"], "not_ready", "Z2M manager unavailable")
        return
    connection.send_result(msg["id"], {"networks": manager.topology_snapshots()})


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/z2m/topology/scan",
    probatio.Required("network_id"): str,
})
@websocket_api.async_response
async def websocket_z2m_topology_scan(hass, connection, msg):
    manager = hass.data.get(DOMAIN, {}).get("z2m_manager")
    if manager is None:
        connection.send_error(msg["id"], "not_ready", "Z2M manager unavailable")
        return
    try:
        result = await manager.request_topology(msg["network_id"])
        archive = hass.data.get(DOMAIN, {}).get("z2m_topology_history")
        if archive is not None:
            try:
                await archive.append(result)
            except Exception:
                logging.getLogger(__name__).warning("Topology archive save failed")
    except TimeoutError:
        connection.send_error(msg["id"], "scan_timeout", "Network map request timed out")
    except RuntimeError:
        connection.send_error(msg["id"], "scan_unavailable", "Network unavailable, busy or cooling down")
    except ValueError:
        connection.send_error(msg["id"], "invalid_map", "Unknown network or invalid map response")
    except Exception:
        connection.send_error(msg["id"], "scan_failed", "Network map request failed")
    else:
        connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({
    probatio.Required("type"): f"{DOMAIN}/z2m/topology/history",
    probatio.Required("network_id"): str,
})
@websocket_api.async_response
async def websocket_z2m_topology_history(hass, connection, msg):
    archive = hass.data.get(DOMAIN, {}).get("z2m_topology_history")
    if archive is None:
        connection.send_error(msg["id"], "not_ready", "Topology archive unavailable")
        return
    maps = archive.snapshot(msg["network_id"])
    connection.send_result(msg["id"], {"maps": maps, "limit": archive.LIMIT,
        "comparison": compare_topology(maps[-2], maps[-1]) if len(maps) >= 2 else None})


async def collect_multiprovider_samples(hass, manager):
    """Use only distinct, non-retained recent MQTT samples and ZHA battery states."""
    from homeassistant.helpers import entity_registry as er
    observations = {}
    def add(provider, network, device, kind, sample, present):
        key = json.dumps([provider, network, device, kind], separators=(",", ":"))
        observations[key] = (sample, present)
    for network in manager.snapshots():
        for device in network.get("devices") or []:
            for field, kind, predicate in (
                ("battery", "low_battery", lambda v: v <= 20),
                ("link_quality", "low_lqi", lambda v: v < 80),
                ("availability", "reported_offline", lambda v: v == "offline"),
            ):
                meta = device.get("telemetry_metadata", {}).get(field, {})
                fresh = device.get("telemetry_freshness", {}).get(field, {}).get("status")
                value = device.get(field)
                if fresh == "recent" and meta.get("retained") is False and value is not None:
                    add("zigbee2mqtt", network["network_id"], device["device_id"], kind, meta["received_at"], predicate(value))
    for entity in er.async_get(hass).entities.values():
        if entity.platform != "zha" or entity.disabled_by:
            continue
        state = hass.states.get(entity.entity_id)
        if state is None or state.attributes.get("device_class") != "battery":
            continue
        try:
            value = float(state.state)
        except (ValueError, TypeError):
            continue
        if 0 <= value <= 100:
            add("zha", "default", entity.entity_id, "low_battery", state.last_updated.timestamp(), value <= 20)
    return observations


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Register the panel and initialize independent persistent history."""
    domain_data = hass.data.setdefault(DOMAIN, {})
    domain_data.setdefault("history_lock", asyncio.Lock())
    domain_data.setdefault("configuration_journal", ConfigurationJournal(hass))
    history_store = domain_data.get("history_store")
    if history_store is None:
        history_store = domain_data["history_store"] = ZigbeeHistoryStore(hass)
    await history_store.async_load()
    domain_data["legacy_entity_id"] = entry.data.get("inventory_entity", LEGACY_HISTORY_ENTITY)
    # Import old samples once. The legacy sensor is not used for live inventory.
    await history_store.async_migrate_legacy(domain_data["legacy_entity_id"])

    manager = domain_data["scan_manager"] = ScanManager(hass, history_store, domain_data["history_lock"])
    await manager.load_journal()
    domain_data["entry"] = entry
    monitor=domain_data["anomaly_monitor"]=AnomalyMonitor(hass,DOMAIN,lambda:collect_anomalies(hass))
    await monitor.load()
    entry.async_on_unload(async_track_time_interval(hass,monitor.tick,timedelta(minutes=5)))
    try:
        await manager.configure(bool(hass.config_entries.async_entries("zha")) and entry.options.get("auto_scan", False), entry.options.get("scan_minutes", 60))
    except Exception as exc:
        manager.schedule_error = str(exc)
        logging.getLogger(__name__).warning("Scansione automatica non avviata: %s", exc)

    if not domain_data.get("websocket_registered"):
        websocket_api.async_register_command(hass, websocket_providers)
        websocket_api.async_register_command(hass, websocket_z2m_networks_get)
        websocket_api.async_register_command(hass, websocket_z2m_networks_save)
        websocket_api.async_register_command(hass, websocket_z2m_networks_status)
        websocket_api.async_register_command(hass, websocket_anomalies)
        websocket_api.async_register_command(hass, websocket_multiprovider_anomalies)
        websocket_api.async_register_command(hass, websocket_z2m_history)
        websocket_api.async_register_command(hass, websocket_z2m_topology)
        websocket_api.async_register_command(hass, websocket_z2m_topology_scan)
        websocket_api.async_register_command(hass, websocket_z2m_topology_history)
        websocket_api.async_register_command(hass, websocket_scan_configure)
        websocket_api.async_register_command(hass, websocket_configure_reporting)
        websocket_api.async_register_command(hass, websocket_read_reporting)
        websocket_api.async_register_command(hass, websocket_configuration_history)
        websocket_api.async_register_command(hass, websocket_configuration_entity)
        websocket_api.async_register_command(hass, websocket_configuration_attribute)
        websocket_api.async_register_command(hass, websocket_scan_start)
        websocket_api.async_register_command(hass, websocket_scan_status)
        websocket_api.async_register_command(hass, websocket_scan_cancel)
        websocket_api.async_register_command(hass, websocket_history_get)
        websocket_api.async_register_command(hass, websocket_history_migrate)
        websocket_api.async_register_command(hass, websocket_history_append)
        domain_data["websocket_registered"] = True

    if not domain_data.get("static_v1101"):
        folder = Path(__file__).parent / "frontend"
        assets = [
            "panel.js", "zcc-inventory.js", "zha-adapter.js", "cc-ui.js",
            "cc-lit-runtime.js", "cc-lit-advanced.js", "cc-support.js", "cc-localization.js",
        ]
        await hass.http.async_register_static_paths([
            StaticPathConfig(f"{ASSET_PREFIX}/{name}", str(folder / name), False)
            for name in assets
        ])
        domain_data["static_v1101"] = True

    # Remove both known previous routes before registering the single canonical panel.
    frontend.async_remove_panel(hass, LEGACY_PANEL_PATH)
    frontend.async_remove_panel(hass, PANEL_PATH)

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PATH,
        webcomponent_name="zcc-panel-v1101",
        sidebar_title="Zigbee Control Center",
        sidebar_icon="mdi:zigbee",
        module_url=f"{ASSET_PREFIX}/panel.js",
        require_admin=True,
        config={},
    )
    z2m_manager = domain_data["z2m_manager"] = Z2MManager(hass)
    domain_data["z2m_store"] = Z2MConfigStore(hass)
    domain_data["z2m_startup_error"] = None
    try:
        networks = await domain_data["z2m_store"].load()
        if networks and not hass.config_entries.async_entries("mqtt"):
            domain_data["z2m_startup_error"] = "mqtt_not_configured"
        else:
            for network in networks:
                await z2m_manager.add(network.network_id, network.base_topic)
    except Exception:
        await z2m_manager.close()
        domain_data["z2m_startup_error"] = "network_start_failed"
        logging.getLogger(__name__).warning("Zigbee2MQTT network startup failed")
    topology_history = TopologyHistory(hass)
    try:
        await topology_history.load()
    except Exception:
        logging.getLogger(__name__).warning("Topology archive unavailable")
    else:
        domain_data["z2m_topology_history"] = topology_history
    telemetry_history = Z2MHistory(hass)
    try:
        await telemetry_history.load()
    except Exception:
        logging.getLogger(__name__).warning("Zigbee2MQTT history storage unavailable")
    else:
        domain_data["z2m_history"] = telemetry_history
        async def tick_z2m_history(*_):
            if domain_data.get("z2m_history") is not telemetry_history:
                return
            try:
                await telemetry_history.collect(z2m_manager.snapshots(), time.time())
            except Exception:
                logging.getLogger(__name__).warning("Zigbee2MQTT history collection failed")
        entry.async_on_unload(async_track_time_interval(hass, tick_z2m_history, timedelta(minutes=5)))
    persistent = MultiproviderAnomalies(hass)
    try:
        await persistent.load()
    except Exception:
        logging.getLogger(__name__).warning("Multiprovider anomaly storage unavailable")
    else:
        domain_data["multiprovider_anomalies"] = persistent
        async def tick_multiprovider(*_):
            if domain_data.get("multiprovider_anomalies") is not persistent:
                return
            try:
                async def notify_transition(event):
                    import hashlib
                    notification_id = DOMAIN + "_multi_" + hashlib.sha256(event["key"].encode()).hexdigest()[:24]
                    if event["state"] == "resolved":
                        await hass.services.async_call("persistent_notification", "dismiss", {"notification_id": notification_id}, blocking=True)
                    else:
                        await hass.services.async_call("persistent_notification", "create", {
                            "notification_id": notification_id,
                            "title": "Zigbee Control Center",
                            "message": event["key"] + ": confirmed observation",
                        }, blocking=True)
                await persistent.observe(await collect_multiprovider_samples(hass, z2m_manager), time.time(), notify_transition)
            except Exception:
                logging.getLogger(__name__).warning("Multiprovider anomaly collection failed")
        entry.async_on_unload(async_track_time_interval(hass, tick_multiprovider, timedelta(minutes=5)))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    topology_history = hass.data[DOMAIN].pop("z2m_topology_history", None)
    if topology_history is not None:
        async with topology_history.lock:
            pass
    telemetry_history = hass.data[DOMAIN].pop("z2m_history", None)
    if telemetry_history is not None:
        async with telemetry_history.lock:
            pass
    persistent = hass.data[DOMAIN].pop("multiprovider_anomalies", None)
    if persistent is not None:
        async with persistent.lock:
            pass
    z2m_manager = hass.data[DOMAIN].pop("z2m_manager", None)
    if z2m_manager is not None:
        await z2m_manager.close()
    await hass.data[DOMAIN]["anomaly_monitor"].close()
    await hass.data[DOMAIN]["scan_manager"].close()
    frontend.async_remove_panel(hass, PANEL_PATH)
    frontend.async_remove_panel(hass, LEGACY_PANEL_PATH)
    return True
