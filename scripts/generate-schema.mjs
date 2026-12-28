// Gera docs/schema/*.json a partir dos esquemas Zod (src/domain/jsonSchema.ts).
// Uso: npm run schema
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { module } = await runnerImport(resolve(root, 'src/domain/jsonSchema.ts'), {
  configFile: false,
  root,
  resolve: { alias: { '@': resolve(root, 'src') } },
  logLevel: 'error',
});
const out = resolve(root, 'docs/schema');
mkdirSync(out, { recursive: true });
for (const [name, value] of Object.entries(module.buildJsonSchemas())) {
  writeFileSync(resolve(out, name), JSON.stringify(value, null, 2) + '\n');
  console.log(`docs/schema/${name}`);
}
