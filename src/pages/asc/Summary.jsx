// The client summary on Intake, once the person is on the contact: who they are (their name opens their profile in
// a new tab, so the call isn't lost), their ASC status and flags, their last few events, and what's still open.
// "Continue Where We Left Off" brings the needs still open from earlier events into this one.
import React from 'react';
import { Icon } from '../../ui/icons.jsx';
import { useApi } from '../../state/store.jsx';
import { useClient, useSession } from '../../state/data.js';
import { useContactHistory } from '../../state/asc.js';
import { Loaded } from '../../ui/controls.jsx';
import { href } from '../../router.jsx';
import { dobText } from '../../lib.js';
import { usDate } from '../../data/asc.js';
import { AscStatus, FlagChips, StatusPill, initials, focusLater } from './parts.jsx';
import { AtAGlance } from './Outreach.jsx';
import { newNeed } from './Intake.jsx';

const newTab = (route) => href(route);

export function ClientSummary({ k, edit, open }) {
  const { client: c } = useClient(k.clientId);
  const { staffName } = useSession();
  const { toast } = useApi();
  const { query, history } = useContactHistory({ contactId: k.id });
  const s = k.client || c;
  if (!s) return null;
  const asc = (c && c.asc) || (k.client && k.client.asc) || null;
  const earlier = history.contacts.filter((x) => x.clientId === k.clientId);
  const openNeeds = history.openItems.filter((o) => o.kind === 'Open need' && !k.needs.some((n) => n.name === o.need));
  const carry = () => {
    const added = openNeeds.map((o) => newNeed(o.need, o.urg || 'Routine'));
    edit({ needs: k.needs.concat(added) }, { now: true });
    toast(added.length === 1 ? added[0].name + ' added from ' + openNeeds[0].ref : added.length + ' open needs added from earlier events');
    focusLater('h-needs');
  };
  return (
    <section className="asc-summary-card" aria-labelledby="h-summary">
      <div className="asc-summary-top">
        <span className="asc-avatar" aria-hidden="true">{initials(s)}</span>
        <div className="asc-summary-id">
          <h3 id="h-summary" tabIndex={-1}>
            <a className="link-btn" href={newTab({ page: 'client', id: s.id, sub: 'tab', tab: 'asc' })} target="_blank" rel="noopener noreferrer">
              {s.first} {s.last}<Icon name="external" size={14} /><span className="sr-only"> (opens their profile in a new tab)</span>
            </a>
          </h3>
          <span>{dobText(s)} · MCI {s.mci}</span>
        </div>
        <div className="asc-summary-status"><AscStatus asc={asc} plain />{asc && <small>{asc.why}</small>}</div>
      </div>
      {asc && asc.flags.length > 0 && <div className="asc-summary-flags"><span className="field-label">Flags</span><FlagChips flags={asc.flags} max={6} label={'Flags for ' + s.first} /></div>}
      <Loaded query={query} what="their earlier events">{() => (
        <>
          {earlier.length > 0 ? (
            <ul className="asc-summary-events" aria-label="Earlier events">
              {earlier.slice(0, 3).map((x) => {
                const refs = [...new Set(x.interactions.filter((i) => i.referral && i.referral.name).map((i) => i.referral.name))];
                return (
                  <li key={x.id}>
                    <span className="asc-summary-when">{usDate(x.startedAt)}</span>
                    <a className="link-btn mono" href={newTab({ page: 'contact', id: x.id, step: x.status === 'open' ? 'intake' : 'wrap-up' })} target="_blank" rel="noopener noreferrer">{x.ref}<span className="sr-only"> (opens in a new tab)</span></a>
                    <StatusPill k={x} />
                    <span className="asc-summary-what">
                      {x.needs.length ? x.needs.map((n) => n.name + ': ' + (n.resolvedAt ? 'resolved' : (n.outcome || 'no outcome').toLowerCase())).join('; ') : 'No needs recorded'}
                      {refs.length > 0 && <small>Referred to {refs.join(', ')}</small>}
                      <small>{staffName(x.staff)}{x.direction === 'out' ? ' · outreach' : ''}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="asc-hint">{k.identifiedIn === 'profile' || earlier.length ? '' : 'First time with ASC.'}</p>}
          {open && openNeeds.length > 0 && (
            <div className="asc-continue">
              <p><strong>Still open from earlier:</strong> {openNeeds.map((o) => o.need).join(', ')}.</p>
              <button type="button" className="btn-primary is-icon" onClick={carry}><Icon name="history" />Continue Where We Left Off</button>
            </div>
          )}
        </>
      )}</Loaded>
      <AtAGlance clientId={k.clientId} contactId={k.id} openOnly />
    </section>
  );
}

// When someone other than the client is on the line (and isn't the guardian on file), a standing reminder.
export function PrivacyBanner({ k, guardianConfirmed }) {
  const i = k.intake;
  const other = i.caller && i.caller !== 'The client';
  if (!other || guardianConfirmed) return null;
  return (
    <p className="asc-privacy" role="note">
      <Icon name="lock" size={18} />
      <span><strong>Don’t share client information with this caller.</strong> Take what they tell you. Give only general resources{i.consent === 'Yes' && i.consentBy === 'Client' ? '' : ' unless the client has consented'}.</span>
    </p>
  );
}

