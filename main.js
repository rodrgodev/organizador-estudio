"use strict";

const fs = require("fs");
const path = require("path");
const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  dialog,
  shell,
  powerSaveBlocker,
  screen
} = require("electron");

app.setName("Organizador de Estudio");
if (process.platform === "win32") {
  app.setAppUserModelId("com.personal.organizadorestudio");
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;
let focusBlockerId = null;

function getDataPath() {
  return path.join(app.getPath("userData"), "datos.json");
}

function getWindowStatePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function ensureUserDataDir() {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
}

function readDataFile() {
  const dataPath = getDataPath();
  try {
    if (!fs.existsSync(dataPath)) {
      return {};
    }
    const raw = fs.readFileSync(dataPath, "utf8");
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    // Respaldar archivo corrupto antes de devolver objeto vacío
    try {
      const backupPath = path.join(
        app.getPath("userData"),
        `datos.corrupt-${Date.now()}.json`
      );
      if (fs.existsSync(dataPath)) {
        fs.copyFileSync(dataPath, backupPath);
      }
    } catch {
      // Ignorar fallo de respaldo
    }
    return {};
  }
}

function writeDataFile(data) {
  const dataPath = getDataPath();
  const tmpPath = `${dataPath}.tmp`;
  try {
    ensureUserDataDir();
    const payload = JSON.stringify(
      data && typeof data === "object" ? data : {},
      null,
      2
    );
    fs.writeFileSync(tmpPath, payload, "utf8");
    try {
      fs.renameSync(tmpPath, dataPath);
    } catch {
      fs.writeFileSync(dataPath, payload, "utf8");
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    }
    return true;
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignorar limpieza fallida
    }
    return false;
  }
}

function readWindowState() {
  const defaults = { width: 1360, height: 840, isMaximized: false };
  try {
    const statePath = getWindowStatePath();
    if (!fs.existsSync(statePath)) return defaults;
    const saved = JSON.parse(fs.readFileSync(statePath, "utf8"));
    const width = Math.max(900, Number(saved.width) || defaults.width);
    const height = Math.max(620, Number(saved.height) || defaults.height);
    const result = {
      width,
      height,
      isMaximized: Boolean(saved.isMaximized)
    };

    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const displays = screen.getAllDisplays();
      const visible = displays.some((d) => {
        const b = d.workArea;
        return (
          saved.x + width > b.x + 80 &&
          saved.x < b.x + b.width - 80 &&
          saved.y + height > b.y + 80 &&
          saved.y < b.y + b.height - 80
        );
      });
      if (visible) {
        result.x = saved.x;
        result.y = saved.y;
      }
    }
    return result;
  } catch {
    return defaults;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    ensureUserDataDir();
    const bounds = win.getNormalBounds();
    const payload = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized: win.isMaximized()
    };
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload, null, 2), "utf8");
  } catch {
    // Ignorar error al guardar tamaño de ventana
  }
}

function setFocusPowerBlocker(active) {
  if (active) {
    if (focusBlockerId === null) {
      focusBlockerId = powerSaveBlocker.start("prevent-display-sleep");
    }
  } else if (focusBlockerId !== null) {
    if (powerSaveBlocker.isStarted(focusBlockerId)) {
      powerSaveBlocker.stop(focusBlockerId);
    }
    focusBlockerId = null;
  }
}

function openDataLocation() {
  ensureUserDataDir();
  const dataPath = getDataPath();
  if (fs.existsSync(dataPath)) {
    shell.showItemInFolder(dataPath);
    return true;
  }
  shell.openPath(app.getPath("userData"));
  return true;
}

function buildSpanishMenu() {
  const template = [
    {
      label: "Archivo",
      submenu: [
        {
          label: "Abrir ubicación de datos (datos.json)",
          click: () => openDataLocation()
        },
        { type: "separator" },
        {
          label: "Salir",
          accelerator: "Alt+F4",
          role: "quit"
        }
      ]
    },
    {
      label: "Ver",
      submenu: [
        { label: "Pantalla completa", role: "togglefullscreen" },
        { label: "Recargar", role: "reload" },
        { type: "separator" },
        { label: "Acercar", role: "zoomIn" },
        { label: "Alejar", role: "zoomOut" },
        { label: "Tamaño real", role: "resetZoom" }
      ]
    },
    {
      label: "Ayuda",
      submenu: [
        {
          label: "Acerca de Organizador de Estudio",
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "Acerca de Organizador de Estudio",
              message: `Organizador de Estudio v${app.getVersion()}`,
              detail: `Tus datos se guardan automáticamente en:\n${getDataPath()}`
            });
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow() {
  const saved = readWindowState();
  const preferredIcon = path.join(__dirname, "assets", process.platform === "win32" ? "icon.ico" : "icon.png");
  const fallbackIcon = path.join(__dirname, "assets", "icon.png");
  const iconPath = fs.existsSync(preferredIcon) ? preferredIcon : fallbackIcon;

  mainWindow = new BrowserWindow({
    x: saved.x,
    y: saved.y,
    width: saved.width,
    height: saved.height,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: "#FAF6EF",
    show: false,
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (saved.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  mainWindow.on("close", () => {
    saveWindowState(mainWindow);
    setFocusPowerBlocker(false);
  });

  mainWindow.on("closed", () => {
    setFocusPowerBlocker(false);
    mainWindow = null;
  });

  // Seguridad: impedir navegación externa o ventanas emergentes
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) {
      event.preventDefault();
    }
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));
}

function registerIpcHandlers() {
  ipcMain.on("storage:load", (event) => {
    event.returnValue = readDataFile();
  });

  ipcMain.on("storage:save", (_event, data) => {
    writeDataFile(data);
  });

  ipcMain.on("storage:saveSync", (event, data) => {
    event.returnValue = writeDataFile(data);
  });

  ipcMain.handle("app:openDataFolder", () => openDataLocation());

  ipcMain.on("app:getDataPath", (event) => {
    event.returnValue = getDataPath();
  });

  ipcMain.on("focus:setActive", (_event, active) => {
    setFocusPowerBlocker(Boolean(active));
  });
}

if (gotSingleInstanceLock) {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    ensureUserDataDir();
    if (!fs.existsSync(getDataPath())) {
      writeDataFile({});
    }
    registerIpcHandlers();
    buildSpanishMenu();
    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on("before-quit", () => {
    setFocusPowerBlocker(false);
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
