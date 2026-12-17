// Intake (v5): the conversation itself. The Call Log ID, safety, who's calling, who the client is (one search, then
// their summary), what's going on, screening, needs with the help given for each, coverage, how they found us,
// contact info and demographics, and consent and enrollment. The state's logging for that help is on Wrap Up.
import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Segmented, Field } from '../../ui/controls.jsx';
import { useClient } from '../../state/data.js';
import { navigate } from '../../router.jsx';
import {
  SAFETY, CALLERS, CALLER_DETAIL, AGES, COVERAGE, FOUND, FOUND_DETAIL, PRIVACY, URGENCY, NEED_OPTIONS, SCREENING, SITES,
  REACH_FIELDS, DEMO_FIELDS, DEMO_OPTIONS, needForScreen, isConcern, usDate, clockTime, ageGroupFor, effective, reachChanged, blankReach, CALLER_RELATION, callerName,
  needsFound, needsScreening, screenedRecently, FLAG_LABELS, missingFor
} from '../../data/asc.js';
import { Options, Section, StepHeading, focusLater, removeWithUndo, Badge } from './parts.jsx';
import { ClientSection } from './Identify.jsx';
import { PrivacyBanner } from './Summary.jsx';
import { HelpGiven, PresetList, GENERAL, OnSite } from './Interactions.jsx';
import { ProviderSearchModal } from './ProviderSearch.jsx';
import { ProgressBar, NeedOutcome, CarryOver, useSuggest, jumpTo } from './Flow.jsx';
import { useApi, usePref } from '../../state/store.jsx';

// Dates of birth on file are MM/DD/YYYY; date fields use YYYY-MM-DD.
export const isoDob = (v) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || ''); return m ? m[3] + '-' + m[1] + '-' + m[2] : v || ''; };

let needSeq = 0;
export const newNeed = (name, urg = 'Routine') => ({ id: 'n' + Date.now().toString(36) + (needSeq++), name, urg, outcome: '', outcomeNote: '' });

// In person only: which site, and whether the space is private enough for the safety and screening questions.
function Where({ k, edit }) {
  if (k.channel !== 'person') return null;
  return (
    <Section id="h-where" title="Where you're meeting" icon="door" className="is-compact">
      <div className="form-grid is-2">
        <div className="field">
          <label htmlFor="asc-site">Site</label>
          <select className="select" id="asc-site" value={k.site} onChange={(e) => edit({ site: e.target.value }, { now: true })}>
            {SITES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
      </div>
      <p className="field-label" id="h-privacy">Where are you talking?</p>
      <Options labelId="h-privacy" value={k.intake.privacy} options={PRIVACY} onChange={(v) => edit({ intake: { privacy: v } }, { now: true })} concern={[PRIVACY[1]]} />
      {k.intake.privacy === PRIVACY[1] && <p className="notice is-warn" role="note"><Icon name="alert" size={18} /><span>Move somewhere private before the safety and screening questions, or ask them before they leave.</span></p>}
    </Section>
  );
}

function Safety({ k, edit, openModal }) {
  const urgent = () => { edit({ intake: { safety: 'Yes' } }, { now: true }); openModal('ascUrgent', { contactId: k.id }); };
  return (
    <section className="asc-safety" aria-labelledby="h-safety">
      <div className="asc-safety-top">
        <div><h3 className="section-label" id="h-safety"><Icon name="shield" size={18} />Safety</h3><p id="q-safety">Is anyone in immediate danger, or thinking about hurting themselves?</p></div>
        <div className="asc-safety-opts">
          <Options labelId="q-safety" value={k.intake.safety === 'No' ? 'No' : null} options={SAFETY} onChange={(v) => edit({ intake: { safety: v } }, { now: true })} />
          <button type="button" className="opt is-danger" aria-pressed={k.intake.safety === 'Yes'} onClick={urgent}><Icon name="alert" size={14} />Yes</button>
        </div>
      </div>
    </section>
  );
}

// How to reach the person. For a known client it starts as what's on file; changing it saves the new info on their
// record, reported to ASC. Demographics are behind a toggle: reaching them matters more.
function Reach({ k, edit }) {
  const kn = k.known;
  const [demoOpen, setDemoOpen] = usePref('asc.demo', false);
  const who = k.client || k.candidate;
  const val = (key) => effective(k.reach, kn && kn.reach, key);
  const dval = (key) => (key === 'dob' ? k.demo.dob || isoDob(kn && kn.demo.dob) : effective(k.demo, kn && kn.demo, key));
  const changed = !!kn && reachChanged(k);
  const onFile = kn && (kn.source || kn.asOf) ? 'On file' + (kn.source ? ' from ' + kn.source : '') + (kn.asOf ? ', as of ' + kn.asOf : '') + '.' : kn ? 'What’s on file.' : '';
  const hint = kn ? onFile + ' Update anything that’s changed.' : undefined; // v5.10: no line when nothing's on file
  const wide = { street: true };
  // What's on file shows as one line; Update opens the fields. Anything already changed stays open.
  const [editing, setEditing] = useState(false);
  const folded = !!kn && !changed && !editing;
  const line = [[val('street'), val('city')].filter(Boolean).join(', '), val('phone'), val('email')].filter(Boolean).join(' · ');
  return (
    <Section id="h-reach" title="Contact info and demographics" icon="phone" hint={folded ? undefined : hint}
      aside={changed && <button type="button" className="btn-text" onClick={() => { edit({ reach: blankReach() }, { now: true }); setEditing(false); }}>Use What’s on File</button>}>
      {folded ? (
        <div className="asc-onfile">
          <Icon name="checkSmall" size={16} />
          <span><strong>On file:</strong> {line || 'nothing yet'}{kn.asOf ? <small> · as of {kn.asOf}</small> : null}</span>
          <button type="button" className="btn-text is-small" id="asc-reach-update" onClick={() => { setEditing(true); focusLater('asc-reach-street'); }}>Update</button>
        </div>
      ) : (
      <div className="form-grid asc-reach-grid">
        {REACH_FIELDS.map(([key, label]) => (
          <Field key={key} id={'asc-reach-' + key} label={label} value={val(key)} wide={wide[key]} onChange={(v) => edit({ reach: { [key]: v } })}
            autoComplete="off" type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} inputMode={key === 'zip' ? 'numeric' : undefined} maxLength={key === 'zip' ? 5 : key === 'state' ? 2 : undefined} />
        ))}
      </div>
      )}
      <div className="form-grid asc-lang-grid">
        <div className="field"><label htmlFor="asc-demo-language">Preferred language</label>
          <select className="select" id="asc-demo-language" value={dval('language')} onChange={(e) => edit({ demo: { language: e.target.value } }, { now: true })}>
            <option value="">Not asked</option>
            {DEMO_OPTIONS.language.concat(dval('language') && DEMO_OPTIONS.language.indexOf(dval('language')) < 0 ? [dval('language')] : []).map((o) => <option key={o}>{o}</option>)}
          </select></div>
        <div className="field"><span className="field-label-text" id="asc-interp-l">Needs an interpreter</span>
          <Options small labelId="asc-interp-l" value={k.demo.interpreter} options={DEMO_OPTIONS.interpreter} onChange={(v) => edit({ demo: { interpreter: v } }, { now: true })} /></div>
      </div>
      {changed && who && <p className="notice is-good" role="status"><Icon name="check" size={18} /><span>{k.clientId ? 'Saved to ' + who.first + '’s record as an address reported to ASC. What was on file stays in their address history.' : 'Saved to ' + who.first + '’s record, reported to ASC, once they’re enrolled.'}</span></p>}
      <button type="button" className="btn-text is-icon asc-demo-toggle" aria-expanded={demoOpen} aria-controls={demoOpen ? 'asc-demo' : undefined} onClick={() => setDemoOpen(!demoOpen)}>
        <Icon name="chevronDown" size={16} className={'chev' + (demoOpen ? ' is-open' : '')} />{demoOpen ? 'Hide Demographics' : 'Show Demographics'}
      </button>
      {demoOpen && (
        <div id="asc-demo" className="asc-demo">
          <p className="asc-hint">{kn ? 'From MCI. Changes here are kept with this contact; they don’t change MCI.' : 'Optional. Ask only if they’re comfortable.'}</p>
          <div className="form-grid">
            {DEMO_FIELDS.map(([key, label]) => (key === 'dob'
              ? <Field key={key} id="asc-demo-dob" label={label} type="date" value={dval('dob')} onChange={(v) => edit(k.intake.age || !ageGroupFor(v) ? { demo: { dob: v } } : { demo: { dob: v }, intake: { age: ageGroupFor(v) } })} />
              : (
                <div className="field" key={key}><label htmlFor={'asc-demo-' + key}>{label}</label>
                  <select className="select" id={'asc-demo-' + key} value={dval(key)} onChange={(e) => edit({ demo: { [key]: e.target.value } }, { now: true })}>
                    <option value="">Not asked</option>
                    {DEMO_OPTIONS[key].concat(dval(key) && DEMO_OPTIONS[key].indexOf(dval(key)) < 0 ? [dval(key)] : []).map((o) => <option key={o}>{o}</option>)}
                  </select></div>
              )))}
          </div>
        </div>
      )}
    </Section>
  );
}

// Who the caller is, field by field so it copies cleanly into another record: name, relationship or agency, and a
// callback number. The client calling for themselves only gets a notes line.
function CallerFields({ i, set }) {
  if (i.caller === 'The client') return null; // v5.13: no notes line for the client calling for themselves
  return (
    <div className="asc-caller-fields">
      <div className="form-grid asc-caller-grid">
        <Field id="asc-caller-first" label="Caller’s first name" value={i.callerFirst} onChange={set('callerFirst')} autoComplete="off" />
        <Field id="asc-caller-last" label="Caller’s last name" value={i.callerLast} onChange={set('callerLast')} autoComplete="off" />
        <Field id="asc-caller-rel" label={CALLER_RELATION[i.caller] || 'Relationship'} value={i.callerRelation} onChange={set('callerRelation')} autoComplete="off" />
        <Field id="asc-caller-phone" label="Callback number" type="tel" value={i.callerPhone} onChange={set('callerPhone')} autoComplete="off" />
      </div>
      <div className="form-grid is-2 asc-detail"><Field id="asc-caller-detail" label="Notes about the caller (optional)" value={i.callerDetail} onChange={set('callerDetail')} placeholder={(CALLER_DETAIL[i.caller] || {}).placeholder} autoComplete="off" wide /></div>
    </div>
  );
}

// Consent from the caller or client to share the client's information with the providers and programs ASC
// refers them to. Captured with who gave it; when it's missing, referrals are flagged.
export function Consent({ k, edit }) {
  const i = k.intake;
  const caller = i.caller && i.caller !== 'The client';
  const on = i.consent === 'Yes';
  const by = i.consentBy || (caller ? 'Caller' : 'Client');
  const asc = k.client && k.client.asc;
  // Opted in on an earlier contact (or on their record): nothing to ask. Opting in on this one can be undone here.
  const optedBefore = !!(asc && asc.optInAt && asc.optInContactId !== k.id);
  return (
    <Section id="h-consent" title="Consent and enrollment" icon="shield">
      <p className="field-label">Consent to share information</p>
      {i.consentOnFile ? (
        <div className="asc-onfile">
          <Icon name="checkSmall" size={16} />
          <span><strong>On file</strong> since {usDate(i.consentOnFile)}, given by {i.consentBy === 'Caller' ? 'a caller' : 'the client'}. Nothing to ask.</span>
          <button type="button" className="btn-text is-small" onClick={() => edit({ intake: { consent: null, consentBy: '' } }, { now: true })}>They Withdrew It</button>
        </div>
      ) : (
      <>
      <p className="asc-hint">They agree that ASC can share the client’s information with the providers and programs we refer them to.{k.clientId ? ' Kept on their record, so it’s asked once.' : ''}</p>
      <label className="check-row asc-consent">
        <input type="checkbox" id="asc-consent" checked={on} onChange={(e) => edit({ intake: e.target.checked ? { consent: 'Yes', consentBy: by } : { consent: null, consentBy: '' } }, { now: true })} />
        Consent captured
      </label>
      {on && caller && (
        <div className="asc-consent-by">
          <p className="field-label" id="h-consent-by">Given by</p>
          <Options small required labelId="h-consent-by" value={by} options={[{ value: 'Client', label: 'The client' }, { value: 'Caller', label: 'The caller' + (callerName(i) ? ', ' + callerName(i) : '') }]} onChange={(v) => edit({ intake: { consentBy: v } }, { now: true })} />
        </div>
      )}
      {on && i.consentAt && <p className="asc-hint">Captured {usDate(i.consentAt)} at {clockTime(i.consentAt)}.</p>}
      {!on && <p className="asc-hint is-icon"><Icon name="info" size={14} />Without it, give them a provider’s number but don’t share their details.</p>}
      </>
      )}
      <div className="asc-optin">
        <p className="field-label">Enrollment in ASC</p>
        {!k.clientId ? <p className="asc-hint">Find or register the client first. Until they opt in, they’re Unconfirmed.</p>
          : optedBefore ? <p className="asc-hint is-icon"><Icon name="checkSmall" size={14} />{k.client.first} opted in on {usDate(asc.optInAt)}.</p>
            : (
              <>
                <label className="check-row asc-consent">
                  <input type="checkbox" id="asc-optin" checked={i.optIn === 'Yes'} onChange={(e) => edit({ intake: { optIn: e.target.checked ? 'Yes' : null } }, { now: true })} />
                  {k.client.first} opted in to ASC
                </label>
                <p className="asc-hint">{i.optIn === 'Yes' ? 'Enrolled. Their status follows their activity from here.' : 'Ask if they want ASC to keep working with them. Until they say yes, they’re Unconfirmed.'}</p>
              </>
            )}
      </div>
    </Section>
  );
}

// Three-column trial: consent and enrollment, compact, for the band above the card. Same answers and ids as Consent;
// the explanations are cut to one line each so the band stays one strip tall.
export function ConsentStrip({ k, edit }) {
  const i = k.intake;
  const caller = i.caller && i.caller !== 'The client';
  const on = i.consent === 'Yes';
  const by = i.consentBy || (caller ? 'Caller' : 'Client');
  const asc = k.client && k.client.asc;
  const optedBefore = !!(asc && asc.optInAt && asc.optInContactId !== k.id);
  return (
    <section className="asc-section x3-strip" aria-labelledby="h-consent">
      <h2 className="section-label" id="h-consent" tabIndex={-1}><Icon name="shield" size={18} />Consent and enrollment</h2>
      <div className="x3-strip-row">
        {i.consentOnFile ? (
          <div className="asc-onfile">
            <Icon name="checkSmall" size={16} />
            <span><strong>On file</strong> since {usDate(i.consentOnFile)}.</span>
            <button type="button" className="btn-text is-small" onClick={() => edit({ intake: { consent: null, consentBy: '' } }, { now: true })}>They Withdrew It</button>
          </div>
        ) : (
          <>
            <label className="check-row asc-consent" title="They agree that ASC can share the client’s information with the providers and programs we refer them to.">
              <input type="checkbox" id="asc-consent" checked={on} aria-describedby="x3-consent-hint" onChange={(e) => edit({ intake: e.target.checked ? { consent: 'Yes', consentBy: by } : { consent: null, consentBy: '' } }, { now: true })} />
              Consent to share captured
            </label>
            {on && caller && (
              <div className="asc-consent-by">
                <span className="field-label" id="h-consent-by">Given by</span>
                <Options small required labelId="h-consent-by" value={by} options={[{ value: 'Client', label: 'The client' }, { value: 'Caller', label: 'The caller' + (callerName(i) ? ', ' + callerName(i) : '') }]} onChange={(v) => edit({ intake: { consentBy: v } }, { now: true })} />
              </div>
            )}
            <span className="asc-hint" id="x3-consent-hint">{on ? (i.consentAt ? 'Captured ' + usDate(i.consentAt) + ' at ' + clockTime(i.consentAt) + '.' : 'Captured.') : 'Without it, give a provider’s number but don’t share their details.'}</span>
          </>
        )}
      </div>
      <div className="x3-strip-row">
        {!k.clientId ? <span className="asc-hint">Enrollment: find the client first. Until they opt in, they’re Unconfirmed.</span>
          : optedBefore ? <span className="asc-hint is-icon"><Icon name="checkSmall" size={14} />{k.client.first} opted in on {usDate(asc.optInAt)}.</span>
            : (
              <label className="check-row asc-consent">
                <input type="checkbox" id="asc-optin" checked={i.optIn === 'Yes'} onChange={(e) => edit({ intake: { optIn: e.target.checked ? 'Yes' : null } }, { now: true })} />
                {k.client.first} opted in to ASC
              </label>
            )}
      </div>
    </section>
  );
}

// Three-column trial: how they found us, for the band above the card.
export function Found({ k, edit }) {
  const i = k.intake;
  const set = (key, now) => (v) => edit({ intake: { [key]: v } }, now ? { now: true } : undefined);
  if (!needsFound(k)) return null;
  return (
    <section className="asc-section x3-strip" aria-labelledby="h-found">
      <h2 className="section-label" id="h-found" tabIndex={-1}><Icon name="search" size={18} />How they found us</h2>
      <Options small labelId="h-found" value={i.found} options={FOUND} onChange={set('found', true)} />
      {i.found && <Detail id="asc-found-detail" spec={FOUND_DETAIL[i.found]} value={i.foundDetail} onChange={set('foundDetail')} />}
    </section>
  );
}

// The detail box under whichever answer is chosen.
function Detail({ id, spec, value, onChange }) {
  if (!spec) return null;
  return <div className="form-grid is-2 asc-detail"><Field id={id} label={spec.label} value={value} onChange={onChange} placeholder={spec.placeholder} autoComplete="off" wide /></div>;
}

// v5.3: a need folds to one line once it's done (an outcome, and every piece of help has its time), as soon as
// you move on from it. Edit opens it again. It stays open while you're working in it, and anything that jumps to
// a field inside it (the progress bar, Wrap Up's Change) opens it first. Its contents stay mounted while folded,
// so nothing being typed is lost.
// Whether a mouse button or finger is down, so focus moving under it isn't taken as tabbing away.
const pointer = { down: false };
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { pointer.down = true; }, true);
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { setTimeout(() => { pointer.down = false; }, 0); }, true));
}
export const needDone = (k, n) => !!n.outcome && k.interactions.filter((x) => x.need === n.name).every((x) => !missingFor(x).length);
function NeedCard({ k, n, children }) {
  const ref = useRef(null);
  const done = needDone(k, n);
  const [active, setActive] = useState(false);
  const folded = done && !active && k.status === 'open';
  // Leaving the card lets a finished need fold. With a mouse, only after the click has landed: folding on
  // mousedown would move the page under the pointer and the click would miss what was aimed at.
  useEffect(() => {
    if (!active) return undefined;
    const away = (e) => { if (e.target.isConnected && ref.current && !ref.current.contains(e.target)) setTimeout(() => setActive(false), 0); }; // a click that removed its own button (Edit, Add) was inside
    document.addEventListener('click', away);
    return () => document.removeEventListener('click', away);
  }, [active]);
  // A jump to something inside (out-…, help-…, ix-…) opens it.
  useEffect(() => {
    const reveal = (e) => { const el = ref.current && ref.current.querySelector('[id="' + e.detail + '"]'); if (el) setActive(true); };
    window.addEventListener('asc-reveal', reveal);
    return () => window.removeEventListener('asc-reveal', reveal);
  }, []);
  const help = k.interactions.filter((x) => x.need === n.name);
  const open = () => { setActive(true); requestAnimationFrame(() => { const f = ref.current && ref.current.querySelector('.asc-need-body button, .asc-need-body select, .asc-need-body input'); if (f) f.focus(); }); };
  return (
    <li ref={ref} className={'asc-need-card' + (folded ? ' is-folded' : '')}
      onFocus={() => { if (!folded) setActive(true); }}
      onBlur={(e) => { if (!pointer.down && e.relatedTarget && ref.current && !ref.current.contains(e.relatedTarget)) setActive(false); }}>
      {folded && (
        <div className="asc-need-fold">
          <Icon name="checkSmall" size={16} className="asc-fold-check" />
          <strong>{n.name}</strong>
          <Badge urg={n.urg} />
          <span className="asc-fold-out">{n.outcome}</span>
          <span className="asc-fold-help">{help.length ? (help.length === 1 ? help[0].what || '1 thing done' : help.length + ' things done') : 'No help logged'}</span>
          <button type="button" className="btn-text is-small asc-fold-edit" aria-expanded="false" onClick={open}>Edit<span className="sr-only"> {n.name}</span></button>
        </div>
      )}
      <div className="asc-need-body" hidden={folded}>{children}</div>
    </li>
  );
}

function Needs({ k, edit, openModal, open }) {
  const { toast } = useApi();
  const suggest = useSuggest(k);
  const [custom, setCustom] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const names = k.needs.map((n) => n.name);
  const setUrg = (n, u) => {
    edit({ needs: k.needs.map((x) => (x.id === n.id ? { ...x, urg: u } : x)) }, { now: true });
  };
  const add = (name) => { if (!name.trim() || names.indexOf(name.trim()) >= 0) return; edit({ needs: k.needs.concat([newNeed(name.trim())]) }, { now: true }); };
  const referNew = (referral, need) => {
    const ix = { id: 'i' + Date.now().toString(36), what: 'Referral: ' + referral.name + (referral.site && referral.site !== referral.name ? ', ' + referral.site : ''), need, type: '', subtype: '', how: k.channel === 'person' ? 'Explained in person' : 'Number given', range: '', min: '', place: '', notes: '', referral };
    const has = names.indexOf(need) >= 0;
    const before = { needs: k.needs, interactions: k.interactions };
    edit({ needs: has ? k.needs : k.needs.concat([newNeed(need)]), interactions: k.interactions.concat([ix]) }, { now: true });
    toast((has ? 'Referral added to ' : 'Added the need ') + need + (has ? '' : ', with the referral'), { undo: () => edit(before, { now: true }) });
    focusLater('help-' + ix.id);
  };
  return (
    <Section id="h-needs" title="Client Needs" icon="layers"
      aside={<button type="button" className="btn-outline is-small asc-browse-providers" onClick={() => setBrowsing(true)}><Icon name="search" size={14} />Provider Directory</button>}>
      {/* v5.13: the Provider Directory is the same search as Find a Provider on a need. Refer Here adds the need when
          it isn't there yet, with the referral as what you did for it. */}
      {browsing && <ProviderSearchModal directory needs={Array.from(new Set(names.concat(NEED_OPTIONS)))} intakeAge={k.intake.age} coverage={k.intake.coverage} near={effective(k.reach, k.known && k.known.reach, 'zip') || k.anon.zip} consent={k.intake.consent === 'Yes'} onPick={referNew} onClose={() => setBrowsing(false)} />}
      <CarryOver k={k} edit={edit} />
      {k.needs.length ? (
        <ul className="asc-needs is-cards">
          {k.needs.map((n) => (
            <NeedCard key={n.id} k={k} n={n}>
              <div className="asc-need-top">
                <strong>{n.name}</strong>
                <Segmented small label={'Urgency for ' + n.name} value={n.urg} onChange={(u) => setUrg(n, u)} options={URGENCY.map((u) => ({ id: u, label: u }))} />
                <button type="button" className="icon-btn is-danger asc-icon-btn" aria-label={'Remove ' + n.name} onClick={() => { removeWithUndo(toast, edit, k, 'needs', n, n.name); focusLater('h-needs'); }}><Icon name="trash" size={16} /></button>
              </div>
              {/* v5.13: need and urgency, then what you did, then how it ended (as before v5.8). */}
              <HelpGiven k={k} edit={edit} need={n.name} open={open} />
              <NeedOutcome k={k} n={n} edit={edit} suggest={suggest} />
            </NeedCard>
          ))}
        </ul>
      ) : <p className="asc-empty">No needs yet.</p>}
      {k.interactions.some((x) => !k.needs.some((n) => n.name === x.need)) && (
        <div className="asc-need-card is-general"><div className="asc-need-top"><strong>{GENERAL}</strong><span className="asc-hint">Help not tied to a need</span></div><HelpGiven k={k} edit={edit} need={GENERAL} open={open} /></div>
      )}
      <PresetList />
      {/* v5.2: adding a need is its own shaded area, set apart from the need cards above it. */}
      <div className="asc-add-needs">
        <p className="asc-add-needs-label" id="asc-add-needs-h"><Icon name="plus" size={16} />{k.needs.length ? 'Add another need' : 'Add a need'}</p>
        <div className="asc-add-row" role="group" aria-labelledby="asc-add-needs-h">
          {NEED_OPTIONS.filter((x) => names.indexOf(x) < 0).map((x) => <button key={x} type="button" className="opt is-add" onClick={() => add(x)}><Icon name="plus" size={14} />{x}</button>)}
        </div>
        <form className="asc-inline-row" onSubmit={(e) => { e.preventDefault(); add(custom); setCustom(''); }}>
          <Field id="asc-custom-need" label="Another need" value={custom} onChange={setCustom} placeholder="For example: help with a utility shutoff notice" />
          <button type="submit" className="btn-outline">Add Need</button>
        </form>
      </div>
    </Section>
  );
}

// A concern answer adds the matching need straight away (with Undo), so there's nothing extra to press.
function Screening({ k, edit }) {
  const { toast } = useApi();
  const [again, setAgain] = useState(false);
  const asked = SCREENING.some((q) => k.screening[q.key]);
  // Screened recently, or an outreach call: one line, with the questions a click away.
  if (!needsScreening(k) && !again && !asked) {
    const l = k.client && k.client.asc && k.client.asc.lastScreen;
    return (
      <Section id="h-screen" title="Quality of Life Assessment" icon="check" className="is-compact">
        <div className="asc-onfile">
          <Icon name="checkSmall" size={16} />
          <span>{screenedRecently(k) ? <><strong>Screened {usDate(l.at)}</strong> on {l.ref}: {l.concerns.length ? l.concerns.map((c) => FLAG_LABELS[c]).join(', ') : 'no concerns'}.</> : <><strong>Not needed</strong> on a follow-up call.</>}</span>
          <button type="button" className="btn-text is-small" id="asc-screen-again" onClick={() => { setAgain(true); focusLater('q-mh'); }}>{screenedRecently(k) ? 'Screen Again' : 'Screen Now'}</button>
        </div>
      </Section>
    );
  }
  const answer = (q, v) => {
    const need = needForScreen(q, k.intake.age);
    const add = isConcern(q, v) && !k.needs.some((n) => n.name === need);
    if (!add) { edit({ screening: { [q.key]: v } }, { now: true }); return; }
    const before = k.needs;
    edit({ screening: { [q.key]: v }, needs: before.concat([newNeed(need)]) }, { now: true });
    toast(need + ' added to needs', { undo: () => edit({ needs: before }, { now: true }) });
  };
  return (
    <Section id="h-screen" title="Quality of Life Assessment" icon="check">
      <div className="asc-screen">
        {SCREENING.map((q) => (
          <div className="asc-q" key={q.key}>
            <p className="asc-q-text" id={'q-' + q.key}>{q.question}</p>
            <Options labelId={'q-' + q.key} value={k.screening[q.key]} options={q.options} concern={q.concern} onChange={(v) => answer(q, v)} />
          </div>
        ))}
      </div>
    </Section>
  );
}

// In person, what happens at the desk comes first: where you're meeting, the ID check, the consent signature and
// any documents. (A call's Call Log ID is in the contact's header.)
const SHOW_DESK = false;
function AtTheDesk({ k, edit }) {
  if (k.channel !== 'person') return null;
  return <><Where k={k} edit={edit} /><OnSite k={k} edit={edit} /></>;
}

export function IntakeStep({ k, edit, openModal, next }) {
  const { client: c } = useClient(k.clientId || k.candidateId || null);
  const i = k.intake;
  const set = (key, now) => (v) => edit({ intake: { [key]: v } }, now ? { now: true } : undefined);
  const open = k.status === 'open' || !!k.correction;
  const guardianConfirmed = !!(i.callerConfirmed && i.callerConfirmed !== 'Someone else');
  return (
    <div className="view asc-view">
      <StepHeading>Contact Content</StepHeading>
      <ProgressBar k={k} privacy={<PrivacyBanner k={k} guardianConfirmed={guardianConfirmed} compact />} />
      {k.priorRefs.length > 0 && (
        <div className="notice is-info">
          <Icon name="history" size={18} />
          <p><strong>Tied to earlier contacts:</strong> {k.priorRefs.join(' and ')}.</p>
          <button type="button" className="btn-outline" onClick={() => openModal('ascHistory', { contactId: k.id })}>View History</button>
        </div>
      )}

      {/* v5.11: one flow for phone and in person. The desk steps (site, privacy, ID check, signature, scans) are hidden for
          the MVP; the provider where it happened is typed in the contact's header. AtTheDesk is kept for later. */}
      {SHOW_DESK && <AtTheDesk k={k} edit={edit} />}
      <Safety k={k} edit={edit} openModal={openModal} />

      {k.direction === 'out' && (
        <div className="notice is-info asc-outreach">
          <Icon name="phone" size={18} />
          <p><strong>Outreach call.</strong> {k.purpose ? 'Calling about: ' + k.purpose.text : 'You reached out to them.'}</p>
        </div>
      )}

      {/* Three-column trial: who (left) and what they need (center). The right column, notes and action items, is
          laid out by the contact page, and consent and how they found us sit in the band above the card. */}
      <div className="x3-cols">
      <div className="x3-col x3-left" role="group" aria-label="Who’s calling and who the client is">
      <Section id="h-who" title={k.direction === 'out' ? 'Who you’re talking to' : 'Who’s calling'} icon="users">
        {c && c.guardian && (
          <div className="asc-confirm">
            <p id="h-cconf"><strong>On file:</strong> {c.guardian.name}, {c.guardian.relationship.toLowerCase()} · {c.guardian.phone}. Is this who you're talking to?</p>
            <Options labelId="h-cconf" value={i.callerConfirmed} options={['Yes, ' + c.guardian.name, 'Someone else']}
              onChange={(v) => { const n = c.guardian.name.split(' '); edit({ intake: v && v !== 'Someone else' ? { callerConfirmed: v, caller: 'Parent or guardian', callerFirst: n.slice(0, -1).join(' ') || n[0], callerLast: n.length > 1 ? n[n.length - 1] : '', callerRelation: c.guardian.relationship, callerPhone: c.guardian.phone } : { callerConfirmed: v } }, { now: true }); }} />
          </div>
        )}
        <p className="field-label" id="h-caller">{k.direction === 'out' ? 'Talking with' : 'Caller'}</p>
        <Options labelId="h-caller" value={i.caller} options={CALLERS} onChange={set('caller', true)} />
        {i.caller && <CallerFields i={i} set={set} />}
        <p className="field-label" id="h-age">Age of the person who needs help</p>
        <Options labelId="h-age" value={i.age} options={AGES} onChange={set('age', true)} />
      </Section>

      <Section id="h-client" title="Who the client is" icon="user">
        <ClientSection k={k} edit={edit} openModal={openModal} open={open} />
      </Section>
      {/* v5.5: contact info and demographics sit with who the client is, so their details are in one place */}
      <Reach k={k} edit={edit} />

      </div>
      <div className="x3-col x3-center" role="group" aria-label="Quality of life, needs and coverage">
      {/* v5.9: "What's going on" moved to Call Notes, at the top of the right panel on every step */}
      <Screening k={k} edit={edit} />
      <Needs k={k} edit={edit} openModal={openModal} open={open} />

      <Section id="h-cov" title="Healthcare coverage" icon="landmark">
        {c && c.coverage && (
          <div className="asc-confirm">
            <p id="h-covconf"><strong>On file:</strong> {c.coverage.plan}, {c.coverage.status.toLowerCase()} as of {c.coverage.asOf}. Still right?</p>
            <Options labelId="h-covconf" value={i.coverageConfirmed} options={['Yes, still the same', 'It changed']}
              onChange={(v) => edit({ intake: v === 'Yes, still the same' ? { coverageConfirmed: v, coverage: COVERAGE[0], coverageDetail: c.coverage.plan } : { coverageConfirmed: v, coverage: v ? null : i.coverage } }, { now: true })} />
          </div>
        )}
        <Options label="Healthcare coverage" value={i.coverage} options={COVERAGE} onChange={set('coverage', true)} />
        {i.coverage && i.coverage !== 'None' && i.coverage !== 'Doesn’t know' && <div className="form-grid is-2"><Field id="asc-cov" label="Plan (optional)" value={i.coverageDetail} onChange={set('coverageDetail')} placeholder="For example: HealthChoices through CCBH" /></div>}
      </Section>

      </div>
      </div>

      {next && <div className="asc-foot"><span /><button type="button" className="btn-primary is-icon" onClick={() => navigate({ page: 'contact', id: k.id, step: next[0] })}>Next: {next[1]}<Icon name="arrowRight" /></button></div>}
    </div>
  );
}
