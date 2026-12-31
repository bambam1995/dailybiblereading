const { app, BrowserWindow, shell, Menu, dialog, ipcMain } = require('electron');
const fs = require('fs');
const https = require('https');
const path = require('path');

const GITHUB_OWNER = 'bambam1995';
const GITHUB_REPO = 'dailybiblereading';

function logError(label, err) {
  try {
    const logPath = path.join(app.getPath('userData'), 'startup-error.log');
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    const msg = `[${new Date().toISOString()}] ${label}: ${err?.stack || err}\n`;
    fs.appendFileSync(logPath, msg, 'utf8');
  } catch (_) {}
}

// Single-instance lock so launching again focuses the open window
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow = null;
let httpServer = null;
let serverUrl = null;
let autoUpdater = null;
let isManualUpdateCheck = false;

let updateState = {
  status: 'idle', // 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'up_to_date' | 'error'
  currentVersion: app.getVersion(),
  version: null,
  percent: 0,
  downloadUrl: null,
  releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
  platform: process.platform,
  error: null,
};

function broadcastUpdateState(patch = {}) {
  updateState = {
    ...updateState,
    ...patch,
    currentVersion: app.getVersion(),
    platform: process.platform,
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', updateState);
  }
}

function compareSemver(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function fetchLatestGithubRelease() {
  return new Promise((resolve, reject) => {
    const req = https.get(
      {
        hostname: 'api.github.com',
        path: `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
        headers: {
          'User-Agent': `DailyBibleReading/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 10000,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          if (res.statusCode !== 200) {
            return reject(new Error(`GitHub API HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Update check timed out'));
    });
  });
}

async function checkMacUpdate(manual = false) {
  try {
    broadcastUpdateState({ status: 'checking', error: null });
    const release = await fetchLatestGithubRelease();
    const latestVersion = (release.tag_name || '').replace(/^v/i, '');
    const currentVersion = app.getVersion();

    if (latestVersion && compareSemver(latestVersion, currentVersion) > 0) {
      const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const dmgAsset =
        assets.find((a) => a.name.endsWith(`Mac-${arch}.dmg`)) ||
        assets.find((a) => a.name.endsWith('.dmg'));
      const downloadUrl = dmgAsset ? dmgAsset.browser_download_url : release.html_url;

      broadcastUpdateState({
        status: 'available',
        version: latestVersion,
        downloadUrl,
        releaseUrl: release.html_url,
      });

      if (manual && mainWindow && !mainWindow.isDestroyed()) {
        const { response } = await dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Update Available',
          message: `Daily Bible Reading v${latestVersion} is available!`,
          detail: `You are currently on v${currentVersion}. Click Download Update to get the new Mac installer (your progress and notes stay safe).`,
          buttons: ['Download Update', 'Not Now'],
          defaultId: 0,
          cancelId: 1,
        });
        if (response === 0 && downloadUrl) {
          shell.openExternal(downloadUrl);
        }
      }
    } else {
      broadcastUpdateState({ status: 'up_to_date', version: null, downloadUrl: null });
      if (manual && mainWindow && !mainWindow.isDestroyed()) {
        await dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'No Updates Available',
          message: `Daily Bible Reading v${currentVersion} is up to date.`,
        });
      }
    }
  } catch (err) {
    logError('Mac update check failed', err);
    broadcastUpdateState({ status: 'error', error: err.message });
    if (manual && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Update Check Unavailable',
        message: 'Could not check for updates right now.',
        detail: 'Check your internet connection and try again.',
      });
    }
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  if (process.platform === 'win32') {
    try {
      autoUpdater = require('electron-updater').autoUpdater;
    } catch (err) {
      logError('Failed to load electron-updater', err);
      return;
    }

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;

    autoUpdater.on('checking-for-update', () => {
      broadcastUpdateState({ status: 'checking', error: null });
    });

    autoUpdater.on('update-available', (info) => {
      broadcastUpdateState({
        status: 'available',
        version: info.version,
        percent: 0,
        error: null,
        releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${info.version}`,
      });
      if (isManualUpdateCheck && mainWindow && !mainWindow.isDestroyed()) {
        isManualUpdateCheck = false;
        dialog
          .showMessageBox(mainWindow, {
            type: 'info',
            title: 'Update Available',
            message: `Daily Bible Reading v${info.version} is available!`,
            detail: 'Download it now and restart when ready? Your progress and notes stay safe.',
            buttons: ['Download Update', 'Not Now'],
            defaultId: 0,
            cancelId: 1,
          })
          .then(({ response }) => {
            if (response === 0) {
              broadcastUpdateState({ status: 'downloading', percent: 0 });
              autoUpdater.downloadUpdate().catch((err) => {
                logError('Update download failed', err);
                broadcastUpdateState({ status: 'available', percent: 0, error: err.message });
              });
            }
          });
      }
    });

    autoUpdater.on('update-not-available', () => {
      broadcastUpdateState({ status: 'up_to_date', version: null, percent: 0, error: null });
      if (isManualUpdateCheck && mainWindow && !mainWindow.isDestroyed()) {
        isManualUpdateCheck = false;
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'No Updates Available',
          message: `Daily Bible Reading v${app.getVersion()} is up to date.`,
        });
      }
    });

    autoUpdater.on('download-progress', (progress) => {
      broadcastUpdateState({
        status: 'downloading',
        percent: Math.round(progress.percent || 0),
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      broadcastUpdateState({ status: 'ready', version: info.version, percent: 100, error: null });
    });

    autoUpdater.on('error', (err) => {
      logError('Windows updater error', err);
      broadcastUpdateState({
        status: updateState.version ? 'available' : 'error',
        percent: 0,
        error: err.message,
      });
      if (isManualUpdateCheck && mainWindow && !mainWindow.isDestroyed()) {
        isManualUpdateCheck = false;
        dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: 'Update Check Unavailable',
          message: 'Could not check for updates right now.',
          detail: 'Check your internet connection and try again.',
        });
      }
    });

    // Quiet background check 5 seconds after launch (no auto-download, no popup)
    setTimeout(() => {
      isManualUpdateCheck = false;
      autoUpdater.checkForUpdates().catch(() => {});
    }, 5000);
  } else if (process.platform === 'darwin') {
    setTimeout(() => {
      checkMacUpdate(false);
    }, 5000);
  }
}

function triggerManualUpdateCheck(showDialog = true) {
  if (!app.isPackaged) {
    if (showDialog && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Development Mode',
        message: 'Automatic updates run only in the installed desktop app.',
      });
    }
    return;
  }
  if (process.platform === 'win32' && autoUpdater) {
    isManualUpdateCheck = showDialog;
    autoUpdater.checkForUpdates().catch(() => {});
  } else if (process.platform === 'darwin') {
    checkMacUpdate(showDialog);
  }
}

function registerUpdaterIpc() {
  ipcMain.handle('updater:get-state', () => updateState);

  ipcMain.handle('updater:check', async () => {
    triggerManualUpdateCheck(false);
    return updateState;
  });

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return updateState;
    if (process.platform === 'win32' && autoUpdater && updateState.status === 'available') {
      broadcastUpdateState({ status: 'downloading', percent: 0, error: null });
      autoUpdater.downloadUpdate().catch((err) => {
        logError('Download failed', err);
        broadcastUpdateState({ status: 'available', percent: 0, error: err.message });
      });
    } else if (process.platform === 'darwin' && updateState.downloadUrl) {
      shell.openExternal(updateState.downloadUrl);
    }
    return updateState;
  });

  ipcMain.handle('updater:install', async () => {
    if (process.platform === 'win32' && autoUpdater && updateState.status === 'ready') {
      autoUpdater.quitAndInstall(false, true);
    }
    return updateState;
  });

  ipcMain.handle('updater:open-download', async (_event, url) => {
    if (typeof url === 'string' && url.startsWith('https://')) {
      shell.openExternal(url);
    }
  });
}

function createWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 880,
    minHeight: 620,
    backgroundColor: '#0b0f19',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    title: 'Daily Bible Reading',
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Allow Firebase Google Sign-In OAuth popups; open all other external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (
      targetUrl.startsWith('https://selah-bible-tracker.firebaseapp.com/__/auth') ||
      targetUrl.startsWith('https://accounts.google.com/')
    ) {
      return { action: 'allow' };
    }
    if (
      (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) &&
      (!serverUrl || !targetUrl.startsWith(serverUrl))
    ) {
      shell.openExternal(targetUrl);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('did-create-window', (childWin) => {
    const cleanUa = childWin.webContents
      .getUserAgent()
      .replace(/\s*Electron\/[^\s]+/gi, '')
      .replace(/\s*daily-bible-reading\/[^\s]+/gi, '');
    childWin.webContents.setUserAgent(cleanUa);
  });

  mainWindow.loadURL(url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupAppMenu() {
  const isMac = process.platform === 'darwin';
  const dataDir = path.join(app.getPath('userData'), 'data');
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { label: 'Check for Updates…', click: () => triggerManualUpdateCheck(true) },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Data Folder',
          click: () => shell.openPath(dataDir),
        },
        ...(!isMac
          ? [{ label: 'Check for Updates…', click: () => triggerManualUpdateCheck(true) }]
          : []),
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac ? [{ type: 'separator' }, { role: 'front' }] : [{ role: 'close' }]),
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  try {
    const dataDir = path.join(app.getPath('userData'), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    process.env.DBR_DATA_DIR = dataDir;

    // Require server.js ONLY after DBR_DATA_DIR is set outside app.asar
    const { startServer } = require('../server');

    setupAppMenu();
    registerUpdaterIpc();
    const started = await startServer({
      host: 'localhost',
      port: 0,
      dataDir,
      silent: true,
    });
    httpServer = started.server;
    serverUrl = started.url;
    createWindow(serverUrl);
    setupAutoUpdater();
  } catch (err) {
    logError('Startup failed', err);
    dialog.showErrorBox(
      'Daily Bible Reading Failed to Start',
      `An error occurred while starting the app:\n\n${err?.message || err}\n\nDetails were saved to startup-error.log in your app data folder.`
    );
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverUrl) {
      createWindow(serverUrl);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (httpServer) {
    try {
      httpServer.close();
    } catch (_) {}
  }
});
