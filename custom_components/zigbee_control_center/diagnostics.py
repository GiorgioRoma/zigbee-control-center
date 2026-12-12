"""Privacy-minimised Home Assistant diagnostics."""

async def async_get_config_entry_diagnostics(hass, entry):
    domain = hass.data.get("zigbee_control_center", {})
    manager = domain.get("scan_manager")
    state = manager.snapshot() if manager else {}
    return {"scan": {k: state.get(k) for k in ("status", "active", "auto_enabled", "interval_minutes", "elapsed", "saved")}, "records": [{k: r.get(k) for k in ("status", "origin", "elapsed", "saved")} for r in state.get("records", [])]}
