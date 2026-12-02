module.exports = {
  appId: 'br.com.patriti.lanclient', productName: 'PatriTI Comunicação LAN',
  directories: { app: 'desktop/lan-client-staging', output: 'release/lan-client' },
  files: ['main.cjs', 'lan-pin.cjs', 'client.json', 'package.json'],
  asar: true, compression: 'store', npmRebuild: false,
  win: { target: [{ target: 'portable', arch: ['x64'] }], signExecutable: false, icon: require('node:path').resolve(__dirname, '../public/icons/icon-512.png') },
  portable: { artifactName: 'PatriTI-Comunicacao-LAN-1.0.0-Windows-x64.exe', requestExecutionLevel: 'user' },
};
