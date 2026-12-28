/**
 * Sintetiza pequenos áudios WAV (PCM 16 bits) para o modo de demonstração.
 * São melodias simples geradas por código — nenhuma gravação real é incluída.
 */
const NOTES: Record<string, number> = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
};

export const MELODIES: Record<string, Array<[string, number]>> = {
  ninar: [
    ['E4', 0.5],
    ['G4', 0.5],
    ['E4', 0.5],
    ['G4', 0.5],
    ['A4', 0.5],
    ['G4', 1],
    ['E4', 0.5],
    ['D4', 0.5],
    ['C4', 1.2],
  ],
  palmas: [
    ['C5', 0.18],
    ['C5', 0.18],
    ['G4', 0.36],
    ['C5', 0.18],
    ['C5', 0.18],
    ['G4', 0.36],
    ['E5', 0.3],
    ['D5', 0.3],
    ['C5', 0.6],
  ],
  palavra: [
    ['A4', 0.22],
    ['F4', 0.3],
    ['A4', 0.22],
    ['F4', 0.45],
  ],
};

export function synthMelody(name: keyof typeof MELODIES | string, sampleRate = 22050): Blob {
  const melody = MELODIES[name] ?? MELODIES.palavra;
  const total = melody.reduce((s, [, d]) => s + d, 0) + 0.3;
  const samples = Math.ceil(total * sampleRate);
  const data = new Int16Array(samples);
  let offset = 0;
  for (const [note, dur] of melody) {
    const freq = NOTES[note] ?? 440;
    const len = Math.floor(dur * sampleRate);
    for (let i = 0; i < len && offset + i < samples; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, i / (0.02 * sampleRate)) * Math.exp((-2.2 * i) / len);
      const v = Math.sin(2 * Math.PI * freq * t) * 0.6 + Math.sin(4 * Math.PI * freq * t) * 0.15;
      data[offset + i] = Math.max(-1, Math.min(1, v * env * 0.5)) * 32767;
    }
    offset += len;
  }
  const buffer = new ArrayBuffer(44 + data.byteLength);
  const view = new DataView(buffer);
  const writeStr = (pos: number, s: string) => [...s].forEach((c, i) => view.setUint8(pos + i, c.charCodeAt(0)));
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + data.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, data.byteLength, true);
  new Int16Array(buffer, 44).set(data);
  return new Blob([buffer], { type: 'audio/wav' });
}
