// A contact that ends before it's finished: the call drops, they hang up, or they leave. One step from the top bar,
// at any point. It closes as Abandoned, with how it ended, a note, and (when there's a number to call) a reminder
// to call them back today. Every call still needs its Call Log ID.
import React, { useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Modal, Field } from '../../ui/controls.jsx';
import { useContact, useAscMutations } from '../../state/asc.js';
import { useApi } from '../../state/store.jsx';
import { navigate } from '../../router.jsx';
import { ABANDON_REASONS, effective } from '../../data/asc.js';
import { Options } from './parts.jsx';

export function DroppedModal({ contactId, onClose }) {
  const { contact: k } = useContact(contactId);
  const { closeContact } = useAscMutations();
  const { toast } = useApi();
  const phone = k ? effective(k.reach, k.known && k.known.reach, 'phone') || k.intake.callerPhone || (k.client && k.client.phone) || '' : '';
  const [reason, setReason] = useState(k && k.channel === 'person' ? ABANDON_REASONS[2] : ABANDON_REASONS[0]);
  const [note, setNote] = useState('');
  const [callback, setCallback] = useState(!!phone);
  const [logId, setLogId] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!k) return null;
  const needsLog = k.channel === 'phone' && !k.logId;
  const reasons = k.channel === 'person' ? ABANDON_REASONS.slice(2) : ABANDON_REASONS.filter((r) => r !== ABANDON_REASONS[2]);
  const submit = (e) => {
    e.preventDefault();
    if (needsLog && !logId.trim()) { setErr('Add the Call Log ID from the phone system.'); document.getElementById('d-logid').focus(); return; }
    setBusy(true);
    closeContact(k, { abandoned: { reason, note, callback }, ...(needsLog ? { logId: logId.trim() } : {}) })
      .then(() => { toast(k.ref + ' closed: ' + reason.toLowerCase()); onClose(); navigate({ page: 'contact', id: k.id, step: 'wrap-up' }); }, () => setBusy(false));
  };
  return (
    <Modal id="asc-dropped" title={k.channel === 'person' ? 'Visit Ended Early' : 'Call Dropped'} icon="phone" intro="Closes this contact as Abandoned. What you’ve entered is kept." onClose={onClose}>
      <form className="view" style={{ gap: 16 }} onSubmit={submit} noValidate>
        <div>
          <p className="field-label" id="d-reason">How did it end?</p>
          <Options labelId="d-reason" value={reason} options={reasons} required onChange={setReason} />
        </div>
        <div className="form-grid is-2">
          {needsLog && <Field id="d-logid" label="Call Log ID" required value={logId} onChange={(v) => { setLogId(v); setErr(''); }} autoComplete="off" placeholder="From the phone system" aria-invalid={!!err} aria-describedby={err ? 'd-err' : undefined} />}
          <Field id="d-note" label="Note (optional)" value={note} onChange={setNote} textarea wide placeholder="For example: dropped while I was looking up a provider" />
        </div>
        {phone ? (
          <label className="check-row"><input type="checkbox" id="d-callback" checked={callback} onChange={(e) => setCallback(e.target.checked)} />Remind me to call back today ({phone})</label>
        ) : <p className="asc-hint is-icon"><Icon name="info" size={14} />No number to call back. If they call again, their reference number is {k.ref}.</p>}
        {k.needs.length > 0 && <p className="asc-hint">Needs without an outcome stay open: {k.needs.filter((n) => !n.outcome).map((n) => n.name).join(', ') || 'none'}.</p>}
        {err && <p className="field-error" id="d-err" role="alert">{err}</p>}
        <div className="modal-foot">
          <button type="button" className="btn-text" onClick={onClose}>Keep Going</button>
          <button type="submit" className="btn-primary" disabled={busy}>Close as Abandoned</button>
        </div>
      </form>
    </Modal>
  );
}
