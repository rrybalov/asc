// v5.1: the pieces that make a contact one smooth pass instead of a form to jump around in.
// - Outcomes fill themselves in from the help given, wherever you are in the contact.
// - A progress bar pinned above Intake shows what's done and what's left, and jumps to it.
// - Each need card takes its own outcome, so a need is finished where it was worked on.
// - Needs still open from earlier contacts are offered where needs are added.
import React, { useEffect } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { useData } from '../../state/store.jsx';
import { useContactHistory } from '../../state/asc.js';
import { navigate, href } from '../../router.jsx';
import { dobText } from '../../lib.js';
import { OUTCOMES, OPEN, suggestOutcome, missingFor, usDate, weekday, followUpPlan, plural } from '../../data/asc.js';
import { AscStatus, FlagChips, initials, focusLater } from './parts.jsx';
import { newNeed } from './Intake.jsx';

// What each need's outcome would be from the help given.
export function useSuggest(k) {
  const { actions } = useData();
  const isOpenAction = (id) => { const a = k.clientId ? actions[id] : k.actions.find((x) => x.id === id); return !!a && !a.done; };
  return (n) => suggestOutcome(k, n, isOpenAction);
}
// Each need's outcome starts as what its help points to, and follows it until the coordinator picks one.
export function useAutoOutcomes(k, edit) {
  const suggest = useSuggest(k || { clientId: null, actions: [] });
  const live = !!k && k.status === 'open' && !k.correction;
  const auto = live ? k.needs.map((n) => {
    if (n.outcomeAuto === false || (n.outcome && !n.outcomeAuto)) return n; // the coordinator's choice stands
    const s = suggest(n);
    return s ? { ...n, outcome: s.outcome, outcomeAuto: true } : n.outcomeAuto ? { ...n, outcome: '', outcomeAuto: null } : n;
  }) : [];
  const changed = live && auto.some((n, i) => n.outcome !== k.needs[i].outcome || n.outcomeAuto !== k.needs[i].outcomeAuto);
  const sig = auto.map((n) => n.outcome).join('|');
  useEffect(() => { if (changed) edit({ needs: auto }, { now: true, undo: false }); }, [changed, sig]); // eslint-disable-line react-hooks/exhaustive-deps -- automatic, so no Undo toast of its own
}

// Jumps to a section, scrolls it under the pinned bar, and puts focus on it.
// v5.3: a folded need opens first (asc-reveal), then the jump happens once it's shown.
export function jumpTo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const go = () => { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); };
  if (el.closest('[hidden]')) { window.dispatchEvent(new CustomEvent('asc-reveal', { detail: id })); setTimeout(go, 30); return; }
  go();
}

export function progressOf(k) {
  const i = k.intake;
  const noOutcome = k.needs.filter((n) => !n.outcome);
  const items = [];
  if (k.channel === 'phone') items.push({ id: 'log', label: 'Call Log ID', done: !!k.logId, to: 'asc-logid', required: true });
  else items.push({ id: 'site', label: 'Provider', done: !!String(k.site || '').trim(), to: 'asc-site', required: true });
  items.push({ id: 'safety', label: 'Safety', done: !!i.safety, to: 'h-safety', required: true });
  items.push({ id: 'caller', label: 'Caller', done: !!i.caller, to: 'h-who' });
  const who = k.clientId ? (k.client ? k.client.first : 'Client') : k.path === 'anon' ? 'Anonymous' : k.identity === 'unverified' ? 'Name only' : 'Client';
  items.push({ id: 'client', label: who, done: !!k.clientId || k.path === 'anon' || k.identity === 'unverified', to: 'h-client' });
  items.push({ id: 'needs', label: k.needs.length ? plural(k.needs.length, 'need', 'needs') : 'Needs', done: k.needs.length > 0, to: 'h-needs', required: true });
  // v5.11: time is logged in Wrap Up, for each service string, so it isn't tracked here.
  if (k.needs.length) items.push({ id: 'outcomes', label: noOutcome.length ? 'Outcomes: ' + noOutcome.length + ' to go' : 'Outcomes', done: !noOutcome.length, to: noOutcome.length ? 'out-' + noOutcome[0].id : 'h-needs', required: true });
  items.push({ id: 'consent', label: 'Consent', done: i.consent === 'Yes', to: 'h-consent' });
  return items;
}

export function ProgressBar({ k, privacy }) {
  const items = progressOf(k);
  const left = items.filter((x) => x.required && !x.done).length;
  return (
    <div className="asc-sticky">
      <nav className="asc-progress" aria-label="Progress on this contact">
        <ol>
          {items.map((x) => (
            <li key={x.id}>
              <button type="button" className={'asc-prog' + (x.done ? ' is-done' : x.required ? ' is-todo' : '')} onClick={() => jumpTo(x.to)}>
                <Icon name={x.done ? 'checkSmall' : 'circle'} size={13} />{x.label}<span className="sr-only">{x.done ? ' (done)' : x.required ? ' (still needed)' : ' (optional)'}</span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className={left ? 'btn-outline is-small asc-prog-next' : 'btn-primary is-small asc-prog-next'} onClick={() => navigate({ page: 'contact', id: k.id, step: 'wrap-up' })}>
          {left ? left + ' left · Wrap Up' : 'Ready: Wrap Up'}<Icon name="arrowRight" size={14} />
        </button>
      </nav>
      {privacy}
    </div>
  );
}

// Three-column trial: the progress chips alone, for the bar that holds the step tabs. No "left" count: the chips show it.
export function ProgressChips({ k }) {
  const items = progressOf(k);
  return (
    <nav className="asc-progress x3-chips" aria-label="Progress on this contact">
      <ol>
        {items.map((x) => (
          <li key={x.id}>
            <button type="button" className={'asc-prog' + (x.done ? ' is-done' : x.required ? ' is-todo' : '')} onClick={() => jumpTo(x.to)}>
              <Icon name={x.done ? 'checkSmall' : 'circle'} size={13} />{x.label}<span className="sr-only">{x.done ? ' (done)' : x.required ? ' (still needed)' : ' (optional)'}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// The outcome, on the need's own card.
export function NeedOutcome({ k, n, edit, suggest }) {
  const s = suggest(n);
  const f = k.followUp;
  const set = (v) => edit({ needs: k.needs.map((x) => (x.id === n.id ? { ...x, outcome: v, outcomeAuto: false } : x)) }, { now: true });
  return (
    <div className="asc-need-outcome">
      <div className="field">
        <label htmlFor={'out-' + n.id}>Outcome for {n.name}</label>
        <select className="select" id={'out-' + n.id} value={n.outcome} aria-describedby={'out-why-' + n.id} onChange={(e) => set(e.target.value)}>
          <option value="">Choose an outcome</option>{OUTCOMES.map((o) => <option key={o}>{o}</option>)}
        </select>
      </div>
      <span className="asc-hint asc-suggested" id={'out-why-' + n.id}>
        {n.outcomeAuto && s ? <><Icon name="link" size={14} />From the help given: {s.why}</> : ''}
        {n.outcome === OPEN && (f.ok === 'Yes' && f.date ? ' Follow-up on ' + weekday(f.date) + ' ' + usDate(f.date) + '.' : ' Schedule a follow-up on Wrap Up if you need one.')}
      </span>
    </div>
  );
}

// Needs still open from earlier contacts, offered where needs are added.
export function CarryOver({ k, edit }) {
  const { history } = useContactHistory({ contactId: k.id });
  const open = history.openItems.filter((o) => o.kind === 'Open need' && o.need && !k.needs.some((n) => n.name === o.need));
  const seen = new Set();
  const list = open.filter((o) => (seen.has(o.need) ? false : seen.add(o.need)));
  if (!list.length || k.status !== 'open') return null;
  const add = (items) => { edit({ needs: k.needs.concat(items.map((o) => newNeed(o.need, o.urg || 'Routine'))) }, { now: true }); focusLater('h-needs'); };
  return (
    <div className="asc-continue" role="group" aria-labelledby="h-carry">
      <p id="h-carry"><strong>Still open from earlier</strong></p>
      <ul className="asc-carry">
        {list.map((o) => <li key={o.need}><span>{o.need}<small>{o.urg ? o.urg + ' · ' : ''}{o.ref ? o.ref : ''}</small></span><button type="button" className="btn-outline is-small" onClick={() => add([o])}><Icon name="plus" size={14} />Add to This Call</button></li>)}
      </ul>
      {list.length > 1 && <button type="button" className="btn-primary is-icon is-small" onClick={() => add(list)}><Icon name="history" />Continue Where We Left Off</button>}
    </div>
  );
}

// The client, in one line on Intake. Their full summary (history, open items) is in the panel beside the form.
export function ClientLine({ k }) {
  const c = k.client;
  if (!c) return null;
  const asc = c.asc;
  return (
    <div className="asc-client-line" id="h-summary" tabIndex={-1}>
      <span className="asc-avatar" aria-hidden="true">{initials(c)}</span>
      <div className="asc-client-line-id">
        <a className="link-btn" href={href({ page: 'client', id: c.id, sub: 'tab', tab: 'asc' })} target="_blank" rel="noopener noreferrer">{c.first} {c.last}<Icon name="external" size={14} /><span className="sr-only"> (opens their profile in a new tab)</span></a>
        <span>{dobText(c)} · MCI {c.mci}</span>
      </div>
      <AscStatus asc={asc} plain />
      {asc && asc.flags.length > 0 && <FlagChips flags={asc.flags} max={3} label={'Flags for ' + c.first} />}
    </div>
  );
}
