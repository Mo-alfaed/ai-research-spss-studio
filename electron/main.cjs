const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { pathToFileURL } = require('url');
const dotenv = require('dotenv');

let mainWindow = null;
let autoUpdater = null;
let updaterWired = false;

const GITHUB_REPO_RE = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;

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
    sendUpdaterStatus({
      state: 'error',
      message: err?.message || 'Update check failed.',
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

    try {
      if (typeof githubRepo === 'string' && githubRepo.trim()) {
        const clean = githubRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
        if (!GITHUB_REPO_RE.test(clean)) {
          return {
            ok: false,
            reason: 'invalid-repo',
            message: 'Use the format owner/repository (e.g. username/ai-research-spss-studio).',
          };
        }
        const [owner, repo] = clean.split('/');
        updater.setFeedURL({ provider: 'github', owner, repo });
      }

      const result = await updater.checkForUpdates();
      return {
        ok: true,
        currentVersion: app.getVersion(),
        latestVersion: result?.updateInfo?.version || app.getVersion(),
      };
    } catch (err) {
      return {
        ok: false,
        reason: 'error',
        message: err?.message || 'Failed to check GitHub Releases.',
      };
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
      return { ok: false, message: err?.message || 'Failed to download update.' };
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
