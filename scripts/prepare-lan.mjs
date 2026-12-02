import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createLanCertificates } from './lan-certificates.mjs';
const args = process.argv.slice(2); const option = name => args[args.indexOf(name) + 1];
const address = args.includes('--address') ? option('--address') : '';
const hostname = (args.includes('--hostname') ? option('--hostname') : os.hostname()).toLowerCase();
const port = args.includes('--port') ? Number(option('--port')) : 3443;
if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address) || !Object.values(os.networkInterfaces()).flat().some(item => item?.address === address) || !Number.isInteger(port) || port < 1024 || port > 65535) { console.error('Informe um IPv4 privado deste computador: npm run lan:prepare -- --address IP_DA_REDE [--hostname NOME] [--port 3443]'); process.exit(1); }
const directory = path.resolve('.lan'); const configFile = path.join(directory, 'config.json');
if (fs.existsSync(configFile)) { console.error('A configuração LAN já existe. Nenhum certificado, configuração ou banco foi substituído.'); process.exit(1); }
const certificates = createLanCertificates(path.join(directory, 'tls'), hostname, address);
const origin = `https://${address}:${port}`;
fs.writeFileSync(configFile, JSON.stringify({ version: 1, address, hostname, port, origin, certificate: certificates.certificate, privateKey: certificates.privateKey, authority: certificates.authority, fingerprint: certificates.fingerprint }, null, 2), { flag: 'wx' });
fs.writeFileSync(path.join(directory, 'client.json'), JSON.stringify({ origin, fingerprint: certificates.fingerprint }, null, 2));
console.log(JSON.stringify({ prepared: true, origin, certificateFingerprint: certificates.fingerprint, certificateValidTo: certificates.validTo, database: path.resolve('data/lan'), cloudDatabaseChanged: false, certificateStoreChanged: false }));
