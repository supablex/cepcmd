'use strict';

const {
  app, BrowserWindow, WebContentsView, Menu, Tray, nativeImage,
  globalShortcut, ipcMain, clipboard, session, shell, dialog, screen
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  CHAT_URL, SHORTCUTS, MIN_OPACITY, parseHTTPS, isChatURL, isEmbeddedURL,
  normalizeSettings, normalizeOpacity, boundedText, changeShortcut, revealAction
} = require('./core.cjs');

app.setName('CepCMD');
const localURL = pathToFileURL(path.join(__dirname, 'index.html')).href;
const isMac = process.platform === 'darwin';
// Makes ChatGPT's own surfaces see-through so the window's blur shows behind it.
const CHAT_GLASS_CSS = fs.readFileSync(path.join(__dirname, 'chat-glass.css'), 'utf8');
let win, chat, tray, settings, settingsFile;
let quitting = false;
let page = 'chat';
let registeredShortcut = null;
let shortcutError = '';
let storageError = '';
let blurGraceUntil = 0;
let pendingSaveDialogs = 0;
let chatStatus = { kind: 'loading', text: 'ChatGPT açılıyor…', host: 'chatgpt.com' };
const authWindows = new Set();

function readSettings() {
  try { return normalizeSettings(JSON.parse(fs.readFileSync(settingsFile, 'utf8'))); }
  catch (error) {
    if (error.code !== 'ENOENT') {
      storageError = 'Kaydedilmiş ayarlar okunamadı. Varsayılan ayarlar kullanılıyor.';
      // Keep the original available for recovery before replacing invalid JSON.
      try { fs.copyFileSync(settingsFile, `${settingsFile}.backup-${Date.now()}`, fs.constants.COPYFILE_EXCL); }
      catch { /* The normal save path will also report any disk-access failure. */ }
    }
    return normalizeSettings();
  }
}

function persistNow() {
  try {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true, mode: 0o700 });
    const temp = `${settingsFile}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(settings), { mode: 0o600 });
    fs.renameSync(temp, settingsFile);
    storageError = '';
    return true;
  } catch {
    storageError = 'Not diske kaydedilemedi. Kapatmadan önce metnini kopyala.';
    return false;
  }
}

function snapshot() {
  return {
    opacity: settings.opacity, minOpacity: MIN_OPACITY, shortcut: settings.shortcut,
    shortcuts: SHORTCUTS, shortcutError, storageError, page,
    chatStatus, platform: process.platform,
    login: process.platform === 'darwin' && app.isPackaged
      ? app.getLoginItemSettings().openAtLogin : false,
    canSetLogin: process.platform === 'darwin' && app.isPackaged
  };
}

function publish() {
  if (win && !win.isDestroyed() && !win.webContents.isLoadingMainFrame())
    win.webContents.send('cepcmd:state', snapshot());
}

function notify(message) {
  if (win && !win.isDestroyed()) win.webContents.send('cepcmd:message', message);
}

function layoutChat() {
  if (!win || !chat || win.isDestroyed() || chat.webContents.isDestroyed()) return;
  const [width, height] = win.getContentSize();
  chat.setBounds({ x: 12, y: 124, width: Math.max(0, width - 24), height: Math.max(0, height - 164) });
  chat.setVisible(page === 'chat' && chatStatus.kind !== 'error');
}

function choosePage(next) {
  if (!['chat', 'notes', 'settings'].includes(next)) return;
  page = next;
  layoutChat();
  if (page === 'chat' && chatStatus.kind !== 'error') chat.webContents.focus();
  else win.webContents.focus();
  publish();
}

// Same launcher logic as SuperCmd: a panel that opens on the current Space
// (also over full-screen apps), stays above everything and hides on blur.
function bringForward() {
  if (!win || win.isDestroyed()) return;
  // Space switches and window managers can fire blur right after show.
  blurGraceUntil = Date.now() + 400;
  // Keep at least part of the window reachable after a monitor is disconnected.
  const bounds = win.getBounds();
  if (!screen.getAllDisplays().some(({ workArea: area }) =>
    bounds.x + bounds.width > area.x + 60 && bounds.x < area.x + area.width - 60 &&
    bounds.y + bounds.height > area.y + 60 && bounds.y < area.y + area.height - 60)) win.center();
  win.setAlwaysOnTop(true, 'pop-up-menu');
  if (isMac) {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    app.focus({ steal: true });
  }
  win.show();
  win.focus();
  win.moveTop();
  for (const child of authWindows) { child.show(); child.focus(); }
  if (page === 'chat' && chatStatus.kind !== 'error') chat.webContents.focus();
  if (isMac) setTimeout(() => {
    // Pin the panel to the Space it just appeared on.
    if (win && !win.isDestroyed() && win.isVisible())
      win.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: true, skipTransformProcessType: true });
  }, 80);
}

function hideWindow() {
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  for (const child of authWindows) child.hide();
  win.hide();
}

function toggleWindow() {
  if (revealAction(win.isVisible(), win.isFocused(), win.isMinimized()) === 'hide') hideWindow();
  else bringForward();
}

function setOpacity(value) {
  if (typeof value !== 'number') throw new Error('Geçersiz ayar.');
  settings.opacity = normalizeOpacity(value);
  win.setOpacity(settings.opacity);
  persistNow();
  publish();
}

function installShortcut(next) {
  if (!changeShortcut(globalShortcut, registeredShortcut, next, toggleWindow)) {
    shortcutError = 'Bu kısayol başka bir uygulamada kullanılıyor olabilir. Ayarlar’dan başka birini seç.';
    publish();
    return false;
  }
  registeredShortcut = next;
  settings.shortcut = next;
  shortcutError = '';
  persistNow();
  rebuildMenus();
  publish();
  return true;
}

function safeExternal(value) {
  const url = parseHTTPS(value);
  if (!url) return;
  shell.openExternal(url.href).catch(() => notify('Bağlantı tarayıcıda açılamadı.'));
}

function attachNavigationGuards(contents) {
  contents.on('will-navigate', (event, url) => {
    if (!isEmbeddedURL(url)) { event.preventDefault(); safeExternal(url); }
  });
  contents.on('will-redirect', (event, url) => {
    // Unknown redirects are blocked; only a user click opens an external site.
    if (!isEmbeddedURL(url)) { event.preventDefault(); notify('Bu yönlendirme uygulama içinde açılamadı. Tarayıcıda aç düğmesini kullanabilirsin.'); }
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (isEmbeddedURL(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: {
        width: 600, height: 760, parent: win, modal: true,
        autoHideMenuBar: true, title: 'CepCMD · Oturum aç',
        webPreferences: {
          partition: 'persist:cepcmd-chat', nodeIntegration: false,
          contextIsolation: true, sandbox: true, webSecurity: true
        }
      } };
    }
    safeExternal(url);
    return { action: 'deny' };
  });
  contents.on('did-create-window', child => {
    authWindows.add(child);
    child.on('closed', () => authWindows.delete(child));
    attachNavigationGuards(child.webContents);
  });
  contents.on('context-menu', (_event, params) => {
    const operate = action => { contents.focus(); contents[action](); };
    const items = [
      { label: 'Kopyala', click: () => operate('copy'), enabled: !!params.selectionText },
      { label: 'Yapıştır', click: () => operate('paste'), enabled: params.isEditable },
      { label: 'Tümünü seç', click: () => operate('selectAll') }
    ];
    if (params.linkURL && parseHTTPS(params.linkURL)) {
      items.push({ type: 'separator' }, { label: 'Bağlantıyı tarayıcıda aç', click: () => safeExternal(params.linkURL) });
    }
    Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(contents) || win });
  });
}

function setupSession() {
  const remoteSession = session.fromPartition('persist:cepcmd-chat');
  // Normal keyboard/menu paste remains available. Background clipboard reading,
  // media, desktop capture and device access are not granted to remote pages.
  remoteSession.setPermissionCheckHandler((_wc, permission, origin) =>
    permission === 'clipboard-sanitized-write' && isChatURL(origin));
  remoteSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    const origin = details.requestingUrl || details.securityOrigin || contents?.getURL() || '';
    callback(permission === 'clipboard-sanitized-write' && isChatURL(origin));
  });
  remoteSession.on('will-download', async (_event, item) => {
    item.setSaveDialogOptions({ title: 'Dosyayı kaydet' });
    // Keep the panel open while the save dialog has focus.
    pendingSaveDialogs++;
    let dialogOpen = true;
    const dialogDone = () => { if (dialogOpen) { dialogOpen = false; pendingSaveDialogs--; } };
    item.once('updated', dialogDone);
    item.on('done', (_e, state) => {
      dialogDone();
      if (state === 'completed') notify('Dosya kaydedildi.');
      else if (state !== 'cancelled') notify('İndirme tamamlanamadı.');
    });
  });
  return remoteSession;
}

async function loadChat() {
  chatStatus = { kind: 'loading', text: 'ChatGPT açılıyor…', host: 'chatgpt.com' };
  layoutChat(); publish();
  try { await chat.webContents.loadURL(CHAT_URL); }
  catch { /* did-fail-load supplies the visible error */ }
}

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(900, area.width), height: Math.min(760, area.height),
    minWidth: 680, minHeight: 500, title: 'CepCMD', show: false,
    backgroundColor: '#00000000', autoHideMenuBar: true,
    vibrancy: 'under-window', visualEffectState: 'active',
    alwaysOnTop: true, skipTaskbar: true, acceptFirstMouse: true,
    minimizable: false, maximizable: false, fullscreenable: false,
    ...(isMac ? { type: 'panel', hiddenInMissionControl: true } : {}),
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 18, y: 23 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true,
      webSecurity: true, spellcheck: false
    }
  });
  win.setAlwaysOnTop(true, 'pop-up-menu');
  win.setOpacity(settings.opacity);
  chat = new WebContentsView({ webPreferences: {
    session: setupSession(), nodeIntegration: false,
    contextIsolation: true, sandbox: true, webSecurity: true,
    spellcheck: true
  } });
  chat.setBackgroundColor('#00000000');
  win.contentView.addChildView(chat);
  attachNavigationGuards(chat.webContents);
  chat.webContents.on('dom-ready', () => {
    if (isChatURL(chat.webContents.getURL()))
      chat.webContents.insertCSS(CHAT_GLASS_CSS, { cssOrigin: 'user' }).catch(() => {});
  });

  chat.webContents.on('did-start-loading', () => {
    chatStatus = { ...chatStatus, kind: 'loading', text: 'Yükleniyor…' };
    publish();
  });
  chat.webContents.on('did-stop-loading', () => {
    if (chatStatus.kind !== 'error') {
      const url = parseHTTPS(chat.webContents.getURL());
      chatStatus = { kind: 'ready', text: 'Hazır', host: url?.hostname || 'chatgpt.com' };
    }
    layoutChat(); publish();
  });
  chat.webContents.on('did-navigate', (_e, url) => {
    chatStatus.host = parseHTTPS(url)?.hostname || '';
    publish();
  });
  chat.webContents.on('did-fail-load', (_e, code, _description, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    chatStatus = { kind: 'error', text: 'ChatGPT yüklenemedi. Bağlantını kontrol edip yeniden dene.', host: 'chatgpt.com' };
    layoutChat(); publish();
  });
  chat.webContents.on('render-process-gone', () => {
    chatStatus = { kind: 'error', text: 'ChatGPT sayfası kapandı. Yeniden yükleyebilirsin.', host: 'chatgpt.com' };
    layoutChat(); publish();
  });
  // The local shell never navigates to remote content or creates windows.
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('resize', layoutChat);
  win.on('blur', () => {
    if (Date.now() < blurGraceUntil) return;
    // Let focus settle so moving into our own login/save sheets doesn't hide.
    setTimeout(() => {
      if (quitting || authWindows.size || pendingSaveDialogs > 0) return;
      if (BrowserWindow.getFocusedWindow()) return;
      hideWindow();
    }, 60);
  });
  win.on('close', event => {
    if (!quitting) {
      event.preventDefault();
      hideWindow();
    }
  });
  win.on('closed', () => {
    if (chat && !chat.webContents.isDestroyed()) chat.webContents.close();
    chat = null; win = null;
  });
  win.once('ready-to-show', () => {
    layoutChat();
    bringForward();
    if (isMac) {
      // Like SuperCmd: no Dock icon; hide it only after the first show so
      // macOS still grants foreground status on launch.
      app.setActivationPolicy('accessory');
      setTimeout(bringForward, 150);
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  layoutChat();
  loadChat();
}

function focusedContents() {
  const focused = BrowserWindow.getFocusedWindow();
  if (focused && focused !== win) return focused.webContents;
  return page === 'chat' && chatStatus.kind !== 'error' ? chat.webContents : win.webContents;
}

function edit(action) { const target = focusedContents(); target.focus(); target[action](); }

function rebuildMenus() {
  const menu = Menu.buildFromTemplate([
    { label: 'CepCMD', submenu: [
      { label: 'CepCMD’yi göster', click: bringForward },
      { label: 'Ayarlar', accelerator: 'CommandOrControl+,', click: () => { bringForward(); choosePage('settings'); } },
      { type: 'separator' },
      { label: 'Gizle', accelerator: 'CommandOrControl+W', click: hideWindow },
      { label: 'CepCMD’den çık', accelerator: 'CommandOrControl+Q', click: () => app.quit() }
    ] },
    { label: 'Düzenle', submenu: [
      { label: 'Geri al', accelerator: 'CommandOrControl+Z', click: () => edit('undo') },
      { label: 'Yinele', accelerator: 'CommandOrControl+Shift+Z', click: () => edit('redo') },
      { type: 'separator' },
      { label: 'Kes', accelerator: 'CommandOrControl+X', click: () => edit('cut') },
      { label: 'Kopyala', accelerator: 'CommandOrControl+C', click: () => edit('copy') },
      { label: 'Yapıştır', accelerator: 'CommandOrControl+V', click: () => edit('paste') },
      { label: 'Tümünü seç', accelerator: 'CommandOrControl+A', click: () => edit('selectAll') }
    ] },
    { label: 'Görünüm', submenu: [
      { label: 'ChatGPT', accelerator: 'CommandOrControl+1', click: () => choosePage('chat') },
      { label: 'Notlar', accelerator: 'CommandOrControl+2', click: () => choosePage('notes') },
      { type: 'separator' },
      { label: 'Sayfayı yenile', accelerator: 'CommandOrControl+R', click: () => { choosePage('chat'); loadChat(); } }
    ] }
  ]);
  Menu.setApplicationMenu(menu);
  if (tray) tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'CepCMD’yi göster', click: bringForward },
    { label: 'Ayarlar', click: () => { bringForward(); choosePage('settings'); } },
    { type: 'separator' },
    { label: 'CepCMD’den çık', click: () => app.quit() }
  ]));
}

function setupIPC() {
  function handle(channel, callback) {
    ipcMain.handle(`cepcmd:${channel}`, async (event, ...args) => {
      if (!win || event.sender !== win.webContents ||
          event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== localURL)
        throw new Error('Yetkisiz istek.');
      return callback(...args);
    });
  }
  handle('initial', () => ({ ...snapshot(), note: settings.note }));
  handle('page', next => { choosePage(next); return snapshot(); });
  handle('opacity', value => { setOpacity(value); return snapshot(); });
  handle('hide', () => hideWindow());
  handle('quit', () => app.quit());
  handle('shortcut', value => ({ ok: installShortcut(value), ...snapshot() }));
  handle('login', value => {
    if (typeof value !== 'boolean' || process.platform !== 'darwin' || !app.isPackaged) return snapshot();
    app.setLoginItemSettings({ openAtLogin: value });
    publish(); return snapshot();
  });
  handle('note', value => {
    settings.note = boundedText(value);
    // Save before acknowledging so a quick quit cannot lose a debounced edit.
    const ok = persistNow();
    return { ok, message: storageError };
  });
  handle('read-clipboard', async () => boundedText(await clipboard.readText()));
  handle('write-clipboard', async text => { await clipboard.writeText(boundedText(text)); return true; });
  handle('copy-chat', () => { chat.webContents.copy(); return true; });
  handle('paste-chat', () => {
    if (page !== 'chat' || chatStatus.kind === 'error') return false;
    chat.webContents.focus(); chat.webContents.paste(); return true;
  });
  handle('reload', () => { choosePage('chat'); loadChat(); });
  handle('external', () => safeExternal(isChatURL(chat.webContents.getURL()) ? chat.webContents.getURL() : CHAT_URL));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', bringForward);
  app.whenReady().then(() => {
    settingsFile = path.join(app.getPath('userData'), 'settings.json');
    settings = readSettings();
    setupIPC();
    createWindow();
    const icon = nativeImage.createFromPath(path.join(__dirname, 'trayTemplate.png'));
    icon.setTemplateImage(true);
    tray = new Tray(icon);
    tray.setToolTip('CepCMD');
    tray.on('click', bringForward);
    installShortcut(settings.shortcut);
    rebuildMenus();
  }).catch(error => {
    dialog.showErrorBox('CepCMD açılamadı', error.message);
    app.quit();
  });
  app.on('activate', bringForward);
  app.on('before-quit', () => {
    quitting = true;
    if (settings) persistNow();
    for (const child of authWindows) child.destroy();
  });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); tray?.destroy(); });
  // A normal Quit or OS termination is always respected.
  app.on('window-all-closed', () => { if (quitting) app.quit(); });
}
