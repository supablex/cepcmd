'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const invoke = (channel, ...args) => ipcRenderer.invoke(`cepcmd:${channel}`, ...args);
contextBridge.exposeInMainWorld('cep', Object.freeze({
  initial: () => invoke('initial'),
  page: value => invoke('page', value),
  opacity: value => invoke('opacity', value),
  hide: () => invoke('hide'),
  quit: () => invoke('quit'),
  shortcut: value => invoke('shortcut', value),
  login: value => invoke('login', value),
  note: text => invoke('note', text),
  readClipboard: () => invoke('read-clipboard'),
  writeClipboard: text => invoke('write-clipboard', text),
  copyChat: () => invoke('copy-chat'),
  pasteChat: () => invoke('paste-chat'),
  reload: () => invoke('reload'),
  external: () => invoke('external'),
  onState: callback => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('cepcmd:state', listener);
    return () => ipcRenderer.removeListener('cepcmd:state', listener);
  },
  onMessage: callback => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on('cepcmd:message', listener);
    return () => ipcRenderer.removeListener('cepcmd:message', listener);
  }
}));
