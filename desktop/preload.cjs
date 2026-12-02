const { contextBridge } = require('electron')
contextBridge.exposeInMainWorld('teenzDesktop', { platform: process.platform })
