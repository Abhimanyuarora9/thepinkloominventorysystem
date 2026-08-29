const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const net = require('net');

// --- Resolve paths for dev vs packaged ---
// When packaged, server + client are unpacked next to this file inside resources/app.
const isPackaged = app.isPackaged;
const rootDir = isPackaged ? path.join(process.resourcesPath, 'app') : path.join(__dirname, '..');
const serverEntry = path.join(rootDir, 'server', 'index.js');
const clientDir = path.join(rootDir, 'client', 'build');

// Database lives in the user's writable app-data folder so it survives updates.
const dataDir = path.join(app.getPath('userData'), 'data');
process.env.PINKLOOM_DATA_DIR = dataDir;
process.env.PINKLOOM_CLIENT_DIR = clientDir;

let serverInstance = null;
let mainWindow = null;

function findFreePort(start = 4123) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(start, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on('error', () => resolve(findFreePort(start + 1)));
  });
}

async function startServer() {
  const port = await findFreePort(4123);
  // Require the server module and start it programmatically.
  const { start } = require(serverEntry);
  serverInstance = await start(port);
  return port;
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#faf3ee',
    title: 'The Pink Loom',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false },
    show: false,
  });

  mainWindow.loadURL(`http://localhost:${port}`);
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Open external links in the system browser, not inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Data Folder',
          click: () => shell.openPath(dataDir),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' }, { role: 'forceReload' }, { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About The Pink Loom',
          click: () => dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'The Pink Loom',
            message: 'The Pink Loom — Inventory & Billing',
            detail: 'Handcrafted Jaipuri Textiles\nVersion 1.0.0\n\nYour data is stored locally at:\n' + dataDir,
            buttons: ['OK'],
          }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Single instance lock — prevent two copies fighting over the DB.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
  });

  app.whenReady().then(async () => {
    try {
      const port = await startServer();
      buildMenu();
      createWindow(port);
    } catch (e) {
      dialog.showErrorBox('Startup error', String(e && e.stack || e));
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && mainWindow === null) {
        // server already running; just reopen a window
        findFreePort(4123).then(() => {});
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
