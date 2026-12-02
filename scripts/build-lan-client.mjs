import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve('desktop/lan-client-staging');
if (!fs.existsSync('.lan/client.json')) throw new Error('Prepare o servidor LAN antes de gerar seu cliente.');
fs.mkdirSync(root, { recursive: true });
for (const [from, to] of [['desktop/lan-client.cjs', 'main.cjs'], ['desktop/lan-pin.cjs', 'lan-pin.cjs'], ['.lan/client.json', 'client.json']]) fs.copyFileSync(from, path.join(root, to));
fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'patriti-lan-client', version: '1.0.0', description: 'Comunicação e chamados na rede local', author: 'PatriTI', main: 'main.cjs', private: true }));
console.log('Cliente LAN preparado somente com endereço e impressão digital pública do certificado. Nenhuma chave privada, senha ou banco foi incluído.');
