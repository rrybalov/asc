// The client summary, in the panel beside a contact (v5.1): their ASC status and flags, their last few events (each
// opening in a new tab, so the call isn't lost), and what's still open. Also the privacy reminder for third parties.
import React from 'react';
import { PanelH } from '../../ui/panelHeading.jsx';
import { Icon } from '../../ui/icons.jsx';
import { useClient, useSession } from '../../state/data.js';
import { useContactHistory } from '../../state/asc.js';
import { Loaded } from '../../ui/controls.jsx';
import { href } from '../../router.jsx';
import { usDate } from '../../data/asc.js';
import { AscStatus, FlagChips, StatusPill } from './parts.jsx';
import { AtAGlance } from './Outreach.jsx';

const newTab = (route) => href(route);

// In the panel beside the form during a contact (v5.1): the client at a glance, so the form is only the conversation.
export function ClientSummary({ k }) {
  const { client: c } = useClient(k.clientId);
  const { staffName } = useSession();
  const { query, history } = useContactHistory({ contactId: k.id });
  const s = k.client || c;
  if (!s) return null;
  const asc = (c && c.asc) || (k.client && k.client.asc) || null;
  const earlier = history.contacts.filter((x) => x.clientId === k.clientId);
  return (
    <section className="panel-section asc-panel-summary" aria-labelledby="p-summary-h">
      <div className="panel-title-row"><PanelH id="p-summary-h"><Icon name="user" size={20} />{s.first} {s.last}</PanelH></div>
      <div className="asc-panel-status"><AscStatus asc={asc} plain />{asc && <small>{asc.why}</small>}</div>
      {asc && asc.flags.length > 0 && <FlagChips flags={asc.flags} max={6} label={'Flags for ' + s.first} />}
      <Loaded query={query} what="their earlier events">{() => (earlier.length > 0 ? (
        <ul className="asc-summary-events is-panel" aria-label="Earlier events">
          {earlier.slice(0, 3).map((x) => {
            const refs = [...new Set(x.interactions.filter((i) => i.referral && i.referral.name).map((i) => i.referral.name))];
            return (
              <li key={x.id}>
                <span className="asc-summary-when">{usDate(x.startedAt)} · <a className="link-btn mono" href={href({ page: 'contact', id: x.id, step: x.status === 'open' ? 'intake' : 'wrap-up' })} target="_blank" rel="noopener noreferrer">{x.ref}<span className="sr-only"> (opens in a new tab)</span></a></span>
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
      ) : <p className="asc-hint">First time with ASC.</p>)}</Loaded>
      <AtAGlance clientId={k.clientId} contactId={k.id} openOnly />
    </section>
  );
}

// When someone other than the client is on the line (and isn't the guardian on file), a standing reminder.
export function PrivacyBanner({ k, guardianConfirmed, compact }) {
  const i = k.intake;
  const other = i.caller && i.caller !== 'The client';
  if (!other || guardianConfirmed) return null;
  return (
    <p className={'asc-privacy' + (compact ? ' is-compact' : '')} role="note">
      <Icon name="lock" size={18} />
      <span><strong>Don’t share client information with this caller.</strong> Take what they tell you. Give only general resources{i.consent === 'Yes' && i.consentBy === 'Client' ? '' : ' unless the client has consented'}.</span>
    </p>
  );
}

