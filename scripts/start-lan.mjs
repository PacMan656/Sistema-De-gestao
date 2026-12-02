import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createSecureContext } from 'node:tls';
import { X509Certificate } from 'node:crypto';
const root = process.cwd();
const configFile = path.resolve('.lan/config.json');
if (!fs.existsSync(configFile)) { console.error('Execute npm run lan:prepare primeiro.'); process.exit(1); }
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
const origin = new URL(config.origin);
const htmlFile = path.resolve('.lan/dist/index.html');
if (origin.protocol !== 'https:' || origin.hostname !== config.address || Number(origin.port) !== config.port || !Object.values(os.networkInterfaces()).flat().some(item => item?.address === config.address)) throw new Error('O endereço LAN configurado não está disponível neste computador. Revise a configuração com o TI.');
if (!fs.existsSync(htmlFile) || !fs.readFileSync(htmlFile, 'utf8').includes('name="patriti-edition" content="lan"')) throw new Error('Execute npm run build:lan antes de iniciar o servidor local.');
const cert = fs.readFileSync(config.certificate); const key = fs.readFileSync(config.privateKey);
createSecureContext({ cert, key, minVersion: 'TLSv1.2' });
const certificate = new X509Certificate(cert);
if (certificate.fingerprint256 !== config.fingerprint || !certificate.checkIP(config.address) || Date.parse(certificate.validTo) <= Date.now()) throw new Error('O certificado LAN não corresponde à configuração ou expirou.');
// Explicit isolation from the existing .env, external PostgreSQL and old local
// data. Importing the server happens only after all TLS checks have passed.
Object.assign(process.env, { NODE_ENV: 'production', PATRITI_LAN: '1', PATRITI_ROOT_DIR: root, PATRITI_DIST_DIR: path.resolve('.lan/dist'), PATRITI_DATA_DIR: path.resolve('data/lan'), PATRITI_TLS_CERT: config.certificate, PATRITI_TLS_KEY: config.privateKey, HOST: config.address, PORT: String(config.port), APP_URL: origin.origin, SQL_HOST: '', JWT_SECRET: '', SETUP_TOKEN: '', TRUST_PROXY: '0', PATRITI_DESKTOP: '0' });
delete process.env.PATRITI_TEST_MEMORY;
await import('../server.ts');
