"""The Hakanban integration — a Trello-style Kanban board native to Home Assistant."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant

from .const import DATA_MANAGER, DOMAIN
from .data import HakanbanData
from .frontend import async_register_frontend, async_unregister_panel
from .services import async_setup_services, async_unload_services
from .store import HakanbanStore
from .websocket_api import async_register_websocket_api
from .whatsapp_bridge import WhatsAppBridge

DATA_BRIDGE = "whatsapp_bridge"

PLATFORMS: list[Platform] = [Platform.TODO, Platform.CALENDAR]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Hakanban from a config entry."""
    store = HakanbanStore(hass)
    manager = HakanbanData(hass, store)
    await manager.async_load()

    domain_data = hass.data.setdefault(DOMAIN, {})
    domain_data[DATA_MANAGER] = manager

    # Websocket API (panel + Lovelace card talk to this).
    async_register_websocket_api(hass)
    # hakanban.* services for automations / scripts / Assist.
    await async_setup_services(hass)
    # Static assets + sidebar panel + auto-loaded Lovelace card.
    await async_register_frontend(hass)

    # Each column becomes a todo entity grouped under its board device.
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # Optional WhatsApp bridge (disabled until enabled in the integration options).
    bridge = WhatsAppBridge(hass, entry, manager)
    domain_data[DATA_BRIDGE] = bridge
    bridge.async_start()
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Apply changed options without reloading the whole integration."""
    bridge: WhatsAppBridge | None = hass.data.get(DOMAIN, {}).get(DATA_BRIDGE)
    if bridge is not None:
        bridge.async_start()


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        if bridge := hass.data[DOMAIN].get(DATA_BRIDGE):
            bridge.async_stop()
        async_unregister_panel(hass)
        async_unload_services(hass)
        manager: HakanbanData = hass.data[DOMAIN][DATA_MANAGER]
        await manager.async_save_now()
        hass.data.pop(DOMAIN, None)
    return unload_ok
