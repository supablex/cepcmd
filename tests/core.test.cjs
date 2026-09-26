const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isChatURL, isEmbeddedURL, parseHTTPS, normalizeSettings,
  boundedText, changeShortcut, revealAction, SHORTCUTS, MAX_TEXT,
  DEFAULT_OPACITY, MIN_OPACITY
} = require('../app/core.cjs');

test('ChatGPT ve giriş adresleri tam alan adıyla doğrulanır', () => {
  assert.equal(isChatURL('https://chatgpt.com/c/123?foo=1'), true);
  assert.equal(isChatURL('https://chat.openai.com/'), true);
  assert.equal(isEmbeddedURL('https://auth.openai.com/u/login'), true);
  assert.equal(isEmbeddedURL('https://accounts.google.com/signin'), true);
  assert.equal(isChatURL('https://accounts.google.com/'), false);
  for (const url of [
    'https://chatgpt.com.attacker.test/', 'https://attacker.test/?chatgpt.com',
    'https://chatgpt.com@attacker.test/', 'https://attacker@chatgpt.com/',
    'https://chatgpt.com:8080/', 'http://chatgpt.com/',
    'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,test',
    'https://auth.openai.com.attacker.test/', 'not a url'
  ]) assert.equal(isEmbeddedURL(url), false, url);
});

test('Harici bağlantılar yalnızca kimlik bilgisi içermeyen HTTPS adresleridir', () => {
  assert.ok(parseHTTPS('https://example.com/article'));
  for (const url of ['smb://host/a', 'file:///a', 'tel:123', 'https://user:password@example.com', 'javascript:1'])
    assert.equal(parseHTTPS(url), null);
});

test('Bozuk ayarlar güvenli varsayılanlara döner; büyük not sınırlandırılır', () => {
  for (const value of [null, undefined, [], 'broken', 42]) {
    const settings = normalizeSettings(value);
    assert.equal(settings.opacity, DEFAULT_OPACITY);
    assert.equal(settings.shortcut, 'Alt+1');
    assert.equal(settings.note, '');
  }
  const settings = normalizeSettings({ opacity: 0.1, note: 'ş'.repeat(MAX_TEXT + 2), shortcut: 'Command+Q' });
  assert.equal(settings.opacity, MIN_OPACITY);
  assert.equal(normalizeSettings({ opacity: 2 }).opacity, 1);
  assert.equal(normalizeSettings({ opacity: '0.5' }).opacity, DEFAULT_OPACITY);
  assert.equal(settings.note.length, MAX_TEXT);
  assert.equal(settings.shortcut, SHORTCUTS[0].value);
  assert.throws(() => boundedText({ data: 'secret' }));
  assert.throws(() => boundedText('a'.repeat(MAX_TEXT + 1)));
  assert.equal(boundedText('Türkçe: ıİşğü öç\nNorsk: æøå'), 'Türkçe: ıİşğü öç\nNorsk: æøå');
});

test('Kısayol çakışmasında çalışan eski kısayol kaybolmaz', () => {
  const current = SHORTCUTS[0].value;
  const next = SHORTCUTS[1].value;
  const registered = new Set([current]);
  const api = {
    register: () => false,
    unregister: key => registered.delete(key),
    isRegistered: key => registered.has(key)
  };
  assert.equal(changeShortcut(api, current, next, () => {}), false);
  assert.equal(registered.has(current), true);
  assert.equal(changeShortcut(api, current, 'Command+Q', () => {}), false);
  assert.equal(registered.has(current), true);
});

test('Yeni kısayol kaydedilince eski kayıt serbest bırakılır', () => {
  const current = SHORTCUTS[0].value;
  const next = SHORTCUTS[1].value;
  const registered = new Set([current]);
  const api = {
    register: key => { registered.add(key); return true; },
    unregister: key => registered.delete(key),
    isRegistered: key => registered.has(key)
  };
  assert.equal(changeShortcut(api, current, next, () => {}), true);
  assert.deepEqual([...registered], [next]);
});

test('Arkada veya simge durumundaki pencere kısayolla görünür olur', () => {
  assert.equal(revealAction(true, true, false), 'hide');
  assert.equal(revealAction(true, false, false), 'show');
  assert.equal(revealAction(false, false, false), 'show');
  assert.equal(revealAction(true, true, true), 'show');
});
