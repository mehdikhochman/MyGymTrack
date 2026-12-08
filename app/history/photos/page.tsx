'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Camera, Check, Columns2, ImagePlus } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, cn, EmptyState, Field, Input, PageHeader, Segmented, Select, Sheet, Textarea } from '@/components/ui';
import { PhotoImage } from '@/components/photos/PhotoImage';
import { PHOTO_CATEGORIES, type PhotoCategory, type ProgressPhoto } from '@/lib/db/types';
import { addPhoto, deletePhoto, InvalidImageError, QuotaError, updatePhoto } from '@/lib/data/photos';
import { usePhotos } from '@/lib/hooks';

const dateInput = (iso: string) => iso.slice(0, 10);
const fromDateInput = (v: string) => new Date(`${v}T12:00:00`).toISOString();
const size = (bytes: number) => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} KB`);

export default function PhotosPage() {
  const { t, f, toast } = useApp();
  const photos = usePhotos();
  const input = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<PhotoCategory | 'all'>('all');
  const [pending, setPending] = useState<File | null>(null);
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null);
  const [comparing, setComparing] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  const list = useMemo(() => [...(photos ?? [])].filter((p) => filter === 'all' || p.category === filter).sort((a, b) => b.date.localeCompare(a.date)), [photos, filter]);
  const bytes = (photos ?? []).reduce((s, p) => s + p.blob.size, 0);
  const pair = selected.map((id) => photos?.find((p) => p.id === id)).filter((p): p is ProgressPhoto => !!p).sort((a, b) => a.date.localeCompare(b.date));

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 2 ? [...s, id] : [s[1], id]));
  const back = <Link href="/history" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>;

  return (
    <div className="space-y-5">
      <PageHeader back={back} title={t('photos.title')}
        action={<Button variant="primary" size="sm" onClick={() => input.current?.click()}><ImagePlus className="size-4" />{t('photos.add')}</Button>} />
      <input ref={input} type="file" accept="image/*" className="sr-only" aria-label={t('photos.choose')} tabIndex={-1}
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) setPending(file); }} />

      {photos && photos.length === 0 && (
        <EmptyState icon={<Camera className="size-10" />} title={t('photos.empty')} text={t('photos.emptyHint')}
          action={<Button variant="primary" onClick={() => input.current?.click()}><ImagePlus className="size-4" />{t('photos.add')}</Button>} />
      )}

      {photos && photos.length > 0 && (
        <>
          <Segmented size="sm" label={t('photos.category')} value={filter} onChange={setFilter}
            options={[{ value: 'all' as const, label: t('common.all') }, ...PHOTO_CATEGORIES.map((c) => ({ value: c, label: t(`photos.categories.${c}`) }))]} />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={comparing ? 'primary' : 'secondary'} aria-pressed={comparing}
              onClick={() => { setComparing(!comparing); setSelected([]); }}><Columns2 className="size-4" />{t('photos.compare')}</Button>
            {comparing && <span className="text-sm text-muted">{selected.length ? t('photos.selected', { count: selected.length }) : t('photos.compareHint')}</span>}
            {comparing && selected.length === 2 && <Button size="sm" variant="primary" onClick={() => setShowCompare(true)}>{t('photos.compare')}</Button>}
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {list.map((p) => {
              const isSel = selected.includes(p.id);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => (comparing ? toggle(p.id) : setViewing(p))} aria-pressed={comparing ? isSel : undefined}
                    className={cn('relative block w-full overflow-hidden rounded-xl', isSel && 'ring-2 ring-accent ring-offset-2 ring-offset-bg')}>
                    <PhotoImage blob={p.blob} alt={`${t(`photos.categories.${p.category}`)} · ${f.dateYear(p.date)}`} className="aspect-[3/4] w-full" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-left text-[11px] font-medium text-white">
                      {f.date(p.date)} · {t(`photos.categories.${p.category}`)}
                    </span>
                    {isSel && <span className="absolute right-1 top-1 rounded-full bg-accent p-0.5 text-accent-ink"><Check className="size-3.5" /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">{t('photos.privacy')} {t('photos.storage', { size: size(bytes) })}</p>
        </>
      )}

      {pending && <AddPhotoSheet file={pending} onClose={() => setPending(null)} onSaved={() => { setPending(null); toast(t('common.saved')); }} />}
      {viewing && <PhotoSheet key={viewing.id} photo={viewing} onClose={() => setViewing(null)} />}
      {showCompare && pair.length === 2 && (
        <Sheet open wide onClose={() => setShowCompare(false)} title={t('photos.compare')}>
          <div className="grid grid-cols-2 gap-2">
            {pair.map((p, i) => (
              <figure key={p.id} className="space-y-1">
                <PhotoImage blob={p.blob} alt={`${i === 0 ? t('photos.before') : t('photos.after')} · ${f.dateYear(p.date)}`} className="aspect-[3/4] w-full rounded-xl object-contain" />
                <figcaption className="text-center text-xs text-muted"><span className="font-semibold text-ink">{i === 0 ? t('photos.before') : t('photos.after')}</span> · {f.dateYear(p.date)}</figcaption>
              </figure>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function AddPhotoSheet({ file, onClose, onSaved }: { file: File; onClose: () => void; onSaved: () => void }) {
  const { t } = useApp();
  const [date, setDate] = useState(() => dateInput(new Date(file.lastModified || Date.now()).toISOString()));
  const [category, setCategory] = useState<PhotoCategory>('front');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addPhoto(file, { date: fromDateInput(date), category, notes: notes.trim() || undefined });
      onSaved();
    } catch (e) {
      setError(e instanceof QuotaError ? t('photos.quota') : e instanceof InvalidImageError ? t('photos.invalidFile') : t('common.error'));
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={t('photos.add')}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" disabled={busy} onClick={save}>{busy ? t('photos.saving') : t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <PhotoImage blob={file} alt="" className="mx-auto max-h-72 rounded-xl object-contain" />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.date')} htmlFor="p-date"><Input id="p-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={t('photos.category')} htmlFor="p-cat">
            <Select id="p-cat" value={category} onChange={(e) => setCategory(e.target.value as PhotoCategory)}>
              {PHOTO_CATEGORIES.map((c) => <option key={c} value={c}>{t(`photos.categories.${c}`)}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={`${t('common.notes')} (${t('common.optional')})`} htmlFor="p-notes"><Textarea id="p-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <p className="text-xs text-muted">{t('photos.emptyHint')}</p>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      </div>
    </Sheet>
  );
}

function PhotoSheet({ photo, onClose }: { photo: ProgressPhoto; onClose: () => void }) {
  const { t, f } = useApp();
  const [date, setDate] = useState(dateInput(photo.date));
  const [category, setCategory] = useState<PhotoCategory>(photo.category);
  const [notes, setNotes] = useState(photo.notes ?? '');
  const save = async () => { await updatePhoto(photo.id, { date: fromDateInput(date), category, notes: notes.trim() || undefined }); onClose(); };
  return (
    <Sheet open wide onClose={onClose} title={`${t(`photos.categories.${photo.category}`)} · ${f.dateYear(photo.date)}`}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" onClick={save}>{t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <PhotoImage blob={photo.blob} alt={`${t(`photos.categories.${photo.category}`)} · ${f.dateYear(photo.date)}`} className="mx-auto max-h-[60dvh] rounded-xl object-contain" />
        {photo.demo && <Badge tone="info">{t('common.demo')}</Badge>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.date')} htmlFor="pe-date"><Input id="pe-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={t('photos.category')} htmlFor="pe-cat">
            <Select id="pe-cat" value={category} onChange={(e) => setCategory(e.target.value as PhotoCategory)}>
              {PHOTO_CATEGORIES.map((c) => <option key={c} value={c}>{t(`photos.categories.${c}`)}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={`${t('common.notes')} (${t('common.optional')})`} htmlFor="pe-notes"><Textarea id="pe-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Button variant="ghost" className="w-full text-danger" onClick={async () => { if (confirm(t('photos.deleteConfirm'))) { await deletePhoto(photo.id); onClose(); } }}>{t('common.delete')}</Button>
      </div>
    </Sheet>
  );
}
