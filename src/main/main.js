const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { setupIpcHandlers } = require('./ipc-handlers');
const { maybeAutoUpdate } = require('./updater');

let mainWindow;

const ICON_PATH = path.join(__dirname, '../../assets/icon.ico');

function createWindow() {
  const opts = {
    width: 900,
    height: 700,
    minWidth: 700,
    minHeight: 580,
    frame: false,
    backgroundColor: '#0d0d0d',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
    show: false,
  };

  if (fs.existsSync(ICON_PATH)) opts.icon = ICON_PATH;

  mainWindow = new BrowserWindow(opts);

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('window:maximized', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('window:maximized', false);
  });
}

app.whenReady().then(() => {
  createWindow();
  setupIpcHandlers(mainWindow);

  // Keep yt-dlp fresh in the background so extractors (Facebook, Instagram,
  // TikTok, YouTube…) don't break as those sites change. Throttled internally.
  maybeAutoUpdate().then((res) => {
    if (res && res.updated) console.log('[updater] yt-dlp updated:', res.message);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
