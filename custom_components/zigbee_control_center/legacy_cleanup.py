"""Conservative, explicit legacy cleanup via HA registries; no raw registry writes."""
from __future__ import annotations

import hashlib
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from homeassistant.helpers import entity_registry as er

from .dependency_audit import DOMAIN, LEGACY_ENTITY_IDS, LEGACY_CARD_FILES, async_run_dependency_audit

# Restrict cleanup to the original providers. A different integration could reuse an ID.
EXPECTED_PLATFORM = {
    "sensor.zigbee_monitor_inventory": "command_line",
    "input_boolean.zigbee_auto_scan": "input_boolean",
    "input_number.zigbee_scan_interval": "input_number",
    "script.zigbee_monitor_scan": "script",
    "automation.zigbee_monitor_scansione_periodica": "automation",
}


def _json_value(value: Any) -> Any:
    if isinstance(value, dict) or hasattr(value, "items"):
        return {str(k): _json_value(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set, frozenset)):
        return [_json_value(v) for v in value]
    try:
        json.dumps(value, allow_nan=False)
        return value
    except (TypeError, ValueError):
        return str(value) if value is not None else None


def _registry_entry_snapshot(entry: Any) -> dict[str, Any]:
    fields = (
        "id", "entity_id", "unique_id", "platform", "config_entry_id", "device_id",
        "area_id", "disabled_by", "entity_category", "has_entity_name", "hidden_by",
        "icon", "name", "original_name", "original_icon", "options", "translation_key",
        "unit_of_measurement", "capabilities", "supported_features", "aliases", "labels",
    )
    return {field: _json_value(getattr(entry, field, None)) for field in fields}


def _entry_data_without_legacy_pointer(hass: Any) -> int:
    changed = 0
    for entry in hass.config_entries.async_entries(DOMAIN):
        data, options = dict(entry.data), dict(entry.options)
        had = False
        for values in (data, options):
            if values.get("inventory_entity") in LEGACY_ENTITY_IDS:
                values.pop("inventory_entity", None)
                had = True
        if had:
            hass.config_entries.async_update_entry(entry, data=data, options=options)
            changed += 1
    return changed


def _state_details(hass: Any, entity_id: str) -> dict[str, Any]:
    state = hass.states.get(entity_id)
    value = getattr(state, "state", None) if state is not None else None
    restored = bool(state is not None and getattr(state, "attributes", {}).get("restored") is True)
    return {"state_present": state is not None, "state": value, "restored": restored,
            "placeholder": value == "unavailable" and restored}


def _entity_plan(hass: Any, entity_id: str, registry_entry: Any, references: list,
                 migration_complete: bool, scan_complete: bool) -> dict[str, Any]:
    runtime = _state_details(hass, entity_id)
    platform = getattr(registry_entry, "platform", None)
    owner_id = getattr(registry_entry, "config_entry_id", None)
    owner = next((e for e in hass.config_entries.async_entries()
                  if owner_id and getattr(e, "entry_id", None) == owner_id), None)
    details = {"entity_id": entity_id, **runtime, "platform": platform,
               "owner_domain": getattr(owner, "domain", None), "references": references[:50]}
    if registry_entry is None and not runtime["state_present"]:
        status, reason = "absent", "Nessun record né stato."
    elif not migration_complete or not scan_complete:
        status, reason = "blocked", "Migrazione o audit non completati."
    elif references:
        status, reason = "blocked", f"Riferimenti operativi: {len(references)}. Verificare i percorsi indicati."
    elif registry_entry is None:
        status, reason = "blocked", "Stato senza registro: individuare il provider attivo prima della rimozione."
    elif runtime["state_present"] and not runtime["placeholder"]:
        status, reason = "blocked", "Stato reale o non classificabile: disattivare/rimuovere il provider tramite Home Assistant, non lo stato."
    elif platform != EXPECTED_PLATFORM[entity_id] or owner is not None or getattr(registry_entry, "device_id", None):
        status, reason = "blocked", "Provider diverso, config entry ancora presente o dispositivo associato: verifica manuale."
    else:
        status = "removable"
        reason = ("Segnaposto unavailable/restored del registro, senza provider configurato o riferimenti rilevati."
                  if runtime["placeholder"] else "Record orfano senza stato, provider configurato o riferimenti rilevati.")
    return {**details, "status": status, "reason": reason}


def _folder_status(root: Path) -> dict:
    paths = {"monitor": root / "zigbee_monitor", "toolkit": root / "custom_components/zha_toolkit"}
    return {key: {"present": path.is_dir(), "symlink": path.is_symlink()} for key, path in paths.items()}


def _plan_token(plan: dict) -> str:
    # Compare actionable and blocking fields, not time or unrelated inventory counters.
    fields = {k: plan[k] for k in ("entities", "archive_monitor", "archive_toolkit", "archive_cards", "blockers", "stale_config_pointer", "scan_complete", "migration_complete")}
    return hashlib.sha256(json.dumps(fields, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


async def async_preview_legacy_cleanup(hass: Any, history_store: Any, audit: dict[str, Any] | None = None) -> dict[str, Any]:
    if audit is None:
        audit = await async_run_dependency_audit(hass, history_store)
    history = await history_store.async_get()
    migration_complete = history.get("meta", {}).get("legacy_import", {}).get("status") == "completed"
    scan_complete = audit.get("assessment", {}).get("scan_complete") is True
    external = audit.get("external_references", {})
    refs = {entity_id: list(external.get("legacy_entity_references", {}).get(entity_id, {}).get("references", [])) for entity_id in LEGACY_ENTITY_IDS}
    registry = er.async_get(hass)
    entities = [_entity_plan(hass, entity_id, registry.entities.get(entity_id), refs[entity_id], migration_complete, scan_complete) for entity_id in LEGACY_ENTITY_IDS]
    blocked = [item for item in entities if item["status"] == "blocked"]
    runtime = audit.get("runtime", {})
    domains = runtime.get("config_entry_domains", [])
    monitor_active = bool(runtime.get("zigbee_monitor_loaded") or "zigbee_monitor" in domains or any(item["state_present"] and not item["placeholder"] for item in entities))
    toolkit_running = bool(runtime.get("zha_toolkit_loaded") or runtime.get("zha_toolkit_services"))
    toolkit_configured = "zha_toolkit" in domains
    monitor_refs = external.get("zigbee_monitor", {}).get("count", 0)
    toolkit_refs = external.get("zha_toolkit", {}).get("count", 0)
    cards = external.get("legacy_cards", {})
    card_block = bool(cards.get("unresolved") or cards.get("consumer_count"))
    root = Path(hass.config.config_dir)
    folders = await hass.async_add_executor_job(_folder_status, root)
    safe = scan_complete and migration_complete
    archive_cards = list(cards.get("present", [])) if safe and cards.get("archive_candidate") else []
    archive_monitor = bool(safe and folders["monitor"]["present"] and not folders["monitor"]["symlink"] and not monitor_active and not monitor_refs and not card_block and not blocked)
    archive_toolkit = bool(safe and folders["toolkit"]["present"] and not folders["toolkit"]["symlink"] and not toolkit_running and not toolkit_configured and not toolkit_refs)
    stale_pointer = any(entry.data.get("inventory_entity") in LEGACY_ENTITY_IDS or entry.options.get("inventory_entity") in LEGACY_ENTITY_IDS for entry in hass.config_entries.async_entries(DOMAIN))
    removable = [item for item in entities if item["status"] == "removable"]
    can_apply = bool(safe and (removable or archive_cards or archive_monitor or archive_toolkit or stale_pointer))
    blockers, guidance = [], []
    if not scan_complete: blockers.append("Audit incompleto: ogni modifica automatica è bloccata.")
    if not migration_complete: blockers.append("Migrazione dello storico non completata.")
    if monitor_refs: blockers.append(f"Riferimenti operativi Zigbee Monitor: {monitor_refs}.")
    if toolkit_refs: blockers.append(f"Riferimenti operativi ZHA Toolkit: {toolkit_refs}.")
    if monitor_active: blockers.append("Monitor o provider legacy ancora attivo.")
    if toolkit_running: blockers.append("ZHA Toolkit ancora caricato o con servizi attivi.")
    if toolkit_configured:
        blockers.append("ZHA Toolkit: config entry ancora registrata; non viene eliminata automaticamente.")
        if not toolkit_running and not toolkit_refs:
            guidance.append("ZHA Toolkit: dopo un backup HA, verificare e rimuovere la voce residua in Impostazioni > Dispositivi e servizi > Integrazioni. Non reinstallare Toolkit solo per rimuoverlo. Se HA rifiuta, lasciare il record e segnalare l'errore.")
    if card_block:
        blockers.append("Una scheda legacy è ancora registrata/utilizzata o non identificabile.")
        guidance.append("Controllare Impostazioni > Dashboard > Risorse e le dashboard indicate. Rimuovere soltanto le risorse/carte Monitor non più usate, poi rieseguire l'analisi.")
    if any(v["symlink"] for v in folders.values()): blockers.append("Cartella legacy collegamento simbolico: archiviazione vietata.")
    if blocked:
        blockers.append(f"Entità legacy non rimovibili: {len(blocked)}.")
        guidance.append("Per ogni entità bloccata controllare stato, provider e riferimenti. Rimuovere la definizione YAML o l'helper/automazione/script tramite HA solo dopo aver verificato che sia obsoleto; non cancellare lo stato a mano.")
    info = external.get("informational_references", [])
    if any(ref.get("classification") == "hacs_metadata" for ref in info):
        guidance.append("I metadati HACS sono informativi: controllare in HACS se Toolkit risulta ancora installato. Non modificare direttamente i file HACS.")
    if can_apply: guidance.insert(0, "Eseguire prima un backup completo Home Assistant. La procedura può applicare solo le azioni sicure, lasciando intatti i blocchi.")
    plan = {
        "generated_at": datetime.now(timezone.utc).isoformat(), "read_only": True, "can_apply": can_apply,
        "nothing_to_do": bool(safe and not can_apply and not blockers), "scan_complete": scan_complete, "migration_complete": migration_complete,
        "entities": entities, "entity_references": refs, "removable_entity_count": len(removable),
        "archive_monitor": archive_monitor, "archive_toolkit": archive_toolkit, "archive_cards": archive_cards,
        "monitor_directory_present": folders["monitor"]["present"], "toolkit_directory_present": folders["toolkit"]["present"],
        "stale_config_pointer": stale_pointer, "legacy_cards": cards, "informational_references": info,
        "legacy_config_entries": runtime.get("legacy_config_entries", []), "blockers": blockers, "guidance": guidance,
        "preservation": "File archiviati, non cancellati; registro modificato solo tramite API HA dopo conferma. Snapshot dei record conservati; per un ripristino esatto del registro serve il backup HA. Nessuna modifica alla rete, ai dispositivi o allo storico ZHA."
    }
    plan["plan_token"] = _plan_token(plan)
    return plan


def _write_private_json(path: Path, payload: dict) -> None:
    # Journal before changes; never expose raw config-entry data in WebSocket response.
    temp = path.with_suffix(".tmp")
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        json.dump(payload, file, ensure_ascii=False, indent=2)
        file.flush(); os.fsync(file.fileno())
    os.replace(temp, path)


def _stage_archive(root: Path, quarantine: Path, paths: list[str], journal: dict) -> list[dict]:
    quarantine.mkdir(parents=True, mode=0o700, exist_ok=False)
    _write_private_json(quarantine / "cleanup_plan.json", journal)
    moved = []
    try:
        for rel in paths:
            if rel not in (*LEGACY_CARD_FILES, "zigbee_monitor", "custom_components/zha_toolkit"):
                raise ValueError("Percorso fuori allowlist")
            source = root / rel
            # Refuse symlinks in path or targets outside the config root.
            if source.is_symlink() or source.resolve() != source.absolute() or not source.exists():
                raise ValueError(f"Percorso cambiato: {rel}")
            dest = quarantine / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            if dest.exists(): raise FileExistsError(str(dest))
            os.rename(source, dest)
            moved.append({"source": str(source), "archive": str(dest)})
    except BaseException:
        for item in reversed(moved):
            os.rename(item["archive"], item["source"])
        raise
    return moved


async def async_apply_legacy_cleanup(hass: Any, history_store: Any, plan_token: str | None = None) -> dict[str, Any]:
    """Revalidate the plan and archive approved paths; use only the HA registry API."""
    preview = await async_preview_legacy_cleanup(hass, history_store)
    if not preview.get("can_apply"):
        raise ValueError("Pulizia non autorizzata: " + " ".join(preview.get("blockers", [])))
    if plan_token is not None and preview["plan_token"] != plan_token:
        raise ValueError("L'anteprima è cambiata. Rieseguire Analizza residui e confermare nuovamente.")
    registry = er.async_get(hass)
    ids = [item["entity_id"] for item in preview["entities"] if item["status"] == "removable"]
    def recheck():
        for entity_id in ids:
            current = _entity_plan(hass, entity_id, registry.entities.get(entity_id), preview["entity_references"][entity_id], True, True)
            if current["status"] != "removable":
                raise ValueError(f"Record cambiato durante la pulizia: {entity_id}")
    recheck()
    registry_backup = [_registry_entry_snapshot(registry.entities[entity_id]) for entity_id in ids]
    config_pointer_backup = [{"entry_id": getattr(entry, "entry_id", None), "data_inventory_entity": entry.data.get("inventory_entity"), "options_inventory_entity": entry.options.get("inventory_entity")} for entry in hass.config_entries.async_entries(DOMAIN)]
    root = Path(hass.config.config_dir).resolve()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    quarantine = root / "backup_control_center" / f"legacy_cleanup_{stamp}_{uuid.uuid4().hex[:6]}"
    paths = list(preview["archive_cards"])
    if preview["archive_monitor"]: paths.append("zigbee_monitor")
    if preview["archive_toolkit"]: paths.append("custom_components/zha_toolkit")
    journal = {"plan_token": preview["plan_token"], "planned_archive_paths": paths, "registry_entries": registry_backup, "legacy_pointer_backup": config_pointer_backup}
    moved = await hass.async_add_executor_job(_stage_archive, root, quarantine, paths, journal)
    removed, changed, errors = [], 0, []
    try:
        recheck()
        for entity_id in ids:
            registry.async_remove(entity_id)
            removed.append(entity_id)
        changed = _entry_data_without_legacy_pointer(hass)
    except Exception as exc:
        # Do not fake rollback of a HA registry mutation: retain journal and report partial result.
        errors.append(str(exc))
    report = {"status": "partial" if errors or preview["blockers"] else "completed",
              "completed_at": datetime.now(timezone.utc).isoformat(),
              "removed_entity_registry_entries": removed, "removed_entity_registry_backup": registry_backup,
              "config_entries_cleaned": changed, "archived_directories": moved,
              "remaining_blockers": preview["blockers"], "errors": errors, "backup_directory": str(quarantine),
              "preservation": "File archiviati; snapshot dei record e journal conservati. Il ripristino esatto del registro richiede un backup Home Assistant."}
    await hass.async_add_executor_job(_write_private_json, quarantine / "cleanup_report.json", report)
    return report
