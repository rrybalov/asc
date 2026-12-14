// The help given during a contact, under each need on Intake (v5.1: all in one place). Each piece of help has what
// was given or done, who they were referred to, notes, reminders, and the state's logging: time as a range, with
// type, how and place filled in from what was given and folded into one line until they need changing.
// Also follow-up permission (Wrap Up) and, in person, the on-site steps (top of Intake).
import React, { useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Field } from '../../ui/controls.jsx';
import { useData } from '../../state/store.jsx';
import { useMutations, useSession } from '../../state/data.js';
import { isoToUS, todayISO } from '../../lib.js';
import {
  IX_TYPES, PLACES, HOWS, PRESETS, FOLLOW_HOWS, needForScreen, howFor, defaultPlace, unitsFor, missingFor,
  followUpPlan, weekday, usDate, clockTime, shown, plural, effective, MIN_RANGES
} from '../../data/asc.js';
import { Options, Section, focusLater, removeWithUndo } from './parts.jsx';
import { ProviderSearchModal } from './ProviderSearch.jsx';
import { ActionStatus, attemptsText } from './Outreach.jsx';
import { referralText } from '../../data/provider-search.js';
import { useApi } from '../../state/store.jsx';

let seq = 0;
const uid = (p) => p + Date.now().toString(36) + (seq++).toString(36);
const DOC_TYPES = ['Last year’s evaluation', 'School behavior report', 'Insurance card', 'Photo ID', 'Benefits letter', 'Other document'];
export const GENERAL = 'General';

function Reminders({ k, x, reminders }) {
  const { createAction } = useMutations();
  const { staff, me } = useSession();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ text: '', assignee: me, due: '' });
  const [error, setError] = useState(false);
  const base = 'r-' + x.id;
  const save = (e) => {
    e.preventDefault();
    const text = d.text.trim() || 'Follow up on ' + (x.what || 'this');
    if (!d.due) { setError(true); return; }
    setOpen(false); setError(false);
    if (k.clientId) {
      createAction(k.clientId, { text, assignee: d.assignee, due: d.due, tag: 'ASC' }, 'Reminder added to action items')
        .then((a) => x.edit({ addLinks: [{ actionId: a.id, ixId: x.id }] }, { now: true }), () => {});
    } else {
      const a = { id: uid('ka'), text, assignee: d.assignee, due: d.due, done: false, edited: false };
      x.edit({ actions: k.actions.concat([a]), addLinks: [{ actionId: a.id, ixId: x.id }] }, { now: true });
    }
    setD({ text: '', assignee: me, due: '' });
    focusLater(base + '-add');
  };
  return (
    <div className="asc-reminders">
      {reminders.length > 0 && (
        <ul className="asc-rem-list" aria-label={'Reminders for ' + (x.what || 'this help')}>
          {reminders.map((a) => (
            <li key={a.id} className={a.done ? 'is-done' : ''}>
              <Icon name="bell" size={15} />
              <span><strong>{a.text}</strong> · Due {a.due ? weekday(a.due) + ' ' + isoToUS(a.due) : 'no date'}{a.attempts && a.attempts.length ? <small>{attemptsText(a.attempts)}</small> : null}</span>
              <ActionStatus a={a} id={base + '-st-' + a.id} k={k.clientId ? null : k} edit={k.clientId ? null : x.edit} small />
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <form className="composer asc-rem-form" onSubmit={save} noValidate>
          <label className="field-label" htmlFor={base + '-text'}>New reminder</label>
          <input className="input is-block" id={base + '-text'} autoFocus value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} placeholder="For example: Call to confirm the appointment" />
          <div className="composer-row">
            <label className="sr-only" htmlFor={base + '-who'}>Assignee</label>
            <select className="select" id={base + '-who'} value={d.assignee} onChange={(e) => setD({ ...d, assignee: e.target.value })} style={{ flex: '1 1 160px' }}>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.first} {s.last}{s.id === me ? ' (me)' : ''}</option>)}
            </select>
            <label className="sr-only" htmlFor={base + '-due'}>Due date</label>
            <input className="input" id={base + '-due'} type="date" min={todayISO()} value={d.due} aria-invalid={error} aria-describedby={error ? base + '-err' : undefined} onChange={(e) => { setD({ ...d, due: e.target.value }); setError(false); }} />
          </div>
          {error && <span className="error" id={base + '-err'} role="alert">Choose a due date for the reminder.</span>}
          <div className="composer-foot"><button type="button" className="btn-text" onClick={() => { setOpen(false); setError(false); focusLater(base + '-add'); }}>Cancel</button><button type="submit" className="btn-outline is-wide">Save Reminder</button></div>
        </form>
      ) : <button type="button" className="btn-text is-icon" id={base + '-add'} onClick={() => setOpen(true)}><Icon name="bell" size={15} />Add Reminder</button>}
    </div>
  );
}

// One piece of help on Intake: what was given, who they were referred to, notes, reminders. No state fields here.
// A draft (a blank card nobody has typed in yet) isn't saved until something is filled in.
// The state's logging for one piece of help: time is the one thing to choose; the codes are one line until opened.
function StateLine({ k, x, save }) {
  const [codes, setCodes] = useState(false);
  const set = (key) => (v) => save({ ...x, [key]: v }, true);
  const units = unitsFor(x.min);
  const id = (s) => 'ix-' + x.id + '-' + s;
  const noPlace = !x.place;
  return (
    <div className="asc-state-line">
      <div className="asc-min-row">
        <span className="field-label-text" id={id('time')}>Time</span>
        <Options small labelId={id('time')} value={x.range || (Number(x.min) > 0 ? 'custom' : null)} required
          options={Object.keys(MIN_RANGES).map((r) => ({ value: r, label: MIN_RANGES[r].label })).concat([{ value: 'custom', label: 'Custom' }])}
          onChange={(v) => { save({ ...x, range: v, min: MIN_RANGES[v] ? String(MIN_RANGES[v].min) : x.range === 'custom' ? x.min : '' }, true); if (v === 'custom') focusLater(id('min')); }} />
        <span className="asc-units" id={id('units')} aria-live="polite">{units ? plural(units, 'unit', 'units') : ''}</span>
      </div>
      {(x.range === 'custom' || (!x.range && Number(x.min) > 0)) && (
        <div className="asc-min-custom"><label htmlFor={id('min')}>Minutes</label>
          <input className="input" id={id('min')} type="number" min="1" inputMode="numeric" value={x.min} aria-describedby={id('units')} onChange={(e) => save({ ...x, range: 'custom', min: e.target.value })} /></div>
      )}
      <div className="asc-codes">
        <span className={noPlace ? 'is-missing' : ''}>{shown(x.type)} · {shown(x.how)} · {x.place ? shown(x.place) : 'No place of service'}</span>
        <button type="button" className="btn-text is-small" aria-expanded={codes || noPlace} onClick={() => setCodes(!codes)}>{codes || noPlace ? 'Done' : 'Change'}<span className="sr-only"> type, how or place for {x.what || 'this help'}</span></button>
      </div>
      {(codes || noPlace) && (
        <div className="asc-ix-grid">
          <div className="field"><label htmlFor={id('type')}>Type</label>
            <select className="select" id={id('type')} value={x.type} onChange={(e) => set('type')(e.target.value)}>{IX_TYPES.map((v) => <option key={v} value={v}>{shown(v)}</option>)}</select></div>
          <div className="field"><label htmlFor={id('how')}>How</label>
            <select className="select" id={id('how')} value={x.how} onChange={(e) => set('how')(e.target.value)}>{HOWS.map((v) => <option key={v} value={v}>{shown(v)}</option>)}</select></div>
          <div className="field"><label htmlFor={id('place')}>Place of service</label>
            <select className="select" id={id('place')} value={x.place} onChange={(e) => set('place')(e.target.value)}><option value="">Choose one</option>{PLACES.map((v) => <option key={v} value={v}>{shown(v)}</option>)}</select></div>
        </div>
      )}
    </div>
  );
}

function HelpCard({ k, x, label, edit, save, reminders, isNew, draft, onRemoveDraft, onFind, presets }) {
  const { toast } = useApi();
  const set = (key, now) => (v) => save({ ...x, [key]: v }, now);
  // Picking a common resource from the list fills in its type and how for Wrap Up.
  const setWhat = (v) => {
    const p = presets.find((y) => y.label.toLowerCase() === v.trim().toLowerCase());
    if (!p) { set('what')(v); return; }
    save({ ...x, what: p.what, type: p.type, how: howFor(k.channel, p.how) }, true);
  };
  const id = (s) => 'ix-' + x.id + '-' + s;
  return (
    <li className={'asc-help' + (draft ? ' is-draft' : '') + (!draft && missingFor(x).length ? ' is-incomplete' : '')} id={'help-' + x.id} tabIndex={-1}>
      <div className="asc-help-head">
        <div className="field asc-ix-what">
          <label htmlFor={id('what')}>What you gave or did <span className="sr-only">({label})</span></label>
          <input className="input" id={id('what')} value={x.what} autoFocus={isNew} list="asc-presets" autoComplete="off" placeholder="Choose a common resource or type one" onChange={(e) => setWhat(e.target.value)} />
        </div>
        {draft ? (onRemoveDraft && <button type="button" className="icon-btn is-danger asc-icon-btn" aria-label={'Remove ' + label} onClick={onRemoveDraft}><Icon name="trash" size={16} /></button>)
          : <button type="button" className="icon-btn is-danger asc-icon-btn" aria-label={'Remove ' + label + (x.what ? ': ' + x.what : '')} onClick={() => { removeWithUndo(toast, edit, k, 'interactions', x, x.what || label); focusLater('h-needs'); }}><Icon name="trash" size={16} /></button>}
      </div>
      <div className="field asc-ix-ref">
        <div className="field-top"><label htmlFor={id('ref')}>Referred to</label><span className="asc-optional">Optional</span></div>
        <div className="asc-inline-row">
          <input className="input" id={id('ref')} value={referralText(x.referral)} placeholder="Find one in the directory, or type a name"
            aria-describedby={x.referral && x.referral.providerId ? id('refd') : undefined}
            onChange={(e) => set('referral')(e.target.value ? { providerId: '', facilityId: '', name: e.target.value, site: '', phone: '', address: '' } : null)} />
          <button type="button" className="btn-outline" id={id('find')} onClick={() => onFind(x)}><Icon name="search" />Find a Provider</button>
        </div>
        {x.referral && x.referral.providerId && (
          <p className="asc-ix-refd" id={id('refd')}><Icon name="checkSmall" size={14} /><span>From the provider directory{x.referral.phone ? ' · ' + x.referral.phone : ''}{x.referral.address ? ' · ' + x.referral.address : ''}</span></p>
        )}
      </div>
      <div className="field"><label htmlFor={id('notes')}>Notes</label>
        <textarea className="input is-block" id={id('notes')} rows={2} value={x.notes} placeholder="What you told them and what happens next" onChange={(e) => set('notes')(e.target.value)} /></div>
      {!draft && <StateLine k={k} x={x} save={save} />}
      {!draft && <div className="asc-ix-foot"><Reminders k={k} x={{ ...x, edit }} reminders={reminders} /></div>}
    </li>
  );
}

// Help given, grouped under the need it's for, inside the needs section on Intake. `needs` are the need names in
// order; help not tied to a need goes under General.
export function HelpGiven({ k, edit, need, open }) {
  const { actions } = useData();
  const [drafts, setDrafts] = useState([]);
  const [justAdded, setJustAdded] = useState(null);
  const [finder, setFinder] = useState(null);
  const saved = new Set(k.interactions.map((x) => x.id));
  const pending = drafts.filter((d) => !saved.has(d.id) && d.need === need);
  const mine = k.interactions.filter((x) => (need === GENERAL ? !k.needs.some((n) => n.name === x.need) : x.need === need));
  const blank = () => ({ id: uid('i'), what: '', need, type: IX_TYPES[0], how: howFor(k.channel, 'Number given'), range: '', min: '', place: defaultPlace(k.channel), notes: '', referral: null });
  const save = (y, now) => edit({ interactions: saved.has(y.id) ? k.interactions.map((z) => (z.id === y.id ? y : z)) : k.interactions.concat([y]) }, now ? { now: true } : undefined);
  const add = () => { const d = blank(); setDrafts(drafts.filter((x) => !saved.has(x.id)).concat([d])); setJustAdded(d.id); };
  const picked = (referral) => {
    const x = finder.x;
    const what = x.what.trim() ? x.what : 'Referral: ' + referral.name + (referral.site && referral.site !== referral.name ? ', ' + referral.site : '');
    save({ ...x, what, referral }, true);
    focusLater('ix-' + x.id + '-find');
  };
  const lookup = (id) => (k.clientId ? actions[id] : k.actions.find((a) => a.id === id));
  const have = k.interactions.map((x) => x.what);
  const presets = PRESETS.filter((p) => have.indexOf(p.what) < 0 && (p.need === 'MH' ? needForScreen({ need: 'MH' }, k.intake.age) : p.need) === need).concat(PRESETS.filter((p) => have.indexOf(p.what) < 0));
  const near = effective(k.reach, k.known && k.known.reach, 'zip') || k.anon.zip;
  const list = mine.map((x) => ({ x, draft: false })).concat(open ? pending.map((x) => ({ x, draft: true })) : []);
  if (!list.length && !open) return null;
  const addId = 'help-add-' + (need === GENERAL ? 'general' : k.needs.findIndex((n) => n.name === need));
  return (
    <div className="asc-help-wrap">
      {list.length > 0 && (
        <ul className="asc-help-list" aria-label={'Help given for ' + need}>
          {list.map(({ x, draft }, i) => (
            <HelpCard key={x.id} k={k} x={x} label={'help ' + (i + 1) + ' for ' + need} edit={edit} save={save} isNew={x.id === justAdded} draft={draft} presets={presets.filter((p, j, a) => a.indexOf(p) === j)}
              onRemoveDraft={draft ? () => { setDrafts(drafts.filter((d) => d.id !== x.id)); focusLater(addId); } : null}
              reminders={k.links.filter((l) => l.ixId === x.id).map((l) => lookup(l.actionId)).filter(Boolean)} onFind={(ix) => setFinder({ x: ix })} />
          ))}
        </ul>
      )}
      {open && <button type="button" className="btn-text is-icon asc-help-add" id={addId} onClick={add}><Icon name="plus" size={15} />{list.length ? 'Add More Help' : 'Add What You Did'}</button>}
      {finder && (
        <ProviderSearchModal need={finder.x.need === GENERAL ? '' : finder.x.need} intakeAge={k.intake.age} coverage={k.intake.coverage} near={near} consent={k.intake.consent === 'Yes'}
          onPick={picked} onClose={() => setFinder(null)} />
      )}
    </div>
  );
}
export function PresetList() {
  return <datalist id="asc-presets">{PRESETS.map((p) => <option key={p.label} value={p.label} />)}</datalist>;
}

// Wrap Up: the state's fields for one piece of help. Type and how start from what was given; place starts from how
// they talked; time is a range, each a whole number of 15-minute units.
function StateRow({ k, x, edit }) {
  const save = (y, now) => edit({ interactions: k.interactions.map((z) => (z.id === y.id ? y : z)) }, now ? { now: true } : undefined);
  const set = (key) => (v) => save({ ...x, [key]: v }, true);
  const miss = missingFor(x);
  const units = unitsFor(x.min);
  const id = (s) => 'ix-' + x.id + '-' + s;
  return (
    <li className={'asc-ix' + (miss.length ? ' is-incomplete' : '')}>
      <div className="asc-ix-title"><strong>{x.what || 'Help with no description'}</strong><span>{x.need || GENERAL}{x.referral && x.referral.name ? ' · referred to ' + x.referral.name : ''}</span></div>
      <div className="asc-ix-grid">
        <div className="field"><div className="field-top"><label htmlFor={id('type')}>Type</label><span className="req">Required</span></div>
          <select className="select" id={id('type')} value={x.type} onChange={(e) => set('type')(e.target.value)}>{IX_TYPES.map((v) => <option key={v} value={v}>{shown(v)}</option>)}</select></div>
        <div className="field"><label htmlFor={id('how')}>How</label>
          <select className="select" id={id('how')} value={x.how} onChange={(e) => set('how')(e.target.value)}>{HOWS.map((v) => <option key={v} value={v}>{shown(v)}</option>)}</select></div>
        <div className="field"><div className="field-top"><label htmlFor={id('place')}>Place of service</label><span className="req">Required</span></div>
          <select className="select" id={id('place')} value={x.place} onChange={(e) => set('place')(e.target.value)}><option value="">Choose one</option>{PLACES.map((v) => <option key={v} value={v}>{shown(v)}</option>)}</select></div>
        <div className="field asc-ix-time"><div className="field-top"><span className="field-label-text" id={id('time')}>Time spent</span><span className="req">Required</span></div>
          <div className="asc-min-row">
            <Options small labelId={id('time')} value={x.range || (Number(x.min) > 0 ? 'custom' : null)} required
              options={Object.keys(MIN_RANGES).map((r) => ({ value: r, label: MIN_RANGES[r].label })).concat([{ value: 'custom', label: 'Custom' }])}
              onChange={(v) => { save({ ...x, range: v, min: MIN_RANGES[v] ? String(MIN_RANGES[v].min) : x.range === 'custom' ? x.min : '' }, true); if (v === 'custom') focusLater(id('min')); }} />
            <span className="asc-units" id={id('units')} aria-live="polite">{units ? plural(units, 'unit', 'units') : '15 min = 1 unit'}</span>
          </div>
          {(x.range === 'custom' || (!x.range && Number(x.min) > 0)) && (
            <div className="asc-min-custom"><label htmlFor={id('min')}>Minutes</label>
              <input className="input" id={id('min')} type="number" min="1" inputMode="numeric" value={x.min} aria-describedby={id('units')} onChange={(e) => save({ ...x, range: 'custom', min: e.target.value })} /></div>
          )}
        </div>
      </div>
      {miss.length > 0 && <p className="asc-ix-status"><Icon name="alert" size={15} />Missing: {miss.join(', ')}</p>}
    </li>
  );
}

export function StateLog({ k, edit }) {
  const list = k.interactions;
  const t = list.reduce((s, x) => ({ units: s.units + unitsFor(x.min), missing: s.missing + (missingFor(x).length ? 1 : 0) }), { units: 0, missing: 0 });
  return (
    <Section id="h-state" title="Log it for the state" icon="database"
      hint={list.length ? 'One line for each piece of help from Intake. Type and how are filled in from what you gave; add the time.' : undefined}
      aside={list.length > 0 && <span className="asc-total" role="status">{plural(list.length, 'piece of help', 'pieces of help')} · {plural(t.units, 'unit', 'units')}{t.missing ? ' · ' + t.missing + ' missing something' : ''}</span>}>
      {list.length ? <ol className="asc-ix-list">{list.map((x) => <StateRow key={x.id} k={k} x={x} edit={edit} />)}</ol>
        : <p className="asc-empty">No help documented yet. Add what you did under each need on Intake.</p>}
    </Section>
  );
}

export function FollowUp({ k, edit }) {
  const plan = k.clientId && k.followUp.ok === 'Yes' ? followUpPlan(k, '') : null;
  return (
    <Section id="h-follow" title="Follow-up" icon="calendar" className={k.followUp.ok ? '' : 'is-warn'}>
      <p className="field-label" id="h-fok">Is it OK if we follow up to see how things are going?</p>
      <Options labelId="h-fok" value={k.followUp.ok} options={['Yes', 'No']} onChange={(v) => edit({ followUp: { ok: v } }, { now: true })} />
      {k.followUp.ok === 'Yes' && (
        <>
          <p className="field-label" id="h-fhow">Best way to reach them</p>
          <Options labelId="h-fhow" value={k.followUp.how} options={FOLLOW_HOWS} required onChange={(v) => edit({ followUp: { how: v } }, { now: true })} />
          <div className="form-grid is-2"><Field id="asc-ftime" label="Best time (optional)" value={k.followUp.time} onChange={(v) => edit({ followUp: { time: v } })} placeholder="For example: after 3 PM" /></div>
          {plan && <p className="notice is-good"><Icon name="calendar" size={18} /><span>In Action Items: 7-day on <strong>{weekday(plan[0].due)} {usDate(plan[0].due)}</strong>, 90-day on <strong>{weekday(plan[1].due)} {usDate(plan[1].due)}</strong>.</span></p>}
        </>
      )}
      {k.followUp.ok === 'No' && <p className="asc-hint">No follow-ups scheduled.</p>}
    </Section>
  );
}

export function OnSite({ k, edit }) {
  const [doc, setDoc] = useState(DOC_TYPES[0]);
  const stamp = () => usDate(todayISO()) + ' ' + clockTime(new Date().toISOString());
  return (
    <Section id="h-onsite" title="On-site steps" icon="door">
      <p className="field-label" id="h-idc">Check ID</p>
      <Options labelId="h-idc" value={k.onsite.idCheck} options={['Photo ID', 'Insurance card', 'Both', 'None shown']} onChange={(v) => edit({ onsite: { idCheck: v } }, { now: true })} />
      <div className="asc-onsite-row">
        <div><strong>Consent to share with providers</strong>{k.onsite.consentSigned && <p className="asc-hint">Signed {k.onsite.consentSigned}.</p>}</div>
        {!k.onsite.consentSigned ? <button type="button" className="btn-outline" onClick={() => edit({ onsite: { consentSigned: stamp() } }, { now: true })}><Icon name="pen" />Get Signature</button> : <button type="button" className="btn-outline is-done" aria-disabled="true"><Icon name="checkSmall" />Signed</button>}
      </div>
      <div className="asc-onsite-row">
        <div><strong>Documents they brought</strong>
          {k.onsite.docs.length > 0 && <ul className="asc-docs">{k.onsite.docs.map((d) => <li key={d}><Icon name="notes" size={14} />{d}</li>)}</ul>}
        </div>
        <div className="asc-inline-row">
          <label className="sr-only" htmlFor="asc-doc">Document type</label>
          <select className="select" id="asc-doc" value={doc} onChange={(e) => setDoc(e.target.value)}>{DOC_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          <button type="button" className="btn-outline" onClick={() => edit({ onsite: { docs: k.onsite.docs.concat([doc + ', scanned ' + stamp()]) } }, { now: true })}><Icon name="scan" />Scan</button>
        </div>
      </div>
    </Section>
  );
}
