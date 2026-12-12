"""Read-only dependency and legacy-reference audit for Zigbee Control Center."""
from __future__ import annotations

import json
from importlib.metadata import version, requires, PackageNotFoundError
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

DOMAIN = "zigbee_control_center"
MAX_FILE_BYTES = 512 * 1024
MAX_FILES = 12000
MAX_MATCHES_PER_KIND = 500
CHUNK_BYTES = 64 * 1024
MAX_LINE_BUFFER = 256 * 1024
OVERLAP_BYTES = 256
SCAN_SUFFIXES = {
    ".yaml", ".yml", ".py", ".json", ".js", ".sh", ".jinja", ".jinja2",
    ".conf", ".toml", ".html", ".htm", ".ts", ".mjs", ".jinja", ".txt",
}
EXCLUDED_DIRS = {".git", "__pycache__", "deps", "backups", "backup", "tts", "media"}
EXCLUDED_BASENAMES = {"secrets.yaml", "secrets.yml", ".env", ".env.local"}
EXCLUDED_STORAGE_FILES = {
    "auth", "auth_provider.homeassistant", "core.entity_registry",
    "core.restore_state", "core.device_registry", "core.config_entries",
}
LEGACY_ENTITY_IDS = (
    "sensor.zigbee_monitor_inventory",
    "input_boolean.zigbee_auto_scan",
    "input_number.zigbee_scan_interval",
    "script.zigbee_monitor_scan",
    "automation.zigbee_monitor_scansione_periodica",
)
# Known data stores are not executable consumers. Retain their matches in the report.
INFORMATIONAL_FILES = {
    ".storage/hacs.repositories": "hacs_metadata",
    ".storage/hacs.data": "hacs_metadata",
    ".storage/zigbee_control_center_lqi_history": "own_history_provenance",
}
LEGACY_CARD_FILES = ("www/zigbee-monitor-card.js", "www/zigbee-monitor-card-v2.js")
LEGACY_ENTITY_PATTERNS = {
    entity_id: re.compile(r"(?<![\w])" + re.escape(entity_id.split(".", 1)[1]) + r"(?![\w])", re.IGNORECASE)
    for entity_id in LEGACY_ENTITY_IDS
}
PATTERNS = {
    "zha_toolkit": re.compile(r"\bzha_toolkit\b", re.IGNORECASE),
    "zigbee_monitor": re.compile(r"\bzigbee_monitor\b|\bzigbee_monitor_inventory\b|\bzigbee_monitor_scan\b|\bzigbee_auto_scan\b|\bzigbee_scan_interval\b|\bzigbee_monitor_scansione_periodica\b", re.IGNORECASE),
}
ALL_PATTERNS = {**PATTERNS, **LEGACY_ENTITY_PATTERNS}


def _legacy_card_tags(root: Path) -> tuple[list[str], list[str], list[str]]:
    """Recognize only the two exact known legacy assets; fail closed for unknown JS."""
    tags, present, unresolved = set(), [], []
    for rel in LEGACY_CARD_FILES:
        path = root / rel
        if path.is_symlink():
            unresolved.append(rel); continue
        if not path.exists():
            continue
        present.append(rel)
        try:
            if not path.is_file() or path.stat().st_size > 2 * 1024 * 1024:
                raise ValueError("unsupported asset")
            text = path.read_text(encoding="utf-8")
            definitions = re.findall(r"customElements\s*\.\s*define\s*\(\s*['\"`]([a-z][a-z0-9-]*-[a-z0-9-]+)['\"`]", text)
            if not definitions or any("zigbee" not in tag or "monitor" not in tag for tag in definitions):
                raise ValueError("unrecognized custom element")
            tags.update(definitions)
        except (OSError, UnicodeError, ValueError):
            unresolved.append(rel)
    return sorted(tags), present, unresolved


def _excluded(relative: Path) -> bool:
    parts = relative.parts
    if not parts:
        return True
    if any(part in EXCLUDED_DIRS for part in parts):
        return True
    if relative.name.lower() in EXCLUDED_BASENAMES:
        return True
    if parts[0] == ".storage" and relative.name in EXCLUDED_STORAGE_FILES:
        return True
    if len(parts) >= 2 and parts[0] == "custom_components":
        # Do not count provider implementation as a consumer reference.
        if parts[1] in {"zigbee_control_center", "zha_toolkit", "zigbee_monitor"}:
            return True
    return False


def _is_historical(relative: Path) -> bool:
    parts = relative.parts
    return bool(
        parts and (
            parts[0] == "zigbee_monitor"
            or any(part.startswith("backup_") for part in parts[:-1])
            or (len(parts) > 1 and parts[0] == "backup_control_center")
        )
    )


def _iter_candidate_files(root: Path) -> Iterator[tuple[Path, Path]]:
    for path in root.rglob("*"):
        try:
            if path.is_symlink() or not path.is_file():
                continue
            relative = path.relative_to(root)
            if _excluded(relative) or _is_historical(relative):
                continue
            # HA's .storage files are JSON-like text and often have no extension.
            if relative.parts[0] == ".storage":
                yield path, relative
            elif path.suffix.lower() in SCAN_SUFFIXES:
                yield path, relative
        except (OSError, ValueError):
            continue


def _iter_text_segments(stream: Any) -> Iterator[tuple[int, str, bool]]:
    """Stream bounded text segments; huge single-line JSON cannot exhaust memory."""
    line_number = 0
    buffer = ""
    while True:
        chunk = stream.read(CHUNK_BYTES)
        if not chunk:
            break
        buffer += chunk
        while "\n" in buffer:
            line, buffer = buffer.split("\n", 1)
            line_number += 1
            yield line_number, line, True
        while len(buffer) > MAX_LINE_BUFFER:
            # Keep overlap so a dependency token split across chunks is still found.
            segment = buffer[:-OVERLAP_BYTES]
            buffer = buffer[-OVERLAP_BYTES:]
            yield line_number + 1, segment, False
    if buffer:
        line_number += 1
        yield line_number, buffer, True


def _scan_one_file(path: Path, relative: Path, patterns: dict[str, re.Pattern[str]],
                   result: dict[str, Any], seen: set[tuple[str, str, int]]) -> None:
    try:
        with path.open("r", encoding="utf-8", errors="replace") as stream:
            for line_number, line, line_start in _iter_text_segments(stream):
                _scan_segment(line, line_number, line_start, relative, patterns, result, seen)
    except (OSError, UnicodeError):
        result["files_unreadable"] += 1


def _scan_segment(line: str, line_number: int, line_start: bool, relative: Path,
                  patterns: dict[str, re.Pattern[str]], result: dict[str, Any],
                  seen: set[tuple[str, str, int]]) -> None:
    if line_start:
        stripped = line.lstrip()
        if not stripped or stripped.startswith(("#", "//", "/*", "*")):
            return
    for kind, pattern in patterns.items():
        if pattern.search(line):
            key = (kind, relative.as_posix(), line_number)
            if key in seen:
                continue
            seen.add(key)
            bucket = result[kind]
            bucket["count"] += 1
            if len(bucket["references"]) < MAX_MATCHES_PER_KIND:
                bucket["references"].append({"file": relative.as_posix(), "line": line_number})
            else:
                result["truncated"] = True


def scan_external_references(config_dir: str | Path) -> dict[str, Any]:
    """Stream supported configuration text, classifying known legacy assets and metadata."""
    root = Path(config_dir).resolve()
    result: dict[str, Any] = {
        "files_scanned": 0, "historical_files": 0, "files_unreadable": 0,
        "files_skipped_large": 0, "files_skipped_symlinks": 0, "large_files_streamed": 0,
        "truncated": False, "informational_references": [], "informational_reference_count": 0,
        **{kind: {"count": 0, "references": []} for kind in ALL_PATTERNS},
    }
    if not root.is_dir():
        result["error"] = "config_directory_unavailable"
        return result
    tags, present, unresolved = _legacy_card_tags(root)
    # Match the registered resource URL and known custom card tag names, including custom: prefixes.
    card_names = ["zigbee-monitor-card", "zigbee-monitor-card-v2", *tags]
    patterns = {**ALL_PATTERNS, "legacy_card_consumers": re.compile("|".join(re.escape(x) for x in sorted(set(card_names))), re.I)}
    result["legacy_card_consumers"] = {"count": 0, "references": []}
    asset_matches = {kind: {"count": 0, "references": []} for kind in ALL_PATTERNS}
    asset_matches.update(files_unreadable=0, truncated=False)
    seen: set[tuple[str, str, int]] = set()
    for path in root.rglob("*"):
        try:
            relative = path.relative_to(root)
            if _is_historical(relative):
                if path.is_file(): result["historical_files"] += 1
                continue
            if _excluded(relative):
                continue
            if path.is_symlink():
                if relative.parts[0] == ".storage" or path.suffix.lower() in SCAN_SUFFIXES or path.is_dir():
                    result["files_skipped_symlinks"] += 1
                continue
            if not path.is_file():
                continue
            if relative.parts[0] != ".storage" and path.suffix.lower() not in SCAN_SUFFIXES:
                continue
            if result["files_scanned"] >= MAX_FILES:
                result["truncated"] = True; break
            if path.stat().st_size > MAX_FILE_BYTES:
                result["large_files_streamed"] += 1
            result["files_scanned"] += 1
            rel = relative.as_posix()
            if rel in INFORMATIONAL_FILES:
                info = {kind: {"count": 0, "references": []} for kind in ALL_PATTERNS}
                info.update(files_unreadable=0, truncated=False)
                _scan_one_file(path, relative, ALL_PATTERNS, info, set())
                result["files_unreadable"] += info["files_unreadable"]
                for kind in PATTERNS:
                    result["informational_reference_count"] += info[kind]["count"]
                    for ref in info[kind]["references"]:
                        if len(result["informational_references"]) < MAX_MATCHES_PER_KIND:
                            result["informational_references"].append({**ref, "kind": kind, "classification": INFORMATIONAL_FILES[rel]})
                continue
            if rel in LEGACY_CARD_FILES:
                _scan_one_file(path, relative, ALL_PATTERNS, asset_matches, seen)
                continue
            _scan_one_file(path, relative, patterns, result, seen)
        except (OSError, ValueError):
            result["files_unreadable"] += 1
    result["files_unreadable"] += asset_matches["files_unreadable"]
    # Include the asset provider's internal references as blockers when its use is unresolved.
    can_archive_cards = bool(present and not unresolved and result["legacy_card_consumers"]["count"] == 0
        and not result["truncated"] and not asset_matches["truncated"] and not result["files_unreadable"]
        and not result["files_skipped_symlinks"])
    for kind in ALL_PATTERNS:
        if can_archive_cards:
            if kind in PATTERNS:
                result["informational_reference_count"] += asset_matches[kind]["count"]
                for ref in asset_matches[kind]["references"]:
                    if len(result["informational_references"]) < MAX_MATCHES_PER_KIND:
                        result["informational_references"].append({**ref, "kind": kind, "classification": "unused_legacy_asset"})
        else:
            result[kind]["count"] += asset_matches[kind]["count"]
            combined = result[kind]["references"] + asset_matches[kind]["references"]
            result[kind]["references"] = combined[:MAX_MATCHES_PER_KIND]
            if len(combined) > MAX_MATCHES_PER_KIND: result["truncated"] = True
    if asset_matches["truncated"] and not can_archive_cards:
        result["truncated"] = True
    result["legacy_cards"] = {"present": present, "tags": tags, "unresolved": unresolved, "archive_candidate": can_archive_cards,
        "consumer_count": result["legacy_card_consumers"]["count"], "consumer_references": result["legacy_card_consumers"]["references"]}
    result["scope_note"] = "Supported local text files and config-entry data; excludes secrets, backups, known registry stores and provider folders. Dynamic or external references cannot be guaranteed."
    result["legacy_entity_references"] = {entity_id: result.pop(entity_id) for entity_id in LEGACY_ENTITY_IDS}
    return result


def scan_entity_references(config_dir: str | Path, entity_ids: tuple[str, ...] = LEGACY_ENTITY_IDS) -> dict[str, list[dict[str, Any]]]:
    """Return exact entity references from the same complete streaming audit."""
    audit = scan_external_references(config_dir)
    refs = audit.get("legacy_entity_references", {})
    return {entity_id: list(refs.get(entity_id, {}).get("references", [])) for entity_id in entity_ids}


def _walk_strings(value: Any, depth: int = 0) -> Iterator[str]:
    """Yield strings from config-entry data without exposing values in the report."""
    if depth > 16:
        return
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for key, child in value.items():
            if isinstance(key, str):
                yield key
            yield from _walk_strings(child, depth + 1)
    elif isinstance(value, (list, tuple, set)):
        for child in value:
            yield from _walk_strings(child, depth + 1)


def _add_config_entry_references(references: dict[str, Any], entries: list[Any]) -> None:
    """Inspect config-entry data through HA's API, excluding only our migrated pointer."""
    seen: set[tuple[str, str, str]] = set()
    for entry in entries:
        domain = str(getattr(entry, "domain", "unknown"))
        data = dict(getattr(entry, "data", {}) or {})
        options = dict(getattr(entry, "options", {}) or {})
        if domain == DOMAIN:
            data.pop("inventory_entity", None)
            options.pop("inventory_entity", None)
        texts = list(_walk_strings(data)) + list(_walk_strings(options))
        for value in texts:
            lowered = value.lower()
            for kind, token in (("zha_toolkit", "zha_toolkit"), ("zigbee_monitor", "zigbee_monitor")):
                if token in lowered:
                    key = (kind, domain, token)
                    if key not in seen:
                        seen.add(key)
                        bucket = references[kind]
                        bucket["count"] += 1
                        if len(bucket["references"]) < MAX_MATCHES_PER_KIND:
                            bucket["references"].append({"file": f"config_entry:{domain}", "line": 0})
                        else:
                            references["truncated"] = True
            for entity_id in LEGACY_ENTITY_IDS:
                if entity_id.lower() in lowered:
                    key = (entity_id, domain, entity_id)
                    if key not in seen:
                        seen.add(key)
                        bucket = references["legacy_entity_references"][entity_id]
                        bucket["count"] += 1
                        if len(bucket["references"]) < MAX_MATCHES_PER_KIND:
                            bucket["references"].append({"file": f"config_entry:{domain}", "line": 0})
                        else:
                            references["truncated"] = True


def _read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, UnicodeError, json.JSONDecodeError):
        return {}


async def async_run_dependency_audit(hass: Any, history_store: Any) -> dict[str, Any]:
    """Build a read-only runtime and configuration dependency report."""
    integration_dir = Path(__file__).parent
    config_dir = Path(hass.config.config_dir)
    manifest = await hass.async_add_executor_job(_read_json, integration_dir / "manifest.json")
    frontend_dir = integration_dir / "frontend"

    def read_runtime_sources() -> dict[str, int]:
        js_sources = []
        for file in frontend_dir.glob("*.js"):
            try:
                js_sources.append(file.read_text(encoding="utf-8", errors="replace"))
            except OSError:
                continue
        js = "\n".join(js_sources)
        py_sources = []
        for file in integration_dir.glob("*.py"):
            if file.name == "dependency_audit.py":
                continue
            try:
                py_sources.append(file.read_text(encoding="utf-8", errors="replace"))
            except OSError:
                continue
        py = "\n".join(py_sources)
        return {
            "frontend_monitor_references": len(re.findall(
                r"sensor\.zigbee_monitor_inventory|script\.zigbee_monitor_scan|"
                r"(?:callService|callWS)\s*\([^)]*zigbee_monitor", js, re.I
            )),
            "frontend_toolkit_references": len(re.findall(
                r"(?:callService|callWS)\s*\([^)]*zha_toolkit", js, re.I
            )),
            "runtime_toolkit_references": len(re.findall(
                r"(?:import\s+zha_toolkit|from\s+zha_toolkit|"
                r"async_call\s*\([^)]*zha_toolkit|callService\s*\([^)]*zha_toolkit)", py, re.I
            )),
            "manifest_monitor_dependency": int(any("zigbee_monitor" in str(x).lower() for x in manifest.get("dependencies", []) + manifest.get("after_dependencies", []))),
            "manifest_toolkit_dependency": int(any("zha_toolkit" in str(x).lower() for x in manifest.get("dependencies", []) + manifest.get("after_dependencies", []))),
        }

    references, own_code = await hass.async_add_executor_job(
        lambda: (scan_external_references(config_dir), read_runtime_sources())
    )
    history = await history_store.async_get()
    history_meta = history.get("meta", {}) if isinstance(history, dict) else {}
    legacy_meta = history_meta.get("legacy_import", {}) if isinstance(history_meta, dict) else {}

    components = set(getattr(hass.config, "components", set()))
    services = hass.services.async_services()
    toolkit_services = sorted((services.get("zha_toolkit") or {}).keys())
    monitor_sensor = hass.states.get("sensor.zigbee_monitor_inventory")
    monitor_archive = Path(hass.config.path("zigbee_monitor", "history"))
    def archive_info():
        try:
            present = monitor_archive.is_dir()
            return present, sum(1 for _ in monitor_archive.glob("*.json")) if present else 0, (config_dir / "custom_components" / "zha_toolkit").is_dir()
        except OSError:
            return False, 0, False
    archive_present, archive_files, toolkit_installed = await hass.async_add_executor_job(archive_info)
    config_entries = hass.config_entries.async_entries()
    entry_domains = sorted({entry.domain for entry in config_entries})
    _add_config_entry_references(references, config_entries)

    monitor_ref_count = references.get("zigbee_monitor", {}).get("count", 0)
    toolkit_ref_count = references.get("zha_toolkit", {}).get("count", 0)
    migration_status = legacy_meta.get("status", "pending") if isinstance(legacy_meta, dict) else "pending"
    scan_complete = (
        "error" not in references
        and not references.get("truncated", False)
        and references.get("files_skipped_large", 0) == 0
        and references.get("files_unreadable", 0) == 0
        and references.get("files_skipped_symlinks", 0) == 0
    )
    monitor_candidate = (
        scan_complete
        and migration_status == "completed"
        and monitor_ref_count == 0
        and own_code["frontend_monitor_references"] == 0
        and not own_code["manifest_monitor_dependency"]
        and "zigbee_monitor" not in entry_domains
        and "zigbee_monitor" not in components
        and not (monitor_sensor and not (getattr(monitor_sensor, "state", None) == "unavailable" and getattr(monitor_sensor, "attributes", {}).get("restored") is True))
        and not references.get("legacy_cards", {}).get("unresolved")
        and not references.get("legacy_card_consumers", {}).get("count", 0)
    )
    toolkit_candidate = (
        scan_complete
        and toolkit_ref_count == 0
        and own_code["frontend_toolkit_references"] == 0
        and own_code["runtime_toolkit_references"] == 0
        and not own_code["manifest_toolkit_dependency"]
        and not ("zha_toolkit" in components)
        and not toolkit_services
        and not toolkit_installed
        and "zha_toolkit" not in entry_domains
    )

    def library_versions():
        try:
            return {"zigpy": version("zigpy"), "zha": version("zha"), "zha_quirks": version("zha-quirks"), "zha_requirements": requires("zha") or []}
        except PackageNotFoundError:
            return {"error": "library_missing"}

    libraries = await hass.async_add_executor_job(library_versions)
    return {
        "libraries": libraries,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "version": manifest.get("version", "unknown"),
        "runtime": {
            "zha_loaded": "zha" in components,
            "zigbee_monitor_loaded": "zigbee_monitor" in components,
            "monitor_sensor_present": monitor_sensor is not None,
            "monitor_archive_present": archive_present,
            "monitor_archive_json_files": archive_files,
            "zha_toolkit_loaded": "zha_toolkit" in components,
            "zha_toolkit_component_installed": toolkit_installed,
            "zha_toolkit_services": toolkit_services,
            "config_entry_domains": entry_domains,
            "legacy_config_entries": [{"domain": e.domain, "state": str(getattr(getattr(e, "state", None), "value", getattr(e, "state", "unknown"))), "disabled": bool(getattr(e, "disabled_by", None))} for e in config_entries if e.domain in ("zigbee_monitor", "zha_toolkit")],
        },
        "history": {
            "storage": history_meta.get("storage", "unknown"),
            "sample_count": history_meta.get("sample_count", 0),
            "days_retained": history_meta.get("days_retained", 30),
            "legacy_import": legacy_meta,
        },
        "own_code": own_code,
        "manifest": {
            "dependencies": manifest.get("dependencies", []),
            "after_dependencies": manifest.get("after_dependencies", []),
        },
        "external_references": references,
        "assessment": {
            "scan_complete": bool(scan_complete),
            "zigbee_monitor_removal_candidate": bool(monitor_candidate),
            "zha_toolkit_removal_candidate": bool(toolkit_candidate),
            "note": "Candidate means no operational reference was found in the scanned scope. Dynamic templates, external workflows, excluded files and user actions require review.",
        },
    }
