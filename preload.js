const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("jarvisDesktop", {
  showWindow: () => ipcRenderer.send("jarvis:show-window"),
  quit: () => ipcRenderer.send("jarvis:quit")
});
