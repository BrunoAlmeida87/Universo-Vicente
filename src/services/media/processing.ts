import type { MediaRef, MediaType } from '@/domain/schema';
import { newId } from '@/lib/ids';
import { readJpegCaptureDate, stripJpegMetadata, stripPngMetadata } from './exif';

export interface MediaSettings {
  compress: boolean;
  maxDimension: number;
  quality: number; // 0.5 – 0.95
}

export const DEFAULT_MEDIA_SETTINGS: MediaSettings = { compress: true, maxDimension: 2048, quality: 0.85 };

export interface ProcessedMedia {
  ref: MediaRef;
  blob: Blob;
  thumb: Blob | null;
  warnings: string[];
}

export function mediaTypeOf(file: File): MediaType {
  if (file.type.startsWith('image/')) return 'photo';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'document';
}

export const THUMB_SUFFIX = '__thumb';
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;

async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a imagem.'))), type, quality),
  );
}

async function decodeImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* cai para <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

async function renderScaled(file: Blob, maxDimension: number, type: string, quality: number) {
  const img = await decodeImage(file);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  if (type === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img.source, 0, 0, w, h);
  img.close();
  const blob = await canvasToBlob(canvas, type, quality);
  return { blob, width: w, height: h, originalWidth: img.width, originalHeight: img.height };
}

async function videoPoster(file: Blob): Promise<{ thumb: Blob | null; width: number | null; height: number | null; duration: number | null }> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Vídeo não suportado para miniatura'));
      setTimeout(() => resolve(), 6000);
    });
    const duration = Number.isFinite(video.duration) ? video.duration : null;
    try {
      video.currentTime = Math.min(0.5, (duration ?? 1) / 2);
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        setTimeout(resolve, 3000);
      });
    } catch {
      /* ignora */
    }
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 360;
    const scale = Math.min(1, 640 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    let thumb: Blob | null = null;
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      thumb = await canvasToBlob(canvas, 'image/jpeg', 0.8).catch(() => null);
    }
    return { thumb, width: video.videoWidth || null, height: video.videoHeight || null, duration };
  } catch {
    return { thumb: null, width: null, height: null, duration: null };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Prepara um arquivo para armazenamento: compressão, remoção de metadados e miniatura. */
export async function processMediaFile(file: File, settings: MediaSettings = DEFAULT_MEDIA_SETTINGS): Promise<ProcessedMedia> {
  const type = mediaTypeOf(file);
  const warnings: string[] = [];
  const blobId = newId('blob');
  const ref: MediaRef = {
    id: newId('media'),
    type,
    blobId,
    url: null,
    mime: file.type || 'application/octet-stream',
    name: file.name,
    caption: '',
    width: null,
    height: null,
    durationSec: null,
    size: file.size,
    takenAt: null,
    people: [],
    isCover: false,
    isDemo: false,
  };

  if (type === 'photo') {
    const buffer = await file.arrayBuffer();
    if (file.type === 'image/jpeg') ref.takenAt = readJpegCaptureDate(buffer);
    let blob: Blob;
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
      blob = file;
    } else if (settings.compress) {
      const out = await renderScaled(file, settings.maxDimension, 'image/jpeg', settings.quality);
      blob = out.blob;
      ref.width = out.width;
      ref.height = out.height;
      ref.mime = 'image/jpeg';
      ref.name = file.name.replace(/\.(heic|heif|png|webp|jpe?g)$/i, '') + '.jpg';
    } else if (file.type === 'image/jpeg') {
      blob = new Blob([stripJpegMetadata(buffer)], { type: 'image/jpeg' });
    } else if (file.type === 'image/png') {
      blob = new Blob([stripPngMetadata(buffer)], { type: 'image/png' });
    } else {
      // Formatos sem remoção direta: recodifica para garantir a remoção de metadados.
      const out = await renderScaled(file, 8192, 'image/jpeg', 0.95);
      blob = out.blob;
      ref.mime = 'image/jpeg';
      warnings.push('Imagem convertida para JPEG para remover metadados.');
    }
    if (ref.width === null) {
      try {
        const img = await decodeImage(blob);
        ref.width = img.width;
        ref.height = img.height;
        img.close();
      } catch {
        /* sem dimensões */
      }
    }
    ref.size = blob.size;
    let thumb: Blob | null = null;
    if (file.type !== 'image/svg+xml') {
      thumb = await renderScaled(blob, 480, 'image/jpeg', 0.78)
        .then((r) => r.blob)
        .catch(() => null);
    }
    return { ref, blob, thumb, warnings };
  }

  if (type === 'video') {
    if (file.size > MAX_VIDEO_BYTES) {
      throw new Error(`O vídeo "${file.name}" tem mais de ${Math.round(MAX_VIDEO_BYTES / 1048576)} MB. Reduza o tamanho antes de importar.`);
    }
    warnings.push('Vídeos são guardados como foram gravados. Alguns celulares incluem a localização no arquivo.');
    const poster = await videoPoster(file);
    ref.width = poster.width;
    ref.height = poster.height;
    ref.durationSec = poster.duration;
    return { ref, blob: file, thumb: poster.thumb, warnings };
  }

  return { ref, blob: file, thumb: null, warnings };
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: unit ? 1 : 0 })} ${units[unit]}`;
}
