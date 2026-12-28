import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FileText, Film, ImageOff, Music2, Play } from 'lucide-react';
import type { MediaRef, Person } from '@/domain/schema';
import { getBlobUrl, getCachedUrl, getThumbUrl, publicAssetUrl } from '@/services/media/mediaCache';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/text';

/** Resolve a URL exibível de uma mídia (arquivo local ou caminho público de demonstração). */
export function useMediaSrc(media: Pick<MediaRef, 'blobId' | 'url'> | null | undefined, variant: 'thumb' | 'full' = 'full', enabled = true) {
  const key = media?.blobId ?? media?.url ?? null;
  const [src, setSrc] = useState<string | null>(() => (media?.blobId ? (getCachedUrl(media.blobId) ?? null) : media?.url ? publicAssetUrl(media.url) : null));
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    setError(false);
    if (!media || !enabled) return;
    if (media.blobId) {
      const loader = variant === 'thumb' ? getThumbUrl : getBlobUrl;
      loader(media.blobId)
        .then((url) => {
          if (!alive) return;
          if (url) setSrc(url);
          else setError(true);
        })
        .catch(() => alive && setError(true));
    } else if (media.url) {
      setSrc(publicAssetUrl(media.url));
    } else {
      setSrc(null);
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, variant, enabled]);
  return { src, error };
}

function useInView<T extends Element>(rootMargin = '300px') {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || inView) return;
    if (!('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [inView, rootMargin]);
  return { ref, inView };
}

export interface MediaImageProps {
  media: MediaRef;
  variant?: 'thumb' | 'full';
  className?: string;
  imgClassName?: string;
  alt?: string;
  style?: CSSProperties;
  showTypeBadge?: boolean;
  lazy?: boolean;
}

/** Imagem com carregamento progressivo (somente quando visível) e marca de tipo. */
export function MediaImage({ media, variant = 'thumb', className, imgClassName, alt, style, showTypeBadge = true, lazy = true }: MediaImageProps) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const isVideo = media.type === 'video';
  const { src, error } = useMediaSrc(media, variant, !lazy || inView);
  const [loaded, setLoaded] = useState(false);
  // Uma classe aspect-* explícita prevalece sobre a proporção natural da mídia.
  const ratio = className?.includes('aspect-') ? undefined : media.width && media.height ? media.width / media.height : undefined;

  return (
    <div ref={ref} data-sensitive="media" className={cn('relative overflow-hidden bg-surface-2', className)} style={{ aspectRatio: ratio, ...style }}>
      {!loaded && !error && <div className="absolute inset-0 animate-pulse bg-surface-3/60" aria-hidden />}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center text-ink-faint">
          <ImageOff className="size-6" aria-label="Mídia indisponível" />
        </div>
      )}
      {src && media.type === 'photo' && (
        <img
          src={src}
          alt={alt ?? media.caption ?? ''}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={cn('h-full w-full object-cover transition-opacity duration-500', loaded ? 'opacity-100' : 'opacity-0', imgClassName)}
          draggable={false}
        />
      )}
      {src && isVideo && (
        <video
          src={src}
          muted
          playsInline
          preload="metadata"
          onLoadedData={() => setLoaded(true)}
          className={cn('h-full w-full object-cover', imgClassName)}
          aria-label={alt ?? media.caption ?? 'Vídeo'}
        />
      )}
      {media.type === 'audio' && (
        <div className="flex h-full min-h-20 w-full items-center justify-center bg-lilac/30 text-lilac-deep dark:text-lilac">
          <Music2 className="size-7" aria-hidden />
        </div>
      )}
      {media.type === 'document' && (
        <div className="flex h-full min-h-20 w-full items-center justify-center bg-sky/25 text-sky-deep">
          <FileText className="size-7" aria-hidden />
        </div>
      )}
      {showTypeBadge && isVideo && (
        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-navy-900/70 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur">
          <Play className="size-3 fill-white" /> vídeo
        </span>
      )}
    </div>
  );
}

/** Player completo (foto em tamanho grande, vídeo ou áudio com controles). */
export function MediaView({ media, className }: { media: MediaRef; className?: string }) {
  const { src, error } = useMediaSrc(media, 'full');
  if (error) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 p-8 text-ink-faint', className)}>
        <ImageOff className="size-7" />
        <p className="text-sm">Arquivo não encontrado neste dispositivo.</p>
      </div>
    );
  }
  if (!src) return <div className={cn('animate-pulse rounded-2xl bg-surface-2', className)} style={{ minHeight: 200 }} />;
  if (media.type === 'photo')
    return <img src={src} alt={media.caption || 'Fotografia'} data-sensitive="media" className={cn('max-h-full max-w-full object-contain', className)} draggable={false} />;
  if (media.type === 'video')
    return (
      <video src={src} controls playsInline data-sensitive="media" className={cn('max-h-full max-w-full rounded-2xl bg-black', className)}>
        <track kind="captions" />
      </video>
    );
  if (media.type === 'audio')
    return (
      <div className={cn('flex w-full items-center gap-3 rounded-2xl bg-lilac/20 p-3', className)}>
        <Music2 className="size-5 shrink-0 text-lilac-deep dark:text-lilac" aria-hidden />
        <audio src={src} controls className="h-10 w-full" aria-label={media.caption || 'Áudio'} />
      </div>
    );
  return (
    <a
      href={src}
      download={media.name ?? 'documento'}
      className={cn('flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-4 text-sm font-semibold text-ink hover:bg-surface-3', className)}
    >
      <FileText className="size-5" /> {media.name ?? 'Documento'} — baixar
    </a>
  );
}

export function AudioPlayer({ media, compact }: { media: MediaRef; compact?: boolean }) {
  const { src } = useMediaSrc(media, 'full');
  if (!src) return null;
  return <audio src={src} controls preload="none" className={cn('w-full', compact ? 'h-8' : 'h-10')} aria-label={media.caption || 'Áudio'} />;
}

export function MediaTypeIcon({ type, className }: { type: MediaRef['type']; className?: string }) {
  const Icon = type === 'video' ? Film : type === 'audio' ? Music2 : type === 'document' ? FileText : ImageOff;
  return <Icon className={className} aria-hidden />;
}

export function Avatar({ person, size = 36, className }: { person: Pick<Person, 'name' | 'color' | 'avatarBlobId'>; size?: number; className?: string }) {
  const { src } = useMediaSrc(person.avatarBlobId ? { blobId: person.avatarBlobId, url: null } : null, 'thumb');
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-navy-900 ring-2 ring-surface', className)}
      style={{ width: size, height: size, backgroundColor: person.color ?? '#A8C8E8', fontSize: size * 0.36 }}
      aria-hidden
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials(person.name)}
    </span>
  );
}
