const { spawn } = require('child_process');
const fs = require('fs');
const { getBinaryPath } = require('./downloader');
const { getSettings, saveSettings } = require('./settings');

// Errors that usually mean the bundled yt-dlp is out of date and an extractor
// broke (Facebook/Instagram/TikTok/YouTube change their sites frequently).
const OUTDATED_PATTERNS = [
  /Cannot parse data/i,
  /Unable to extract/i,
  /please report this issue/i,
  /Confirm you are on the latest version/i,
  /nsig extraction failed/i,
  /[Ss]ignature extraction failed/i,
  /Failed to extract any player response/i,
  /not a bug in yt-dlp/i,
];

// Algunas plataformas devuelven "Video unavailable" de forma temporal aun
// cuando el enlace sigue siendo público. Un segundo intento tras actualizar
// yt-dlp suele resolver esos cambios del extractor.
const RECOVERABLE_PATTERNS = [
  ...OUTDATED_PATTERNS,
  /Video unavailable/i,
  /This video is not available/i,
  /No se pudo acceder al video/i,
  /HTTP Error (429|5\d\d)/i,
  /timed? out/i,
  /Unable to download (webpage|API page)/i,
];

function looksOutdated(msg) {
  return !!msg && OUTDATED_PATTERNS.some((r) => r.test(msg));
}

function looksRecoverable(msg) {
  return !!msg && RECOVERABLE_PATTERNS.some((r) => r.test(msg));
}

function ytdlpPath() {
  try {
    return getBinaryPath('yt-dlp');
  } catch {
    return null;
  }
}

function getYtDlpVersion() {
  return new Promise((resolve) => {
    const p = ytdlpPath();
    if (!p || !fs.existsSync(p)) return resolve(null);
    const proc = spawn(p, ['--version']);
    let out = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.on('close', () => resolve(out.trim() || null));
    proc.on('error', () => resolve(null));
  });
}

// Self-updates the standalone yt-dlp binary in place, targeting the nightly
// channel where extractor fixes (Facebook, Instagram, YouTube…) land first.
// Resolves { ok, updated, message } and never rejects.
function updateYtDlp() {
  return new Promise((resolve) => {
    const p = ytdlpPath();
    if (!p || !fs.existsSync(p)) {
      return resolve({ ok: false, updated: false, message: 'No se encontró el ejecutable de yt-dlp.' });
    }

    const proc = spawn(p, ['--update-to', 'nightly']);
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.stderr.on('data', (d) => (err += d.toString()));

    const timeout = setTimeout(() => {
      proc.kill();
      resolve({ ok: false, updated: false, message: 'La actualización agotó el tiempo de espera.' });
    }, 120000);

    proc.on('close', (code) => {
      clearTimeout(timeout);
      const text = (out + err).trim();
      const upToDate = /is up to date|yt-dlp is up to date/i.test(text);
      const updated = /Updated yt-dlp|Updating to|has been updated/i.test(text) && !upToDate;
      resolve({ ok: code === 0, updated, message: text });
    });

    proc.on('error', (e) => {
      clearTimeout(timeout);
      resolve({ ok: false, updated: false, message: e.message });
    });
  });
}

// Updates at most once every `intervalDays`, tracked via settings timestamp.
// Meant to be fired in the background at startup — never throws.
async function maybeAutoUpdate(intervalDays = 3) {
  try {
    const last = getSettings().lastYtDlpUpdate || 0;
    const intervalMs = intervalDays * 24 * 60 * 60 * 1000;
    if (Date.now() - last < intervalMs) return { skipped: true };

    const res = await updateYtDlp();
    // Record the attempt even on failure so we don't retry on every launch.
    saveSettings({ lastYtDlpUpdate: Date.now() });
    return res;
  } catch (e) {
    return { ok: false, updated: false, message: e.message };
  }
}

module.exports = { looksOutdated, looksRecoverable, updateYtDlp, getYtDlpVersion, maybeAutoUpdate };
