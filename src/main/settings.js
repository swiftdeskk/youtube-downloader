const { app } = require('electron');
const path = require('path');
const fs = require('fs');

function settingsFile() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function getDefaults() {
  return {
    defaultFormat: 'mp4',
    defaultDownloadDir: app.getPath('downloads'),
    autoOpenAfterDownload: false,
    cookiesBrowser: 'none',
    cookiesFile: '',
    lastYtDlpUpdate: 0,
  };
}

function getSettings() {
  const file = settingsFile();
  try {
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8');
      return { ...getDefaults(), ...JSON.parse(raw) };
    }
  } catch {
    // Fall through to defaults
  }
  return getDefaults();
}

function saveSettings(settings) {
  const file = settingsFile();
  try {
    const merged = { ...getSettings(), ...settings };
    fs.writeFileSync(file, JSON.stringify(merged, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Failed to save settings:', err);
    return false;
  }
}

module.exports = { getSettings, saveSettings };
