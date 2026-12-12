"""Zigbee Control Center backed by ZHA and a persistent local history store."""
import asyncio
import logging
from pathlib import Path
from typing import Any

import probatio

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady

from .scan_manager import ScanManager
from .history_store import ZigbeeHistoryStore
from .dependency_audit import async_run_dependency_audit
from .legacy_cleanup import async_preview_legacy_cleanup, async_apply_legacy_cleanup

DOMAIN = "zigbee_control_center"
PANEL_PATH = "zigbee-control-center-native"
LEGACY_PANEL_PATH = "zigbee-control-center"
ASSET_PREFIX = "/zcc-assets-v0133"
LEGACY_HISTORY_ENTITY = "sensor.zigbee_monitor_inventory"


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
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/dependencies/audit"})
@websocket_api.async_response
async def websocket_dependencies_audit(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Run a read-only audit of ZHA, Monitor and Toolkit dependencies."""
    history_store = _history_store(hass)
    result = await async_run_dependency_audit(hass, history_store)
    try:
        result["legacy_cleanup"] = await async_preview_legacy_cleanup(hass, history_store, audit=result)
    except Exception as err:
        result["legacy_cleanup"] = {
            "read_only": True,
            "scan_complete": False,
            "can_apply": False,
            "nothing_to_do": False,
            "blockers": [f"Anteprima pulizia non disponibile: {err}"],
        }
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/legacy/cleanup/preview"})
@websocket_api.async_response
async def websocket_legacy_cleanup_preview(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return a read-only plan for reversible legacy cleanup."""
    try:
        result = await async_preview_legacy_cleanup(hass, _history_store(hass))
    except Exception as err:
        connection.send_error(msg["id"], websocket_api.ERR_INVALID_FORMAT, str(err))
        return
    connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/legacy/cleanup/apply", probatio.Required("confirm"): bool, probatio.Required("plan_token"): str})
@websocket_api.async_response
async def websocket_legacy_cleanup_apply(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Apply a freshly revalidated reversible cleanup plan."""
    try:
        if msg["confirm"] is not True:
            raise ValueError("Conferma esplicita necessaria")
        async with hass.data[DOMAIN]["cleanup_lock"]:
            result = await async_apply_legacy_cleanup(hass, _history_store(hass), msg["plan_token"])
    except (ValueError, OSError) as err:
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
@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/scan/configure", probatio.Required("enabled"): bool, probatio.Required("minutes"): int})
@websocket_api.async_response
async def websocket_scan_configure(hass, connection, msg):
    try:
        manager = hass.data[DOMAIN]["scan_manager"]
        entry = hass.data[DOMAIN]["entry"]
        await manager.configure(msg["enabled"], msg["minutes"])
        hass.config_entries.async_update_entry(entry, options={**entry.options, "auto_scan": msg["enabled"], "scan_minutes": msg["minutes"]})
        connection.send_result(msg["id"], manager.snapshot())
    except Exception as exc:
        connection.send_error(msg["id"], "scan_config_error", str(exc))


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Register the panel and initialize independent persistent history."""
    domain_data = hass.data.setdefault(DOMAIN, {})
    domain_data.setdefault("history_lock", asyncio.Lock())
    domain_data.setdefault("cleanup_lock", asyncio.Lock())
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
    try:
        await manager.configure(entry.options.get("auto_scan", False), entry.options.get("scan_minutes", 60))
    except Exception as exc:
        manager.schedule_error = str(exc)
        logging.getLogger(__name__).warning("Scansione automatica non avviata: %s", exc)

    if not domain_data.get("websocket_registered"):
        websocket_api.async_register_command(hass, websocket_scan_configure)
        websocket_api.async_register_command(hass, websocket_scan_start)
        websocket_api.async_register_command(hass, websocket_scan_status)
        websocket_api.async_register_command(hass, websocket_scan_cancel)
        websocket_api.async_register_command(hass, websocket_history_get)
        websocket_api.async_register_command(hass, websocket_history_migrate)
        websocket_api.async_register_command(hass, websocket_history_append)
        websocket_api.async_register_command(hass, websocket_dependencies_audit)
        websocket_api.async_register_command(hass, websocket_legacy_cleanup_preview)
        websocket_api.async_register_command(hass, websocket_legacy_cleanup_apply)
        domain_data["websocket_registered"] = True

    if not domain_data.get("static_v0120"):
        folder = Path(__file__).parent / "frontend"
        assets = [
            "panel.js", "zcc-inventory.js", "zha-adapter.js", "cc-ui.js",
            "cc-lit-runtime.js", "cc-lit-advanced.js",
        ]
        await hass.http.async_register_static_paths([
            StaticPathConfig(f"{ASSET_PREFIX}/{name}", str(folder / name), False)
            for name in assets
        ])
        domain_data["static_v0120"] = True

    # Remove both known previous routes before registering the single canonical panel.
    frontend.async_remove_panel(hass, LEGACY_PANEL_PATH)
    frontend.async_remove_panel(hass, PANEL_PATH)

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PATH,
        webcomponent_name="zcc-panel-v0133",
        sidebar_title="Zigbee Control Center",
        sidebar_icon="mdi:zigbee",
        module_url=f"{ASSET_PREFIX}/panel.js",
        require_admin=True,
        config={},
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    await hass.data[DOMAIN]["scan_manager"].close()
    frontend.async_remove_panel(hass, PANEL_PATH)
    frontend.async_remove_panel(hass, LEGACY_PANEL_PATH)
    return True
