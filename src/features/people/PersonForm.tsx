import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/overlay';
import { Button, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { Avatar } from '@/components/media/Media';
import { deleteStoredMedia, storeProcessed } from '@/components/media/MediaUploader';
import { useData } from '@/stores/data';
import { useSettings } from '@/stores/settings';
import { toast } from '@/stores/ui';
import { RELATION_OPTIONS } from '@/domain/labels';
import { daysInMonth, MONTHS_PT } from '@/lib/dates';
import { newId, nowISO } from '@/lib/ids';
import { normalizeText } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { Person } from '@/domain/schema';

export const PERSON_COLORS = ['#A8C8E8', '#A8C5AD', '#DF9678', '#F2CE78', '#B8A6D9', '#E5B5B5', '#7FA7C9', '#C9B79C'];

function splitBirthday(b: string | null): { y: string; m: string; d: string } {
  if (!b) return { y: '', m: '', d: '' };
  const parts = b.split('-');
  return parts.length === 3 ? { y: parts[0], m: String(Number(parts[1])), d: String(Number(parts[2])) } : { y: '', m: String(Number(parts[0])), d: String(Number(parts[1])) };
}

export function PersonForm({ open, onClose, person, onSaved }: { open: boolean; onClose: () => void; person?: Person | null; onSaved?: (p: Person) => void }) {
  const upsert = useData((s) => s.upsert);
  const people = useData((s) => s.people);
  const isDemo = useData((s) => s.isDemo);
  const mediaSettings = useSettings((s) => s.media);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [relation, setRelation] = useState('outro');
  const [color, setColor] = useState(PERSON_COLORS[0]);
  const [bd, setBd] = useState({ y: '', m: '', d: '' });
  const [notes, setNotes] = useState('');
  const [avatarBlobId, setAvatar] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(person?.name ?? '');
    setNickname(person?.nickname ?? '');
    setRelation(person?.relation ?? 'outro');
    setColor(person?.color ?? PERSON_COLORS[people.length % PERSON_COLORS.length]);
    setBd(splitBirthday(person?.birthday ?? null));
    setNotes(person?.notes ?? '');
    setAvatar(person?.avatarBlobId ?? null);
    setUploaded([]);
    setError(null);
  }, [open, person]); // eslint-disable-line react-hooks/exhaustive-deps

  const duplicate = !person && name.trim() && people.some((p) => !p.deletedAt && normalizeText(p.name) === normalizeText(name));

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Escolha uma imagem.');
    setBusy(true);
    try {
      const processed = await storeProcessed(file, { ...mediaSettings, maxDimension: Math.min(mediaSettings.maxDimension, 800) });
      setAvatar(processed.ref.blobId);
      setUploaded((u) => [...u, processed.ref.blobId!]);
    } catch {
      setError('Não foi possível ler a imagem.');
    } finally {
      setBusy(false);
    }
  };

  const discardUploads = async (keep: string | null) => {
    for (const id of uploaded) if (id !== keep) await deleteStoredMedia({ blobId: id } as never);
  };

  const close = async () => {
    await discardUploads(person?.avatarBlobId ?? null);
    onClose();
  };

  const save = async () => {
    setError(null);
    if (!name.trim()) return setError('Informe o nome.');
    let birthday: string | null = null;
    if (bd.m || bd.d || bd.y) {
      const m = Number(bd.m);
      const d = Number(bd.d);
      if (!m || !d) return setError('Para o aniversário, escolha dia e mês (o ano é opcional).');
      const y = bd.y ? Number(bd.y) : null;
      if (y !== null && (!Number.isInteger(y) || y < 1900 || y > 2100)) return setError('Ano do aniversário inválido.');
      if (d > daysInMonth(y ?? 2024, m)) return setError('Esse dia não existe nesse mês.');
      const mmdd = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      birthday = y ? `${y}-${mmdd}` : mmdd;
    }
    const now = nowISO();
    const next: Person = {
      id: person?.id ?? newId('p'),
      name: name.trim(),
      nickname: nickname.trim() || null,
      relation,
      color,
      avatarBlobId,
      birthday,
      notes: notes.trim(),
      order: person?.order ?? people.length,
      isDemo: person?.isDemo ?? isDemo,
      deletedAt: null,
      createdAt: person?.createdAt ?? now,
      updatedAt: now,
    };
    await upsert('people', next);
    if (person?.avatarBlobId && person.avatarBlobId !== avatarBlobId) await deleteStoredMedia({ blobId: person.avatarBlobId } as never);
    await discardUploads(avatarBlobId);
    toast({ kind: 'success', title: person ? 'Pessoa atualizada' : 'Pessoa adicionada' });
    onSaved?.(next);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => void close()}
      title={person ? `Editar ${person.name}` : 'Nova pessoa'}
      description="Pessoas aparecem nas memórias, no dicionário (“disse para”) e ganham uma linha do tempo própria."
      footer={
        <>
          <Button variant="ghost" onClick={() => void close()}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Avatar person={{ name: name || '?', color, avatarBlobId }} size={64} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()} disabled={busy}>
              {avatarBlobId ? 'Trocar foto' : 'Adicionar foto'}
            </Button>
            {avatarBlobId && (
              <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setAvatar(null)}>
                Remover foto
              </Button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickAvatar(e.target.files?.[0])} aria-label="Foto da pessoa" />
          </div>
        </div>
        <p className="-mt-2 text-xs text-ink-faint">A foto fica só neste dispositivo; metadados de localização são removidos.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome" htmlFor="pf-name" error={duplicate ? 'Já existe uma pessoa com esse nome.' : undefined}>
            <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Field label="Apelido" htmlFor="pf-nick" optional hint="Como Vicente chama, ex.: “Vovó Cida”.">
            <Input id="pf-nick" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </Field>
        </div>
        <Field label="Relação" htmlFor="pf-rel">
          <Select id="pf-rel" value={relation} onChange={(e) => setRelation(e.target.value)}>
            {RELATION_OPTIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">
            Aniversário <span className="font-normal text-ink-faint">(opcional; o ano também é opcional)</span>
          </legend>
          <div className="grid grid-cols-[1fr_2fr_1.3fr] gap-2">
            <Select aria-label="Dia do aniversário" value={bd.d} onChange={(e) => setBd({ ...bd, d: e.target.value })}>
              <option value="">Dia</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </Select>
            <Select aria-label="Mês do aniversário" value={bd.m} onChange={(e) => setBd({ ...bd, m: e.target.value })}>
              <option value="">Mês</option>
              {MONTHS_PT.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </Select>
            <Input
              aria-label="Ano do aniversário"
              inputMode="numeric"
              placeholder="Ano"
              value={bd.y}
              onChange={(e) => setBd({ ...bd, y: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            />
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">Cor</legend>
          <div className="flex flex-wrap gap-2">
            {PERSON_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Cor ${c}`}
                aria-pressed={color === c}
                className={cn('size-8 rounded-full ring-offset-2 ring-offset-surface transition', color === c ? 'ring-2 ring-ink' : 'hover:scale-110')}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
        <Field label="Notas" htmlFor="pf-notes" optional>
          <Textarea id="pf-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="text-sm font-semibold text-terracotta-deep dark:text-terracotta">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
