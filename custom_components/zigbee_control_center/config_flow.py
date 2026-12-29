"""Configure the panel without requiring the legacy Zigbee Monitor sensor."""
from homeassistant import config_entries
from . import DOMAIN


class ZigbeeControlCenterConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if not any(self.hass.config_entries.async_entries(domain) for domain in ("zha", "mqtt")):
            return self.async_abort(reason="no_provider_configured")
        if user_input is None:
            return self.async_show_form(step_id="user")
        return self.async_create_entry(title="Zigbee Control Center", data={})
