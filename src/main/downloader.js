const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const { getSettings } = require('./settings');

// Las cookies solo se usan para Facebook: YouTube y el resto se consultan
// sin sesión para evitar bloqueos o resultados falsos de "no disponible".
function isFacebookUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'facebook.com' || host.endsWith('.facebook.com') ||
      host === 'fb.watch' || host.endsWith('.fb.watch');
  } catch {
    return false;
  }
}

function cookieArgs(url) {
  if (!isFacebookUrl(url)) return [];
  try {
    const s = getSettings();
    if (s.cookiesFile && fs.existsSync(s.cookiesFile)) {
      return ['--cookies', s.cookiesFile];
    }
    if (s.cookiesBrowser && s.cookiesBrowser !== 'none') {
      return ['--cookies-from-browser', s.cookiesBrowser];
    }
  } catch {
    // fall through — no cookies
  }
  return [];
}

function getBinaryPath(name) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const binName = `${name}${ext}`;
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'binaries', binName);
  }
  return path.join(__dirname, '../../assets/binaries', binName);
}

function verifyBinary(name) {
  const p = getBinaryPath(name);
  if (!fs.existsSync(p)) {
    throw new Error(
      `No se encontró el ejecutable de ${name} en:\n${p}\n\nEjecuta "npm run setup" para descargar los archivos necesarios.`
    );
  }
  return p;
}

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '--:--';
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds % 3600) / 60);
  const h = Math.floor(seconds / 3600);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatFileSize(bytes) {
  if (!bytes) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getVideoInfo(url) {
  return new Promise((resolve, reject) => {
    let ytdlp;
    try {
      ytdlp = verifyBinary('yt-dlp');
    } catch (err) {
      return reject(err);
    }

    const proc = spawn(ytdlp, [
      '--dump-json',
      '--no-playlist',
      '--no-warnings',
      '--socket-timeout', '15',
      '--extractor-retries', '3',
      '--geo-bypass',
      ...cookieArgs(url),
      url,
    ]);

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));

    const timeout = setTimeout(() => {
      proc.kill();
      reject(new Error('La solicitud agotó el tiempo de espera. Revisa tu conexión a internet.'));
    }, 30000);

    proc.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        const msg = stderr.trim();
        if (msg.includes('Video unavailable')) return reject(new Error('No se pudo acceder al video. Comprueba que el enlace sea público y vuelve a intentarlo.'));
        if (msg.includes('not a valid URL') || msg.includes('Unsupported URL')) return reject(new Error('La URL no es válida o no es compatible.'));
        if (msg.includes('Sign in') || msg.includes('age')) return reject(new Error('Este video requiere iniciar sesión o verificar la edad.'));
        return reject(new Error(msg.split('\n')[0] || 'No se pudo obtener la información del video.'));
      }

      try {
        const info = JSON.parse(stdout.trim().split('\n')[0]);
        resolve({
          title: info.title || 'Sin título',
          thumbnail: info.thumbnail || '',
          duration: info.duration || 0,
          durationStr: formatDuration(info.duration),
          platform: info.extractor_key || 'Desconocida',
          uploader: info.uploader || info.channel || 'Desconocido',
          viewCount: info.view_count || null,
          filesize: formatFileSize(info.filesize_approx),
          isPlaylist: !!info._type && info._type === 'playlist',
        });
      } catch {
        reject(new Error('No se pudo procesar la información del video.'));
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timeout);
      if (err.code === 'ENOENT') reject(new Error('No se encontró yt-dlp. Ejecuta primero "npm run setup".'));
      else reject(err);
    });
  });
}

function downloadVideo(url, format, outputDir, onProgress, onError) {
  let ytdlp, ffmpeg;
  try {
    ytdlp = verifyBinary('yt-dlp');
    ffmpeg = verifyBinary('ffmpeg');
  } catch (err) {
    onError(err);
    return null;
  }

  const ffmpegDir = path.dirname(ffmpeg);
  const outputTemplate = path.join(outputDir, '%(title)s.%(ext)s');

  const cookies = cookieArgs(url);
  const args = format === 'mp3'
    ? [
        '--ffmpeg-location', ffmpegDir,
        '-x', '--audio-format', 'mp3', '--audio-quality', '0',
        '--no-playlist', '--no-continue', '--output', outputTemplate,
        '--newline', '--progress', '--no-warnings', '--retries', '3', '--fragment-retries', '3', '--extractor-retries', '3', '--geo-bypass',
        ...cookies,
        url,
      ]
    : [
        '--ffmpeg-location', ffmpegDir,
        '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best',
        '--merge-output-format', 'mp4',
        '--no-playlist', '--no-continue', '--output', outputTemplate,
        '--newline', '--progress', '--no-warnings', '--retries', '3', '--fragment-retries', '3', '--extractor-retries', '3', '--geo-bypass',
        ...cookies,
        url,
      ];

  const proc = spawn(ytdlp, args);

  let finalFilename = '';
  let downloadCount = 0;
  let lineBuffer = '';
  let stderrBuffer = '';
  let lastErrorLine = '';

  function processLine(l) {
    if (!l) return;

    if (l.includes('has already been downloaded')) {
      onProgress({ percent: 100, status: 'complete', filename: finalFilename, outputDir });
      return;
    }

    const progressMatch = l.match(
      /\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+\s*\w+)\s+at\s+([\d.]+\s*[\w/]+)\s+ETA\s+([\d:]+)/
    );
    if (progressMatch) {
      onProgress({
        percent: parseFloat(progressMatch[1]),
        totalSize: progressMatch[2].trim(),
        speed: progressMatch[3].trim(),
        eta: progressMatch[4],
        status: 'downloading',
        phase: downloadCount > 1 ? 'audio' : 'video',
      });
      return;
    }

    const destMatch = l.match(/\[download\] Destination: (.+)/);
    if (destMatch) {
      finalFilename = destMatch[1].trim();
      downloadCount++;
      onProgress({ status: 'destination', filename: finalFilename });
      return;
    }

    const mergerMatch = l.match(/\[(?:Merger|ffmpeg)\] Merging formats into "(.+)"/);
    if (mergerMatch) {
      finalFilename = mergerMatch[1].trim();
      onProgress({ percent: 100, status: 'merging' });
      return;
    }

    const convMatch = l.match(/\[(ExtractAudio|ffmpeg)\] Destination: (.+)/);
    if (convMatch) {
      finalFilename = convMatch[2].trim();
      onProgress({ percent: 100, status: 'converting' });
      return;
    }
  }

  proc.stdout.on('data', (data) => {
    lineBuffer += data.toString();
    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop() || ''; // keep last incomplete line
    for (const line of lines) processLine(line.trim());
  });

  proc.stderr.on('data', (d) => {
    stderrBuffer += d.toString();
    const lines = stderrBuffer.split('\n');
    stderrBuffer = lines.pop() || '';
    for (const line of lines) {
      const l = line.trim();
      if (!l) continue;
      const mergerMatch = l.match(/\[(?:Merger|ffmpeg)\] Merging formats into "(.+)"/);
      if (mergerMatch) { finalFilename = mergerMatch[1].trim(); onProgress({ percent: 100, status: 'merging' }); continue; }
      const convMatch = l.match(/\[(ExtractAudio|ffmpeg)\] Destination: (.+)/);
      if (convMatch) { finalFilename = convMatch[2].trim(); onProgress({ percent: 100, status: 'converting' }); continue; }
      if (l.startsWith('ERROR:')) lastErrorLine = l;
      console.error('[yt-dlp stderr]', l);
    }
  });

  proc.on('close', (code) => {
    // Flush any remaining buffered lines
    if (lineBuffer.trim()) processLine(lineBuffer.trim());
    lineBuffer = '';
    if (stderrBuffer.trim()) {
      const l = stderrBuffer.trim();
      const mergerMatch = l.match(/\[(?:Merger|ffmpeg)\] Merging formats into "(.+)"/);
      if (mergerMatch) finalFilename = mergerMatch[1].trim();
      const convMatch = l.match(/\[(ExtractAudio|ffmpeg)\] Destination: (.+)/);
      if (convMatch) finalFilename = convMatch[2].trim();
      stderrBuffer = '';
    }

    if (code === 0) {
      onProgress({ percent: 100, status: 'complete', filename: finalFilename, outputDir });
    } else if (code !== null) {
      onError(new Error(lastErrorLine || `La descarga falló (código de salida ${code}).`));
    }
  });

  proc.on('error', (err) => {
    if (err.code === 'ENOENT') onError(new Error('No se encontró yt-dlp.'));
    else onError(err);
  });

  return proc;
}

module.exports = { getVideoInfo, downloadVideo, getBinaryPath };
