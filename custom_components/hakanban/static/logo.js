// Hakanban logo (filled, 52x52 viewBox). Also registered as the Home Assistant icon set
// "hakanban" so the sidebar can use `hakanban:logo` (see const.PANEL_ICON).

export const LOGO_VIEWBOX = "0 0 52 52";
export const LOGO_PATH =
  "M32,17.5c0-0.8-0.7-1.5-1.5-1.5h-9c-0.8,0-1.5,0.7-1.5,1.5v27c0,0.8,0.7,1.5,1.5,1.5h9c0.8,0,1.5-0.7,1.5-1.5V17.5z " +
  "M14,17.5c0-0.8-0.7-1.5-1.5-1.5h-9C2.7,16,2,16.7,2,17.5v31C2,49.3,2.7,50,3.5,50h9c0.8,0,1.5-0.7,1.5-1.5V17.5z " +
  "M50,17.5c0-0.8-0.7-1.5-1.5-1.5h-9c-0.8,0-1.5,0.7-1.5,1.5v23c0,0.8,0.7,1.5,1.5,1.5h9c0.8,0,1.5-0.7,1.5-1.5V17.5z " +
  "M50,3.5C50,2.7,49.3,2,48.5,2h-45C2.7,2,2,2.7,2,3.5v5C2,9.3,2.7,10,3.5,10h45c0.8,0,1.5-0.7,1.5-1.5V3.5z";

export function logo(size = 20, extra = "") {
  return `<svg class="hk-ic ${extra}" width="${size}" height="${size}" viewBox="${LOGO_VIEWBOX}" fill="currentColor" aria-hidden="true"><path d="${LOGO_PATH}"/></svg>`;
}

// Register once per page; any icon name in the set renders the logo.
window.customIconsets = window.customIconsets || {};
if (!window.customIconsets.hakanban) {
  window.customIconsets.hakanban = async () => ({ path: LOGO_PATH, viewBox: LOGO_VIEWBOX });
}
