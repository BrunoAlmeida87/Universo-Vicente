import { useRef, useState } from 'react';
import { Camera, ImagePlus, Mic, Square, Trash2, Star, Upload } from 'lucide-react';
import type { MediaRef } from '@/domain/schema';
import { processMediaFile, THUMB_SUFFIX } from '@/services/media/processing';
import { getActiveAdapter } from '@/services/repository';
import { forgetBlobUrl } from '@/services/media/mediaCache';
import { useSettings } from '@/stores/settings';
import { toast } from '@/stores/ui';
import { Button, IconButton, Input } from '@/components/ui/primitives';
import { MediaImage, AudioPlayer } from './Media';
import { cn } from '@/lib/cn';
import { newId } from '@/lib/ids';

/** Guarda o arquivo e a miniatura no espaço ativo. */
export async function storeProcessed(file: File, settings: ReturnType<typeof useSettings.getState>['media']) {
  const processed = await processMediaFile(file, settings);
  const adapter = getActiveAdapter();
  await adapter.putBlob(processed.ref.blobId!, processed.blob);
  if (processed.thumb) await adapter.putBlob(processed.ref.blobId + THUMB_SUFFIX, processed.thumb);
  return processed;
}

export async function deleteStoredMedia(ref: MediaRef) {
  if (!ref.blobId) return;
  const adapter = getActiveAdapter();
  await adapter.removeBlob(ref.blobId);
  await adapter.removeBlob(ref.blobId + THUMB_SUFFIX);
  forgetBlobUrl(ref.blobId);
}

function AudioRecorder({ onRecorded }: { onRecorded: (file: File) => void }) {
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || 'audio/webm';
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        onRecorded(new File(chunks.current, `gravacao-${Date.now()}.${ext}`, { type }));
      };
      rec.start();
      recorder.current = rec;
      setRecording(true);
    } catch {
      toast({ kind: 'error', title: 'Microfone indisponível', description: 'Permita o acesso ao microfone para gravar áudios.' });
    }
  };
  const stop = () => {
    recorder.current?.stop();
    setRecording(false);
  };
  if (typeof MediaRecorder === 'undefined') return null;
  return recording ? (
    <Button variant="danger" size="sm" icon={<Square className="size-3.5" />} onClick={stop}>
      Parar gravação
    </Button>
  ) : (
    <Button variant="secondary" size="sm" icon={<Mic className="size-3.5" />} onClick={() => void start()}>
      Gravar áudio
    </Button>
  );
}

/** Seleção e processamento de mídias (câmera, galeria, áudio, documentos). */
export function MediaUploader({
  value,
  onChange,
  onUploaded,
  accept = 'image/*,video/*,audio/*,application/pdf',
  compact,
}: {
  value: MediaRef[];
  onChange: (media: MediaRef[]) => void;
  onUploaded?: (ref: MediaRef) => void;
  accept?: string;
  compact?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const media = useSettings((s) => s.media);
  const [busy, setBusy] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    setBusy((b) => b + list.length);
    const added: MediaRef[] = [];
    for (const file of list) {
      try {
        const processed = await storeProcessed(file, media);
        for (const w of processed.warnings) toast({ kind: 'info', title: file.name, description: w });
        added.push(processed.ref);
        onUploaded?.(processed.ref);
      } catch (err) {
        toast({ kind: 'error', title: `Não foi possível adicionar ${file.name}`, description: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusy((b) => b - 1);
      }
    }
    if (added.length) {
      const next = [...value, ...added];
      if (!next.some((m) => m.isCover)) {
        const first = next.find((m) => m.type === 'photo' || m.type === 'video');
        if (first) first.isCover = true;
      }
      onChange(next.map((m) => ({ ...m })));
    }
  };

  const update = (id: string, patch: Partial<MediaRef>) => onChange(value.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const setCover = (id: string) => onChange(value.map((m) => ({ ...m, isCover: m.id === id })));
  const remove = (id: string) => onChange(value.filter((m) => m.id !== id));

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-wrap items-center gap-2 rounded-2xl border border-dashed p-3 transition',
          dragOver ? 'border-focus bg-sky/10' : 'border-line-strong',
          compact && 'p-2',
        )}
      >
        <Button size="sm" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()} loading={busy > 0}>
          {busy > 0 ? `Processando ${busy}…` : 'Adicionar arquivos'}
        </Button>
        <Button size="sm" variant="secondary" icon={<Camera className="size-4" />} onClick={() => cameraRef.current?.click()}>
          Câmera
        </Button>
        <AudioRecorder onRecorded={(f) => void handleFiles([f])} />
        {!compact && (
          <span className="hidden items-center gap-1.5 text-xs text-ink-faint sm:inline-flex">
            <Upload className="size-3.5" /> ou arraste fotos, vídeos e áudios aqui
          </span>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={accept}
          multiple
          hidden
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {value.length > 0 && (
        <ul className={cn('grid gap-3', compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3')}>
          {value.map((m) => (
            <li key={m.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
              {m.type === 'audio' ? (
                <div className="p-2">
                  <AudioPlayer media={m} compact />
                </div>
              ) : (
                <MediaImage media={m} className="aspect-[4/3] w-full" lazy={false} />
              )}
              {!compact && (
                <div className="space-y-1.5 p-2">
                  <Input
                    className="h-8 rounded-xl text-xs"
                    value={m.caption}
                    onChange={(e) => update(m.id, { caption: e.target.value })}
                    placeholder="Legenda"
                    aria-label="Legenda da mídia"
                  />
                </div>
              )}
              <div className="flex items-center justify-between px-1.5 pb-1.5">
                {m.type === 'photo' || m.type === 'video' ? (
                  <button
                    type="button"
                    onClick={() => setCover(m.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold',
                      m.isCover ? 'bg-honey/50 text-navy-900' : 'text-ink-faint hover:bg-surface-2',
                    )}
                    aria-pressed={m.isCover}
                  >
                    <Star className="size-3" /> {m.isCover ? 'Capa' : 'Usar como capa'}
                  </button>
                ) : (
                  <span className="truncate px-2 text-[11px] text-ink-faint">{m.name}</span>
                )}
                <IconButton label="Remover mídia" size="sm" onClick={() => remove(m.id)}>
                  <Trash2 className="size-3.5" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function newMediaPlaceholderId() {
  return newId('media');
}
