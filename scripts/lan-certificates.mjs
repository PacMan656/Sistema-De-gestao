import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes, X509Certificate } from 'node:crypto';
import { isIP } from 'node:net';

export function createLanCertificates(directory, hostname, address) {
  if (!/^[a-z0-9][a-z0-9.-]{0,62}$/i.test(hostname) || isIP(address) !== 4) throw new Error('Nome ou endereço IPv4 inválido para o certificado.');
  const root = path.resolve(directory); fs.mkdirSync(root, { recursive: true });
  const files = Object.fromEntries(['ca.key', 'authority.crt', 'server.key', 'server.crt', 'request.csr', 'leaf.cnf'].map(name => [name, path.join(root, name)]));
  if (Object.values(files).some(file => fs.existsSync(file))) throw new Error('Já existem certificados nesta pasta. Nenhum arquivo foi substituído.');
  const gitOpenSsl = 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
  const executable = process.env.PATRITI_OPENSSL_BIN || (process.platform === 'win32' && fs.existsSync(gitOpenSsl) ? gitOpenSsl : 'openssl');
  const run = args => { const result = spawnSync(executable, args, { windowsHide: true, stdio: 'pipe' }); if (result.error || result.status !== 0) throw new Error('Não foi possível gerar os certificados com OpenSSL. Verifique a instalação e os arquivos de destino.'); };
  try {
    run(['req', '-new', '-x509', '-newkey', 'rsa:3072', '-nodes', '-keyout', files['ca.key'], '-out', files['authority.crt'], '-sha256', '-days', '365', '-subj', '/CN=PatriTI LAN ' + hostname + '/O=PatriTI', '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0', '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
    run(['req', '-new', '-newkey', 'rsa:3072', '-nodes', '-keyout', files['server.key'], '-out', files['request.csr'], '-subj', '/CN=' + hostname + '/O=PatriTI']);
    fs.writeFileSync(files['leaf.cnf'], `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:${hostname},IP:${address}\n`);
    run(['x509', '-req', '-in', files['request.csr'], '-CA', files['authority.crt'], '-CAkey', files['ca.key'], '-set_serial', '0x' + randomBytes(16).toString('hex'), '-out', files['server.crt'], '-days', '365', '-sha256', '-extfile', files['leaf.cnf']]);
    const leaf = new X509Certificate(fs.readFileSync(files['server.crt']));
    if (!leaf.checkIP(address) || !leaf.checkHost(hostname)) throw new Error('O certificado não corresponde ao servidor.');
    fs.chmodSync(files['server.key'], 0o600);
    return { certificate: files['server.crt'], privateKey: files['server.key'], authority: files['authority.crt'], fingerprint: leaf.fingerprint256, validTo: leaf.validTo };
  } finally {
    // Only these freshly created temporary files are removed. The signing key
    // is not retained, shipped or installed in a certificate store.
    for (const name of ['ca.key', 'request.csr', 'leaf.cnf']) if (fs.existsSync(files[name])) fs.unlinkSync(files[name]);
  }
}
