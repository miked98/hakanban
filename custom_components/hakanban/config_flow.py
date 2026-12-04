"""Config + options flow for Hakanban.

Setup is a single click. The options hold the optional WhatsApp bridge settings.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback

from .const import DOMAIN, PANEL_TITLE
from .whatsapp_bridge import (
    CONF_ACCOUNT,
    CONF_ALLOWED,
    CONF_BOARD,
    CONF_COLUMN,
    CONF_DIRECT_PLAIN,
    CONF_TRIGGER,
    DEFAULT_TRIGGER,
    CONF_DIGEST,
    CONF_ENABLED,
    CONF_REMINDER_MIN,
    CONF_REMINDERS,
)


class HakanbanConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Hakanban."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return HakanbanOptionsFlow()

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Single-click setup — there is nothing to configure."""
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title=PANEL_TITLE, data={})
        return self.async_show_form(step_id="user")


class HakanbanOptionsFlow(OptionsFlow):
    """WhatsApp bridge settings."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        o = self.config_entry.options
        schema = vol.Schema(
            {
                vol.Optional(CONF_ENABLED, default=o.get(CONF_ENABLED, False)): bool,
                vol.Optional(CONF_TRIGGER, default=o.get(CONF_TRIGGER, DEFAULT_TRIGGER)): str,
                vol.Optional(CONF_DIRECT_PLAIN, default=o.get(CONF_DIRECT_PLAIN, False)): bool,
                vol.Optional(CONF_ALLOWED, default=o.get(CONF_ALLOWED, "")): str,
                vol.Optional(CONF_ACCOUNT, default=o.get(CONF_ACCOUNT, "")): str,
                vol.Optional(CONF_BOARD, default=o.get(CONF_BOARD, "")): str,
                vol.Optional(CONF_COLUMN, default=o.get(CONF_COLUMN, "")): str,
                vol.Optional(CONF_DIGEST, default=o.get(CONF_DIGEST, "")): str,
                vol.Optional(CONF_REMINDERS, default=o.get(CONF_REMINDERS, True)): bool,
                vol.Optional(
                    CONF_REMINDER_MIN, default=o.get(CONF_REMINDER_MIN, 60)
                ): vol.All(vol.Coerce(int), vol.Range(min=0, max=1440)),
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
