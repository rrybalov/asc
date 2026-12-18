// Wrap Up (v5.1): a review, not more data entry. Each need with its outcome and the help given (all finished on
// Intake), follow-up, what goes in the summary note, anything that would stop the contact being reported, then close. Closing saves an automatic summary
// as a case note. A supervisor can later correct a closed contact. A call that ends early closes from the top bar.
import React, { useEffect, useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Table } from '../../ui/controls.jsx';
import { useApi, useData } from '../../state/store.jsx';
import { useSession } from '../../state/data.js';
import { useAscMutations } from '../../state/asc.js';
import { Link, navigate } from '../../router.jsx';
import { OUTCOMES, OPEN, suggestOutcome, reportingIssues, unitsFor, serviceCode, timeRows, timeByService, serviceLabel, minutesBetween, clockTime, usDate, plural, followUpPlan, weekday, shown } from '../../data/asc.js';
import { Badge, Section, StepHeading, useMountFocus, Options } from './parts.jsx';
import { Field } from '../../ui/controls.jsx';
import { EditClosed } from './Correction.jsx';
import { FollowUp, TimeLog } from './Interactions.jsx';
import { jumpTo } from './Flow.jsx';
import { missingFor, URGENT_DESTINATIONS, URGENT_HOWS } from '../../data/asc.js';
import { StartButtons } from './Start.jsx';

// Goes to a step and puts focus on the section that needs attention.
export function goFix(k, step, anchor) {
  navigate({ page: 'contact', id: k.id, step }, { focus: false });
  if (anchor) setTimeout(() => jumpTo(anchor), 80);
}

const STATE_SPEC = { grid: 'minmax(120px,1.2fr) minmax(90px,1fr) 100px 90px 70px minmax(120px,1fr)', min: 640 };

// Everything that needs a look before closing, in one list. v5.2: nothing stops closing. `gap` is something the
// contact will be marked "Closed incomplete" without; `error` stops state reporting; `warn` is a reminder.
export function wrapIssues(k) {
  const out = [];
  const unset = k.needs.filter((n) => !n.outcome);
  if (k.channel === 'phone' && !k.logId) out.push({ id: 'logid', step: 'wrap-up', anchor: 'asc-logid', kind: 'gap', title: 'No Call Log ID.', text: 'Type it in at the top. You can also add it after closing.' });
  if (k.channel === 'person' && !String(k.site || '').trim()) out.push({ id: 'site', step: 'wrap-up', anchor: 'asc-site', kind: 'gap', title: 'No provider for this in-person contact.', text: 'Type where you met them at the top. You can also add it after closing.' });
  if (!k.needs.length) out.push({ id: 'needs', step: 'intake', anchor: 'h-needs', kind: 'gap', title: 'No needs.', text: 'Add what they called about on Contact Content.' });
  if (unset.length) out.push({ id: 'outcomes', step: 'intake', anchor: 'out-' + unset[0].id, kind: 'gap', title: 'No outcome for ' + unset.map((n) => n.name).join(', ') + '.', text: 'If you close now, ' + (unset.length === 1 ? 'it’s' : 'they’re') + ' kept open.' });
  if (k.clientId) reportingIssues(k).forEach((i) => out.push({ ...i, kind: 'error' }));
  // v5.13: a follow-up is optional, so not having one isn't flagged.
  if (k.intake.consent !== 'Yes') {
    const referred = k.interactions.some((x) => x.referral && x.referral.name);
    out.push({ id: 'consent', step: 'intake', anchor: 'h-consent', kind: 'warn', title: 'Consent to share information not captured.', text: referred ? 'They were referred to a provider. Capture consent, or don’t share their details.' : 'Capture it on Contact Content if they agree.' });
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
          <Table label="What goes to the state" spec={STATE_SPEC} empty="No time logged yet."
            head={['Client', 'Service code', 'Date', 'Unit type', 'Units', 'Place'].map((h) => <div className="th" role="columnheader" key={h}>{h}</div>)}>
            {timeByService(k).map((x) => {
              const u = unitsFor(x.min);
              return (
                <div className="tr is-row is-ruled" role="row" key={x.id}>
                  <div className="td" role="cell">{k.client.first} {k.client.last}</div>
                  <div className="td mono" role="cell">{serviceCode(x.service).replace(/[[\]]/g, '')}</div>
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

// v5.17: a cancelled contact is a read-only record of the cancel; it isn't counted anywhere.
function Cancelled({ k }) {
  const head = useMountFocus();
  const { staffName } = useSession();
  return (
    <div className="view asc-view">
      <StepHeading>Wrap Up</StepHeading>
      <div className="success asc-closed is-abandoned" role="status">
        <Icon name="x" size={44} />
        <strong tabIndex={-1} ref={head}>Contact cancelled</strong>
        <span>{usDate(k.cancelled ? k.cancelled.at : k.endedAt)}, {clockTime(k.cancelled ? k.cancelled.at : k.endedAt)}{k.cancelled && k.cancelled.by ? ', by ' + staffName(k.cancelled.by) : ''}</span>
      </div>
      <ul className="asc-summary">
        <li><Icon name="info" size={14} />Kept as a record. Not counted in ASC or state reports, and nothing on it can be changed.</li>
        {k.logId ? <li><Icon name="phone" size={14} />Call Log ID {k.logId}</li> : <li><Icon name="phone" size={14} />No Call Log ID.</li>}
      </ul>
      <div className="asc-inline-row is-center">
        <StartButtons exclude={k.id} label="Start the next contact" />
      </div>
      <div className="asc-inline-row is-center">
        <Link className="btn-text" to="#asc">Contacts</Link>
      </div>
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
        <span>{usDate(k.startedAt)}, {clockTime(k.startedAt)}</span>
      </div>
      <ul className="asc-summary">
        {k.abandoned && k.abandoned.note && <li><Icon name="notes" size={14} />{k.abandoned.note}</li>}
        {k.abandoned && k.abandoned.callback && <li><Icon name="bell" size={14} />Callback reminder in action items for today.</li>}
        {k.incomplete.length > 0 && <li className="is-warn"><Icon name="alert" size={14} /><span><strong>Closed incomplete.</strong> Missing: {k.incomplete.join('; ')}.{k.channel === 'phone' && !k.logId ? ' Add the Call Log ID at the top.' : ''}</span></li>}
        {k.channel === 'phone' && !k.logId && !k.incomplete.length && <li className="is-warn"><Icon name="alert" size={14} />No Call Log ID. Add it at the top.</li>}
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
        <Link className="btn-outline" to="#asc/next"><Icon name="list" />Back to Action Items</Link>
        <Link className="btn-text" to="#asc">Contacts</Link>
      </div>
    </div>
  );
}

// v5.17: a crisis transfer recorded from Urgent Routing, checked and changed here before closing.
function Transfer({ k, edit }) {
  const u = k.urgent;
  const set = (patch, now = true) => edit({ urgent: { ...u, ...patch } }, { now });
  return (
    <Section id="h-transfer" title="Crisis transfer" icon="alert" className="asc-transfer"
      aside={<button type="button" className="btn-text is-small" onClick={() => edit({ urgent: null }, { now: true })}>Not a Transfer</button>}>
      <div>
        <p className="field-label" id="t-dest">Where they went</p>
        <Options labelId="t-dest" value={u.dest} options={URGENT_DESTINATIONS.map((d) => d.label)} required onChange={(v) => set({ dest: v })} />
      </div>
      <div className="form-grid is-2">
        <div className="field"><label htmlFor="t-how">How</label><select className="select" id="t-how" value={u.how} onChange={(e) => set({ how: e.target.value })}>{URGENT_HOWS.map((h) => <option key={h}>{h}</option>)}</select></div>
        <div className="field"><span className="field-label">When</span><p className="asc-when-at">{u.at ? clockTime(u.at) + ', ' + usDate(u.at) : 'Now'}</p></div>
        <Field id="t-note" label="What happened (optional)" value={u.note} onChange={(v) => set({ note: v }, false)} textarea wide />
      </div>
    </Section>
  );
}

export function WrapUpStep({ k, edit, flush }) {
  const { closeContact } = useAscMutations();
  const { toast } = useApi();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const { staffName } = useSession();
  if (k.status === 'cancelled') return <Cancelled k={k} />;
  if (k.status === 'closed' && !k.correction) return <Closed k={k} />;

  const issues = wrapIssues(k);
  const gaps = issues.filter((i) => i.kind === 'gap');
  // v5.2: closing is never blocked. What's missing is listed above and the contact is marked Closed incomplete.
  const close = () => {
    setTried(true);
    setBusy(true);
    flush().then(() => closeContact(k, {})).then(() => { toast('Contact ' + k.ref + (k.urgent ? ' closed as a transfer to ' + shown(k.urgent.dest) : '') + (gaps.length ? (k.urgent ? ', incomplete' : ' closed incomplete') : (k.urgent ? '' : ' closed'))); setBusy(false); }, () => setBusy(false));
  };
  const fix = (i) => goFix(k, i.step, i.anchor);

  return (
    <div className="view asc-view">
      <StepHeading>Wrap Up</StepHeading>
      {k.urgent && <Transfer k={k} edit={edit} />}
      {/* v5.13: schedule a follow-up or don't; anonymous contacts too (the item stays on the contact). */}
      <FollowUp k={k} edit={edit} />
      <Section id="h-wneeds" title="Review" icon="layers" hint="Everything was entered on Contact Content. Check it here; Change takes you to the need.">
        {k.needs.length ? (
          <ul className="asc-review">
            {k.needs.map((n) => {
              const help = k.interactions.filter((x) => x.need === n.name || (k.needs.length === 1 && !k.needs.some((m) => m.name === x.need)));
              const bad = tried && !n.outcome;
              return (
                <li key={n.id} className={bad || !n.outcome || help.some((x) => missingFor(x).length) ? 'is-incomplete' : ''}>
                  <div className="asc-review-head">
                    <strong>{n.name}</strong><Badge urg={n.urg} />
                    <span className={'asc-review-out' + (n.outcome ? '' : ' is-missing')}>{n.outcome || 'No outcome yet'}</span>
                    <button type="button" className="btn-text is-small" onClick={() => goFix(k, 'intake', 'out-' + n.id)}>Change<span className="sr-only"> {n.name}</span></button>
                  </div>
                  {help.length ? (
                    <ul className="asc-review-help">
                      {help.map((x) => {
                        const miss = missingFor(x);
                        return <li key={x.id} className={miss.length ? 'is-missing' : ''}>{x.what || 'No description'}{x.referral && x.referral.name ? ' · referred to ' + x.referral.name : ''}<span>{miss.length ? 'Missing ' + miss.join(', ') : serviceLabel(shown(x.type), x.subtype)}</span></li>;
                      })}
                    </ul>
                  ) : <p className="asc-hint">No help logged for this need.</p>}
                </li>
              );
            })}
          </ul>
        ) : <p className={'asc-empty' + (tried ? ' is-error' : '')} tabIndex={-1}>No needs yet. <Link className="link-btn" to={{ page: 'contact', id: k.id, step: 'intake' }}>Add One on Contact Content</Link></p>}
      </Section>

      {/* v5.11: time is logged here, once for each service string, not on each piece of help */}
      <TimeLog k={k} edit={edit} />

      <Section id="h-check" title="Before you close" icon="database">
        <ul className="asc-checks">
          {issues.map((i) => <li key={i.id} className={i.kind === 'warn' ? 'is-warn' : 'is-error'}><Icon name="alert" size={16} /><span><strong>{i.title}</strong> {i.text}</span><button type="button" className="btn-outline is-small" onClick={() => fix(i)}>{i.step === 'wrap-up' ? 'Show Me' : 'Go to Contact Content'}</button></li>)}
          {!issues.some((i) => i.kind !== 'warn') && <li className="is-good"><Icon name="check" size={16} /><span>{k.clientId ? 'Ready for state reporting.' : k.identity === 'unverified' ? 'Counted in ASC reports. Sent to the state once verified.' : 'Anonymous. Counted in ASC reports. Reference number ' + k.ref + '.'}</span></li>}
        </ul>
        {k.clientId && timeRows(k).length > 0 && <StateTable k={k} />}
        {/* v5.15: no summary note preview; closing still saves it as a case note */}
      </Section>

      {!k.correction && (
        <div className="asc-foot">
          {gaps.length ? <p className="asc-gaps is-error" id="asc-gaps"><Icon name="alert" size={16} /><span>{plural(gaps.length, 'thing is', 'things are')} missing (see above). You can still close: the contact is marked <strong>Closed incomplete</strong> until they’re added.</span></p> : <span />}
          <button type="button" className={'btn-primary' + (k.urgent ? ' is-danger' : '')} onClick={close} disabled={busy} aria-describedby={gaps.length ? 'asc-gaps' : undefined}>{k.urgent ? 'Close as Transfer' : 'Close Contact'}</button>
        </div>
      )}
    </div>
  );
}
