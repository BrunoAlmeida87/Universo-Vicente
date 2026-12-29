/**
 * Verificação de privacidade do build público (dist/).
 *
 * Garante que o site publicado no GitHub Pages contém apenas o aplicativo, os
 * dados fictícios de demonstração e o arquivo de dados do Vicente (`dados/vicente.json`),
 * publicado por decisão da família. Falha o build se encontrar:
 *  - arquivos de mídia fora da lista permitida (ícones e vídeos abstratos de demonstração);
 *  - pastas de dados privados (private/, dados-privados/, backups/);
 *  - backups exportados (.uvbackup, universo-vicente-backup-*.zip);
 *  - padrões proibidos definidos localmente em `.private-patterns` (um por linha,
 *    ex.: nome completo real, data de nascimento real). Esse arquivo é ignorado pelo Git.
 *  - padrões de credenciais (tokens do GitHub, chaves privadas).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

if (!existsSync(dist)) {
  console.error('✗ dist/ não encontrado. Rode o build antes.');
  process.exit(1);
}

const ALLOWED_BINARIES = new Set([
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'demo/demo-ceu.mp4',
  'demo/demo-sol.mp4',
]);
const MEDIA_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif', '.mp4', '.mov', '.webm', '.m4a', '.mp3', '.wav', '.ogg', '.pdf', '.zip', '.uvbackup']);
const FORBIDDEN_DIRS = ['private', 'dados-privados', 'backups'];
const CREDENTIAL_PATTERNS = [/ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{40,}/, /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, /AKIA[0-9A-Z]{16}/];

const patternsFile = join(root, '.private-patterns');
const privatePatterns = existsSync(patternsFile)
  ? readFileSync(patternsFile, 'utf-8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
  : [];

const problems = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(dist, full).replaceAll('\\', '/');
    const st = statSync(full);
    if (st.isDirectory()) {
      if (FORBIDDEN_DIRS.includes(name)) problems.push(`Pasta de dados privados no build: ${rel}`);
      walk(full);
      continue;
    }
    const ext = extname(name).toLowerCase();
    if (MEDIA_EXT.has(ext) && !ALLOWED_BINARIES.has(rel)) problems.push(`Arquivo de mídia não permitido no build: ${rel}`);
    if (/universo-vicente-backup-/.test(name)) problems.push(`Backup no build: ${rel}`);
    if (['.js', '.css', '.html', '.json', '.webmanifest', '.svg', '.txt', '.map'].includes(ext)) {
      const content = readFileSync(full, 'utf-8');
      for (const re of CREDENTIAL_PATTERNS) if (re.test(content)) problems.push(`Possível credencial em ${rel} (${re})`);
      const lower = content.toLowerCase();
      for (const p of privatePatterns) if (lower.includes(p.toLowerCase())) problems.push(`Padrão privado encontrado em ${rel}: "${p.slice(0, 3)}…"`);
    }
  }
}
walk(dist);

if (problems.length) {
  console.error('✗ Verificação de privacidade falhou:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`✓ Verificação de privacidade concluída (${privatePatterns.length} padrão(ões) locais verificados).`);
