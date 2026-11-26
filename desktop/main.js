// Far Shore for Windows: one window showing the same game as the web and phone apps.
// F11 or Alt+Enter switches full screen. Esc leaves full screen.
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

// A short log in the app's data folder, so a failed start can be diagnosed:
// %APPDATA%\Far Shore\far-shore.log
let logFile = null;
function log(msg) {
  try {
    if (!logFile) logFile = path.join(app.getPath('userData'), 'far-shore.log');
    fs.appendFileSync(logFile, new Date().toISOString() + ' ' + msg + '\n');
  } catch (e) { /* logging must never stop the app */ }
}
process.on('uncaughtException', (e) => { log('uncaught: ' + (e && e.stack || e)); });

// If the graphics driver failed last time, start without hardware acceleration.
const flagFile = () => path.join(app.getPath('userData'), 'software-render');
try { if (fs.existsSync(flagFile())) { app.disableHardwareAcceleration(); log('starting with software rendering'); } } catch (e) {}

// One copy at a time. A second copy hands over to the first and exits without opening anything.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  let win = null, gpuCrashes = 0;

  function createWindow() {
    log('start ' + app.getVersion() + ' ' + process.arch + ' electron ' + process.versions.electron);
    win = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 480,
      minHeight: 360,
      backgroundColor: '#0b1026',
      title: 'Far Shore',
      icon: path.join(__dirname, 'icon.png'),
      autoHideMenuBar: true,
      show: true,                      // show straight away: never leave an invisible window running
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    Menu.setApplicationMenu(null);
    win.maximize();
    win.loadFile(path.join(__dirname, 'app', 'index.html')).catch((e) => log('load failed: ' + e));

    win.webContents.on('did-finish-load', () => log('page loaded'));
    win.webContents.on('did-fail-load', (e, code, desc) => log('page failed: ' + code + ' ' + desc));
    win.webContents.on('console-message', (e, level, message) => { if (level >= 3) log('page error: ' + message); });

    // if the game's page crashes, reload it rather than leaving a dead window
    win.webContents.on('render-process-gone', (e, d) => {
      log('page process gone: ' + d.reason + ' ' + d.exitCode);
      if (d.reason !== 'clean-exit' && win && !win.isDestroyed()) setTimeout(() => win.reload(), 500);
    });

    win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
        win.setFullScreen(!win.isFullScreen()); event.preventDefault();
      } else if (input.key === 'Escape' && win.isFullScreen()) {
        win.setFullScreen(false); event.preventDefault();
      }
    });

    // links open in the normal browser, never inside the game window
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
    });
    win.on('closed', () => { win = null; });
  }

  // If the graphics process keeps failing, remember it and restart without hardware acceleration.
  app.on('child-process-gone', (e, d) => {
    log('child process gone: ' + d.type + ' ' + d.reason + ' ' + d.exitCode);
    if (d.type === 'GPU' && d.reason !== 'clean-exit' && ++gpuCrashes >= 2) {
      try { fs.writeFileSync(flagFile(), '1'); } catch (err) {}
      app.relaunch(); app.exit(0);
    }
  });

  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
    else createWindow();
  });

  app.whenReady().then(createWindow).catch((e) => {
    log('could not open window: ' + (e && e.stack || e));
    dialog.showErrorBox('Far Shore could not start', String(e && e.message || e));
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
}
