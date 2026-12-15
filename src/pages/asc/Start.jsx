// Starting a contact, from anywhere: the hub's pages, a client's profile (starting with that client) and the contact
// page itself. If you already have a contact in progress, a link back to it sits beside the buttons, so a second
// call doesn't start while the first is still open by mistake.
import React, { useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { useSession } from '../../state/data.js';
import { useContacts, useAscMutations } from '../../state/asc.js';
import { Link, navigate } from '../../router.jsx';
import { keyLabel, ariaKeys } from '../../ui/shortcuts.jsx';

export function useStartContact(clientId) {
  const { createContact } = useAscMutations();
  return (channel) => createContact(clientId ? { channel, clientId } : { channel }).then((c) => navigate({ page: 'contact', id: c.id, step: 'intake' }), () => {});
}

// `exclude`: the contact on screen, which shouldn't link to itself.
export function InProgress({ exclude }) {
  const { me } = useSession();
  const { contacts } = useContacts({});
  const open = contacts.filter((k) => k.status === 'open' && k.staff === me && k.id !== exclude);
  if (!open.length) return null;
  const k = open[0];
  return (
    <Link className="asc-inprogress" to={{ page: 'contact', id: k.id, step: 'intake' }}>
      <span className="asc-dot" aria-hidden="true" /><span><span className="sr-only">You have a contact in progress: </span>{k.ref}{open.length > 1 ? ' +' + (open.length - 1) : ''}</span><span className="asc-inprogress-hint">In progress</span>
    </Link>
  );
}

export function StartButtons({ clientId, compact, exclude, label }) {
  const start = useStartContact(clientId);
  const [busy, setBusy] = useState(false);
  const go = (channel) => { setBusy(true); start(channel).then(() => setBusy(false)); };
  return (
    <div className={'asc-start' + (compact ? ' is-compact' : '')} role="group" aria-label={label || 'Start a contact'}>
      <InProgress exclude={exclude} />
      <button type="button" className="btn-outline" disabled={busy} onClick={() => go('person')} data-shortcut="new-person" aria-keyshortcuts={ariaKeys('P')} title={'New In-Person (' + keyLabel('P') + ')'}><Icon name="door" />New In-Person</button>
      <button type="button" className="btn-primary is-icon" disabled={busy} onClick={() => go('phone')} data-shortcut="new-phone" aria-keyshortcuts={ariaKeys('N')} title={'New Phone Call (' + keyLabel('N') + ')'}><Icon name="phone" />New Phone Call</button>
    </div>
  );
}
