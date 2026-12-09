// Wrap Up (v5): the state's logging for each piece of help from Intake, an outcome for each need, follow-up and the
// on-site steps, anything that would stop the contact being reported, then close. Closing saves an automatic summary
// as a case note. A supervisor can later correct a closed contact. A call that ends early closes from the top bar.
import React, { useEffect, useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Table } from '../../ui/controls.jsx';
import { useApi, useData } from '../../state/store.jsx';
import { useSession } from '../../state/data.js';
import { useAscMutations } from '../../state/asc.js';
import { Link, navigate } from '../../router.jsx';
import { OUTCOMES, OPEN, suggestOutcome, reportingIssues, unitsFor, serviceCode, minutesBetween, clockTime, usDate, plural, followUpPlan, weekday, shown } from '../../data/asc.js';
import { Badge, Section, StepHeading, useMountFocus } from './parts.jsx';
import { EditClosed } from './Correction.jsx';
import { StateLog, FollowUp, OnSite } from './Interactions.jsx';
import { StartButtons } from './Start.jsx';

// Goes to a step and puts focus on the section that needs attention.
export function goFix(k, step, anchor) {
  navigate({ page: 'contact', id: k.id, step }, { focus: false });
  if (anchor) setTimeout(() => { const el = document.getElementById(anchor); if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); } }, 60);
}

const STATE_SPEC = { grid: 'minmax(120px,1.2fr) minmax(90px,1fr) 100px 90px 70px minmax(120px,1fr)', min: 640 };

// Everything that needs a look before closing, in one list. Errors stop state reporting; warnings don't.
// `block` stops closing; `error` stops state reporting; `warn` is a reminder.
export function wrapIssues(k) {
  const out = [];
  if (k.channel === 'phone' && !k.logId) out.push({ id: 'logid', step: 'intake', anchor: 'asc-logid', kind: 'block', title: 'No Call Log ID.', text: 'Every call needs the ID from the phone system before it closes.' });
  if (k.clientId) reportingIssues(k).forEach((i) => out.push({ ...i, kind: 'error' }));
  if (k.clientId && !k.followUp.ok) out.push({ id: 'follow', step: 'wrap-up', anchor: 'h-follow', kind: 'warn', title: 'Follow-up not asked.', text: 'Nothing is scheduled until they say it’s OK.' });
  if (k.intake.consent !== 'Yes') {
    const referred = k.interactions.some((x) => x.referral && x.referral.name);
    out.push({ id: 'consent', step: 'intake', anchor: 'h-consent', kind: 'warn', title: 'Consent to share information not captured.', text: referred ? 'They were referred to a provider. Capture consent, or don’t share their details.' : 'Capture it on Intake if they agree.' });
  }
  if (k.clientId && k.intake.optIn !== 'Yes' && !(k.client && k.client.asc && k.client.asc.optInAt)) out.push({ id: 'optin', step: 'intake', anchor: 'h-consent', kind: 'warn', title: 'Not opted in to ASC.', text: (k.client ? k.client.first : 'They') + ' stays Unconfirmed until they opt in.' });
  return out;
}

function StateTable({ k }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="asc-sent">
      <button type="button" className="btn-text is-icon" aria-expanded={open} aria-controls={open ? 'asc-sent' : undefined} onClick={() => setOpen(!open)}><Icon name="chevronDown" size={16} className={'chev' + (open ? ' is-open' : '')} />{open ? 'Hide What’s Sent' : 'Show What’s Sent'}</button>
      {open && (
        <div id="asc-sent">
          <Table label="What goes to the state" spec={STATE_SPEC} empty="No interactions yet."
            head={['Client', 'Service code', 'Date', 'Unit type', 'Units', 'Place'].map((h) => <div className="th" role="columnheader" key={h}>{h}</div>)}>
            {k.interactions.map((x) => {
              const u = unitsFor(x.min);
              return (
                <div className="tr is-row is-ruled" role="row" key={x.id}>
                  <div className="td" role="cell">{k.client.first} {k.client.last}</div>
                  <div className="td mono" role="cell">{serviceCode(x.type).replace(/[[\]]/g, '')}</div>
                  <div className="td" role="cell">{usDate(k.startedAt)}</div>
                  <div className="td" role="cell">15 min</div>
                  <div className={'td' + (u ? '' : ' is-missing')} role="cell">{u || 'Missing'}</div>
                  <div className={'td' + (x.place ? '' : ' is-missing')} role="cell">{x.place ? shown(x.place) : 'Missing'}</div>
                </div>
              );
            })}
          </Table>
        </div>
      )}
    </div>
  );
}

function Closed({ k }) {
  const head = useMountFocus();
  const { staffName } = useSession();
  const issues = k.clientId ? reportingIssues(k) : [];
  const report = !k.clientId ? (k.identity === 'unverified' ? 'Counted in ASC reports. Sent to the state once verified.' : 'Anonymous. Counted in ASC reports.')
    : issues.length ? 'Not ready for state reporting: ' + issues.map((i) => i.title.replace(/\.$/, '').toLowerCase()).join(', ') + '.' : 'Ready for state reporting.';

  return (
    <div className="view asc-view">
      <StepHeading>Wrap Up</StepHeading>
      <div className={'success asc-closed' + (k.abandoned ? ' is-abandoned' : '')} role="status">
        <Icon name={k.abandoned ? 'phone' : 'check'} size={44} />
        <strong tabIndex={-1} ref={head}>{k.closedKind === 'urgent' ? 'Closed: sent to crisis' : k.abandoned ? 'Ended early: ' + k.abandoned.reason.toLowerCase() : 'Contact closed'}</strong>
        <span>{usDate(k.startedAt)}, {clockTime(k.startedAt)}–{clockTime(k.endedAt)} · {minutesBetween(k.startedAt, k.endedAt)} min</span>
      </div>
      <ul className="asc-summary">
        {k.abandoned && k.abandoned.note && <li><Icon name="notes" size={14} />{k.abandoned.note}</li>}
        {k.abandoned && k.abandoned.callback && <li><Icon name="bell" size={14} />Callback reminder in action items for today.</li>}
        {k.channel === 'phone' && !k.logId && <li className="is-warn"><Icon name="alert" size={14} />No Call Log ID. Add it on Intake.</li>}
        {k.summarized && <li><Icon name="notes" size={14} />Summary saved as a case note{k.clientId ? ' on ' + k.client.first + '’s record' : ''}.</li>}
        <li className={issues.length ? 'is-warn' : ''}><Icon name={issues.length ? 'alert' : 'checkSmall'} size={14} />{report}</li>
      </ul>
      {k.corrections.length > 0 && (
        <section className="asc-corrections" aria-labelledby="h-corr">
          <h3 className="field-label" id="h-corr">Corrections</h3>
          <ul>{k.corrections.map((c) => <li key={c.at}>{usDate(c.at)}, {staffName(c.by)}: “{c.reason}”. Changed {c.changed.length ? c.changed.join(', ') : 'nothing'}.</li>)}</ul>
        </section>
      )}
      <div className="asc-inline-row is-center">
        <StartButtons exclude={k.id} label="Start the next contact" />
      </div>
      <div className="asc-inline-row is-center">
        <EditClosed k={k} compact />
        <Link className="btn-text" to="#asc">Back to Contacts</Link>
      </div>
    </div>
  );
}

export function WrapUpStep({ k, edit, flush }) {
  const { closeContact } = useAscMutations();
  const { toast } = useApi();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const { actions } = useData();
  const live = k.status === 'open' && !k.correction;
  // Each need's outcome starts as what its interactions point to, and follows them until the coordinator picks one.
  const isOpenAction = (id) => { const a = k.clientId ? actions[id] : k.actions.find((x) => x.id === id); return !!a && !a.done; };
  const suggested = {};
  k.needs.forEach((n) => { suggested[n.id] = suggestOutcome(k, n, isOpenAction); });
  const auto = live ? k.needs.map((n) => {
    if (n.outcomeAuto === false || (n.outcome && !n.outcomeAuto)) return n; // the coordinator's choice stands
    const s = suggested[n.id];
    return s ? { ...n, outcome: s.outcome, outcomeAuto: true } : n.outcomeAuto ? { ...n, outcome: '', outcomeAuto: null } : n;
  }) : k.needs;
  const changed = auto.some((n, i) => n !== k.needs[i] && (n.outcome !== k.needs[i].outcome || n.outcomeAuto !== k.needs[i].outcomeAuto));
  useEffect(() => { if (changed) edit({ needs: auto }, { now: true }); }, [changed, auto.map((n) => n.outcome).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  if (k.status === 'closed' && !k.correction) return <Closed k={k} />;

  const unset = k.needs.filter((n) => !n.outcome);
  const setOutcome = (n, v) => edit({ needs: k.needs.map((x) => (x.id === n.id ? { ...x, outcome: v, outcomeAuto: false } : x)) }, { now: true });
  const blocked = k.channel === 'phone' && !k.logId;
  const close = () => {
    setTried(true);
    if (blocked) { const el = document.getElementById('h-check'); if (el) el.focus(); return; }
    if (!k.needs.length || unset.length) { const el = document.getElementById(unset.length ? 'out-' + unset[0].id : 'h-wneeds'); if (el) el.focus(); return; }
    setBusy(true);
    flush().then(() => closeContact(k, {})).then(() => { toast('Contact ' + k.ref + ' closed'); setBusy(false); }, () => setBusy(false));
  };
  const plan = k.clientId && k.followUp.ok === 'Yes' ? followUpPlan(k, '') : null;
  const issues = wrapIssues(k);
  const fix = (i) => goFix(k, i.step, i.anchor);

  return (
    <div className="view asc-view">
      <StepHeading>Wrap Up</StepHeading>
      <StateLog k={k} edit={edit} />
      <Section id="h-wneeds" title="Outcomes" icon="layers" hint="Each outcome is filled in from the help given. Check it, and change it if that's not how it ended.">
        {k.needs.length ? (
          <ul className="asc-outcomes">
            {k.needs.map((n) => {
              const bad = tried && !n.outcome;
              return (
                <li key={n.id} className={bad ? 'is-error' : ''}>
                  <div className="asc-outcome-name"><strong>{n.name}</strong><Badge urg={n.urg} /></div>
                  <div className="field">
                    <label htmlFor={'out-' + n.id}>Outcome</label>
                    <select className="select" id={'out-' + n.id} value={n.outcome} aria-invalid={bad} aria-describedby={bad ? 'out-err-' + n.id : n.outcomeAuto && suggested[n.id] ? 'out-why-' + n.id : undefined} onChange={(e) => setOutcome(n, e.target.value)}>
                      <option value="">Choose an outcome</option>{OUTCOMES.map((o) => <option key={o}>{o}</option>)}
                    </select>
                    {bad && <span className="field-error" id={'out-err-' + n.id}>Choose an outcome.</span>}
                    {n.outcomeAuto && suggested[n.id] && <span className="asc-hint is-icon asc-suggested" id={'out-why-' + n.id}><Icon name="link" size={14} />Filled in from the help given: {suggested[n.id].why}</span>}
                    {!n.outcome && !suggested[n.id] && !bad && <span className="asc-hint">No help logged for this need, so choose one.</span>}
                    {n.outcome === OPEN && <span className="asc-hint">{plan ? '7-day follow-up on ' + weekday(plan[0].due) + ' ' + usDate(plan[0].due) + '.' : k.clientId ? 'No follow-up scheduled yet.' : 'Stays open for their next contact.'}</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className={'asc-empty' + (tried ? ' is-error' : '')} tabIndex={-1}>No needs yet. <Link className="link-btn" to={{ page: 'contact', id: k.id, step: 'intake' }}>Add One on Intake</Link></p>}
      </Section>

      {k.clientId ? <FollowUp k={k} edit={edit} /> : (
        <p className="notice"><Icon name="calendar" size={18} /><span>Follow-ups can be scheduled once the person is on a client record.</span></p>
      )}
      {k.channel === 'person' && <OnSite k={k} edit={edit} />}

      <Section id="h-check" title="Before you close" icon="database">
        <ul className="asc-checks">
          {issues.map((i) => <li key={i.id} className={i.kind === 'warn' ? 'is-warn' : 'is-error'}><Icon name="alert" size={16} /><span><strong>{i.title}</strong> {i.text}</span><button type="button" className="btn-outline is-small" onClick={() => fix(i)}>{i.step === 'wrap-up' ? 'Show Me' : 'Go to Intake'}</button></li>)}
          {!issues.some((i) => i.kind !== 'warn') && <li className="is-good"><Icon name="check" size={16} /><span>{k.clientId ? 'Ready for state reporting.' : k.identity === 'unverified' ? 'Counted in ASC reports. Sent to the state once verified.' : 'Anonymous. Counted in ASC reports. Reference number ' + k.ref + '.'}</span></li>}
        </ul>
        {k.clientId && k.interactions.length > 0 && <StateTable k={k} />}
      </Section>

      {!k.correction && (
        <div className="asc-foot">
          {tried && blocked ? <p className="asc-gaps is-error" role="alert"><Icon name="alert" size={16} />Add the Call Log ID on Intake before closing.</p>
            : tried && (unset.length || !k.needs.length) ? <p className="asc-gaps is-error" role="alert"><Icon name="alert" size={16} />{k.needs.length ? 'Choose an outcome for ' + plural(unset.length, 'need', 'needs') + ' before closing.' : 'Add a need before closing.'}</p> : <span />}
          <button type="button" className="btn-primary" onClick={close} disabled={busy}>Close Contact</button>
        </div>
      )}
    </div>
  );
}
