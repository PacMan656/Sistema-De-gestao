const { app, BrowserWindow, dialog, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { acceptPinnedCertificate } = require('./lan-pin.cjs');
const configuration = JSON.parse(fs.readFileSync(path.join(__dirname, 'client.json'), 'utf8'));
const destination = new URL(configuration.origin);
if (destination.protocol !== 'https:' || destination.username || destination.password || destination.pathname !== '/' || destination.search || destination.hash || !/^[A-F0-9:]{95}$/.test(configuration.fingerprint)) throw new Error('Configuração do cliente LAN inválida.');
app.setName('PatriTI Comunicação LAN');
app.setPath('userData', path.join(app.getPath('appData'), 'PatriTI-Comunicacao-LAN'));
let window;
app.on('certificate-error', (event, contents, url, error, certificate, callback) => {
  if (window && contents === window.webContents && acceptPinnedCertificate(configuration, url, error, certificate)) { event.preventDefault(); callback(true); }
  else callback(false);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    window = new BrowserWindow({ width: 1280, height: 900, minWidth: 360, minHeight: 600, title: 'PatriTI · Comunicação na rede local', autoHideMenuBar: true, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, devTools: false } });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== destination.origin) event.preventDefault(); });
    window.webContents.on('will-attach-webview', event => event.preventDefault());
    window.webContents.on('did-fail-load', (_event, code) => { if (code !== -3) dialog.showErrorBox('Servidor local indisponível', 'Verifique se o Marcos-dev está ligado, se o servidor PatriTI está iniciado e se este computador está na mesma rede.'); });
    void window.loadURL(destination.origin);
  });
}
app.on('window-all-closed', () => app.quit());
