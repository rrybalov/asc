// One ASC contact (a call or an in-person visit), in the same frame as the client profile: top bar, left rail,
// the two tabs (Intake, Wrap Up), and the case notes and action items panel on the right. No running clock (v5):
// the start time is shown, and a contact that ends early closes from the top bar.
import { CallNotes, NotesJump, notesTitle, takesNotes } from './CallNotes.jsx';
import { ProgressChips } from './Flow.jsx';
import { PanelLevel } from '../../ui/panelHeading.jsx';
import { PrivacyBanner } from './Summary.jsx';
import React, { useEffect, useRef } from 'react';
import { Icon, BrandMark } from '../../ui/icons.jsx';
import { usePref } from '../../state/store.jsx';
import { useSession } from '../../state/data.js';
import { useContact, useContactEditor, useContactHistory, useProviderDirectory } from '../../state/asc.js';
import { useApi } from '../../state/store.jsx';
import { useAutoOutcomes } from './Flow.jsx';
import { useModalControls } from '../../state/modal.js';
import { Link, navigate } from '../../router.jsx';
import { Loading, LoadError, Segmented } from '../../ui/controls.jsx';
import { stepsFor, stepState, clockTime, minutesBetween, usDate, channelPatch, EVENT_STATUS, EVENT_STATUS_TONE, SUPERVISOR } from '../../data/asc.js';
import { Panel } from '../client/Panel.jsx';
import { channelIcon, channelLabel, initials } from './parts.jsx';
import { IntakeStep } from './Intake.jsx';
import { WrapUpStep } from './WrapUp.jsx';
import { AscRail } from './Rail.jsx';
import { StartButtons } from './Start.jsx';
import { ContactPanel } from './ContactPanel.jsx';
import { EditClosed, CorrectionBar } from './Correction.jsx';

const stepHref = (id, step) => ({ page: 'contact', id, step });
export const contactStep = stepHref;

// Saving is silent. Only a failure shows, and is announced.
function SaveState({ status, retry }) {
  const bad = status === 'error' || status === 'refused';
  return (
    <>
      {bad && <div className="asc-save-cell"><span className="asc-save is-error"><Icon name="alert" size={14} />{status === 'error' ? 'Not saved yet. Your changes are still here.' : 'That change wasn’t saved.'}
        {status === 'error' && <button type="button" className="link-btn is-small" onClick={retry}>Try Again</button>}</span></div>}
      <span className="sr-only" role="alert">{status === 'error' ? 'Your last change was not saved. It is still on screen; choose Try Again.' : ''}</span>
    </>
  );
}

// v5.3: a quiet note of where saving is. Not announced: it changes on every keystroke. Failures still are.
function SavedNote({ status }) {
  if (status === 'error' || status === 'refused') return null;
  const busy = status === 'editing' || status === 'saving';
  return <span className={'asc-saved' + (busy ? ' is-busy' : '')}>{busy ? 'Saving…' : <><Icon name="checkSmall" size={13} />Saved</>}</span>;
}

// v5.11: where an in-person contact happened. Typed in, with the provider directory's names to pick from.
function SitePicker({ k, edit }) {
  const { directory } = useProviderDirectory();
  const names = directory ? Array.from(new Set(directory.providers.filter((p) => p.status !== 'inactive').map((p) => p.name))).sort() : [];
  return (
    <>
      <input className={'input' + (String(k.site || '').trim() ? '' : ' is-empty')} id="asc-site" value={k.site || ''} list="asc-site-list" autoComplete="off" placeholder="Where you met them" aria-describedby="asc-site-hint" onChange={(e) => edit({ site: e.target.value })} />
      <datalist id="asc-site-list">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <span className="sr-only" id="asc-site-hint">The provider where this conversation took place. Needed to close.</span>
    </>
  );
}

function ContactHead({ k, status, retry, edit }) {
  const c = k.client;
  const editable = k.status === 'open' || !!k.correction;
  const title = c ? c.first + ' ' + c.last : k.identity === 'unverified' ? k.unverifiedName || 'Unverified client' : k.path === 'anon' ? 'Anonymous contact' + (k.anon.name ? ': ' + k.anon.name : '') : 'New contact';
  const idTag = c ? (k.identity === 'new' ? 'NEW IN MCI' : 'MATCHED IN MCI') : k.identity === 'unverified' ? 'NAME ONLY' : 'ANONYMOUS';
  const es = k.eventStatus || 'progress';
  return (
    <section className="client-head" aria-label="Contact">
      <div className="client-id">
        <div className="avatar">{c ? <span className="asc-initials">{initials(c)}</span> : <Icon name={channelIcon(k.channel)} size={24} />}</div>
        <div>
          <div className="client-name"><h1>{title}</h1></div>
          <div className="tags"><span className={'tag' + (c ? ' is-good' : ' is-quiet')}>{idTag}</span><span className={'status ' + EVENT_STATUS_TONE[es]}>{EVENT_STATUS[es]}</span>{k.status === 'open' && !k.correction && <SavedNote status={status} />}</div>
        </div>
      </div>
      <dl className="ids">
        {/* v5.1: no "On call · Started" chip in the top bar. The contact type sits with the IDs, with Change while open. */}
        {/* v5.11: one flow. Type is Phone or In-person; in person there's no Call Log ID, and the provider where it
            happened is typed in its place. */}
        <div className="asc-channel">
          <dt id="asc-type-h">Type</dt>
          {/* v5.13: a switch between the two, not a dropdown */}
          <dd className="asc-type-switch" id="asc-type">{editable ? (
            <Segmented small label="Type" value={k.channel} onChange={(v) => { if (v !== k.channel) edit(channelPatch(k, v), { now: true }); }} options={[{ id: 'phone', label: 'Phone', icon: 'phone' }, { id: 'person', label: 'In-person', icon: 'door' }]} />
          ) : k.channel === 'person' ? 'In-person' : 'Phone'}{k.direction === 'out' && <span className="asc-out-tag">Outreach</span>}</dd>
        </div>
        <div><dt>Event ID</dt><dd>{k.ref}</dd></div>
        {k.channel === 'person' ? (
          (editable || !String(k.site || '').trim()) ? (
            <div className="asc-head-log asc-head-site"><dt><label htmlFor="asc-site">Provider</label></dt>
              <dd><SitePicker k={k} edit={edit} /></dd></div>
          ) : <div><dt>Provider</dt><dd>{k.site}</dd></div>
        ) : null}
        {/* A call's Call Log ID is copied from the phone system, so it's typed right here in the header. */}
        {k.channel !== 'phone' ? null : (k.status === 'open' || !k.logId) ? (
          <div className="asc-head-log"><dt><label htmlFor="asc-logid">Call Log ID</label></dt>
            <dd><input className={'input' + (k.logId ? '' : ' is-empty')} id="asc-logid" value={k.logId} autoComplete="off" placeholder="From the phone system" aria-describedby="asc-logid-hint" onChange={(e) => edit({ logId: e.target.value })} />
              <span className="sr-only" id="asc-logid-hint">Every call has one, even if it drops. Needed to close.</span></dd></div>
        ) : <div><dt>Call Log ID</dt><dd>{k.logId}</dd></div>}
        {c && <div><dt>MCI ID</dt><dd>{c.mci}</dd></div>}
        <SaveState status={status} retry={retry} />
      </dl>
    </section>
  );
}

// Shown once there's something to see: earlier contacts, or open items from them.
function HistoryButton({ k, openModal }) {
  const { history } = useContactHistory({ contactId: k.id });
  if (!history.contacts.length && !history.openItems.length) return null;
  return <button type="button" className="btn-ghost" onClick={() => openModal('ascHistory', { contactId: k.id })}><Icon name="history" />History</button>;
}

const VIEWS = { intake: IntakeStep, 'wrap-up': WrapUpStep };

export function ContactPage({ route }) {
  const { query, contact } = useContact(route.id);
  const editor = useContactEditor(contact);
  const { openModal } = useModalControls();
  const { user } = useSession();
  const [panelOpen, setPanelOpen] = usePref('panel.asc', true);
  const k = editor.view;
  const { source, dispatch } = useApi();
  useAutoOutcomes(k, editor.edit);
  // A contact left untouched (started by mistake, or the caller hung up before anything was said) is removed when
  // you leave it, so half-started events don't pile up as "In progress".
  const live = useRef(null);
  // Three-column trial: the notes column pins just under the step bar, whatever height the bar wraps to.
  const cardRef = useRef(null), barRef = useRef(null);
  useEffect(() => {
    const bar = barRef.current, card = cardRef.current;
    if (!bar || !card || typeof ResizeObserver === 'undefined') return undefined;
    // The page scroller has top padding; the bar pins at its very top, so nothing scrolls through a gap above it.
    let sc = card.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    const pad = sc && sc !== document.body ? parseFloat(getComputedStyle(sc).paddingTop) || 0 : 0;
    card.style.setProperty('--x3-pad', pad + 'px');
    const ro = new ResizeObserver(() => card.style.setProperty('--x3-bar-h', Math.round(bar.getBoundingClientRect().height) + 'px'));
    ro.observe(bar);
    return () => ro.disconnect();
  }, [k ? k.id : null]); // eslint-disable-line react-hooks/exhaustive-deps
  live.current = k && contact ? { id: k.id, fresh: !!contact.fresh && editor.status === 'saved' } : null;
  useEffect(() => () => {
    const c = live.current;
    if (c && c.fresh && c.id === route.id) source.discardContact(c.id).then((r) => { if (r && r.discarded) ['contacts:', 'asc-next:', 'history:'].forEach((prefix) => dispatch({ type: 'invalidate', prefix })); }, () => {});
  }, [route.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A link to a step from before v5 (Identify, Interactions) opens Intake, under its own address.
  useEffect(() => { if (route.old) navigate(stepHref(route.id, 'intake'), { replace: true, focus: false, keepScroll: true }); }, [route.old, route.id]);

  const notes = takesNotes(k) ? <CallNotes k={k} edit={editor.edit} /> : null;
  let body;
  if (!k) {
    const missing = query.status === 'error' && query.error && query.error.status === 404;
    body = missing
      ? <div className="empty-box" style={{ marginTop: 24 }}><h1 className="title" style={{ fontSize: 18 }}>Contact not found</h1><p>This contact isn't in the records you can see. The link may be wrong.</p><Link className="btn-outline" to="#asc"><Icon name="headset" />Back to Contacts</Link></div>
      : query.status === 'error' ? <LoadError error={query.error} retry={query.retry} what="this contact" /> : <Loading label="Loading contact" block />;
  } else {
    const done = stepState(k);
    const STEPS = stepsFor(k);
    const step = STEPS.some((s) => s[0] === route.step) ? route.step : 'intake';
    const View = VIEWS[step] || IntakeStep;
    const idx = STEPS.findIndex((s) => s[0] === step);
    body = (
      <>
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link className="crumb-link crumb" to="#home"><Icon name="home" size={15} />Home</Link><Icon name="chevronRight" size={14} />
          <Link className="crumb-link crumb" to="#asc"><Icon name="headset" size={15} />Contacts</Link><Icon name="chevronRight" size={14} />
          <span className="crumb" aria-current="page">{k.ref}</span>
        </nav>
        <ContactHead k={k} status={editor.status} retry={editor.flush} edit={editor.edit} />
        <section className="card x3-card" ref={cardRef}>
          {/* Three-column trial: the step tabs and the progress chips share one bar, pinned while the form scrolls */}
          <div className="x3-bar" ref={barRef}>
          <div className="tabs-wrap">
            <nav className="tabs asc-tabs" aria-label="Contact steps">
              {STEPS.map(([id, label], i) => (
                <Link key={id} className="tab asc-step" to={stepHref(k.id, id)} focus={false} aria-current={step === id ? 'step' : undefined}>
                  <span className={'asc-step-num' + (done[id] ? ' is-done' : '')} aria-hidden="true">{done[id] ? <Icon name="checkSmall" size={13} /> : i + 1}</span>
                  {label}{done[id] && <span className="sr-only"> (done)</span>}
                </Link>
              ))}
            </nav>
            {step === 'intake' && <ProgressChips k={k} />}
          </div>
          {step === 'intake' && <PrivacyBanner k={k} guardianConfirmed={!!(k.intake.callerConfirmed && k.intake.callerConfirmed !== 'Someone else')} compact />}
          </div>
          {k.correction && <CorrectionBar k={k} flush={editor.flush} />}
          {/* v5.17: a transfer waiting in Wrap Up */}
          {k.status === 'open' && k.urgent && step !== 'wrap-up' ? (
            <div className="notice is-danger asc-transfer-note"><Icon name="alert" size={18} /><span><strong>Crisis transfer to {k.urgent.dest}</strong> recorded. <Link className="link-btn" to={{ page: 'contact', id: k.id, step: 'wrap-up' }}>Check It and Close in Wrap Up</Link></span></div>
          ) : null}
          {k.status === 'cancelled' && step !== 'wrap-up' ? (
            <div className="notice asc-locked-note"><Icon name="lock" size={18} /><span><strong>This contact was cancelled</strong> ({usDate(k.endedAt)}). It’s kept as a record and can’t be changed.</span></div>
          ) : null}
          {k.status === 'closed' && !k.correction && step !== 'wrap-up' ? (
            <>
              <div className="notice asc-locked-note"><Icon name="lock" size={18} /><span><strong>This contact is closed</strong> ({usDate(k.endedAt)}). Case notes and action items can still be added. <EditClosed k={k} /></span></div>
            </>
          ) : null}
          <div className="x3">
            <div className="x3-main">
              {((k.status === 'closed' && !k.correction) || k.status === 'cancelled') && step !== 'wrap-up' ? (
                <fieldset className="asc-locked" disabled><legend className="sr-only">Closed contact, read only</legend>
                  <View k={k} edit={editor.edit} flush={editor.flush} openModal={openModal} next={null} />
                </fieldset>
              ) : <View k={k} edit={editor.edit} flush={editor.flush} openModal={openModal} next={idx < STEPS.length - 1 ? STEPS[idx + 1] : null} />}
            </div>
            {/* Three-column trial: call notes, case notes and action items are the card's right column, on every step */}
            <section className="x3-col x3-side" aria-labelledby="x3-h-side">
              <h2 className="x3-col-h x3-side-h" id="x3-h-side">Notes &amp; Actions</h2>
              <PanelLevel.Provider value={3}>
              <fieldset className="x3-side-set" disabled={k.status === 'cancelled'}><legend className="sr-only">Notes and actions</legend>
              {k.clientId
                ? <Panel client={{ id: k.clientId }} open setOpen={() => {}} tag="ASC" label={'About ' + (k.client ? k.client.first : 'the client') + ': ' + (notes ? 'notes, ' : '') + 'case notes and action items'} notes={notes} notesLabel={notesTitle(k)} />
                : <ContactPanel k={k} edit={editor.edit} open setOpen={() => {}} notes={notes} notesLabel={notesTitle(k)} />}
              </fieldset>
            </PanelLevel.Provider>
            </section>
          </div>
        </section>
      </>
    );
  }

  const open = k && k.status === 'open';
  return (
    <div className="app"><div className="shell">
      <header className="topbar">
        <Link className="brand" to="#home"><BrandMark />ASC</Link>
        <nav className="top-actions" aria-label="Contact actions">
          {k && !open && <StartButtons compact exclude={k.id} />}
          {k && <HistoryButton k={k} openModal={openModal} />}
          {open && !k.correction && <button type="button" className="btn-ghost" onClick={() => editor.flush().then(() => openModal('ascDropped', { contactId: k.id }), () => {})}><Icon name="phone" />{k.channel === 'person' ? 'Ended Early' : 'Call Dropped'}</button>}
          {open && <button type="button" className="btn-ghost is-danger" onClick={() => editor.flush().then(() => openModal('ascUrgent', { contactId: k.id }), () => openModal('ascUrgent', { contactId: k.id }))}><Icon name="alert" />Urgent Routing</button>}
          {/* v5.16: cancel, for a contact started by mistake or one to drop. The coordinator on it, or a supervisor. */}
          {open && !k.correction && (k.staff === user.id || user.role === SUPERVISOR) && <button type="button" className="btn-ghost" onClick={() => editor.flush().then(() => openModal('ascCancel', { contactId: k.id }), () => openModal('ascCancel', { contactId: k.id }))}><Icon name="x" />Cancel Contact</button>}
          <button type="button" className="btn-ghost" onClick={() => openModal('issue')}><Icon name="bug" />Report Issue</button>
          {k && k.client && <Link className="user-chip asc-chip-link" to={{ page: 'client', id: k.client.id, sub: 'tab', tab: 'asc' }}><Icon name="user" size={20} /><div><strong>{k.client.first} {k.client.last}</strong><span>MCI ID: {k.client.mci}</span></div></Link>}
        </nav>
      </header>
      <div className="body">
        <AscRail current="contacts" user={user} />
        <div className="work is-x3">
          <main className="main" id="main" tabIndex={-1}>{body}</main>
          {notes && <NotesJump k={k} />}
        </div>
      </div>
    </div></div>
  );
}
