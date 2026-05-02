const { ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { getVideoInfo, downloadVideo } = require('./downloader');
const { getSettings, saveSettings } = require('./settings');
const { getHistory, addToHistory, clearHistory, removeFromHistory } = require('./history');

let activeDownload = null;


function showInFolderSafe(filePath) {
  if (!filePath) return;
  if (fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
  } else {
    const dir = path.dirname(filePath);
    shell.openPath(fs.existsSync(dir) ? dir : path.dirname(dir));
  }
}

function getAppIconDataUrl() {
  const iconPath = path.join(__dirname, '../../assets/icon.ico');
  if (!fs.existsSync(iconPath)) return null;
  try {
    const img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return null;
    return img.resize({ width: 20, height: 20 }).toDataURL();
  } catch {
    return null;
  }
}

function setupIpcHandlers(mainWindow) {
  // Window controls
  ipcMain.on('window:minimize', () => mainWindow.minimize());
  ipcMain.on('window:maximize', () => {
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow.close());

  ipcMain.handle('app:get-icon', () => getAppIconDataUrl());

  // Fetch video info
  ipcMain.handle('video:get-info', async (_e, url) => {
    try {
      const data = await getVideoInfo(url);
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Start download
  ipcMain.handle('download:start', (_e, { url, format, outputDir, videoInfo }) => {
    return new Promise((resolve) => {
      if (activeDownload) {
        activeDownload.kill();
        activeDownload = null;
      }

      activeDownload = downloadVideo(
        url,
        format,
        outputDir,
        (progress) => {
          mainWindow.webContents.send('download:progress', progress);

          if (progress.status === 'downloading' && progress.percent != null) {
            mainWindow.setProgressBar(progress.percent / 100);
          }

          if (progress.status === 'complete') {
            mainWindow.setProgressBar(-1);
            addToHistory({
              url,
              title: videoInfo?.title || 'Unknown',
              thumbnail: videoInfo?.thumbnail || '',
              format,
              filename: progress.filename,
              outputDir: progress.outputDir,
            });
            activeDownload = null;
            resolve({ success: true, filename: progress.filename });
          }
        },
        (err) => {
          mainWindow.setProgressBar(-1);
          mainWindow.webContents.send('download:progress', { status: 'error', error: err.message });
          activeDownload = null;
          resolve({ success: false, error: err.message });
        }
      );

      if (!activeDownload) {
        resolve({ success: false, error: 'Failed to start download process.' });
      }
    });
  });

  // Cancel download
  ipcMain.on('download:cancel', () => {
    if (activeDownload) {
      activeDownload.kill();
      activeDownload = null;
      mainWindow.setProgressBar(-1);
    }
  });

  // Folder dialog
  ipcMain.handle('dialog:select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select Download Folder',
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.on('shell:open-folder', (_e, folderPath) => shell.openPath(folderPath));
  ipcMain.on('shell:show-in-folder', (_e, filePath) => showInFolderSafe(filePath));

  // History
  ipcMain.handle('history:get', () => getHistory());
  ipcMain.handle('history:clear', () => clearHistory());
  ipcMain.handle('history:remove', (_e, id) => removeFromHistory(id));

  // Settings
  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:save', (_e, settings) => saveSettings(settings));
}

module.exports = { setupIpcHandlers };
