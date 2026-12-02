import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const outfile = '.firebase/import-sectors.mjs';
await build({ entryPoints: ['scripts/sectors/main.ts'], outfile, bundle: true, platform: 'node', format: 'esm', external: ['firebase/*', 'pdfkit'], plugins: [{ name: 'node-client', setup(builder) {
  builder.onResolve({ filter: /^\.\/client\.ts$/ }, args => args.importer.includes(path.join('src', 'firebase')) ? { path: path.resolve('scripts/sectors/client.ts') } : undefined);
} }] });
process.exitCode = spawnSync(process.execPath, [outfile], { stdio: 'inherit' }).status ?? 1;
