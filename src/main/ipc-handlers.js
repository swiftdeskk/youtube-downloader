const { ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { getVideoInfo, downloadVideo } = require('./downloader');
const { looksOutdated, looksRecoverable, updateYtDlp } = require('./updater');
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

  // Solo Facebook puede requerir cookies; nunca se sugieren para YouTube.
  function enrichError(msg, url) {
    if (!looksOutdated(msg)) return msg;
    let isFacebook = false;
    try { isFacebook = new URL(url).hostname.toLowerCase().endsWith('facebook.com') || new URL(url).hostname.toLowerCase() === 'fb.watch'; } catch {}
    if (!isFacebook) return msg;
    const s = getSettings();
    const hasCookies = (s.cookiesFile && fs.existsSync(s.cookiesFile)) ||
      (s.cookiesBrowser && s.cookiesBrowser !== 'none');
    if (hasCookies) return msg;
    return `${msg}\n\nEste video de Facebook puede requerir que inicies sesión. Abre Configuración, selecciona las cookies de tu navegador (o un archivo cookies.txt) e inténtalo de nuevo.`;
  }

  // Runs yt-dlp -U once, notifying the renderer so it can show progress.
  async function selfUpdate() {
    mainWindow.webContents.send('ytdlp:updating', true);
    const res = await updateYtDlp();
    mainWindow.webContents.send('ytdlp:updating', false);
    return res;
  }

  // Fetch video info
  ipcMain.handle('video:get-info', async (_e, url) => {
    try {
      return { success: true, data: await getVideoInfo(url) };
    } catch (err) {
      // Un extractor desactualizado o un "no disponible" temporal se
      // reintentan una vez tras actualizar yt-dlp.
      if (looksRecoverable(err.message)) {
        await selfUpdate();
        try {
          return { success: true, data: await getVideoInfo(url) };
        } catch (err2) {
          return { success: false, error: enrichError(err2.message, url) };
        }
      }
      return { success: false, error: enrichError(err.message, url) };
    }
  });

  // Runs a single download attempt. Resolves the outcome; does NOT surface
  // the error to the renderer, so the caller can decide whether to retry first.
  function attemptDownload({ url, format, outputDir, videoInfo }) {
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
          // Don't forward the raw error event; final handling decides that.
          if (progress.status === 'error') return;
          mainWindow.webContents.send('download:progress', progress);

          if (progress.status === 'downloading' && progress.percent != null) {
            mainWindow.setProgressBar(progress.percent / 100);
          }

          if (progress.status === 'complete') {
            mainWindow.setProgressBar(-1);
            addToHistory({
              url,
              title: videoInfo?.title || 'Desconocido',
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
          activeDownload = null;
          resolve({ success: false, error: err.message });
        }
      );

      if (!activeDownload) {
        resolve({ success: false, error: 'No se pudo iniciar el proceso de descarga.' });
      }
    });
  }

  // Start download
  ipcMain.handle('download:start', async (_e, params) => {
    let result = await attemptDownload(params);

    // Un extractor desactualizado o un fallo temporal se reintentan una vez.
    if (!result.success && looksRecoverable(result.error)) {
      await selfUpdate();
      result = await attemptDownload(params);
    }

    if (!result.success && result.error) {
      result.error = enrichError(result.error, params.url);
      mainWindow.webContents.send('download:progress', { status: 'error', error: result.error });
    }
    return result;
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
      title: 'Seleccionar carpeta de descarga',
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('dialog:select-cookies-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      title: 'Seleccionar cookies.txt',
      filters: [
        { name: 'Cookies', extensions: ['txt'] },
        { name: 'Todos los archivos', extensions: ['*'] },
      ],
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
