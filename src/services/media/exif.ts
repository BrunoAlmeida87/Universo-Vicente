/**
 * Leitura mínima de EXIF (somente a data original) e remoção de metadados.
 *
 * Fotos de celular costumam conter coordenadas GPS, modelo do aparelho e outros
 * dados. Antes de guardar uma foto, o aplicativo:
 *  1. recodifica a imagem via canvas (quando a compressão está ativa), o que descarta
 *     todos os metadados; ou
 *  2. remove os segmentos APP1–APP15 e comentários do JPEG original (sem recompressão).
 */

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    const c = view.getUint8(offset + i);
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out;
}

/** Retorna a data de captura (AAAA-MM-DD) de um JPEG, se existir. */
export function readJpegCaptureDate(buffer: ArrayBuffer): string | null {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset);
    const size = view.getUint16(offset + 2);
    if (marker === 0xffe1 && readAscii(view, offset + 4, 4) === 'Exif') {
      const tiff = offset + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const u16 = (o: number) => view.getUint16(o, little);
      const u32 = (o: number) => view.getUint32(o, little);
      const findTag = (ifd: number, tag: number): number | null => {
        if (ifd + 2 > view.byteLength) return null;
        const count = u16(ifd);
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12;
          if (entry + 12 > view.byteLength) return null;
          if (u16(entry) === tag) return entry;
        }
        return null;
      };
      const ifd0 = tiff + u32(tiff + 4);
      const exifPtr = findTag(ifd0, 0x8769);
      const candidates: number[] = [];
      if (exifPtr !== null) {
        const exifIfd = tiff + u32(exifPtr + 8);
        const original = findTag(exifIfd, 0x9003);
        if (original !== null) candidates.push(original);
      }
      const dt = findTag(ifd0, 0x0132);
      if (dt !== null) candidates.push(dt);
      for (const entry of candidates) {
        const str = readAscii(view, tiff + u32(entry + 8), 19);
        const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(str);
        if (m && m[1] !== '0000') return `${m[1]}-${m[2]}-${m[3]}`;
      }
      return null;
    }
    if ((marker & 0xff00) !== 0xff00) break;
    offset += 2 + size;
  }
  return null;
}

/** Remove metadados (EXIF, XMP, IPTC, comentários) de um JPEG sem recomprimir. */
export function stripJpegMetadata(buffer: ArrayBuffer): ArrayBuffer {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return buffer;
  const parts: Uint8Array[] = [new Uint8Array(buffer, 0, 2)];
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if (marker === 0xffda) {
      // Início dos dados da imagem: copia o restante sem alterações.
      parts.push(new Uint8Array(buffer, offset));
      break;
    }
    const size = view.getUint16(offset + 2);
    const isAppSegment = marker >= 0xffe1 && marker <= 0xffef; // mantém APP0 (JFIF)
    const isComment = marker === 0xfffe;
    if (!isAppSegment && !isComment) parts.push(new Uint8Array(buffer, offset, size + 2));
    offset += 2 + size;
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out.buffer;
}

/** Remove blocos de texto e EXIF de um PNG (tEXt, iTXt, zTXt, eXIf, tIME). */
export function stripPngMetadata(buffer: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buffer);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((b, i) => bytes[i] === b)) return buffer;
  const view = new DataView(buffer);
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let offset = 8;
  const drop = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const chunkEnd = offset + 12 + length;
    if (!drop.has(type)) parts.push(bytes.subarray(offset, chunkEnd));
    offset = chunkEnd;
    if (type === 'IEND') break;
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out.buffer;
}
