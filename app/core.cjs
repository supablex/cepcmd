'use strict';

const CHAT_URL = 'https://chatgpt.com/';
const MAX_TEXT = 250000;
const MIN_OPACITY = 0.4;
const DEFAULT_OPACITY = 0.9;
const SHORTCUTS = Object.freeze([
  { value: 'Alt+1', label: '⌥ 1' },
  { value: 'CommandOrControl+Shift+Space', label: '⌘ ⇧ Space' },
  { value: 'CommandOrControl+Alt+Space', label: '⌘ ⌥ Space' },
  { value: 'Control+Alt+C', label: '⌃ ⌥ C' }
]);

function parseHTTPS(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch { return null; }
}

function isChatURL(value) {
  const url = parseHTTPS(value);
  return !!url && url.port === '' &&
    (url.hostname === 'chatgpt.com' || url.hostname === 'chat.openai.com');
}

function isEmbeddedURL(value) {
  const url = parseHTTPS(value);
  if (!url || url.port) return false;
  return [
    'chatgpt.com', 'chat.openai.com', 'auth.openai.com',
    'auth0.openai.com', 'auth.chatgpt.com', 'accounts.google.com',
    'appleid.apple.com', 'account.apple.com', 'login.microsoftonline.com',
    'login.live.com'
  ].includes(url.hostname);
}

function normalizeSettings(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
  return {
    opacity: normalizeOpacity(raw.opacity),
    shortcut: SHORTCUTS.some(s => s.value === raw.shortcut)
      ? raw.shortcut : SHORTCUTS[0].value,
    note: typeof raw.note === 'string' ? raw.note.slice(0, MAX_TEXT) : ''
  };
}

function normalizeOpacity(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_OPACITY;
  return Math.round(Math.min(1, Math.max(MIN_OPACITY, value)) * 100) / 100;
}

function boundedText(value) {
  if (typeof value !== 'string') throw new Error('Metin bekleniyordu.');
  if (value.length > MAX_TEXT) throw new Error('Metin en fazla 250.000 karakter olabilir.');
  return value;
}

// Register the replacement before releasing the working shortcut.
function changeShortcut(api, current, next, callback) {
  if (!SHORTCUTS.some(s => s.value === next)) return false;
  if (current === next && api.isRegistered(next)) return true;
  if (!api.register(next, callback)) return false;
  if (current && current !== next) api.unregister(current);
  return true;
}

function revealAction(visible, focused, minimized) {
  return visible && focused && !minimized ? 'hide' : 'show';
}

module.exports = {
  CHAT_URL, MAX_TEXT, SHORTCUTS, MIN_OPACITY, DEFAULT_OPACITY, parseHTTPS, isChatURL,
  isEmbeddedURL, normalizeSettings, normalizeOpacity, boundedText, changeShortcut, revealAction
};
