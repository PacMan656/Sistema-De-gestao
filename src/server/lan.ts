import http from 'node:http';
import https from 'node:https';
import { readFileSync } from 'node:fs';
import type { Express, RequestHandler } from 'express';

export function createApplicationServer(app: Express) {
  const certificate = process.env.PATRITI_TLS_CERT;
  const privateKey = process.env.PATRITI_TLS_KEY;
  if (process.env.PATRITI_LAN === '1' && (!certificate || !privateKey)) throw new Error('A comunicação LAN exige certificado e chave HTTPS.');
  if (certificate || privateKey) {
    if (!certificate || !privateKey) throw new Error('Configure os dois arquivos HTTPS.');
    return https.createServer({ cert: readFileSync(certificate), key: readFileSync(privateKey), minVersion: 'TLSv1.2' }, app);
  }
  return http.createServer(app);
}

export function allowedLanOrigin(origin: string | undefined) {
  if (!origin) return true; // Native clients still require an authenticated token.
  try { return new URL(origin).origin === new URL(process.env.APP_URL || '').origin; }
  catch { return false; }
}
export const lanBoundary: RequestHandler = (req, res, next) => {
  if (process.env.PATRITI_LAN !== '1') { next(); return; }
  const expected = new URL(process.env.APP_URL!);
  if (req.get('host') !== expected.host || !allowedLanOrigin(req.get('origin'))) { res.status(403).json({ error: 'Endereço ou origem não autorizado para este servidor local.' }); return; }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' wss://${expected.host}; img-src 'self' data: blob:; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' blob:`);
  // This edition serves communication and access administration. Inventory and
  // movement mutations remain in the existing Firebase application.
  if (req.path.startsWith('/api/') && !/^\/api\/(auth(?:\/|$)|departments(?:\/|$)|incidents(?:\/|$)|chat(?:\/|$)|health$)/.test(req.path)) { res.status(404).json({ error: 'Recurso indisponível na edição de comunicação local.' }); return; }
  next();
};
