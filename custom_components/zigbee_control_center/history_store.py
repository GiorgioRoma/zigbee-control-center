"""Persistent LQI history with a one-time read-only legacy import."""
from __future__ import annotations

import json
import re
import time
import asyncio
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

DOMAIN = "zigbee_control_center"
STORE_VERSION = 1
STORE_KEY = "zigbee_control_center_lqi_history"
HISTORY_DAYS = 30
MAX_SAMPLES = 5000
IEEE_RE = re.compile(r"^(?:[0-9a-fA-F]{2}:){7}[0-9a-fA-F]{2}$")


def _valid_lqi(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    try:
        numeric = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not numeric.is_integer() or numeric < 0 or numeric > 255:
        return None
    return int(numeric)


def normalize_sample(raw: Any) -> dict[str, Any] | None:
    """Validate one legacy/current sample without trusting sensor attributes."""
    if not isinstance(raw, dict):
        return None
    if isinstance(raw.get("t"), bool):
        return None
    try:
        stamp = float(raw.get("t"))
    except (TypeError, ValueError, OverflowError):
        return None
    if stamp <= 0 or stamp > time.time() + 300:
        return None
    raw_devices = raw.get("devices")
    if not isinstance(raw_devices, dict) or len(raw_devices) > 1000:
        return None
    devices: dict[str, int] = {}
    for ieee, value in raw_devices.items():
        if not isinstance(ieee, str) or not IEEE_RE.fullmatch(ieee):
            continue
        lqi = _valid_lqi(value)
        if lqi is not None:
            devices[ieee.lower()] = lqi
    if not devices:
        return None
    return {"t": stamp, "devices": devices, **({"source": raw["source"]} if raw.get("source") in ("zha_cache_manual", "zha_scan_cache") else {})}


def normalize_snapshot(timestamp: Any, devices: Any) -> dict[str, Any] | None:
    """Normalize a current ZHA snapshot received from the frontend."""
    if not isinstance(devices, list) or len(devices) > 500:
        return None
    return normalize_sample({"t": timestamp, "devices": {
        item.get("ieee"): item.get("lqi")
        for item in devices if isinstance(item, dict) and isinstance(item.get("ieee"), str)
    }})


def _prune(samples: list[dict[str, Any]], now: float | None = None) -> list[dict[str, Any]]:
    cutoff = (now or time.time()) - HISTORY_DAYS * 86400
    dedup: dict[float, dict[str, Any]] = {}
    for sample in samples:
        normalized = normalize_sample(sample)
        if normalized and normalized["t"] >= cutoff:
            dedup[normalized["t"]] = normalized
    return [dedup[key] for key in sorted(dedup)[-MAX_SAMPLES:]]


def _read_legacy_archive(directory: str) -> tuple[list[dict[str, Any]], bool, int, int]:
    """Read the old per-scan JSON archive without modifying or deleting it."""
    path = Path(directory)
    if not path.is_dir():
        return [], False, 0, 0
    files = sorted(path.glob("*.json"))[-10000:]
    samples: list[dict[str, Any]] = []
    invalid = 0
    for file_path in files:
        try:
            if file_path.stat().st_size > 256 * 1024:
                invalid += 1
                continue
            item = json.loads(file_path.read_text(encoding="utf-8"))
            if isinstance(item, dict):
                samples.append(item)
            else:
                invalid += 1
        except (OSError, UnicodeError, json.JSONDecodeError):
            invalid += 1
    return samples, True, len(files), invalid


class ZigbeeHistoryStore:
    """Owns the Control Center history independently from Zigbee Monitor."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store: Store[dict[str, Any]] = Store(
            hass, STORE_VERSION, STORE_KEY, private=True, atomic_writes=True
        )
        self.data: dict[str, Any] = {"history": [], "legacy_import": {"status": "pending"}}
        self._loaded = False

    async def async_load(self) -> None:
        if self._loaded:
            return
        saved = await self.store.async_load()
        if isinstance(saved, dict):
            self.data = {
                "history": _prune(saved.get("history", [])),
                "legacy_import": saved.get("legacy_import", {"status": "pending"}),
                "created_at": saved.get("created_at"),
            }
        else:
            self.data = {"history": [], "legacy_import": {"status": "pending"}}
        self._loaded = True

    async def _save(self) -> None:
        self.data["history"] = _prune(self.data.get("history", []))
        await self.store.async_save(self.data)

    async def async_migrate_legacy(self, entity_id: str | None) -> dict[str, Any]:
        """Import Monitor archive files and sensor samples once; never use them live."""
        await self.async_load()
        meta = self.data.get("legacy_import")
        if not isinstance(meta, dict):
            meta = {"status": "pending"}
            self.data["legacy_import"] = meta
        if meta.get("status") == "completed":
            return {"status": "completed", "imported": int(meta.get("imported", 0))}

        archive_path = self.hass.config.path("zigbee_monitor/history")
        archive_samples, archive_exists, archive_files, invalid_files = await self.hass.async_add_executor_job(
            _read_legacy_archive, archive_path
        )
        state = self.hass.states.get(entity_id) if entity_id and entity_id.startswith("sensor.") else None
        sensor_history = state.attributes.get("history") if state else None
        sensor_samples = sensor_history if isinstance(sensor_history, list) else []
        if not archive_exists and not sensor_samples:
            return {"status": "pending", "imported": 0, "reason": "legacy_history_not_available"}

        existing = {sample["t"] for sample in self.data.get("history", [])}
        imported_archive = []
        imported_sensor = []
        for item in archive_samples:
            sample = normalize_sample(item)
            if sample and sample["t"] not in existing:
                imported_archive.append(sample)
                existing.add(sample["t"])
        for item in sensor_samples:
            sample = normalize_sample(item)
            if sample and sample["t"] not in existing:
                imported_sensor.append(sample)
                existing.add(sample["t"])
        imported = [*imported_archive, *imported_sensor]
        if imported:
            self.data["history"] = _prune([*self.data.get("history", []), *imported])
        imported_total = len(imported)
        self.data["legacy_import"] = {
            "status": "completed",
            "source": entity_id or "zigbee_monitor/history",
            "imported": imported_total,
            "imported_from_archive": len(imported_archive),
            "imported_from_sensor": len(imported_sensor),
            "archive_files": archive_files,
            "archive_invalid_files": invalid_files,
            "migrated_at": time.time(),
            "range_start": min((x["t"] for x in imported), default=None),
            "range_end": max((x["t"] for x in imported), default=None),
        }
        await self._save()
        return {"status": "completed", "imported": imported_total,
                "from_archive": len(imported_archive), "from_sensor": len(imported_sensor)}

    async def async_append(self, timestamp: Any, devices: Any, source: str = "zha_cache_manual") -> dict[str, Any]:
        await self.async_load()
        sample = normalize_snapshot(timestamp, devices)
        if sample is None:
            raise ValueError("Snapshot senza campioni LQI validi")
        sample["source"] = source
        history = [x for x in self.data.get("history", []) if x.get("t") != sample["t"]]
        history.append(sample)
        previous = self.data["history"]
        self.data["history"] = _prune(history)
        try:
            await self._save()
        except (Exception, asyncio.CancelledError):
            self.data["history"] = previous
            raise
        return {"stored": True, "timestamp": sample["t"], "device_count": len(sample["devices"])}

    async def async_get(self) -> dict[str, Any]:
        await self.async_load()
        return {
            "history": list(self.data.get("history", [])),
            "meta": {
                "days_retained": HISTORY_DAYS,
                "sample_count": len(self.data.get("history", [])),
                "legacy_import": dict(self.data.get("legacy_import", {})) if isinstance(self.data.get("legacy_import"), dict) else {"status": "pending"},
                "storage": "home_assistant_store",
            },
        }
