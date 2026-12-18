const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");

let serverProcess = null;
let mainWindow = null;
let tray = null;

function startServer() {
  serverProcess = spawn(process.execPath, [path.join(__dirname, "server.js")], {
    cwd: __dirname,
    stdio: "inherit",
    env: { ...process.env, PORT: "3000" }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 620,
    title: "JARVIS",
    backgroundColor: "#061114",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL("http://127.0.0.1:3000");
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("close", event => {
    if (!app.isQuiting) {
      event.prevent();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

function createTray() {
  const icon = nativeImage.createFromBitmap(Buffer.alloc(16 * 16 * 4), { width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip("JARVIS — Listening");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open JARVIS", click: showWindow },
    { type: "separator" },
    { label: "Quit JARVIS", click: quitApp }
  ]));
  tray.on("double-click", showWindow);
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function quitApp() {
  app.isQuiting = true;
  app.quit();
}

app.on("certificate-error", (event, webContents, url, error, certificate, callback) => callback(false));

app.whenReady().then(async () => {
  startServer();
  await new Promise(resolve => setTimeout(resolve, 600));
  createWindow();
  createTray();
});

app.on("window-all-closed", event => event.preventDefault());

app.on("before-quit", () => {
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
});

ipcMain.on("jarvis:show-window", showWindow);
ipcMain.on("jarvis:quit", quitApp);
