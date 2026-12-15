// v5.4: peek before you open. A side sheet with what you'd look for first about a client or a contact, opened
// from a row's actions, so you keep your place in the list. Open takes you to the full page.
import React from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Modal } from '../../ui/controls.jsx';
import { useClient, useSession } from '../../state/data.js';
import { useContact, useContactHistory } from '../../state/asc.js';
import { Link } from '../../router.jsx';
import { usDate, clockTime, plural } from '../../data/asc.js';
import { AscStatus, FlagChips, StatusPill, Badge, channelLabel, personLabel } from './parts.jsx';
import { useStartContact } from './Start.jsx';

export function PeekModal({ clientId, contactId, onClose }) {
  return contactId ? <ContactPeek id={contactId} onClose={onClose} /> : <ClientPeek id={clientId} onClose={onClose} />;
}

function ClientPeek({ id, onClose }) {
  const { client: c } = useClient(id);
  const { query, history } = useContactHistory({ clientId: id });
  const start = useStartContact(id);
  const go = (channel) => { onClose(); start(channel); };
  if (!c) return <Modal id="peek" title="Client" icon="user" sheet onClose={onClose}><div className="skeleton"><span className="sk-line" style={{ width: '70%' }} /><span className="sk-line" style={{ width: '50%' }} /></div></Modal>;
  const a = c.asc;
  return (
    <Modal id="peek" title={c.first + ' ' + c.last} icon="user" sheet onClose={onClose}>
      <div className="peek">
        <p className="peek-meta">MCI {c.mci}{c.dob ? ' · Born ' + c.dob : ''}</p>
        {a ? (
          <section className="peek-sec" aria-labelledby="pk-status">
            <h3 className="peek-h" id="pk-status">ASC status</h3>
            <p className="peek-line"><AscStatus asc={a} /><span>{a.why}</span></p>
            {a.flags.length > 0 && <FlagChips flags={a.flags} max={6} label={'Flags for ' + c.first} />}
          </section>
        ) : <p className="asc-hint">Not in ASC yet. A contact enrolls them.</p>}
        <section className="peek-sec" aria-labelledby="pk-open">
          <h3 className="peek-h" id="pk-open">Still open</h3>
          {!query.ready ? <div className="skeleton"><span className="sk-line" style={{ width: '80%' }} /></div>
            : history.openItems.length ? <ul className="peek-list">{history.openItems.slice(0, 5).map((o, i) => <li key={i}><strong>{o.text}</strong><span>{o.meta || o.kind}</span></li>)}</ul>
              : <p className="asc-hint">Nothing open. Every need has an outcome and every action item is done.</p>}
        </section>
        <section className="peek-sec" aria-labelledby="pk-recent">
          <h3 className="peek-h" id="pk-recent">Recent contacts</h3>
          {query.ready && history.contacts.length ? (
            <ul className="peek-list">
              {history.contacts.slice(0, 3).map((x) => (
                <li key={x.id}><span className="peek-row"><Link className="link-btn mono" to={{ page: 'contact', id: x.id, step: x.status === 'open' ? 'intake' : 'wrap-up' }}>{x.ref}</Link><StatusPill k={x} /></span>
                  <span>{usDate(x.startedAt)} · {x.staffName}{x.needs.length ? ' · ' + x.needs.map((n) => n.name).join(', ') : ''}</span></li>
              ))}
            </ul>
          ) : query.ready ? <p className="asc-hint">No contacts yet.</p> : null}
        </section>
        <div className="peek-foot">
          <button type="button" className="btn-outline" onClick={() => go('person')}><Icon name="door" size={16} />In Person</button>
          <button type="button" className="btn-outline" onClick={() => go('phone')}><Icon name="phone" size={16} />Call</button>
          <Link className="btn-primary is-icon" to={{ page: 'client', id, sub: 'tab', tab: a ? 'asc' : 'overview' }}>Open Profile<Icon name="arrowRight" size={16} /></Link>
        </div>
      </div>
    </Modal>
  );
}

function ContactPeek({ id, onClose }) {
  const { contact: k } = useContact(id);
  const { staffName } = useSession();
  if (!k) return <Modal id="peek" title="Contact" icon="headset" sheet onClose={onClose}><div className="skeleton"><span className="sk-line" style={{ width: '70%' }} /><span className="sk-line" style={{ width: '50%' }} /></div></Modal>;
  const who = k.client ? k.client.first + ' ' + k.client.last : personLabel(k);
  const min = k.interactions.reduce((t, x) => t + (Number(x.min) || 0), 0);
  return (
    <Modal id="peek" title={k.ref} icon="headset" sheet onClose={onClose}>
      <div className="peek">
        <p className="peek-line"><StatusPill k={k} /><span>{channelLabel(k.channel)} with {who}</span></p>
        <p className="peek-meta">{usDate(k.startedAt)}, {clockTime(k.startedAt)}{k.endedAt ? '–' + clockTime(k.endedAt) : ''} · {staffName(k.staff)}{k.logId ? ' · ' + (k.channel === 'person' ? 'Visit ' : 'Call Log ') + k.logId : ''}</p>
        {k.incomplete.length > 0 && <p className="notice is-warn"><Icon name="alert" size={16} /><span><strong>Closed incomplete.</strong> Missing: {k.incomplete.join('; ')}.</span></p>}
        <section className="peek-sec" aria-labelledby="pk-needs">
          <h3 className="peek-h" id="pk-needs">Needs {k.interactions.length > 0 && <span className="asc-muted">· {plural(k.interactions.length, 'piece of help', 'pieces of help')}{min ? ', ' + min + ' min' : ''}</span>}</h3>
          {k.needs.length ? (
            <ul className="peek-list">
              {k.needs.map((n) => {
                const help = k.interactions.filter((x) => x.need === n.name);
                return <li key={n.id}><span className="peek-row"><strong>{n.name}</strong><Badge urg={n.urg} /><span className="peek-out">{n.outcome || 'No outcome yet'}</span></span>{help.length > 0 && <span>{help.map((x) => x.what).filter(Boolean).join(' · ')}</span>}</li>;
              })}
            </ul>
          ) : <p className="asc-hint">No needs recorded.</p>}
        </section>
        {k.intake.story && (
          <section className="peek-sec" aria-labelledby="pk-story">
            <h3 className="peek-h" id="pk-story">In their words</h3>
            <p className="peek-story">{k.intake.story}</p>
          </section>
        )}
        <div className="peek-foot">
          {k.clientId && <Link className="btn-outline" to={{ page: 'client', id: k.clientId, sub: 'tab', tab: 'asc' }}>Client Profile</Link>}
          <Link className="btn-primary is-icon" to={{ page: 'contact', id: k.id, step: k.status === 'open' ? 'intake' : 'wrap-up' }}>{k.status === 'open' ? 'Continue' : 'Open Contact'}<Icon name="arrowRight" size={16} /></Link>
        </div>
      </div>
    </Modal>
  );
}
