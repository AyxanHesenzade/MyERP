import { Button } from 'antd';
import { useState } from 'react';
import { useModules } from '../../../core/registry/access';
import { modules } from '../../../core/registry/registry';
import { day, time } from '../../../core/ui/dates';
import { Loaded } from '../../../core/ui/State';
import { useAudit, useMembers, type AuditItem } from '../api';

const ACTIONS: Record<string, string> = {
  create: 'yaradıldı', update: 'dəyişdi', delete: 'silindi', void: 'ləğv edildi', cancel: 'ləğv edildi', write_off: 'bağışlandı', reset_password: 'parolu sıfırlandı',
  sell: 'satıldı', dispose: 'silindi', confirm: 'təsdiqləndi', skip: 'ötürüldü', run: 'özü yazıldı', note: 'qeyd əlavə olundu', enable: 'yandırıldı', disable: 'söndürüldü', close: 'bağlandı',
};
const CORE: Record<string, string> = { member: 'istifadəçi', company: 'şirkət', module: 'şöbə', company_module: 'şöbə', user: 'istifadəçi' };
const FIELDS: Record<string, string> = {
  name: 'ad', fullName: 'ad', login: 'login', role: 'rol', disabled: 'giriş bağlı', description: 'izah', kind: 'növ', amount: 'məbləğ', occurredAt: 'vaxt', reason: 'səbəb',
  isEnabled: 'aktiv', archived: 'arxiv', isDefault: 'standart', contact: 'kim', dueOn: 'son tarix', note: 'qeyd', remaining: 'qalan', direction: 'istiqamət', visibility: 'görünüş',
  currency: 'valyuta', type: 'tip', title: 'ad', status: 'vəziyyət', price: 'qiymət', nextRunOn: 'növbəti tarix', isActive: 'aktiv', target: 'hədəf', current: 'indi', origin: 'mənbə', text: 'mətn', frequency: 'təkrar', interval: 'aralıq', mode: 'rejim', endOn: 'son tarix', done: 'bitib', scheduledAt: 'vaxt', result: 'nəticə', place: 'yer', employerName: 'şirkət', url: 'link', contractType: 'iş forması', offeredSalary: 'maaş', appliedOn: 'göndərilib', nextActionOn: 'yoxla', purchasedOn: 'alınıb', purchasePrice: 'alış qiyməti', currentValue: 'dəyəri', soldPrice: 'satış qiyməti', category: 'növ', metric: 'ölçü', language: 'dil', content: 'mətn',
};
const entity = (i: AuditItem) => modules.find((m) => m.key === i.moduleKey)?.entities?.[i.entity] ?? CORE[i.entity] ?? i.entity;
const RIGHTS: Record<string, string> = { none: 'görmür', read: 'baxır', write: 'yazır' };
const text = (v: unknown): string => (v === null || v === undefined || v === '' ? 'boş' : v === true ? 'bəli' : v === false ? 'xeyr' : String(v));
const nameIn = (i: AuditItem) => {
  const x = i.after?.name ?? i.after?.fullName ?? i.after?.description ?? i.after?.title ?? i.after?.contact ?? i.before?.name ?? i.before?.description ?? i.before?.title;
  return typeof x === 'string' ? x : '';
};

/** Sadə dəyərlər göstərilir: id-lər və daxili obyektlər oxunaqlı deyil. */
function changes(i: AuditItem, moduleName: (key: string) => string) {
  const rights = i.entity === 'member' && i.after?.modules && typeof i.after.modules === 'object' ? Object.entries(i.after.modules) : [];
  const keys = new Set([...Object.keys(i.before ?? {}), ...Object.keys(i.after ?? {})]);
  const plain = [...keys].filter((k) => !/id$/i.test(k)).flatMap((k) => {
    const [a, b] = [i.before?.[k], i.after?.[k]];
    if ((a && typeof a === 'object') || (b && typeof b === 'object')) return [];
    const inBoth = i.before && i.after && k in i.after && k in i.before;
    if (inBoth && a === b) return [];
    if (i.before && i.after && !(k in i.after)) return [];
    return [{ key: k, name: FIELDS[k] ?? k, value: inBoth ? `${text(a)} → ${text(b)}` : text(i.after && k in i.after ? b : a) }];
  });
  return [...plain, ...rights.map(([key, access]) => ({ key, name: moduleName(key), value: RIGHTS[String(access)] ?? String(access) }))];
}

export function History() {
  const query = useAudit();
  const { data: info = [] } = useModules();
  const { data: members = [] } = useMembers();
  const [open, setOpen] = useState<string>();
  const moduleName = (key: string) => info.find((m) => m.key === key)?.name ?? (key === 'core' ? 'Sistem' : key);
  const label = (i: AuditItem) => (i.entity === 'module' ? moduleName(i.entityId ?? '')
    : i.entity === 'member' ? members.find((m) => m.id === i.entityId)?.fullName ?? nameIn(i) : nameIn(i));
  return (
    <Loaded query={query} rows={8}>{(data) => {
      const items = data.pages.flatMap((p) => p.items);
      if (!items.length) return <p className="empty">Hələ dəyişiklik yoxdur.</p>;
      return (
        <>
          {[...Map.groupBy(items, (i) => day(i.at))].map(([name, list]) => (
            <section key={name} className="group">
              <h3>{name}</h3>
              <ul>
                {list.map((i) => {
                  const rows = changes(i, moduleName);
                  return (
                    <li key={i.id}>
                      <div className="item">
                        <time dateTime={i.at} className="item-time">{time(i.at)}</time>
                        <span className="item-main"><span>{moduleName(i.moduleKey)}: {entity(i)} {ACTIONS[i.action] ?? i.action}{label(i) && <b> {label(i)}</b>}</span><small className="muted">{i.user ?? 'Sistem'}</small></span>
                        {rows.length > 0 && <Button size="small" type="text" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? undefined : i.id)}>{open === i.id ? 'Gizlət' : 'Bax'}</Button>}
                      </div>
                      {open === i.id && <dl className="lines changes">{rows.map((r) => <div key={r.key}><dt>{r.name}</dt><dd>{r.value}</dd></div>)}</dl>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {query.hasNextPage && <Button className="more" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Daha çox göstər</Button>}
        </>
      );
    }}</Loaded>
  );
}
