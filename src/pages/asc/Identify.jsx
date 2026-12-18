// Who the client is, on Intake (v5). One search replaces both Returning Caller and the old Identify step: name,
// date of birth, and a phone number or event ID. It finds people in MCI and earlier calls that never got a record
// (by the name or the callback number they gave), so picking up where you left off is one search away.
// From here: put a client on the contact, tie this call to an earlier one, stay anonymous, save a name only, or
// register someone new. Everything is anonymous until it isn't; the contact's notes and action items move to the
// client's record once there is one.
import React, { useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Field } from '../../ui/controls.jsx';
import { useClient, useSearch } from '../../state/data.js';
import { useAscMutations, useFindPeople } from '../../state/asc.js';
import { useApi } from '../../state/store.jsx';
import { dobText } from '../../lib.js';
import { usDate } from '../../data/asc.js';
import { useMountFocus, AscStatus, StatusPill, focusLater, InfoTip } from './parts.jsx';
import { ClientLine } from './Flow.jsx';

const BLANK = { first: '', last: '', dob: '', other: '', mci: '', ssn: '', zip: '', street: '' };
const MORE = ['mci', 'ssn', 'zip', 'street'];
// The fourth box takes a phone number or an event ID: an event ID has letters or six digits or fewer.
export function splitOther(v) {
  const t = String(v || '').trim();
  if (!t) return {};
  const d = t.replace(/\D/g, '');
  return /[a-z]/i.test(t) || (d.length > 0 && d.length <= 6) ? { ref: t } : d.length >= 7 ? { phone: d } : {};
}

function FindPerson({ k, edit, onNew, openModal }) {
  const { linkContact } = useAscMutations();
  const { toast } = useApi();
  const [form, setForm] = useState(() => ({ ...BLANK, first: k.intake.clientFirst, last: k.intake.clientLast, dob: k.demo.dob || '', other: k.reach.phone || '' }));
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  // v5.5: more fields for a harder search (MCI, SSN last 4, ZIP, street)
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(null);
  const other = run ? splitOther(run.other) : {};
  const extra = run ? Object.fromEntries(MORE.filter((key) => run[key]).map((key) => [key, run[key]])) : {};
  const mciQ = run && (run.first || run.last || run.dob || other.phone || Object.keys(extra).length) ? { first: run.first, last: run.last, dob: run.dob, phone: other.phone || '', ...extra } : null;
  const peopleQ = run && (run.first || run.last || other.phone || other.ref) ? { first: run.first, last: run.last, phone: other.phone || '', ref: other.ref || '', exclude: k.id } : null;
  const mci = useSearch(mciQ);
  const { query: pq, people } = useFindPeople(peopleQ);
  const set = (key) => (v) => {
    setForm({ ...form, [key]: v });
    if (error) setError('');
    // The name as the caller gives it is kept on the contact, so it's in the summary even if they stay anonymous.
    if (key === 'first') edit({ intake: { clientFirst: v } });
    if (key === 'last') edit({ intake: { clientLast: v } });
  };
  const submit = (e) => {
    e.preventDefault();
    if (!form.first.trim() && !form.last.trim() && !form.dob && !form.other.trim() && !MORE.some((key) => form[key].trim())) { setError('Enter a name, date of birth, phone number or event ID.'); focusLater('i-first'); return; }
    setError('');
    setRun({ first: form.first.trim(), last: form.last.trim(), dob: form.dob, other: form.other.trim(), ...Object.fromEntries(MORE.map((key) => [key, form[key].trim()])) });
  };
  const lastOnly = () => { const f = { ...BLANK, last: form.last }; setForm(f); setRun({ ...BLANK, last: f.last }); };
  const saveName = () => edit({ identity: 'unverified', unverifiedFirst: form.first.trim(), unverifiedLast: form.last.trim(), unverifiedName: [form.first.trim(), form.last.trim()].filter(Boolean).join(' ') }, { now: true });
  // Someone already in ASC goes straight on the contact; someone new to ASC gets a look at their details first.
  const pick = (c) => {
    if (!c.asc) { edit({ candidateId: c.id, path: 'client' }, { now: true }); return; }
    setBusy(c.id);
    linkContact(k, { clientId: c.id, from: 'intake' }).then((r) => { toast(r.client.first + ' ' + r.client.last + ' is on this contact'); focusLater('h-summary'); }, () => setBusy(null));
  };
  // Tying doesn't pop anything open: the history shows in the panel beside the form, and under History.
  const tie = (x) => edit({ priorRef: x.ref }, { now: true }).then(() => toast('Tied to ' + x.ref + '. Their history is in the panel.'), () => {});
  const ready = (!mciQ || mci.query.ready) && (!peopleQ || pq.ready);
  const clients = mciQ ? mci.results.slice(0, 8) : [];
  const byRefClient = people.byRef && people.byRef.clientId;
  const earlier = people.contacts.filter((x) => k.priorRefs.indexOf(x.ref) < 0);
  const anything = clients.length || earlier.length || people.byRef;
  return (
    <form className="asc-card is-primary asc-find" onSubmit={submit} noValidate aria-labelledby="h-lookup">
      <div className="asc-card-head"><h4 className="section-label" id="h-lookup"><Icon name="search" size={18} />Find them</h4></div>
      <div className="form-grid asc-find-grid">
        <Field id="i-first" label="First name" value={form.first} onChange={set('first')} autoComplete="off" />
        <Field id="i-last" label="Last name" value={form.last} onChange={set('last')} autoComplete="off" />
        <Field id="i-dob" label="Date of birth" value={form.dob} onChange={set('dob')} type="date" />
        <Field id="i-other" label="Phone or event ID" value={form.other} onChange={set('other')} autoComplete="off" placeholder="412-555-0142" />
      </div>
      {more && (
        <fieldset className="form-grid asc-find-grid" id="asc-find-more">
          <legend className="sr-only">More ways to find them</legend>
          <Field id="i-mci" label="MCI ID" value={form.mci} onChange={set('mci')} autoComplete="off" />
          <Field id="i-ssn" label="SSN, last 4" value={form.ssn} onChange={set('ssn')} inputMode="numeric" maxLength={4} autoComplete="off" />
          <Field id="i-zip" label="ZIP code" value={form.zip} onChange={set('zip')} inputMode="numeric" maxLength={5} autoComplete="off" />
          <Field id="i-street" label="Street address" value={form.street} onChange={set('street')} autoComplete="off" />
        </fieldset>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {/* v5.10: More Fields and Search share a line; the extra fields open above it, and focus goes to the first */}
      <div className="asc-find-actions">
        <button type="button" className="btn-text is-icon asc-find-more" aria-expanded={more} aria-controls={more ? 'asc-find-more' : undefined} onClick={() => { if (!more) focusLater('i-mci'); setMore(!more); }}>
          <Icon name="chevronDown" size={16} className={'chev' + (more ? ' is-open' : '')} />{more ? 'Fewer Fields' : 'More Fields'}
        </button>
        <button type="submit" className="btn-primary" id="i-search">Search</button>
      </div>
      {run && (
        <div className="asc-results" aria-live="polite">
          {!ready ? <p className="asc-hint">Searching…</p> : anything ? (
            <>
              {people.byRef && (
                <div className="asc-result-group">
                  <p className="field-label">Event {people.byRef.ref}</p>
                  <ul className="asc-result-list">
                    <li>
                      <span><strong>{byRefClient ? people.byRef.clientName : people.byRef.anonName || people.byRef.clientName || 'Anonymous'}</strong><small>{usDate(people.byRef.startedAt)} · {people.byRef.needs.map((n) => n.name).join(', ') || 'no needs'}</small></span>
                      <StatusPill k={people.byRef} />
                      {byRefClient
                        ? <button type="button" className="btn-outline" disabled={!!busy} onClick={() => pick({ id: people.byRef.clientId, asc: true })}>Select {people.byRef.clientName}</button>
                        : k.priorRefs.indexOf(people.byRef.ref) >= 0 ? <span className="asc-hint">Tied</span> : <button type="button" className="btn-outline" onClick={() => tie(people.byRef)}>Tie to This Call</button>}
                    </li>
                  </ul>
                </div>
              )}
              {clients.length > 0 && (
                <div className="asc-result-group">
                  <p className="field-label">In MCI · {clients.length === 1 ? '1 possible match' : clients.length + ' possible matches'}</p>
                  <ul className="asc-result-list">
                    {clients.map((c) => (
                      <li key={c.id}>
                        <span><strong>{c.first} {c.last}</strong><small>{dobText(c)} · MCI {c.mci} · {c.address.street ? c.address.street + ', ' : ''}{c.address.city} {c.address.zip}</small></span>
                        <AscStatus asc={c.asc} plain />
                        <button type="button" className="btn-outline" disabled={!!busy} onClick={() => pick(c)}>{busy === c.id ? 'Adding…' : 'Select ' + c.first + ' ' + c.last}</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {earlier.length > 0 && (
                <div className="asc-result-group">
                  <p className="field-label">Earlier calls with no record</p>
                  <ul className="asc-result-list">
                    {earlier.map((x) => (
                      <li key={x.id}>
                        <span><strong>{x.anonName || x.clientName || 'No name given'}</strong><small><span className="mono">{x.ref}</span> · {usDate(x.startedAt)}{x.phone ? ' · ' + x.phone : ''}{x.callerName ? ' · caller ' + x.callerName : ''} · {x.needs.map((n) => n.name).join(', ') || 'no needs'}</small></span>
                        <StatusPill k={x} />
                        <button type="button" className="btn-outline" onClick={() => tie(x)}>Tie to This Call</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {/* v5.15: the same two ways out as when nothing matches, so a near-miss never strands the caller */}
              <div className="asc-inline-row is-end asc-find-more">
                <span className="asc-hint">Not them?</span>
                <button type="button" className="btn-outline" onClick={saveName}>Save Name Only</button>
                <button type="button" className="btn-outline" onClick={() => onNew(form)}>Register New Client</button>
              </div>
            </>
          ) : (
            <div className="asc-nomatch">
              <p><strong>No match in MCI or earlier calls.</strong></p>
              <div className="asc-inline-row is-end">
                {form.last && (form.first || form.dob || form.other) && <button type="button" className="btn-text" onClick={lastOnly}>Search Last Name Only</button>}
                <button type="button" className="btn-outline" onClick={saveName}>Save Name Only</button>
                <button type="button" className="btn-primary" onClick={() => onNew(form)}>Register New Client</button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

function NewClient({ k, start, cancel }) {
  const { linkContact } = useAscMutations();
  const { toast } = useApi();
  const iso = (us) => { const p = String(us || '').split('/'); return p.length === 3 ? p[2] + '-' + p[0] + '-' + p[1] : us; };
  // Starts with what intake has, so nothing is asked twice.
  const r = (key) => k.reach[key] || '', d = (key) => k.demo[key] || '';
  const phone = /^\d{7,}$/.test(String(start.other || '').replace(/\D/g, '')) ? start.other : r('phone');
  const [f, setF] = useState({ first: start.first || '', last: start.last || '', dob: start.dob || d('dob'), gender: ['Female', 'Male', 'Nonbinary'].indexOf(d('gender')) >= 0 ? d('gender') : '', ssn: '', phone, email: r('email'), street: r('street'), city: r('city') || 'Pittsburgh', zip: r('zip') || k.anon.zip || '', county: 'Allegheny', living: d('living'), language: d('language') || 'English', race: d('race'), ethnicity: d('ethnicity'), marital: d('marital') });
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const head = useMountFocus();
  const set = (key) => (v) => setF({ ...f, [key]: v });
  const REQ = [['last', 'last name', 'n-last'], ['first', 'first name', 'n-first'], ['gender', 'gender', 'n-gender'], ['dob', 'date of birth', 'n-dob']];
  const bad = (key) => tried && !String(f[key]).trim();
  const submit = (e) => {
    e.preventDefault();
    setTried(true);
    const missing = REQ.filter(([key]) => !String(f[key]).trim());
    if (missing.length) { setError('Add ' + missing.map((x) => x[1]).join(', ') + '.'); document.getElementById(missing[0][2]).focus(); return; }
    setBusy(true);
    const p = f.dob.split('-');
    linkContact(k, { newClient: { ...f, dob: p.length === 3 ? p[1] + '/' + p[2] + '/' + p[0] : f.dob }, from: 'intake' }).then(
      (res) => { toast(res.client.first + ' ' + res.client.last + ' registered in MCI and on this contact'); focusLater('h-summary'); },
      () => setBusy(false)
    );
  };
  const LIVING = ['With family', 'Independent', 'Shelter', 'Supported housing', 'Unhoused', 'In jail'];
  return (
    <form className="asc-card is-primary" onSubmit={submit} noValidate aria-labelledby="h-new">
      <div className="asc-card-head"><h4 className="section-label" id="h-new" tabIndex={-1} ref={head}><Icon name="plusCircle" size={18} />New client</h4><button type="button" className="btn-text" onClick={cancel}>Back to Search</button></div>
      <div className="form-grid">
        <Field id="n-last" label="Last name" value={f.last} onChange={set('last')} required autoComplete="off" aria-invalid={bad('last')} aria-describedby={bad('last') ? 'n-err' : undefined} />
        <Field id="n-first" label="First name" value={f.first} onChange={set('first')} required autoComplete="off" aria-invalid={bad('first')} aria-describedby={bad('first') ? 'n-err' : undefined} />
        <div className="field"><div className="field-top"><label htmlFor="n-gender">Gender</label><span className="req">Required</span></div>
          <select className="select" id="n-gender" aria-invalid={bad('gender')} aria-describedby={bad('gender') ? 'n-err' : undefined} value={f.gender} onChange={(e) => set('gender')(e.target.value)}><option value="">Choose one</option><option>Female</option><option>Male</option><option>Nonbinary</option></select></div>
        <Field id="n-dob" label="Date of birth" value={iso(f.dob)} onChange={set('dob')} type="date" required aria-invalid={bad('dob')} aria-describedby={bad('dob') ? 'n-err' : undefined} />
        <Field id="n-ssn" label="SSN" value={f.ssn} onChange={set('ssn')} inputMode="numeric" placeholder="Only if they're comfortable" autoComplete="off" />
        <Field id="n-phone" label="Phone" value={f.phone} onChange={set('phone')} type="tel" autoComplete="off" />
        <Field id="n-email" label="Email" value={f.email} onChange={set('email')} type="email" autoComplete="off" />
        <div className="field"><label htmlFor="n-living">Living situation</label>
          <select className="select" id="n-living" value={f.living} onChange={(e) => set('living')(e.target.value)}><option value="">Not asked yet</option>{LIVING.concat(f.living && LIVING.indexOf(f.living) < 0 ? [f.living] : []).map((o) => <option key={o}>{o}</option>)}</select></div>
        <div className="field"><label htmlFor="n-lang">Preferred language</label>
          <select className="select" id="n-lang" value={f.language} onChange={(e) => set('language')(e.target.value)}>{['English', 'Spanish', 'Nepali', 'Arabic', 'Swahili', 'Mandarin', 'Russian', 'French', 'Ukrainian', 'Haitian Creole', 'American Sign Language', 'Other'].map((o) => <option key={o}>{o}</option>)}</select></div>
        <Field id="n-street" label="Street address" value={f.street} onChange={set('street')} autoComplete="off" wide />
        <Field id="n-city" label="City" value={f.city} onChange={set('city')} autoComplete="off" />
        <Field id="n-zip" label="ZIP" value={f.zip} onChange={set('zip')} inputMode="numeric" maxLength={5} autoComplete="off" />
        <div className="field"><label htmlFor="n-county">County of residence</label>
          <select className="select" id="n-county" value={f.county} onChange={(e) => set('county')(e.target.value)}><option>Allegheny</option><option>Another county</option></select></div>
      </div>
      <p className="asc-hint">Unhoused: the address is saved as HOMELESS with the provider's city, state, county and ZIP. In jail: keep the last known address.</p>
      {error && <p className="field-error" id="n-err" role="alert">{error}</p>}
      <div className="asc-inline-row is-end"><button type="submit" className="btn-primary" disabled={busy}>Register</button></div>
    </form>
  );
}

// Someone in MCI who isn't in ASC yet: a look at their details before the contact goes on their record.
function Confirm({ k, edit }) {
  const { client: c, query } = useClient(k.candidateId);
  const { linkContact } = useAscMutations();
  const { toast } = useApi();
  const [busy, setBusy] = useState(false);
  const head = useMountFocus();
  if (!c) return <p className="asc-hint">Loading their details…</p>;
  const add = () => {
    setBusy(true);
    linkContact(k, { clientId: c.id, from: 'intake' }).then((r) => { toast(r.client.first + ' ' + r.client.last + ' is on this contact'); focusLater('h-summary'); }, () => setBusy(false));
  };
  const missing = [['Citizenship', ''], ['Living situation', c.living]].filter(([, v]) => !v);
  return (
    <section className="asc-card is-primary" aria-labelledby="h-confirm">
      <div className="asc-card-head">
        <h4 className="section-label" id="h-confirm" tabIndex={-1} ref={head}><Icon name="idCard" size={18} />Is this them? {c.first} {c.last}</h4>
        <button type="button" className="btn-text" onClick={() => edit({ candidateId: null }, { now: true })}>Not the Right Person</button>
      </div>
      <dl className="asc-facts is-wide">
        <div><dt>Date of birth</dt><dd>{dobText(c)}</dd></div>
        <div><dt>MCI ID</dt><dd>{c.mci}</dd></div>
        <div><dt>SSN</dt><dd>••• •• {c.ssn4 || '—'}</dd></div>
        <div><dt>Address</dt><dd>{c.address.street}, {c.address.city} {c.address.zip}</dd></div>
        <div><dt>Gender</dt><dd>{c.gender || '—'}</dd></div>
        <div><dt>Language</dt><dd>{c.language || '—'}</dd></div>
        {c.guardian && <div><dt>Guardian</dt><dd>{c.guardian.name}, {c.guardian.relationship.toLowerCase()} · {c.guardian.phone}</dd></div>}
        {c.coverage && <div><dt>Coverage on file</dt><dd>{c.coverage.plan} · {c.coverage.status} as of {c.coverage.asOf}</dd></div>}
      </dl>
      {missing.length > 0 && <p className="notice is-warn"><Icon name="alert" size={18} /><span><strong>Missing for the state:</strong> {missing.map((m) => m[0].toLowerCase()).join(' and ')}. Ask only if they're comfortable.</span></p>}
      <div className="asc-enroll">
        <div><strong>Put this contact on {c.first}’s record</strong><span>{c.asc ? 'Already in ASC.' : 'New to ASC: Unconfirmed until they opt in (under Consent and enrollment).'}</span></div>
        <button type="button" className="btn-primary" onClick={add} disabled={busy || query.status === 'loading'}>Yes, It’s Them</button>
      </div>
    </section>
  );
}

// Earlier anonymous contacts that may be this client's: link them to the record, or say they're someone else.
export function PossibleLinks({ k, edit }) {
  const c = k.client;
  if (!c) return null;
  return (
    <>
      {k.possibleLinks.length > 0 && (
        <section className="asc-card is-warn" aria-labelledby="h-links">
          <h4 className="section-label" id="h-links"><Icon name="link" size={18} />{k.possibleLinks.length === 1 ? 'An earlier anonymous contact may be theirs' : k.possibleLinks.length + ' earlier anonymous contacts may be theirs'}</h4>
          <ul className="asc-link-list">
            {k.possibleLinks.map((x) => <li key={x.id}><span className="mono">{x.ref}</span> · {usDate(x.startedAt)} · {x.anonName ? '“' + x.anonName + '”' : 'no name'} · {x.needs.map((n) => n.name).join(', ')}</li>)}
          </ul>
          <div className="asc-inline-row">
            <button type="button" className="btn-outline" onClick={() => edit({ linkedPrior: 'linked' }, { now: true })}><Icon name="link" />Link to {c.first}'s Record</button>
            <button type="button" className="btn-text" onClick={() => edit({ linkedPrior: 'no' }, { now: true })}>Not the Same Person</button>
          </div>
        </section>
      )}
      {k.linkedPrior === 'linked' && <p className="notice is-good"><Icon name="check" size={18} /><span>Earlier contacts {k.priorRefs.length ? k.priorRefs.join(' and ') : ''} are on {c.first}'s record.</span></p>}
    </>
  );
}

function Anonymous({ k, edit }) {
  const head = useMountFocus();
  const set = (key) => (v) => edit({ anon: { [key]: v } });
  return (
    <section className="asc-card" aria-labelledby="h-anon">
      <div className="asc-card-head">
        <h4 className="section-label" id="h-anon" tabIndex={-1} ref={head}><Icon name="user" size={18} />Staying anonymous</h4>
        <button type="button" className="btn-text" onClick={() => edit({ path: null }, { now: true })}>Look Them Up</button>
      </div>
      <div className="form-grid">
        <Field id="a-name" label="First name or nickname" value={k.anon.name} onChange={set('name')} autoComplete="off" />
        <Field id="a-last" label="Last name (optional)" value={k.anon.last} onChange={set('last')} autoComplete="off" />
        <div className="field"><label htmlFor="a-county">County</label><select className="select" id="a-county" value={k.anon.county} onChange={(e) => edit({ anon: { county: e.target.value } }, { now: true })}><option>Allegheny</option><option>Another county</option><option>Not sure</option></select></div>
      </div>
      <div className="asc-ref"><span>Their reference number</span><strong className="mono">{k.ref}</strong><span>“If you {k.channel === 'person' ? 'come back' : 'call back'}, give us this number.”</span></div>
    </section>
  );
}

function NameOnly({ k, edit }) {
  return (
    <section className="asc-card is-warn" aria-labelledby="h-unv">
      <h4 className="section-label" id="h-unv"><Icon name="alert" size={18} />Saved with name only: {[k.unverifiedFirst, k.unverifiedLast].filter(Boolean).join(' ') || k.unverifiedName || 'no name'}</h4>
      <p>Not sent to the state until verified.</p>
      <div className="form-grid is-2">
        <Field id="u-first" label="First name" value={k.unverifiedFirst} onChange={(v) => edit({ unverifiedFirst: v })} autoComplete="off" />
        <Field id="u-last" label="Last name" value={k.unverifiedLast} onChange={(v) => edit({ unverifiedLast: v })} autoComplete="off" />
      </div>
      <div className="asc-inline-row"><button type="button" className="btn-outline" onClick={() => edit({ identity: null, path: 'client' }, { now: true })}>Search Again</button></div>
    </section>
  );
}

// v5.19: the client on an open contact can be taken off (the wrong person was picked), after a plain check of what
// that changes. The section then offers Find them and Or stay anonymous again. The toast's Undo puts them back.
function Linked({ k, edit }) {
  const { unlinkContact, linkContact } = useAscMutations();
  const { toast } = useApi();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = k.client;
  const canChange = k.status === 'open' && !k.correction;
  const off = () => {
    setBusy(true);
    const cid = k.clientId, name = c ? c.first + ' ' + c.last : 'The client';
    unlinkContact(k).then(() => {
      setBusy(false); setAsking(false);
      toast(name + ' taken off this contact', { undo: () => linkContact({ ...k, clientId: null }, { clientId: cid, from: 'intake' }) });
      focusLater('i-first');
    }, () => setBusy(false));
  };
  return (
    <>
      <div className="asc-linked">
        <ClientLine k={k} />
        {canChange && !asking && <button type="button" className="btn-text is-small asc-linked-off" onClick={() => { setAsking(true); focusLater('asc-unlink-go'); }}>Wrong Person?</button>}
      </div>
      {asking && (
        <div className="asc-unlink" id="asc-unlink" role="group" aria-labelledby="asc-unlink-h">
          <p id="asc-unlink-h"><strong>Take {c ? c.first + ' ' + c.last : 'them'} off this contact?</strong></p>
          <ul className="asc-unlink-list">
            <li>This contact’s notes and action items come back to it, and its scheduled follow-up leaves their record.</li>
            <li>Consent and opt-in given on this contact are cleared{k.linkUndo && k.linkUndo.newEnrollment ? ', and if this contact is what enrolled them in ASC, the enrollment is undone' : ''}.</li>
            <li>Case notes and action items added to their record during the call stay there.</li>
          </ul>
          <div className="asc-inline-row">
            <button type="button" className="btn-outline is-danger" id="asc-unlink-go" onClick={off} disabled={busy}>Take Them Off</button>
            <button type="button" className="btn-text" onClick={() => { setAsking(false); focusLater('h-summary'); }}>Keep Them</button>
          </div>
        </div>
      )}
      <PossibleLinks k={k} edit={edit} />
    </>
  );
}

// The whole "who the client is" block on Intake.
export function ClientSection({ k, edit, openModal, open }) {
  const [newFrom, setNewFrom] = useState(null);
  if (k.clientId) return <Linked k={k} edit={edit} />;
  if (k.identity === 'unverified') return <NameOnly k={k} edit={edit} />;
  if (k.path === 'anon') return <Anonymous k={k} edit={edit} />;
  if (newFrom) return <NewClient k={k} start={newFrom} cancel={() => setNewFrom(null)} />;
  if (k.candidateId) return <Confirm k={k} edit={edit} />;
  const stay = () => edit(k.anon.name || !k.intake.clientFirst ? { path: 'anon' } : { path: 'anon', anon: { name: k.intake.clientFirst, last: k.anon.last || k.intake.clientLast } }, { now: true });
  return (
    <div className="asc-choose">
      <FindPerson k={k} edit={edit} onNew={setNewFrom} openModal={openModal} />
      <section className="asc-card asc-stay" aria-labelledby="h-stay">
        {/* v5.14.2: the explanation sits behind an info button. The reference number is the Event ID in the header. */}
        <div className="asc-head-row">
          <h4 className="section-label" id="h-stay"><Icon name="user" size={18} />Or stay anonymous</h4>
          <InfoTip label="About staying anonymous"><p>No name needed. The Event ID is their reference.</p></InfoTip>
        </div>
        <button type="button" className="btn-outline" onClick={stay}>Stay Anonymous</button>
      </section>
    </div>
  );
}
