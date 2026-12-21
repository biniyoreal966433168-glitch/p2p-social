const { app, BrowserWindow, shell } = require('electron');

const START_URL = 'https://p2p-social.vercel.app/terminal.html';
const ALLOWED_HOSTS = new Set(['p2p-social.vercel.app', 'mbsvuwrgigqfporxwpfr.supabase.co', 'accounts.google.com']);
function isTrusted(url) { try { const parsed = new URL(url); return parsed.protocol === 'https:' && (ALLOWED_HOSTS.has(parsed.hostname) || parsed.hostname.endsWith('.google.com')); } catch (_) { return false; } }

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 360,
    minHeight: 600,
    backgroundColor: '#071a1b',
    autoHideMenuBar: true,
    webPreferences: {
      preload: undefined,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrusted(url)) return { action: 'allow' };
    try { const parsed = new URL(url); if (parsed.protocol === 'https:') shell.openExternal(url); } catch (_) {}
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    try {
      if (!isTrusted(url)) {
        event.preventDefault();
        try { const parsed = new URL(url); if (parsed.protocol === 'https:') shell.openExternal(url); } catch (_) {}
      }
    } catch (_) {
      event.preventDefault();
    }
  });

  win.loadURL(START_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
