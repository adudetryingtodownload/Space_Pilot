// settings.js — player settings, saved in the browser (shared by every save slot).
// `live: true` options already do something; the rest are placeholders shown as "coming soon".
(function () {
  'use strict';
  const KEY = 'spacepilot-settings';
  const TABS = [
    ['gameplay', 'Gameplay'], ['graphics', 'Graphics'], ['audio', 'Audio'], ['controls', 'Controls'], ['interface', 'Interface'], ['online', 'Online'],
  ];
  // type: toggle | select | range | text | keys | button
  const OPTIONS = [
    // gameplay
    { tab: 'gameplay', key: 'showHelp', label: 'Show the controls panel when you start', type: 'toggle', def: true, live: true },
    { tab: 'gameplay', key: 'pauseOnBlur', label: 'Pause when the game window loses focus', type: 'toggle', def: true, live: true },
    { tab: 'gameplay', key: 'autosave', label: 'Autosave', type: 'select', def: '60', live: true, options: [['30', 'Every 30 seconds'], ['60', 'Every minute'], ['300', 'Every 5 minutes'], ['0', 'Off']] },
    { tab: 'gameplay', key: 'toastTime', label: 'How long messages stay on screen', type: 'select', def: '1', live: true, options: [['0.7', 'Short'], ['1', 'Normal'], ['1.6', 'Long']] },
    { tab: 'gameplay', key: 'tutorial', label: 'Tutorial hints for new pilots', type: 'toggle', def: true },
    { tab: 'gameplay', key: 'damageNumbers', label: 'Show damage numbers', type: 'toggle', def: false },
    { tab: 'gameplay', key: 'autoLoot', label: 'Auto-collect nearby wreck loot', type: 'toggle', def: true },
    { tab: 'gameplay', key: 'confirmSell', label: 'Ask before selling artifacts', type: 'toggle', def: false },
    // graphics
    { tab: 'graphics', key: 'fullscreen', label: 'Fullscreen', type: 'button', text: 'Toggle fullscreen', live: true },
    { tab: 'graphics', key: 'showFps', label: 'Show FPS counter', type: 'toggle', def: false, live: true },
    { tab: 'graphics', key: 'screenShake', label: 'Screen shake', type: 'range', def: 70, min: 0, max: 100 },
    { tab: 'graphics', key: 'particles', label: 'Particle effects', type: 'select', def: 'high', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
    { tab: 'graphics', key: 'parallax', label: 'Background parallax', type: 'toggle', def: true },
    { tab: 'graphics', key: 'pixelPerfect', label: 'Pixel-perfect scaling', type: 'toggle', def: false },
    { tab: 'graphics', key: 'vsync', label: 'Frame rate limit', type: 'select', def: 'auto', options: [['auto', 'Match display'], ['60', '60 FPS'], ['30', '30 FPS']] },
    // audio
    { tab: 'audio', key: 'master', label: 'Master volume', type: 'range', def: 80, min: 0, max: 100, live: true },
    { tab: 'audio', key: 'music', label: 'Music volume', type: 'range', def: 60, min: 0, max: 100, live: true },
    { tab: 'audio', key: 'sfx', label: 'Sound effects volume', type: 'range', def: 80, min: 0, max: 100, live: true },
    { tab: 'audio', key: 'ui', label: 'Interface sounds', type: 'range', def: 50, min: 0, max: 100, live: true },
    { tab: 'audio', key: 'muteBlur', label: 'Mute when the window loses focus', type: 'toggle', def: true, live: true },
    // controls
    { tab: 'controls', key: 'keys', label: 'Key bindings', type: 'keys' },
    { tab: 'controls', key: 'rebind', label: 'Rebind keys', type: 'button', text: 'Change bindings…' },
    { tab: 'controls', key: 'gamepad', label: 'Gamepad support', type: 'toggle', def: false },
    { tab: 'controls', key: 'mouseSens', label: 'Mouse aim sensitivity (on foot)', type: 'range', def: 50, min: 0, max: 100 },
    { tab: 'controls', key: 'holdLock', label: 'Hold Q to stay locked on (instead of toggle)', type: 'toggle', def: false },
    // interface
    { tab: 'interface', key: 'minimapSize', label: 'Mini-map size', type: 'select', def: 'normal', live: true, options: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']] },
    { tab: 'interface', key: 'minimapRange', label: 'Mini-map range', type: 'select', def: '7000', live: true, options: [['4500', 'Close'], ['7000', 'Normal'], ['11000', 'Far']] },
    { tab: 'interface', key: 'uiScale', label: 'Interface scale', type: 'select', def: '100', options: [['90', '90%'], ['100', '100%'], ['115', '115%'], ['130', '130%']] },
    { tab: 'interface', key: 'colorblind', label: 'Colorblind-friendly faction colors', type: 'select', def: 'off', options: [['off', 'Off'], ['deut', 'Deuteranopia'], ['prot', 'Protanopia'], ['trit', 'Tritanopia']] },
    { tab: 'interface', key: 'units', label: 'Distance units', type: 'select', def: 'k', options: [['k', 'Thousands (12.4k)'], ['au', 'Space units (AU)']] },
    // online
    { tab: 'online', key: 'playerName', label: 'Online name', type: 'text', def: '', live: true, placeholder: 'Uses your pilot name if empty' },
    { tab: 'online', key: 'serverUrl', label: 'Game server address', type: 'text', def: '', live: true, placeholder: 'Automatic on your Render site (else e.g. wss://your-game.onrender.com/ws)' },
    { tab: 'online', key: 'showNames', label: "Show other players' names", type: 'toggle', def: true },
    { tab: 'online', key: 'chat', label: 'Text chat', type: 'select', def: 'all', options: [['all', 'Everyone'], ['friends', 'Friends only'], ['off', 'Off']] },
    { tab: 'online', key: 'pvp', label: 'Allow player-vs-player combat by default', type: 'toggle', def: false },
  ];
  let vals = {};
  try { vals = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { vals = {}; }
  const def = Object.fromEntries(OPTIONS.filter((o) => 'def' in o).map((o) => [o.key, o.def]));
  const get = (k) => (k in vals ? vals[k] : def[k]);
  function set(k, v) { vals[k] = v; try { localStorage.setItem(KEY, JSON.stringify(vals)); } catch (e) {} window.dispatchEvent(new Event('settings-changed')); }
  function reset() { vals = {}; try { localStorage.removeItem(KEY); } catch (e) {} window.dispatchEvent(new Event('settings-changed')); }
  window.Settings = { TABS, OPTIONS, get, set, reset };
})();
