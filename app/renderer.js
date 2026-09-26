'use strict';
const $ = selector => document.querySelector(selector);
const api = window.cep;
let state;
let messageTimer;
let noteWrites = Promise.resolve();
let noteRevision = 0;
let chatLoaded = false;

function message(text) {
  $('#message').textContent = text;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $('#message').textContent = ''; }, 6500);
}

async function attempt(work) {
  try { return await work(); }
  catch (error) { message(error?.message || 'İşlem tamamlanamadı.'); }
}

function render(next) {
  state = next;
  document.body.classList.toggle('mac', next.platform === 'darwin');
  for (const tab of document.querySelectorAll('[data-page]')) {
    const active = tab.dataset.page === next.page;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-pressed', String(active));
  }
  for (const page of ['chat', 'notes', 'settings']) $(`#page-${page}`).hidden = page !== next.page;
  $('#chat-tools').hidden = next.page !== 'chat';
  $('#opacity').min = String(Math.round(next.minOpacity * 100));
  $('#opacity').value = String(Math.round(next.opacity * 100));
  $('#opacity-value').textContent = `${Math.round(next.opacity * 100)}%`;
  $('#shortcut').value = next.shortcut;
  $('#shortcut-error').hidden = !next.shortcutError;
  $('#shortcut-error').textContent = next.shortcutError;
  $('#hotkey-label').textContent = next.shortcuts.find(s => s.value === next.shortcut)?.label || '';
  $('#login').checked = next.login;
  $('#login').disabled = !next.canSetLogin;
  if (!next.canSetLogin) $('#login-hint').textContent = 'Bu özellik Mac’e kurulu uygulamada kullanılabilir.';
  $('#status-dot').className = next.chatStatus.kind;
  $('#status').textContent = next.chatStatus.kind === 'loading' ? 'Bağlanıyor…' : next.chatStatus.host;
  const failed = next.chatStatus.kind === 'error';
  if (next.chatStatus.kind === 'ready') chatLoaded = true;
  // The ChatGPT view is transparent, so the placeholder would show through it.
  $('.chat-empty').hidden = chatLoaded && !failed;
  $('#chat-heading').textContent = failed ? 'Bağlantı kurulamadı' : 'ChatGPT açılıyor';
  $('#chat-description').textContent = failed ? next.chatStatus.text : 'Hesabına giriş yaptıktan sonra sohbet etmeye başlayabilirsin.';
  $('#retry').hidden = !failed;
  if (next.shortcutError && next.page !== 'settings') message(next.shortcutError);
  if (next.storageError) { $('#save-status').textContent = next.storageError; message(next.storageError); }
}

function saveNote() {
  const text = $('#note').value;
  const revision = ++noteRevision;
  $('#char-count').textContent = `${text.length.toLocaleString('tr-TR')} karakter`;
  $('#save-status').textContent = 'Kaydediliyor…';
  // Send immediately; Electron preserves IPC order. Revision guards prevent
  // a late acknowledgement from replacing the newest visible save status.
  noteWrites = api.note(text).then(result => {
    if (revision === noteRevision) $('#save-status').textContent = result.ok ? 'Kaydedildi' : result.message;
  }).catch(() => {
    if (revision === noteRevision) $('#save-status').textContent = 'Kaydedilemedi; metni kopyala.';
  });
}

async function start() {
  if (!api) {
    $('#chat-heading').textContent = 'CepCMD uygulamasını aç';
    $('#chat-description').textContent = 'Bu arayüz, Mac’e kurulan CepCMD uygulamasının içinde çalışır.';
    return;
  }
  const initial = await api.initial();
  for (const shortcut of initial.shortcuts) {
    const option = document.createElement('option');
    option.value = shortcut.value; option.textContent = shortcut.label;
    $('#shortcut').append(option);
  }
  $('#note').value = initial.note;
  $('#char-count').textContent = `${initial.note.length.toLocaleString('tr-TR')} karakter`;
  render(initial);
  api.onState(render);
  api.onMessage(message);
  for (const button of document.querySelectorAll('[data-page]')) button.addEventListener('click', () => attempt(() => api.page(button.dataset.page)));
  $('#opacity').addEventListener('input', event => attempt(() => api.opacity(Number(event.target.value) / 100)));
  $('#hide').addEventListener('click', () => attempt(async () => { await noteWrites; await api.hide(); }));
  $('#quit').addEventListener('click', () => attempt(async () => { await noteWrites; await api.quit(); }));
  $('#login').addEventListener('change', event => attempt(() => api.login(event.target.checked)));
  $('#shortcut').addEventListener('change', () => attempt(async () => {
    const next = await api.shortcut($('#shortcut').value);
    render(next);
    message(next.ok ? 'Kısayol değiştirildi.' : next.shortcutError);
  }));
  $('#note').addEventListener('input', saveNote);
  $('#paste-note').addEventListener('click', () => attempt(async () => {
    const text = await api.readClipboard();
    const field = $('#note');
    const length = field.value.length - (field.selectionEnd - field.selectionStart) + text.length;
    if (length > 250000) { message('Not en fazla 250.000 karakter olabilir.'); return; }
    field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
    field.focus(); saveNote(); message(text ? 'Panodaki metin yapıştırıldı.' : 'Panoda metin bulunamadı.');
  }));
  $('#copy-note').addEventListener('click', () => attempt(async () => {
    await api.writeClipboard($('#note').value); message('Not panoya kopyalandı.');
  }));
  $('#prepare-chat').addEventListener('click', () => attempt(async () => {
    await api.writeClipboard($('#note').value);
    await api.page('chat');
    message('Not kopyalandı. ChatGPT yazı alanına tıkla ve ⌘V ile yapıştır.');
  }));
  // Mouse-down must not steal the focused field/selection in the ChatGPT view.
  for (const id of ['copy-chat', 'paste-chat']) $(`#${id}`).addEventListener('mousedown', event => event.preventDefault());
  $('#copy-chat').addEventListener('click', () => attempt(async () => { await api.copyChat(); message('Seçili metin için kopyalama komutu verildi.'); }));
  $('#paste-chat').addEventListener('click', () => attempt(async () => {
    const ok = await api.pasteChat();
    message(ok ? 'Yapıştırma komutu verildi. Önce yazı alanını seçmiş olmalısın.' : 'Önce ChatGPT sayfasını yükle.');
  }));
  for (const id of ['external', 'open-external-error']) $(`#${id}`).addEventListener('click', () => attempt(() => api.external()));
  for (const id of ['retry', 'reload']) $(`#${id}`).addEventListener('click', () => attempt(() => api.reload()));
}
start().catch(() => message('Arayüz başlatılamadı. Uygulamayı kapatıp yeniden aç.'));
