// v5.16: cancel a contact. For one started by mistake, or one the coordinator just needs to drop. It says plainly
// what goes and what stays before anything is deleted, and the confirm button says what it does.
import React, { useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Modal } from '../../ui/controls.jsx';
import { useContact, useAscMutations } from '../../state/asc.js';
import { useApi } from '../../state/store.jsx';
import { navigate } from '../../router.jsx';

export function CancelModal({ contactId, onClose }) {
  const { contact: k } = useContact(contactId);
  const { cancelContact } = useAscMutations();
  const { toast } = useApi();
  const [busy, setBusy] = useState(false);
  if (!k) return null;
  const name = k.client ? k.client.first : '';
  const submit = (e) => {
    e.preventDefault();
    setBusy(true);
    cancelContact(k).then(() => { onClose(); navigate({ page: 'home' }); toast(k.ref + ' cancelled'); }, () => setBusy(false));
  };
  return (
    <Modal id="asc-cancel" narrow title="Cancel This Contact?" icon="trash" intro={'Deletes ' + k.ref + '. This can’t be undone.'} onClose={onClose}>
      <form className="view" style={{ gap: 16 }} onSubmit={submit} noValidate>
        <dl className="pairs is-small">
          <dt>Deleted</dt><dd>Everything on this contact: answers, needs, call notes, time{k.clientId ? '' : ' and its action items'}.</dd>
          {k.clientId && <><dt>Undone</dt><dd>Consent or opt-in given on this contact, and its scheduled follow-up.</dd></>}
          {k.clientId && <><dt>Kept</dt><dd>Case notes and action items already saved to {name}’s record.</dd></>}
        </dl>
        <p className="asc-hint is-icon"><Icon name="info" size={14} />If you talked with someone and the call ended, use {k.channel === 'person' ? 'Ended Early' : 'Call Dropped'} instead. That keeps a record.</p>
        <div className="modal-foot">
          <button type="button" className="btn-text" onClick={onClose} data-autofocus="">Keep Working</button>
          <button type="submit" className="btn-primary is-danger" disabled={busy}>Cancel Contact</button>
        </div>
      </form>
    </Modal>
  );
}
