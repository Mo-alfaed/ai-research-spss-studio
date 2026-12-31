const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { pathToFileURL } = require('url');
const dotenv = require('dotenv');

let mainWindow = null;
let autoUpdater = null;
let updaterWired = false;
let suppressUpdaterErrors = false;

const GITHUB_REPO_RE = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const DEFAULT_GITHUB_REPO = 'Mo-alfaed/ai-research-spss-studio';

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function fetchLatestGithubRelease(ownerRepo) {
  const resp = await fetch(`https://api.github.com/repos/${ownerRepo}/releases/latest`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'alfaed-state-lab',
    },
  });
  if (resp.status === 404) {
    throw new Error('No published GitHub release was found for this repository yet.');
  }
  if (!resp.ok) {
    throw new Error(`GitHub API returned HTTP ${resp.status}.`);
  }
  const data = await resp.json();
  const assets = Array.isArray(data?.assets) ? data.assets : [];
  const exeAsset =
    assets.find((a) => typeof a.name === 'string' && /setup.*\.exe$/i.test(a.name)) ||
    assets.find((a) => typeof a.name === 'string' && /\.exe$/i.test(a.name) && !/portable/i.test(a.name)) ||
    assets.find((a) => typeof a.name === 'string' && /\.exe$/i.test(a.name));
  return {
    version: String(data?.tag_name || '').replace(/^v/i, ''),
    releaseNotes: String(data?.body || ''),
    releaseUrl: String(data?.html_url || `https://github.com/${ownerRepo}/releases/latest`),
    downloadUrl: exeAsset?.browser_download_url || '',
  };
}

function formatCleanUpdaterError(err) {
  const msg = String(err?.message || 'Failed to check GitHub Releases.');
  if (/404|Cannot find latest\.yml/i.test(msg)) {
    return 'Release manifest (latest.yml) is missing on GitHub Releases. Please publish a new tagged release (e.g. v1.0.3).';
  }
  return msg.split('\n')[0].slice(0, 220);
}

function loadLocalEnv() {
  const candidates = [
    path.join(path.dirname(process.execPath), '.env'),
    path.join(app.getPath('userData'), '.env'),
    path.join(__dirname, '..', '.env'),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
      break;
    }
  }
}

function sendUpdaterStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function initAutoUpdater() {
  if (updaterWired) return autoUpdater;
  updaterWired = true;

  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    autoUpdater = null;
    return null;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdaterStatus({ state: 'checking' });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdaterStatus({
      state: 'available',
      version: info?.version || '',
      releaseNotes: typeof info?.releaseNotes === 'string' ? info.releaseNotes : '',
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    sendUpdaterStatus({
      state: 'not-available',
      version: info?.version || app.getVersion(),
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdaterStatus({
      state: 'downloading',
      percent: Math.round(progress?.percent || 0),
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdaterStatus({
      state: 'downloaded',
      version: info?.version || '',
    });
  });

  autoUpdater.on('error', (err) => {
    if (suppressUpdaterErrors) return;
    sendUpdaterStatus({
      state: 'error',
      message: formatCleanUpdaterError(err),
    });
  });

  return autoUpdater;
}

function registerUpdaterIpc() {
  ipcMain.handle('updater:get-version', () => app.getVersion());

  ipcMain.handle('updater:check', async (_event, githubRepo, autoDownload) => {
    const updater = initAutoUpdater();
    if (!updater) {
      return {
        ok: false,
        reason: 'missing-package',
        message: 'electron-updater is not installed in this build.',
      };
    }

    updater.autoDownload = Boolean(autoDownload);

    if (!app.isPackaged) {
      return {
        ok: false,
        reason: 'not-packaged',
        message: 'Auto-update runs in the installed Windows Setup (.exe) build.',
      };
    }

    let cleanRepo = DEFAULT_GITHUB_REPO;
    if (typeof githubRepo === 'string' && githubRepo.trim()) {
      const cleaned = githubRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
      if (!GITHUB_REPO_RE.test(cleaned)) {
        return {
          ok: false,
          reason: 'invalid-repo',
          message: 'Use the format owner/repository (e.g. Mo-alfaed/ai-research-spss-studio).',
        };
      }
      cleanRepo = cleaned;
    }

    const [owner, repo] = cleanRepo.split('/');
    updater.setFeedURL({ provider: 'github', owner, repo });

    suppressUpdaterErrors = true;
    try {
      const result = await updater.checkForUpdates();
      suppressUpdaterErrors = false;
      return {
        ok: true,
        currentVersion: app.getVersion(),
        latestVersion: result?.updateInfo?.version || app.getVersion(),
      };
    } catch (err) {
      try {
        const latest = await fetchLatestGithubRelease(cleanRepo);
        suppressUpdaterErrors = false;
        const currentVer = app.getVersion();
        if (latest.version && compareSemver(latest.version, currentVer) > 0) {
          sendUpdaterStatus({
            state: 'available',
            version: latest.version,
            releaseNotes: latest.releaseNotes,
            releaseUrl: latest.releaseUrl,
            downloadUrl: latest.downloadUrl,
          });
        } else {
          sendUpdaterStatus({
            state: 'not-available',
            version: latest.version || currentVer,
          });
        }
        return {
          ok: true,
          currentVersion: currentVer,
          latestVersion: latest.version || currentVer,
          fallbackUsed: true,
        };
      } catch (fallbackErr) {
        suppressUpdaterErrors = false;
        const cleanMsg = formatCleanUpdaterError(fallbackErr || err);
        sendUpdaterStatus({ state: 'error', message: cleanMsg });
        return {
          ok: false,
          reason: 'error',
          message: cleanMsg,
        };
      }
    }
  });

  ipcMain.handle('updater:download', async () => {
    const updater = initAutoUpdater();
    if (!updater) {
      return { ok: false, message: 'electron-updater is not installed.' };
    }
    try {
      await updater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      return { ok: false, message: formatCleanUpdaterError(err) };
    }
  });

  ipcMain.handle('updater:install', () => {
    const updater = initAutoUpdater();
    if (updater) {
      setImmediate(() => updater.quitAndInstall(false, true));
      return { ok: true };
    }
    return { ok: false };
  });
}

function getAvailablePort(preferred = 3000) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => {
      const fallback = net.createServer();
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 3000;
        fallback.close(() => resolve(port));
      });
    });
    tester.once('listening', () => {
      tester.close(() => resolve(preferred));
    });
    tester.listen(preferred, '127.0.0.1');
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Local backend server did not start within 15 seconds.');
}

async function createWindow() {
  loadLocalEnv();
  const port = await getAvailablePort(3000);
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(port);

  const serverEntry = path.join(__dirname, '..', 'dist-server', 'server.mjs');
  await import(pathToFileURL(serverEntry).href);
  await waitForServer(`http://127.0.0.1:${port}/api/health`);

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    title: 'Alfaed State lab — Mohammed Al-Faed',
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  // Open external links (such as Google Apps Script / GitHub Releases) in default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      if (!url.startsWith(`http://127.0.0.1:${port}`) && !url.startsWith(`http://localhost:${port}`)) {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

app.whenReady().then(() => {
  registerUpdaterIpc();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
