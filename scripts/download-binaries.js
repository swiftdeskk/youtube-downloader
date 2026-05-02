'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const BINARIES_DIR = path.join(__dirname, '../assets/binaries');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Resolve redirect chain, return final URL
function resolveRedirects(url, maxRedirects = 10) {
  return new Promise((resolve, reject) => {
    function follow(url, hops) {
      if (hops > maxRedirects) return reject(new Error('Too many redirects'));
      const mod = url.startsWith('https') ? https : http;
      const req = mod.request(url, { method: 'HEAD', headers: { 'User-Agent': 'YTDownloader-Setup/1.0' } }, (res) => {
        res.resume();
        if ((res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303 || res.statusCode === 307 || res.statusCode === 308) && res.headers.location) {
          const next = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, url).href;
          return follow(next, hops + 1);
        }
        resolve(url);
      });
      req.on('error', reject);
      req.end();
    }
    follow(url, 0);
  });
}

function downloadFile(url, dest, label) {
  return new Promise(async (resolve, reject) => {
    if (fs.existsSync(dest)) {
      console.log(`  [ok] ${label} — already present`);
      return resolve();
    }

    console.log(`  [..] Downloading ${label}…`);

    let finalUrl;
    try {
      finalUrl = await resolveRedirects(url);
    } catch (err) {
      return reject(new Error(`Redirect resolution failed for ${label}: ${err.message}`));
    }

    const tmp = dest + '.tmp';

    const mod = finalUrl.startsWith('https') ? https : http;
    mod.get(finalUrl, { headers: { 'User-Agent': 'YTDownloader-Setup/1.0' } }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} downloading ${label}`));
      }

      const total = parseInt(res.headers['content-length'] || '0', 10);
      let received = 0;
      let lastPct = -1;
      const file = fs.createWriteStream(tmp);

      res.on('data', (chunk) => {
        received += chunk.length;
        if (total > 0) {
          const pct = Math.floor((received / total) * 100);
          if (pct !== lastPct && pct % 10 === 0) {
            process.stdout.write(`\r  [..] ${label}: ${pct}%   `);
            lastPct = pct;
          }
        }
      });

      res.pipe(file);

      file.on('finish', () => {
        file.close(() => {
          try {
            fs.renameSync(tmp, dest);
            console.log(`\r  [ok] ${label} — downloaded (${(received / 1024 / 1024).toFixed(1)} MB)`);
            resolve();
          } catch (err) {
            reject(err);
          }
        });
      });

      file.on('error', (err) => {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        reject(err);
      });
    }).on('error', (err) => {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      reject(err);
    });
  });
}

async function setupFfmpeg() {
  const isWin = process.platform === 'win32';
  const dest = path.join(BINARIES_DIR, isWin ? 'ffmpeg.exe' : 'ffmpeg');

  if (fs.existsSync(dest)) {
    console.log('  [ok] ffmpeg — already present');
    return;
  }

  try {
    const ffmpegPath = require('ffmpeg-static');
    if (ffmpegPath && fs.existsSync(ffmpegPath)) {
      fs.copyFileSync(ffmpegPath, dest);
      if (!isWin) fs.chmodSync(dest, '755');
      console.log('  [ok] ffmpeg — copied from ffmpeg-static');
      return;
    }
  } catch {
    // not installed
  }

  console.warn('  [!!] ffmpeg not found. Install "ffmpeg-static" devDep or copy ffmpeg.exe to assets/binaries/');
}

async function setupFfprobe() {
  const isWin = process.platform === 'win32';
  const dest = path.join(BINARIES_DIR, isWin ? 'ffprobe.exe' : 'ffprobe');

  if (fs.existsSync(dest)) {
    console.log('  [ok] ffprobe — already present');
    return;
  }

  try {
    const p = require('ffprobe-static');
    const src = p && (p.path || p);
    if (src && fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      if (!isWin) fs.chmodSync(dest, '755');
      console.log('  [ok] ffprobe — copied from ffprobe-static');
    }
  } catch {
    // optional — yt-dlp can work without ffprobe
  }
}

async function main() {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║      YT Downloader — Binary Setup     ║');
  console.log('╚══════════════════════════════════════╝\n');

  ensureDir(BINARIES_DIR);

  const isWin = process.platform === 'win32';

  const ytdlpUrl = isWin
    ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
    : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';
  const ytdlpDest = path.join(BINARIES_DIR, isWin ? 'yt-dlp.exe' : 'yt-dlp');

  try {
    await downloadFile(ytdlpUrl, ytdlpDest, 'yt-dlp');
    if (!isWin && fs.existsSync(ytdlpDest)) fs.chmodSync(ytdlpDest, '755');
  } catch (err) {
    console.error(`  [!!] Failed to download yt-dlp: ${err.message}`);
  }

  await setupFfmpeg();
  await setupFfprobe();

  console.log('\n─────────────────────────────────────────');

  const ytdlpOk = fs.existsSync(ytdlpDest);
  const ffmpegOk = fs.existsSync(path.join(BINARIES_DIR, isWin ? 'ffmpeg.exe' : 'ffmpeg'));

  if (ytdlpOk && ffmpegOk) {
    console.log('  All binaries ready!\n');
    console.log('  npm start        → launch in dev mode');
    console.log('  npm run build    → create Windows installer');
  } else {
    if (!ytdlpOk) console.error('  [!!] yt-dlp MISSING');
    if (!ffmpegOk) console.error('  [!!] ffmpeg MISSING');
    console.log('\n  Copy yt-dlp.exe and ffmpeg.exe into: assets/binaries/');
  }

  console.log('');
}

main().catch((err) => {
  console.error('Setup error:', err.message);
  process.exit(1);
});
