// Optional renderer check: npm install --no-save playwright, then
// npx playwright install chromium && node tests/ui.test.cjs
// Uses a mock desktop bridge. It does NOT test native windows or ChatGPT login.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 760 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const state = {
        opacity: 0.9, minOpacity: 0.4, shortcut: 'Alt+1',
        shortcuts: [
          { value: 'Alt+1', label: '⌥ 1' },
          { value: 'CommandOrControl+Shift+Space', label: '⌘ ⇧ Space' },
          { value: 'CommandOrControl+Alt+Space', label: '⌘ ⌥ Space' },
          { value: 'Control+Alt+C', label: '⌃ ⌥ C' }
        ],
        shortcutError: '', storageError: '', page: 'notes',
        chatStatus: { kind: 'ready', text: 'Hazır', host: 'chatgpt.com' },
        platform: 'darwin', login: false, canSetLogin: true,
        note: 'Bugünün notları\n\nDüşüncelerimi toparla.\nSorumu hazırla.\nChatGPT ile devam et.'
      };
      let listener = () => {};
      let clipboard = 'Türkçe: ıİşğü öç · Norsk: æøå';
      window.testState = state;
      window.testClipboard = () => clipboard;
      const emit = () => { listener({ ...state }); return { ...state }; };
      window.cep = {
        initial: async () => ({ ...state }),
        page: async value => { state.page = value; return emit(); },
        opacity: async value => { state.opacity = value; return emit(); },
        note: async value => { state.note = value; return { ok: true }; },
        readClipboard: async () => clipboard,
        writeClipboard: async text => { clipboard = text; },
        shortcut: async value => { state.shortcut = value; return { ...emit(), ok: true }; },
        login: async value => { state.login = value; return emit(); },
        onState: callback => { listener = callback; }, onMessage: () => {},
        hide: async () => {}, quit: async () => {}, external: async () => {},
        copyChat: async () => true, pasteChat: async () => true,
        reload: async () => { state.chatStatus.kind = 'loading'; return emit(); }
      };
      window.testError = () => {
        state.chatStatus = { kind: 'error', text: 'Bağlantını kontrol edip yeniden dene.', host: 'chatgpt.com' };
        emit();
      };
    });
    await page.goto(pathToFileURL(path.join(__dirname, '../app/index.html')).href);
    await page.waitForFunction(() => document.querySelector('#shortcut').options.length === 4);
    const outputs = path.join(__dirname, '../previews');
    fs.mkdirSync(outputs, { recursive: true });
    await page.screenshot({ path: path.join(outputs, 'CepCMD-Notlar.png') });

    await page.locator('#note').fill('İlk metin');
    await page.waitForFunction(() => window.testState.note === 'İlk metin');
    await page.locator('#note').evaluate(el => el.setSelectionRange(0, el.value.length));
    await page.locator('#paste-note').click();
    await page.waitForFunction(() => window.testState.note === 'Türkçe: ıİşğü öç · Norsk: æøå');
    assert.equal(await page.locator('#note').inputValue(), 'Türkçe: ıİşğü öç · Norsk: æøå');
    await page.locator('#note').fill('Kopyalanacak metin');
    await page.locator('#copy-note').click();
    assert.equal(await page.evaluate(() => window.testClipboard()), 'Kopyalanacak metin');
    await page.locator('#prepare-chat').click();
    assert.equal(await page.evaluate(() => window.testState.page), 'chat');
    assert.equal(await page.locator('#page-chat').isVisible(), true);

    await page.locator('[data-page="settings"]').click();
    await page.locator('#opacity').fill('60');
    await page.waitForFunction(() => window.testState.opacity === 0.6);
    assert.equal(await page.locator('#opacity-value').textContent(), '60%');
    await page.locator('#shortcut').selectOption('Control+Alt+C');
    assert.equal(await page.locator('#hotkey-label').textContent(), '⌃ ⌥ C');
    await page.locator('#login').check();
    assert.equal(await page.evaluate(() => window.testState.login), true);
    await page.screenshot({ path: path.join(outputs, 'CepCMD-Ayarlar.png') });

    // Minimum supported size: all footer and primary controls remain reachable.
    await page.setViewportSize({ width: 680, height: 500 });
    for (const tab of ['notes', 'settings']) {
      await page.locator(`[data-page="${tab}"]`).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const scrollable = page.locator(`#page-${tab}`);
      await scrollable.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const target = page.locator(tab === 'notes' ? '#prepare-chat' : '#quit');
      await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox();
      assert.ok(box.y >= 124 && box.y + box.height <= 460, `${tab} action remains visible`);
    }
    await page.locator('[data-page="chat"]').click();
    await page.evaluate(() => window.testError());
    assert.equal(await page.locator('#retry').isVisible(), true);
    assert.equal(await page.locator('#chat-heading').textContent(), 'Bağlantı kurulamadı');
    assert.deepEqual(errors, []);
    console.log('PASS: renderer navigation, note saving, Unicode paste, copy, opacity, shortcut, login toggle, minimum-size layout, and error recovery UI.');
    console.log('Desktop bridge mocked; native macOS and live ChatGPT not tested.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
