/**
 * Garantias de privacidade verificáveis no código-fonte.
 * (O build também roda scripts/check-privacy.mjs sobre dist/.)
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(__dirname, '..', '..');

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const sourceFiles = walk(join(root, 'src')).filter((f) => /\.(ts|tsx|css|html)$/.test(f) && !f.endsWith('.test.ts'));
const allText = sourceFiles.map((f) => [relative(root, f), readFileSync(f, 'utf-8')] as const);

describe('privacidade', () => {
  it('não inclui rastreadores, analytics ou serviços de terceiros', () => {
    const forbidden = [/google-analytics|googletagmanager|gtag\(/i, /facebook\.net|fbq\(/i, /hotjar|mixpanel|segment\.(io|com)|amplitude|sentry\.io|clarity\.ms|plausible/i];
    for (const [file, text] of allText) for (const re of forbidden) expect(re.test(text), `${file} contém ${re}`).toBe(false);
    const html = readFileSync(join(root, 'index.html'), 'utf-8');
    expect(html).not.toMatch(/<script[^>]+src=["']https?:/);
  });

  it('só acessa a rede externa no mapa opcional (com consentimento)', () => {
    const external = /https?:\/\/(?!www\.w3\.org|tile\.openstreetmap\.org|www\.openstreetmap\.org|github\.com\/WorldHealthOrganization|www\.who\.int)[a-z0-9.-]+\.[a-z]{2,}/gi;
    for (const [file, text] of allText) {
      const hits = (text.match(external) ?? []).filter((u) => !/exemplo|example/.test(u));
      expect(hits, file).toEqual([]);
    }
  });

  it('não guarda tokens nem credenciais no código', () => {
    for (const [file, text] of allText) {
      expect(/ghp_[A-Za-z0-9]{20,}|github_pat_|-----BEGIN [A-Z ]*PRIVATE KEY/.test(text), file).toBe(false);
      expect(/localStorage\.setItem\([^)]*(token|senha|password)/i.test(text), file).toBe(false);
    }
  });

  it('a pasta pública contém só ícones, vídeos abstratos da demonstração e o arquivo de dados do site', () => {
    const files = walk(join(root, 'public')).map((f) => relative(join(root, 'public'), f).replaceAll('\\', '/'));
    // dados/vicente.json é publicado por decisão da família (veja AGENTS.md). Nenhuma outra mídia ou dado entra no site.
    const allowed = /^(favicon\.svg|robots\.txt|icons\/[a-z0-9-]+\.png|demo\/demo-[a-z]+\.mp4|dados\/vicente\.json)$/;
    for (const f of files) expect(allowed.test(f), f).toBe(true);
  });

  it('o site pede aos buscadores que não o indexem', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf-8');
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow, noarchive"/);
  });

  it('fixtures de teste são fictícios e não ficam na pasta pública', () => {
    const fixtures = walk(join(root, 'src', 'test', 'fixtures'));
    for (const f of fixtures) {
      expect(relative(root, f)).toMatch(/\.exemplo\.json$/);
      expect(readFileSync(f, 'utf-8')).toMatch(/fictício/i);
    }
  });

  it('o .gitignore protege dados privados e backups', () => {
    const gi = readFileSync(join(root, '.gitignore'), 'utf-8');
    for (const p of ['.private-patterns', '*.uvbackup', '.env', '[Mm]arcos-*.json', '*-real.json']) expect(gi).toContain(p);
  });
});
