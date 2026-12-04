"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopAPI", {
  isDesktop: true,
  loadDataSync: () => ipcRenderer.sendSync("storage:load"),
  saveData: (data) => ipcRenderer.send("storage:save", data),
  saveDataSync: (data) => ipcRenderer.sendSync("storage:saveSync", data),
  openDataFolder: () => ipcRenderer.invoke("app:openDataFolder"),
  getDataPath: () => ipcRenderer.sendSync("app:getDataPath"),
  setFocusActive: (active) => ipcRenderer.send("focus:setActive", Boolean(active))
});
