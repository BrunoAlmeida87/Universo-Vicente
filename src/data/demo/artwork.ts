import { seededRandom } from '@/lib/random';

/**
 * Ilustrações vetoriais geradas proceduralmente para o modo de demonstração.
 * Nenhuma fotografia real é incluída no aplicativo público.
 */
export type ArtScene = 'sky' | 'beach' | 'park' | 'cake' | 'portrait' | 'toys' | 'food' | 'home' | 'music' | 'drawing';

const PALETTES = [
  ['#FAF8F3', '#A8C8E8', '#243B53', '#F2CE78', '#DF9678'],
  ['#FDF6EC', '#A8C5AD', '#2F4B3A', '#F2CE78', '#E5B5B5'],
  ['#F7F3FB', '#B8A6D9', '#2E2A4F', '#F2CE78', '#A8C8E8'],
  ['#FFF7F2', '#DF9678', '#5A2E22', '#F2CE78', '#A8C5AD'],
  ['#F3F7FA', '#7FA7C9', '#1F3A52', '#EFC4CF', '#F2CE78'],
];

function stars(rnd: () => number, w: number, h: number, count: number, color: string) {
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = (rnd() * w).toFixed(1);
    const y = (rnd() * h * 0.6).toFixed(1);
    const r = (0.6 + rnd() * 1.8).toFixed(2);
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`;
  }
  return out;
}

export function demoArtwork(scene: ArtScene, seed: number, w = 1200, h = 900, label = ''): string {
  const rnd = seededRandom(seed);
  const pal = PALETTES[seed % PALETTES.length];
  const [bg, soft, deep, warm, accent] = pal;
  let body = '';
  switch (scene) {
    case 'sky': {
      body += `<rect width="${w}" height="${h}" fill="${deep}"/>`;
      body += stars(rnd, w, h, 90, '#FAF8F3');
      body += `<circle cx="${w * 0.72}" cy="${h * 0.28}" r="${h * 0.12}" fill="${warm}"/>`;
      body += `<circle cx="${w * 0.75}" cy="${h * 0.25}" r="${h * 0.11}" fill="${deep}"/>`;
      body += `<path d="M0 ${h * 0.8} Q ${w * 0.3} ${h * 0.68} ${w * 0.6} ${h * 0.8} T ${w} ${h * 0.76} V ${h} H 0 Z" fill="${soft}" opacity="0.35"/>`;
      break;
    }
    case 'beach': {
      body += `<rect width="${w}" height="${h}" fill="${soft}"/>`;
      body += `<circle cx="${w * 0.25}" cy="${h * 0.3}" r="${h * 0.11}" fill="${warm}"/>`;
      body += `<rect y="${h * 0.55}" width="${w}" height="${h * 0.2}" fill="${deep}" opacity="0.55"/>`;
      for (let i = 0; i < 5; i++) {
        const y = h * (0.58 + i * 0.035);
        body += `<path d="M0 ${y} Q ${w * 0.25} ${y - 10} ${w * 0.5} ${y} T ${w} ${y}" stroke="${bg}" stroke-width="3" fill="none" opacity="0.6"/>`;
      }
      body += `<path d="M0 ${h * 0.74} Q ${w * 0.5} ${h * 0.7} ${w} ${h * 0.76} V ${h} H 0 Z" fill="${warm}" opacity="0.9"/>`;
      body += `<circle cx="${w * 0.66}" cy="${h * 0.84}" r="${h * 0.04}" fill="${accent}"/>`;
      break;
    }
    case 'park': {
      body += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
      body += `<circle cx="${w * 0.8}" cy="${h * 0.22}" r="${h * 0.08}" fill="${warm}"/>`;
      body += `<path d="M0 ${h * 0.7} Q ${w * 0.35} ${h * 0.52} ${w * 0.7} ${h * 0.66} T ${w} ${h * 0.6} V ${h} H 0 Z" fill="#A8C5AD"/>`;
      for (let i = 0; i < 4; i++) {
        const x = w * (0.12 + i * 0.22 + rnd() * 0.05);
        const base = h * (0.66 - rnd() * 0.04);
        body += `<rect x="${x - 6}" y="${base - h * 0.18}" width="12" height="${h * 0.18}" fill="${deep}" opacity="0.7"/>`;
        body += `<circle cx="${x}" cy="${base - h * 0.24}" r="${h * (0.08 + rnd() * 0.04)}" fill="#6E9B79"/>`;
      }
      body += `<path d="M${w * 0.55} ${h * 0.86} l ${w * 0.08} -${h * 0.18} l ${w * 0.05} 0 l -${w * 0.06} ${h * 0.18} Z" fill="${accent}"/>`;
      break;
    }
    case 'cake': {
      body += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
      body += stars(rnd, w, h, 30, warm);
      const cx = w / 2;
      body += `<ellipse cx="${cx}" cy="${h * 0.8}" rx="${w * 0.28}" ry="${h * 0.05}" fill="${soft}"/>`;
      body += `<rect x="${cx - w * 0.22}" y="${h * 0.5}" width="${w * 0.44}" height="${h * 0.28}" rx="18" fill="${accent}"/>`;
      body += `<rect x="${cx - w * 0.22}" y="${h * 0.5}" width="${w * 0.44}" height="${h * 0.07}" rx="18" fill="${bg}" opacity="0.8"/>`;
      body += `<rect x="${cx - 8}" y="${h * 0.36}" width="16" height="${h * 0.14}" rx="6" fill="${soft}"/>`;
      body += `<path d="M${cx} ${h * 0.27} q 18 30 0 48 q -18 -18 0 -48" fill="${warm}"/>`;
      break;
    }
    case 'portrait': {
      body += `<rect width="${w}" height="${h}" fill="${soft}"/>`;
      body += stars(rnd, w, h, 24, bg);
      const cx = w / 2;
      body += `<circle cx="${cx}" cy="${h * 0.42}" r="${Math.min(w, h) * 0.2}" fill="${bg}"/>`;
      body += `<path d="M${cx - Math.min(w, h) * 0.2} ${h * 0.36} q ${Math.min(w, h) * 0.2} -${h * 0.16} ${Math.min(w, h) * 0.4} 0" fill="${deep}" opacity="0.85"/>`;
      body += `<circle cx="${cx - Math.min(w, h) * 0.07}" cy="${h * 0.44}" r="7" fill="${deep}"/>`;
      body += `<circle cx="${cx + Math.min(w, h) * 0.07}" cy="${h * 0.44}" r="7" fill="${deep}"/>`;
      body += `<path d="M${cx - 30} ${h * 0.5} q 30 24 60 0" stroke="${deep}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
      body += `<path d="M${cx - w * 0.3} ${h} q ${w * 0.3} -${h * 0.36} ${w * 0.6} 0" fill="${accent}"/>`;
      break;
    }
    case 'toys': {
      body += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
      const colors = [soft, warm, accent, '#A8C5AD', '#B8A6D9'];
      for (let i = 0; i < 6; i++) {
        const s = h * (0.12 + rnd() * 0.06);
        const x = w * 0.2 + (i % 3) * s * 1.15;
        const y = h * 0.78 - Math.floor(i / 3) * s * 1.05 - s;
        body += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="10" fill="${colors[i % colors.length]}"/>`;
      }
      body += `<circle cx="${w * 0.75}" cy="${h * 0.68}" r="${h * 0.12}" fill="${accent}"/>`;
      body += `<path d="M${w * 0.63} ${h * 0.68} h ${h * 0.24}" stroke="${bg}" stroke-width="6"/>`;
      break;
    }
    case 'food': {
      body += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
      body += `<ellipse cx="${w / 2}" cy="${h * 0.62}" rx="${w * 0.3}" ry="${h * 0.16}" fill="${soft}"/>`;
      body += `<ellipse cx="${w / 2}" cy="${h * 0.56}" rx="${w * 0.24}" ry="${h * 0.1}" fill="${warm}"/>`;
      body += `<path d="M${w * 0.68} ${h * 0.3} l ${w * 0.1} ${h * 0.34}" stroke="${deep}" stroke-width="10" stroke-linecap="round"/>`;
      body += `<ellipse cx="${w * 0.67}" cy="${h * 0.27}" rx="22" ry="30" fill="${deep}"/>`;
      break;
    }
    case 'home': {
      body += `<rect width="${w}" height="${h}" fill="${soft}"/>`;
      body += stars(rnd, w, h, 20, bg);
      body += `<rect x="${w * 0.3}" y="${h * 0.45}" width="${w * 0.4}" height="${h * 0.35}" fill="${bg}"/>`;
      body += `<path d="M${w * 0.25} ${h * 0.47} L ${w / 2} ${h * 0.25} L ${w * 0.75} ${h * 0.47} Z" fill="${accent}"/>`;
      body += `<rect x="${w * 0.46}" y="${h * 0.6}" width="${w * 0.08}" height="${h * 0.2}" fill="${deep}"/>`;
      body += `<rect x="${w * 0.34}" y="${h * 0.52}" width="${w * 0.08}" height="${h * 0.08}" fill="${warm}"/>`;
      body += `<rect y="${h * 0.8}" width="${w}" height="${h * 0.2}" fill="#A8C5AD"/>`;
      break;
    }
    case 'music': {
      body += `<rect width="${w}" height="${h}" fill="${deep}"/>`;
      body += stars(rnd, w, h, 40, warm);
      for (let i = 0; i < 5; i++) {
        const y = h * (0.35 + i * 0.07);
        body += `<path d="M${w * 0.1} ${y} C ${w * 0.35} ${y - 40} ${w * 0.65} ${y + 40} ${w * 0.9} ${y}" stroke="${soft}" stroke-width="2" fill="none" opacity="0.6"/>`;
      }
      for (let i = 0; i < 4; i++) {
        const x = w * (0.2 + i * 0.18);
        const y = h * (0.4 + rnd() * 0.2);
        body += `<ellipse cx="${x}" cy="${y}" rx="18" ry="13" fill="${warm}" transform="rotate(-20 ${x} ${y})"/>`;
        body += `<rect x="${x + 14}" y="${y - 70}" width="5" height="70" fill="${warm}"/>`;
      }
      break;
    }
    case 'drawing': {
      body += `<rect width="${w}" height="${h}" fill="#FFFDF8"/>`;
      const colors = [accent, soft, warm, '#A8C5AD', '#B8A6D9'];
      for (let i = 0; i < 9; i++) {
        let d = `M ${w * (0.2 + rnd() * 0.6)} ${h * (0.2 + rnd() * 0.6)}`;
        for (let j = 0; j < 6; j++) d += ` Q ${w * rnd()} ${h * rnd()} ${w * (0.15 + rnd() * 0.7)} ${h * (0.15 + rnd() * 0.7)}`;
        body += `<path d="${d}" stroke="${colors[i % colors.length]}" stroke-width="${8 + rnd() * 10}" fill="none" stroke-linecap="round" opacity="0.85"/>`;
      }
      break;
    }
  }
  const tag = label
    ? `<g><rect x="24" y="${h - 64}" rx="20" width="${Math.min(w - 48, 28 + label.length * 13)}" height="40" fill="#FAF8F3" opacity="0.88"/><text x="44" y="${h - 37}" font-family="sans-serif" font-size="20" fill="#243B53">${label}</text></g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}${tag}</svg>`;
}
