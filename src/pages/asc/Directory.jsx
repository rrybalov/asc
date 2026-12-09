// Provider Directory (supervisors, v5). The directory coordinators search during a contact, editable in ASC: a
// provider's details, sites and services, adding providers, and marking one inactive (hidden from Find a Provider,
// never deleted). Every save is a version with who, when and why; any earlier version can be compared and restored.
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Loaded, Table, SearchBox, SelectBox, Field, usePaged, Pager } from '../../ui/controls.jsx';
import { usePref } from '../../state/store.jsx';
import { useSession } from '../../state/data.js';
import { useProviderDirectory, useProviderHistory, useDirectoryMutations } from '../../state/asc.js';
import { Link, navigate } from '../../router.jsx';
import { SUPERVISOR, usDate, clockTime, plural } from '../../data/asc.js';
import { focusLater } from './parts.jsx';

const AGES = [['children', 'Children'], ['adolescents', 'Adolescents'], ['transition-age-youth', 'Transition-age youth'], ['adults', 'Adults'], ['older-adults', 'Older adults']];
const PHONES = [['main', 'Main phone'], ['intake', 'Intake phone'], ['crisis', 'Crisis line']];
const typeLabel = (t) => String(t || '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/\bbh\b/i, 'BH').replace(/\bsud\b/i, 'SUD');
const lines = (a) => (a || []).join('\n');
const fromLines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
const clone = (v) => JSON.parse(JSON.stringify(v));

export const blankSite = (n) => ({ id: 'site-' + Date.now().toString(36) + n, name: '', address: { line1: '', line2: null, city: 'Pittsburgh', state: 'PA', zip: '' }, county: 'Allegheny', inAlleghenyCounty: true, phone: '', status: 'active', notes: '', flags: [] });
export const blankService = (id) => ({ service: id, facilities: [], ageGroups: [], populations: [], minAge: null, maxAge: null, phone: null, notes: null, limitations: [] });
export const blankProvider = () => ({ id: 'new', name: '', aka: [], operator: '', type: 'community-bh-agency', website: '', phones: { main: '' }, serves: { ageGroups: [], populations: [] }, limitations: [], referral: '', funding: [], facilities: [], services: [], notes: '', flags: [], sources: [], status: 'active' });
// Fills in anything an older or hand-made record lacks, so the editor and the search can rely on the shape.
function shape(p) {
  const b = blankProvider();
  const out = { ...b, ...clone(p) };
  delete out.edited;
  out.phones = { ...(p.phones || {}) };
  out.serves = { ageGroups: [], populations: [], ...(p.serves || {}) };
  ['aka', 'limitations', 'funding', 'facilities', 'services', 'flags', 'sources'].forEach((k) => { if (!Array.isArray(out[k])) out[k] = []; });
  out.facilities = out.facilities.map((f) => ({ ...blankSite(0), ...f, address: { ...blankSite(0).address, ...(f.address || {}) } }));
  out.services = out.services.map((s) => ({ ...blankService(s.service), ...s }));
  if (!out.status) out.status = 'active';
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// What changed between two versions of a provider, in words.
export function providerChanges(before, after, vocab) {
  if (!before) return ['Added'];
  const a = shape(before), b = shape(after);
  const out = [];
  const label = (id) => { const s = vocab.find((x) => x.id === id); return s ? s.label : id; };
  [['name', 'Name'], ['operator', 'Operator'], ['type', 'Type'], ['website', 'Website'], ['referral', 'How to refer'], ['notes', 'Notes'], ['status', 'Status']].forEach(([k, l]) => {
    if ((a[k] || '') !== (b[k] || '')) out.push(l + ': “' + (a[k] || '—') + '” → “' + (b[k] || '—') + '”');
  });
  PHONES.forEach(([k, l]) => { if ((a.phones[k] || '') !== (b.phones[k] || '')) out.push(l + ': ' + (a.phones[k] || '—') + ' → ' + (b.phones[k] || '—')); });
  [['aka', 'Also known as'], ['limitations', 'Limitations'], ['funding', 'Funding']].forEach(([k, l]) => { if (!same(a[k], b[k])) out.push(l + ' changed'); });
  if (!same(a.serves.ageGroups, b.serves.ageGroups)) out.push('Ages served changed');
  const sites = (p) => Object.fromEntries(p.facilities.map((f) => [f.id, f]));
  const sa = sites(a), sb = sites(b);
  Object.keys(sb).filter((id) => !sa[id]).forEach((id) => out.push('Added site: ' + sb[id].name));
  Object.keys(sa).filter((id) => !sb[id]).forEach((id) => out.push('Removed site: ' + sa[id].name));
  Object.keys(sa).filter((id) => sb[id] && !same(sa[id], sb[id])).forEach((id) => out.push('Changed site: ' + sb[id].name));
  const svc = (p) => Object.fromEntries(p.services.map((s) => [s.service, s]));
  const va = svc(a), vb = svc(b);
  Object.keys(vb).filter((id) => !va[id]).forEach((id) => out.push('Added service: ' + label(id)));
  Object.keys(va).filter((id) => !vb[id]).forEach((id) => out.push('Removed service: ' + label(id)));
  Object.keys(va).filter((id) => vb[id] && !same(va[id], vb[id])).forEach((id) => out.push('Changed service: ' + label(id)));
  return out.length ? out : ['No changes'];
}

export function DirectoryPage({ route }) {
  const { user } = useSession();
  if (user.role !== SUPERVISOR) {
    return (
      <>
        <div className="page-head"><h1 className="page-title"><Icon name="landmark" size={28} />Provider Directory</h1></div>
        <div className="empty-box"><p>Only ASC supervisors can edit the provider directory. Coordinators search it with Find a Provider during a contact.</p></div>
      </>
    );
  }
  return route.id ? <ProviderEditor id={route.id} /> : <DirectoryList />;
}

const SPEC = { grid: 'minmax(180px,2fr) minmax(120px,1fr) 120px 60px 70px minmax(130px,1.2fr)', min: 760 };
function DirectoryList() {
  const { query, directory } = useProviderDirectory();
  const [search, setSearch] = usePref('dir.query', '');
  const [type, setType] = usePref('dir.type', '');
  const [show, setShow] = usePref('dir.show', '');
  const all = directory ? directory.providers : [];
  const types = [...new Set(all.map((p) => p.type))].sort().map((t) => [t, typeLabel(t)]);
  const q = search.trim().toLowerCase();
  const list = all.filter((p) => (!type || p.type === type) && (!show || (show === 'edited' ? !!p.edited : show === 'inactive' ? p.status === 'inactive' : p.status !== 'inactive'))
    && (!q || [p.name, (p.aka || []).join(' '), p.operator].join(' ').toLowerCase().indexOf(q) >= 0)).sort((a, b) => a.name.localeCompare(b.name));
  const p = usePaged('dir', list, [25, 50, 100]);
  const reset = (fn) => (v) => { fn(v); p.reset(); };
  return (
    <>
      <div className="page-head"><h1 className="page-title"><Icon name="landmark" size={28} />Provider Directory</h1>
        <Link className="btn-primary is-icon" to="#asc/directory/new"><Icon name="plus" />Add Provider</Link></div>
      <section className="panel-card" aria-labelledby="dir-h">
        <div className="card-head"><h2 className="card-title" id="dir-h"><Icon name="list" size={22} />Providers {query.ready && <span>({list.length} of {all.length})</span>}</h2></div>
        <p className="asc-hint">What coordinators search with Find a Provider. Edits show there right away. Every save keeps the earlier version.{directory && directory.meta ? ' Published directory compiled ' + directory.meta.compiledOn + '.' : ''}</p>
        <Loaded query={query} what="the provider directory">{() => (
          <>
            <div className="toolbar">
              <SearchBox id="dir-search" label="Search providers" placeholder="Search by name or operator" value={search} onChange={reset(setSearch)} />
              <SelectBox id="dir-type" label="Type" placeholder="All types" value={type} onChange={reset(setType)} options={types} />
              <SelectBox id="dir-show" label="Show" placeholder="Active providers" value={show} onChange={reset(setShow)} options={[['edited', 'Edited in ASC'], ['inactive', 'Inactive']]} />
            </div>
            <Table label="Providers" spec={SPEC} empty="No providers match. Clear the search or pick another filter."
              head={['Provider', 'Type', 'Main phone', 'Sites', 'Services', 'Last change'].map((h) => <div className="th" role="columnheader" key={h}>{h}</div>)}>
              {p.items.map((x) => (
                <div className="tr is-row is-ruled" role="row" key={x.id}>
                  <div className="td" role="cell"><Link className="link-btn" to={{ page: 'asc', sub: 'directory', id: x.id }}>{x.name}</Link>{x.status === 'inactive' && <span className="status is-ended">Inactive</span>}</div>
                  <div className="td" role="cell">{typeLabel(x.type)}</div>
                  <div className="td" role="cell">{(x.phones && (x.phones.main || x.phones.intake || x.phones.crisis)) || '—'}</div>
                  <div className="td" role="cell">{x.facilities.length}</div>
                  <div className="td" role="cell">{x.services.length}</div>
                  <div className="td" role="cell">{x.edited ? <>{x.edited.added && x.edited.version === 1 ? 'Added' : 'Edited'} {usDate(x.edited.at)}<small>{x.edited.byName}{x.edited.note ? ': ' + x.edited.note : ''}</small></> : <span className="asc-muted">As published</span>}</div>
                </div>
              ))}
            </Table>
            <Pager p={p} />
          </>
        )}</Loaded>
      </section>
    </>
  );
}

function Checks({ legend, options, value, onChange, idBase }) {
  return (
    <fieldset className="asc-fieldset dir-checks">
      <legend className="field-label">{legend}</legend>
      <div className="dir-check-grid">
        {options.map(([id, label]) => (
          <label className="check-row" key={id} htmlFor={idBase + '-' + id}>
            <input type="checkbox" id={idBase + '-' + id} checked={value.indexOf(id) >= 0} onChange={(e) => onChange(e.target.checked ? value.concat([id]) : value.filter((x) => x !== id))} />{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProviderEditor({ id }) {
  const { query, directory } = useProviderDirectory();
  const isNew = id === 'new';
  const current = directory ? directory.providers.find((p) => p.id === id) : null;
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link className="crumb-link crumb" to="#asc/directory"><Icon name="landmark" size={15} />Provider Directory</Link><Icon name="chevronRight" size={14} />
        <span className="crumb" aria-current="page">{isNew ? 'New provider' : current ? current.name : id}</span>
      </nav>
      <Loaded query={query} what="the provider directory" block>{() => (isNew || current
        ? <Editor key={id + (current && current.edited ? current.edited.version : '')} id={id} current={current} directory={directory} />
        : <div className="empty-box"><p>No provider has that ID.</p><Link className="btn-outline" to="#asc/directory">Back to the Directory</Link></div>)}</Loaded>
    </>
  );
}

function Editor({ id, current, directory }) {
  const isNew = id === 'new';
  const start = useMemo(() => shape(current || blankProvider()), [current]);
  const [d, setD] = useState(start);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [addSvc, setAddSvc] = useState('');
  const { saveProvider } = useDirectoryMutations();
  const vocab = directory.vocabularies.services;
  const types = directory.vocabularies.providerTypes || [];
  const funding = directory.vocabularies.funding || [];
  const dirty = !same(d, start);
  useEffect(() => { setD(start); }, [start]);
  const set = (k) => (v) => setD({ ...d, [k]: v });
  const setPhone = (k) => (v) => setD({ ...d, phones: { ...d.phones, [k]: v } });
  const setSite = (i, patch) => setD({ ...d, facilities: d.facilities.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const setAddr = (i, k, v) => setSite(i, { address: { ...d.facilities[i].address, [k]: v } });
  const setSvc = (i, patch) => setD({ ...d, services: d.services.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const save = (e) => {
    e.preventDefault();
    if (!d.name.trim()) { setError('Give the provider a name.'); focusLater('dp-name'); return; }
    const unnamed = d.facilities.findIndex((f) => !f.name.trim());
    if (unnamed >= 0) { setError('Give every site a name.'); focusLater('ds-' + unnamed + '-name'); return; }
    setError(''); setBusy(true);
    const published = current && !current.edited ? current : null;
    saveProvider(id, { provider: { ...d, name: d.name.trim() }, note, ...(published ? { base: published, baseAt: directory.meta && directory.meta.compiledOn } : {}) }, isNew ? 'Added ' + d.name.trim() : 'Saved ' + d.name.trim())
      .then((r) => { setBusy(false); setNote(''); if (isNew) navigate({ page: 'asc', sub: 'directory', id: r.provider.id }, { replace: true }); }, () => setBusy(false));
  };
  const siteOpts = d.facilities.map((f) => [f.id, f.name || 'Unnamed site']);
  const unusedSvc = vocab.filter((v) => !d.services.some((s) => s.service === v.id));
  return (
    <div className="dir-layout">
      <form className="dir-form" onSubmit={save} noValidate aria-labelledby="dp-title">
        <div className="page-head"><h1 className="page-title" id="dp-title"><Icon name="landmark" size={26} />{isNew ? 'Add a provider' : d.name || 'Provider'}</h1>
          {d.status === 'inactive' && <span className="status is-ended">Inactive</span>}</div>

        <section className="panel-card" aria-labelledby="dp-details">
          <h2 className="card-title" id="dp-details"><Icon name="info" size={20} />Details</h2>
          <div className="form-grid">
            <Field id="dp-name" label="Name" required value={d.name} onChange={set('name')} autoComplete="off" wide />
            <Field id="dp-aka" label="Also known as (comma between names)" value={d.aka.join(', ')} onChange={(v) => set('aka')(v.split(',').map((x) => x.trim()).filter(Boolean))} autoComplete="off" />
            <Field id="dp-operator" label="Operator" value={d.operator || ''} onChange={set('operator')} autoComplete="off" />
            <div className="field"><label htmlFor="dp-type">Type</label>
              <select className="select" id="dp-type" value={d.type} onChange={(e) => set('type')(e.target.value)}>{types.concat(types.indexOf(d.type) < 0 ? [d.type] : []).map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}</select></div>
            <Field id="dp-web" label="Website" value={d.website || ''} onChange={set('website')} type="url" autoComplete="off" />
            {PHONES.map(([k, l]) => <Field key={k} id={'dp-ph-' + k} label={l} value={d.phones[k] || ''} onChange={setPhone(k)} type="tel" autoComplete="off" />)}
            <Field id="dp-ref" label="How to refer" value={d.referral || ''} onChange={set('referral')} wide autoComplete="off" />
            <Field id="dp-lim" label="Limitations (one per line)" textarea value={lines(d.limitations)} onChange={(v) => set('limitations')(fromLines(v))} wide />
            <Field id="dp-notes" label="Notes for coordinators" textarea value={d.notes || ''} onChange={set('notes')} wide />
          </div>
          <Checks legend="Ages served" idBase="dp-age" options={AGES} value={d.serves.ageGroups} onChange={(v) => setD({ ...d, serves: { ...d.serves, ageGroups: v } })} />
          <Checks legend="Funding accepted" idBase="dp-fund" options={funding.map((f) => [f.id, f.label])} value={d.funding} onChange={set('funding')} />
          <label className="check-row dir-inactive" htmlFor="dp-inactive">
            <input type="checkbox" id="dp-inactive" checked={d.status === 'inactive'} onChange={(e) => set('status')(e.target.checked ? 'inactive' : 'active')} />
            Inactive: hide from Find a Provider (kept here, with its history)
          </label>
        </section>

        <section className="panel-card" aria-labelledby="dp-sites">
          <div className="card-head"><h2 className="card-title" id="dp-sites"><Icon name="pin" size={20} />Sites ({d.facilities.length})</h2>
            <button type="button" className="btn-outline" id="dp-add-site" onClick={() => { setD({ ...d, facilities: d.facilities.concat([blankSite(d.facilities.length)]) }); focusLater('ds-' + d.facilities.length + '-name'); }}><Icon name="plus" />Add Site</button></div>
          {d.facilities.length ? (
            <ol className="dir-list">
              {d.facilities.map((f, i) => (
                <li key={f.id} className="dir-item">
                  <div className="form-grid">
                    <Field id={'ds-' + i + '-name'} label="Site name" required value={f.name} onChange={(v) => setSite(i, { name: v })} autoComplete="off" wide />
                    <Field id={'ds-' + i + '-line1'} label="Street address" value={f.address.line1 || ''} onChange={(v) => setAddr(i, 'line1', v)} autoComplete="off" wide />
                    <Field id={'ds-' + i + '-city'} label="City" value={f.address.city || ''} onChange={(v) => setAddr(i, 'city', v)} autoComplete="off" />
                    <Field id={'ds-' + i + '-zip'} label="ZIP" value={f.address.zip || ''} onChange={(v) => setAddr(i, 'zip', v)} inputMode="numeric" maxLength={5} autoComplete="off" />
                    <Field id={'ds-' + i + '-phone'} label="Phone" value={f.phone || ''} onChange={(v) => setSite(i, { phone: v })} type="tel" autoComplete="off" />
                    <div className="field"><label htmlFor={'ds-' + i + '-status'}>Status</label>
                      <select className="select" id={'ds-' + i + '-status'} value={f.status} onChange={(e) => setSite(i, { status: e.target.value })}><option value="active">Active</option><option value="verify">Verify before referring</option></select></div>
                    <Field id={'ds-' + i + '-notes'} label="Notes" value={f.notes || ''} onChange={(v) => setSite(i, { notes: v })} autoComplete="off" wide />
                  </div>
                  <button type="button" className="btn-text is-danger" onClick={() => { setD({ ...d, facilities: d.facilities.filter((x) => x.id !== f.id), services: d.services.map((s) => ({ ...s, facilities: s.facilities.filter((x) => x !== f.id) })) }); focusLater('dp-add-site'); }}><Icon name="trash" size={15} />Remove {f.name || 'Site'}</button>
                </li>
              ))}
            </ol>
          ) : <p className="asc-empty">No sites. Add one, or leave it empty for a phone-only service.</p>}
        </section>

        <section className="panel-card" aria-labelledby="dp-svcs">
          <div className="card-head"><h2 className="card-title" id="dp-svcs"><Icon name="layers" size={20} />Services ({d.services.length})</h2></div>
          {d.services.length ? (
            <ol className="dir-list">
              {d.services.map((s, i) => {
                const v = vocab.find((x) => x.id === s.service);
                return (
                  <li key={s.service + i} className="dir-item">
                    <h3 className="dir-svc-name">{v ? v.label : s.service}</h3>
                    {siteOpts.length > 0 && <Checks legend="Offered at" idBase={'dv-' + i + '-site'} options={siteOpts} value={s.facilities} onChange={(x) => setSvc(i, { facilities: x })} />}
                    <Checks legend="Ages" idBase={'dv-' + i + '-age'} options={AGES} value={s.ageGroups} onChange={(x) => setSvc(i, { ageGroups: x })} />
                    <div className="form-grid">
                      <Field id={'dv-' + i + '-notes'} label="Notes" value={s.notes || ''} onChange={(x) => setSvc(i, { notes: x || null })} autoComplete="off" wide />
                    </div>
                    <button type="button" className="btn-text is-danger" onClick={() => { setD({ ...d, services: d.services.filter((_, j) => j !== i) }); focusLater('dv-add'); }}><Icon name="trash" size={15} />Remove {v ? v.label : 'Service'}</button>
                  </li>
                );
              })}
            </ol>
          ) : <p className="asc-empty">No services yet.</p>}
          <div className="asc-inline-row">
            <label className="sr-only" htmlFor="dv-add">Service to add</label>
            <select className="select" id="dv-add" value={addSvc} onChange={(e) => setAddSvc(e.target.value)}>
              <option value="">Choose a service to add</option>
              {unusedSvc.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
            <button type="button" className="btn-outline" disabled={!addSvc} onClick={() => { setD({ ...d, services: d.services.concat([blankService(addSvc)]) }); setAddSvc(''); }}><Icon name="plus" />Add Service</button>
          </div>
        </section>

        <div className="dir-save" role="group" aria-label="Save changes">
          <Field id="dp-note" label="What changed and why (optional)" value={note} onChange={setNote} autoComplete="off" placeholder="For example: new intake number, confirmed by phone" />
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="asc-inline-row is-end">
            {dirty && !isNew && <button type="button" className="btn-text" onClick={() => setD(start)}>Undo Changes</button>}
            <button type="submit" className="btn-primary" disabled={busy || (!dirty && !isNew)}>{isNew ? 'Add Provider' : 'Save Changes'}</button>
          </div>
          {!dirty && !isNew && <p className="asc-hint">No unsaved changes.</p>}
        </div>
      </form>
      {!isNew && <History id={id} vocab={vocab} current={current} directory={directory} />}
    </div>
  );
}

function History({ id, vocab, current, directory }) {
  const { query, history } = useProviderHistory(current && current.edited ? id : null);
  const { saveProvider } = useDirectoryMutations();
  const [openV, setOpenV] = useState(null);
  const [busy, setBusy] = useState(false);
  const versions = current && current.edited ? history.versions : [];
  const latest = versions[0];
  const restore = (v) => { setBusy(true); saveProvider(id, { provider: v.data, restoredFrom: v.v, note: 'Restored version ' + v.v }, 'Restored version ' + v.v).then(() => { setBusy(false); setOpenV(null); }, () => setBusy(false)); };
  return (
    <aside className="panel-card dir-history" aria-labelledby="dp-hist">
      <h2 className="card-title" id="dp-hist"><Icon name="history" size={20} />Version history</h2>
      {!current || !current.edited ? <p className="asc-hint">As published in the directory{directory.meta ? ' (compiled ' + directory.meta.compiledOn + ')' : ''}. Your first save keeps this version so you can come back to it.</p> : (
        <Loaded query={query} what="this provider's history">{() => (
          <ol className="dir-versions">
            {versions.map((v, i) => {
              const prev = versions[i + 1];
              const isOpen = openV === v.v;
              return (
                <li key={v.v} className={v === latest ? 'is-current' : ''}>
                  <div className="dir-v-head">
                    <strong>Version {v.v}{v === latest ? ' · current' : ''}</strong>
                    <span>{v.at ? (v.by ? usDate(v.at) + ' ' + clockTime(v.at) : v.at) : ''} · {v.byName}</span>
                    {v.note && <span className="dir-v-note">{v.note}</span>}
                  </div>
                  <div className="asc-inline-row">
                    <button type="button" className="btn-text is-small" aria-expanded={isOpen} onClick={() => setOpenV(isOpen ? null : v.v)}>{isOpen ? 'Hide Changes' : 'Show Changes'}</button>
                    {v !== latest && <button type="button" className="btn-outline is-small" disabled={busy} onClick={() => restore(v)}>Restore Version {v.v}</button>}
                  </div>
                  {isOpen && <ul className="dir-changes">{(prev ? providerChanges(prev.data, v.data, vocab) : [v.by ? 'Added in ASC' : 'The published version']).map((c, j) => <li key={j}>{c}</li>)}</ul>}
                </li>
              );
            })}
          </ol>
        )}</Loaded>
      )}
      {versions.length > 0 && <p className="asc-hint">{plural(versions.length, 'version', 'versions')}. Restoring saves a new version; nothing is lost.</p>}
    </aside>
  );
}
