const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const MAX_ENTRIES = 200;

function historyFile() {
  return path.join(app.getPath('userData'), 'history.json');
}

function readHistory() {
  const HISTORY_FILE = historyFile();
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    }
  } catch {
    // Return empty on parse error
  }
  return [];
}

function writeHistory(history) {
  fs.writeFileSync(historyFile(), JSON.stringify(history, null, 2), 'utf8');
}

function getHistory() {
  return readHistory();
}

function addToHistory(entry) {
  try {
    const history = readHistory();
    history.unshift({
      id: Date.now(),
      date: new Date().toISOString(),
      url: entry.url || '',
      title: entry.title || 'Desconocido',
      thumbnail: entry.thumbnail || '',
      format: entry.format || 'mp4',
      filename: entry.filename || '',
      outputDir: entry.outputDir || '',
    });
    if (history.length > MAX_ENTRIES) history.splice(MAX_ENTRIES);
    writeHistory(history);
  } catch (err) {
    console.error('Failed to write history:', err);
  }
}

function clearHistory() {
  try {
    writeHistory([]);
    return true;
  } catch {
    return false;
  }
}

function removeFromHistory(id) {
  try {
    const history = readHistory().filter((item) => item.id !== id);
    writeHistory(history);
    return true;
  } catch {
    return false;
  }
}

module.exports = { getHistory, addToHistory, clearHistory, removeFromHistory };
