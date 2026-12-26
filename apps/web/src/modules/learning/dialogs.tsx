import type { Dayjs } from 'dayjs';
import { fromDate, toDate, today } from '../../core/ui/dates';
import { Dialog } from '../../core/ui/Dialog';
import { compact, DateField, NoteField, orNull, TextField } from '../../core/ui/fields';
import { learningApi, type Entry, type Track } from './api';

export function TrackDialog({ item, onClose }: { item?: Track; onClose: () => void }) {
  return (
    <Dialog<{ name: string }> title={item ? 'Adını dəyiş' : 'Yeni istiqamət'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose} initial={item && { name: item.name }}
      save={(v): Promise<unknown> => (item ? learningApi.updateTrack({ id: item.id, name: v.name.trim() }) : learningApi.createTrack({ name: v.name.trim() }))}>
      <TextField name="name" label="Nə öyrənirsən? Məsələn, Java" message="Adını yaz" autoFocus />
    </Dialog>
  );
}

export function EntryDialog({ track, item, onClose }: { track: Pick<Track, 'id' | 'name'>; item?: Entry; onClose: () => void }) {
  return (
    <Dialog<{ topic: string; note?: string; onDay: Dayjs }> title={item ? 'Mövzunu düzəlt' : `${track.name}: nə keçdin?`} ok="Yadda saxla" onClose={onClose}
      initial={item ? { topic: item.topic, note: item.note ?? undefined, onDay: toDate(item.onDay) } : { onDay: toDate(today()) }}
      save={(v): Promise<unknown> => {
        const body = { topic: v.topic.trim(), note: orNull(v.note), onDay: fromDate(v.onDay)! };
        return item ? learningApi.updateEntry({ id: item.id, ...body }) : learningApi.createEntry(compact({ ...body, trackId: track.id }));
      }}>
      <TextField name="topic" label="Mövzu" message="Mövzunu yaz" max={200} autoFocus />
      <NoteField max={2000} />
      <DateField name="onDay" label="Nə vaxt?" required past />
    </Dialog>
  );
}
