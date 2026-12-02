import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { firebaseFetch } from '../../src/firebase/api.ts';
import { importSectors } from './import.ts';

const file = '.firebase/senhas-setores.csv'; // pasta ignorada pelo Git

function askPassword() {
  if (!process.stdin.isTTY) throw new Error('Execute em um terminal interativo.');
  process.stdout.write('Senha do TI (não aparece na tela): ');
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: muted, terminal: true });
  return new Promise<string>(resolve => reader.question('', answer => { reader.close(); process.stdout.write('\n'); resolve(answer); }));
}

Object.defineProperty(globalThis, 'location', { value: { origin: 'http://localhost' }, configurable: true });
const call = (route: string, method = 'GET', body?: unknown) => firebaseFetch('/api' + route, { method, body: body === undefined ? undefined : JSON.stringify(body) });
try {
  const login = await call('/auth/login', 'POST', { sector: 'TI', password: await askPassword() });
  if (!login.ok) throw new Error((await login.json()).error || 'Não foi possível entrar como TI.');
  const created = await importSectors(call, (name, code, password) => {
    mkdirSync('.firebase', { recursive: true });
    if (!existsSync(file)) appendFileSync(file, '﻿Setor;Código;Senha\r\n');
    appendFileSync(file, `${name};${code};${password}\r\n`);
  });
  console.log(created.length ? `${created.length} setores criados. Senhas em ${file}` : 'Todos os setores já estavam cadastrados.');
  process.exit(0);
} catch (error) {
  console.error(`Falha: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
