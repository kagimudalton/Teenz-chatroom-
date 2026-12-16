const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('teenzDesktop', { platform: process.platform, openExternal: (url) => ipcRenderer.invoke('open-external', url), focus: () => ipcRenderer.invoke('focus-window') })
