'use strict';

const state = {
  videoInfo: null,
  format: 'mp4',
  downloadFolder: '',
  isDownloading: false,
  lastFilePath: '',
  settings: {},
  progressCleanup: null,
};

const $ = (id) => document.getElementById(id);

const urlInput       = $('urlInput');
const clearUrlBtn    = $('clearUrlBtn');
const fetchBtn       = $('fetchBtn');
const videoCard      = $('videoCard');
const videoThumb     = $('videoThumb');
const videoDuration  = $('videoDuration');
const videoTitle     = $('videoTitle');
const videoPlatform  = $('videoPlatform');
const videoUploader  = $('videoUploader');
const optionsRow     = $('optionsRow');
const folderInput    = $('folderInput');
const browseBtn      = $('browseBtn');
const downloadBtn    = $('downloadBtn');
const progressBlock  = $('progressBlock');
const progressPhase  = $('progressPhase');
const progressPct    = $('progressPct');
const progressFill   = $('progressFill');
const pSpeed         = $('pSpeed');
const pEta           = $('pEta');
const pSize          = $('pSize');
const cancelBtn      = $('cancelBtn');
const successBlock   = $('successBlock');
const successFilename= $('successFilename');
const showInFolderBtn= $('showInFolderBtn');
const newDownloadBtn = $('newDownloadBtn');
const errorBlock     = $('errorBlock');
const errorMsg       = $('errorMsg');
const retryBtn       = $('retryBtn');
const historyList    = $('historyList');
const clearHistoryBtn= $('clearHistoryBtn');
const sFolderInput   = $('sFolderInput');
const sBrowseBtn     = $('sBrowseBtn');
const sAutoOpen      = $('sAutoOpen');
const sCookiesBrowser= $('sCookiesBrowser');
const sCookiesFile   = $('sCookiesFile');
const sCookiesBrowseBtn = $('sCookiesBrowseBtn');
const sCookiesClearBtn  = $('sCookiesClearBtn');
const saveSettingsBtn= $('saveSettingsBtn');

async function init() {
  state.settings = await window.api.getSettings();
  state.format = state.settings.defaultFormat || 'mp4';
  state.downloadFolder = state.settings.defaultDownloadDir || '';

  folderInput.value = state.downloadFolder;
  sFolderInput.value = state.settings.defaultDownloadDir || '';
  sAutoOpen.checked = !!state.settings.autoOpenAfterDownload;
  sCookiesBrowser.value = state.settings.cookiesBrowser || 'none';
  sCookiesFile.value = state.settings.cookiesFile || '';
  setActivePill(document.querySelectorAll('.pill[data-fmt]'), state.format);
  setActivePill(document.querySelectorAll('.pill[data-sfmt]'), state.settings.defaultFormat || 'mp4', 'sfmt');

  // Replace SVG logo with custom app icon if available
  const iconDataUrl = await window.api.getIcon();
  if (iconDataUrl) {
    const logoEl = document.querySelector('.app-logo');
    if (logoEl) {
      const img = document.createElement('img');
      img.src = iconDataUrl;
      img.className = 'app-logo';
      logoEl.replaceWith(img);
    }
  }

  state.progressCleanup = window.api.onDownloadProgress(handleProgress);

  window.api.onYtdlpUpdating((updating) => {
    const toast = $('toast');
    if (updating) {
      toast.textContent = 'Actualizando el descargador… esto puede tardar un momento.';
      toast.className = 'toast';
      toast.classList.remove('hidden');
      clearTimeout(toast._timer);
      if (state.isDownloading) progressPhase.textContent = 'Actualizando el descargador…';
    } else {
      showToast('Descargador actualizado. Reintentando…');
    }
  });

  window.api.onMaximizeChange((maximized) => {
    $('btnMaximize').title = maximized ? 'Restaurar' : 'Maximizar';
  });

  bindEvents();
}

function bindEvents() {
  $('btnMinimize').addEventListener('click', () => window.api.minimize());
  $('btnMaximize').addEventListener('click', () => window.api.maximize());
  $('btnClose').addEventListener('click', () => window.api.close());

  // Tab navigation
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });

  // URL input
  urlInput.addEventListener('input', () => {
    clearUrlBtn.classList.toggle('hidden', !urlInput.value);
  });
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && urlInput.value.trim()) fetchInfo();
  });
  urlInput.addEventListener('paste', () => {
    setTimeout(() => { if (urlInput.value.trim()) fetchInfo(); }, 50);
  });
  clearUrlBtn.addEventListener('click', resetDownloadTab);
  fetchBtn.addEventListener('click', () => { if (urlInput.value.trim()) fetchInfo(); });

  // Format pills (download tab)
  document.querySelectorAll('.pill[data-fmt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.format = btn.dataset.fmt;
      setActivePill(document.querySelectorAll('.pill[data-fmt]'), state.format);
    });
  });

  // Folder browse
  browseBtn.addEventListener('click', async () => {
    const folder = await window.api.selectFolder();
    if (folder) { state.downloadFolder = folder; folderInput.value = folder; }
  });

  // Download / cancel
  downloadBtn.addEventListener('click', startDownload);
  cancelBtn.addEventListener('click', cancelDownload);

  // Success actions
  showInFolderBtn.addEventListener('click', () => { if (state.lastFilePath) window.api.showInFolder(state.lastFilePath); });
  newDownloadBtn.addEventListener('click', resetDownloadTab);
  retryBtn.addEventListener('click', startDownload);

  // History
  clearHistoryBtn.addEventListener('click', async () => {
    const ok = await confirm2('¿Quieres borrar todo el historial de descargas?');
    if (ok) { await window.api.clearHistory(); renderHistory(); }
  });

  // Settings
  document.querySelectorAll('.pill[data-sfmt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActivePill(document.querySelectorAll('.pill[data-sfmt]'), btn.dataset.sfmt, 'sfmt');
    });
  });
  sBrowseBtn.addEventListener('click', async () => {
    const folder = await window.api.selectFolder();
    if (folder) sFolderInput.value = folder;
  });
  sCookiesBrowseBtn.addEventListener('click', async () => {
    const file = await window.api.selectCookiesFile();
    if (file) sCookiesFile.value = file;
  });
  sCookiesClearBtn.addEventListener('click', () => { sCookiesFile.value = ''; });
  saveSettingsBtn.addEventListener('click', saveSettings);
}

function switchTab(tab) {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
  if (tab === 'history') renderHistory();
}

async function fetchInfo() {
  const url = urlInput.value.trim();
  if (!url) return;

  setFetchLoading(true);
  hideResults();

  const result = await window.api.getVideoInfo(url);

  setFetchLoading(false);

  if (!result.success) {
    showError(result.error);
    return;
  }

  state.videoInfo = result.data;

  // Populate card
  videoThumb.src = result.data.thumbnail;
  videoThumb.onerror = () => { videoThumb.style.display = 'none'; };
  videoDuration.textContent = result.data.durationStr;
  videoTitle.textContent = result.data.title;
  videoTitle.title = result.data.title;
  videoPlatform.textContent = result.data.platform;
  videoUploader.textContent = result.data.uploader;

  show(videoCard);
  show(optionsRow);
  show(downloadBtn);
}

function setFetchLoading(on) {
  fetchBtn.disabled = on;
  fetchBtn.querySelector('.btn-label').classList.toggle('hidden', on);
  fetchBtn.querySelector('.btn-spinner').classList.toggle('hidden', !on);
}

async function startDownload() {
  if (!state.videoInfo) return;
  if (!state.downloadFolder) {
    showToast('Primero selecciona una carpeta de descarga.', 'error');
    return;
  }
  if (state.isDownloading) return;

  state.isDownloading = true;
  hideResults();
  hide(successBlock);
  hide(errorBlock);
  downloadBtn.disabled = true;
  show(progressBlock);
  setProgress(0, 'Preparando…');

  const result = await window.api.startDownload({
    url: urlInput.value.trim(),
    format: state.format,
    outputDir: state.downloadFolder,
    videoInfo: state.videoInfo,
  });

  state.isDownloading = false;
  downloadBtn.disabled = false;

  if (result.success) {
    state.lastFilePath = result.filename || '';
    hide(progressBlock);
    successFilename.textContent = result.filename ? result.filename.split(/[\\/]/).pop() : 'Archivo guardado';
    show(successBlock);

    if (state.settings.autoOpenAfterDownload && state.lastFilePath) {
      window.api.showInFolder(state.lastFilePath);
    }
  } else if (result.error) {
    hide(progressBlock);
    showError(result.error);
  }
}

function cancelDownload() {
  window.api.cancelDownload();
  state.isDownloading = false;
  downloadBtn.disabled = false;
  hide(progressBlock);
  showToast('Descarga cancelada.');
}

function handleProgress(data) {
  if (!data) return;

  switch (data.status) {
    case 'downloading': {
      const phaseLabel = data.phase === 'audio' ? 'Descargando audio…' : 'Descargando…';
      progressPhase.textContent = phaseLabel;
      setProgress(data.percent || 0);
      pSpeed.textContent = data.speed || '—';
      pEta.textContent = data.eta ? `Tiempo restante: ${data.eta}` : '';
      pSize.textContent = data.totalSize || '';
      break;
    }
    case 'merging':
      setProgress(100, 'Uniendo pistas…');
      pSpeed.textContent = '';
      pEta.textContent = '';
      break;
    case 'converting':
      setProgress(100, 'Convirtiendo a MP3…');
      pSpeed.textContent = '';
      pEta.textContent = '';
      break;
    case 'error':
      hide(progressBlock);
      showError(data.error || 'Ocurrió un error desconocido.');
      state.isDownloading = false;
      downloadBtn.disabled = false;
      break;
  }
}

function setProgress(pct, label) {
  const clamped = Math.min(100, Math.max(0, pct));
  progressFill.style.width = `${clamped}%`;
  progressPct.textContent = `${Math.round(clamped)}%`;
  if (label) progressPhase.textContent = label;
}

async function renderHistory() {
  const items = await window.api.getHistory();
  const empty = $('historyEmpty');

  // Remove previous items (keep empty-state node)
  Array.from(historyList.children).forEach((el) => {
    if (el.id !== 'historyEmpty') el.remove();
  });

  if (!items.length) {
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');

  items.forEach((item) => {
    const el = document.createElement('div');
    el.className = 'history-item';
    el.dataset.id = item.id;

    const dateStr = formatDate(item.date);
    const baseName = item.filename ? item.filename.split(/[\\/]/).pop() : 'Archivo desconocido';

    el.innerHTML = `
      <div class="history-thumb">
        <img src="${escHtml(item.thumbnail)}" alt="" onerror="this.style.display='none'" />
      </div>
      <div class="history-info">
        <div class="history-title" title="${escHtml(item.title)}">${escHtml(item.title)}</div>
        <div class="history-meta">
          <span class="history-fmt ${item.format}">${item.format.toUpperCase()}</span>
          <span class="history-date">${dateStr}</span>
        </div>
      </div>
      <div class="history-actions">
        ${item.filename ? `<button class="btn-secondary sm" data-action="open">Abrir</button>` : ''}
        ${item.filename ? `<button class="btn-secondary sm" data-action="folder">Carpeta</button>` : ''}
        <button class="btn-icon" data-action="remove" title="Eliminar">
          <svg viewBox="0 0 16 16" fill="none"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </button>
      </div>
    `;

    el.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'open') window.api.openFile(item.filename);
      if (action === 'folder') window.api.showInFolder(item.filename);
      if (action === 'remove') {
        await window.api.removeFromHistory(item.id);
        renderHistory();
      }
    });

    historyList.appendChild(el);
  });
}

async function saveSettings() {
  const activeFmtBtn = document.querySelector('.pill[data-sfmt].active');
  const newSettings = {
    defaultFormat: activeFmtBtn ? activeFmtBtn.dataset.sfmt : 'mp4',
    defaultDownloadDir: sFolderInput.value,
    autoOpenAfterDownload: sAutoOpen.checked,
    cookiesBrowser: sCookiesBrowser.value,
    cookiesFile: sCookiesFile.value,
  };

  const ok = await window.api.saveSettings(newSettings);
  if (ok) {
    state.settings = { ...state.settings, ...newSettings };
    showToast('¡Configuración guardada!', 'success');
  } else {
    showToast('No se pudo guardar la configuración.', 'error');
  }
}

function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function hideResults() {
  hide(successBlock);
  hide(errorBlock);
}

function showError(msg) {
  errorMsg.textContent = msg || 'Ocurrió un error.';
  show(errorBlock);
}

function resetDownloadTab() {
  urlInput.value = '';
  clearUrlBtn.classList.add('hidden');
  hide(videoCard);
  hide(optionsRow);
  hide(downloadBtn);
  hide(progressBlock);
  hide(successBlock);
  hide(errorBlock);
  state.videoInfo = null;
  state.isDownloading = false;
  downloadBtn.disabled = false;
  videoThumb.style.display = '';
  urlInput.focus();
}

function setActivePill(pills, value, key = 'fmt') {
  pills.forEach((p) => p.classList.toggle('active', p.dataset[key] === value));
}

function showToast(msg, type = '') {
  const toast = $('toast');
  toast.textContent = msg;
  toast.className = `toast${type ? ' ' + type : ''}`;
  toast.classList.remove('hidden');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('hidden'), 2800);
}

function confirm2(msg) {
  return new Promise((resolve) => {
    $('confirmMsg').textContent = msg;
    $('confirmOverlay').classList.remove('hidden');

    function cleanup() {
      $('confirmOverlay').classList.add('hidden');
      $('confirmYes').removeEventListener('click', yes);
      $('confirmNo').removeEventListener('click', no);
    }
    function yes() { cleanup(); resolve(true); }
    function no()  { cleanup(); resolve(false); }

    $('confirmYes').addEventListener('click', yes);
    $('confirmNo').addEventListener('click', no);
  });
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

init();
