// ASC hooks: load contacts and change them. Like ./data.js, pages never call the data source directly.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApi, useData, useQuery } from './store.jsx';
import { describePatch } from '../data/asc-log.js';

const listKey = (q) => 'contacts:' + JSON.stringify(q || {});

export function useContacts(q) {
  const { source } = useApi();
  const query = useQuery(listKey(q), () => source.listContacts(q || {}).then((data) => ({ data })));
  return { query, contacts: query.data || [] };
}

export function useContact(id) {
  const { source } = useApi();
  const { contacts } = useData();
  const query = useQuery(id ? 'contact:' + id : null, () => source.getContact(id).then((k) => ({ records: { contacts: [k] } })));
  return { query, contact: contacts[id] || null };
}

export function useContactHistory(q) {
  const { source } = useApi();
  const key = q ? 'history:' + JSON.stringify(q) : null;
  const query = useQuery(key, () => source.getContactHistory(q).then((data) => ({ data })));
  return { query, history: query.data || { openItems: [], contacts: [] } };
}

// One level deep: sections (intake, screening…) merge; lists and plain values replace.
const OPS = ['addLinks', 'removeLinks', 'dropIxLinks', 'priorRef'];
export function mergePatch(base, patch) {
  const out = { ...base };
  if (patch.addLinks) out.links = base.links.concat(patch.addLinks.map((l) => ({ actionId: l.actionId, ixId: l.ixId || null, auto: null })));
  if (patch.removeLinks) out.links = (out.links || base.links).filter((l) => patch.removeLinks.indexOf(l.actionId) < 0 || l.auto);
  if (patch.dropIxLinks) out.links = (out.links || base.links).filter((l) => l.ixId !== patch.dropIxLinks);
  Object.keys(patch).forEach((k) => {
    if (OPS.indexOf(k) >= 0) return;
    const v = patch[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) ? { ...base[k], ...v } : v;
  });
  return out;
}

// Two unsent patches, older first, as one. Link ops add up; sections merge; anything else, the newer wins.
export function combinePatches(older, newer) {
  const out = { ...older };
  Object.keys(newer).forEach((key) => {
    const a = older[key]; const b = newer[key];
    if ((key === 'addLinks' || key === 'removeLinks') && Array.isArray(a)) out[key] = a.concat(b);
    else out[key] = b && typeof b === 'object' && !Array.isArray(b) && a && typeof a === 'object' && !Array.isArray(a) ? { ...a, ...b } : b;
  });
  return out;
}

export function useAscMutations() {
  const { source, dispatch, toast } = useApi();
  const refreshLists = useCallback(() => ['contacts:', 'history:', 'asc-next:', 'asc-referrals', 'asc-people:'].forEach((prefix) => dispatch({ type: 'invalidate', prefix })), [dispatch]);
  const apply = useCallback((r) => {
    dispatch({ type: 'records', records: { contacts: [r.contact], clients: r.client ? [r.client] : undefined, notes: r.notes, actions: r.actions, removeActions: r.removeActions, removeNotes: r.removeNotes } });
    refreshLists();
    return r;
  }, [dispatch, refreshLists]);
  const fail = useCallback((e) => { toast((e && e.message ? e.message + ' ' : '') + 'Your change was not saved.', { error: true }); throw e; }, [toast]);

  const createContact = useCallback((body) => source.createContact(body).then((k) => { dispatch({ type: 'records', records: { contacts: [k] } }); refreshLists(); if (body.clientId) dispatch({ type: 'invalidate', prefix: 'client:' + body.clientId }); if (body.actionId) ['actions:', 'myActions'].forEach((prefix) => dispatch({ type: 'invalidate', prefix })); return k; }, fail), [source, dispatch, refreshLists, fail]);
  // Shows the change at once; the server's answer (which can add follow-ups) replaces it. A failure rolls back.
  // `kept`: the caller keeps the change on screen to send again, so a dropped connection isn't announced as lost.
  const updateContact = useCallback((k, patch, opts = {}) => {
    dispatch({ type: 'records', records: { contacts: [mergePatch(k, patch)] } });
    return source.updateContact(k.id, patch).then(apply, (e) => {
      dispatch({ type: 'records', records: { contacts: [k] } });
      if (opts.kept && !(e && e.status >= 400 && e.status < 500)) throw e;
      return fail(e);
    });
  }, [source, dispatch, apply, fail]);
  const linkContact = useCallback((k, body) => source.linkContact(k.id, body).then(apply, fail), [source, apply, fail]);
  // v5.19: take the client off an open contact; their record reloads, since enrollment or status can change.
  const unlinkContact = useCallback((k) => { const cid = k.clientId; return source.unlinkContact(k.id).then((r) => { apply(r); ['starred', 'myActions', 'actions:', 'client:' + cid].forEach((prefix) => dispatch({ type: 'invalidate', prefix })); return r; }, fail); }, [source, apply, fail, dispatch]);
  // Closing also saves the automatic summary as a case note, which comes back with the closed contact.
  // Closing can change the client's status (open items, a dropped call's callback), so their record and lists reload.
  const closeContact = useCallback((k, body) => source.closeContact(k.id, body).then((r) => { apply(r); ['starred', 'myActions', 'actions:'].concat(k.clientId ? ['client:' + k.clientId] : []).forEach((prefix) => dispatch({ type: 'invalidate', prefix })); return r.contact; }, fail), [source, apply, fail, dispatch]);
  // v5.16: cancelling deletes the contact; every list it could be in reloads.
  const cancelContact = useCallback((k) => source.cancelContact(k.id).then((r) => { ['contact:' + k.id, 'contacts:', 'asc-next:', 'history:', 'starred', 'myActions', 'actions:'].concat(k.clientId ? ['client:' + k.clientId] : []).forEach((prefix) => dispatch({ type: 'invalidate', prefix })); return r; }, fail), [source, fail, dispatch]);
  const lookupContact = useCallback((ref) => source.lookupContact(ref), [source]);
  // Supervisors only: correct a closed contact, with a reason, then save it (which writes a correction note).
  const startCorrection = useCallback((k, reason) => source.startCorrection(k.id, { reason }).then((r) => apply(r).contact, fail), [source, apply, fail]);
  const finishCorrection = useCallback((k) => source.finishCorrection(k.id).then((r) => apply(r).contact, fail), [source, apply, fail]);
  // A client's ASC status: opting in or out, or Inactive by hand (and back). Leaves a case note.
  const setAscStatus = useCallback((clientId, body, done) => source.setAscStatus(clientId, body).then((r) => {
    dispatch({ type: 'records', records: { clients: [r.client], notes: r.notes } });
    ['starred', 'contacts:', 'history:', 'notes:', 'myNotes'].forEach((prefix) => dispatch({ type: 'invalidate', prefix }));
    if (done) toast(done);
    return r;
  }, fail), [source, dispatch, fail, toast]);
  return { createContact, updateContact, linkContact, unlinkContact, closeContact, cancelContact, lookupContact, startCorrection, finishCorrection, setAscStatus };
}

// Earlier contacts with no client record that may be this person (by name, phone or event ID).
export function useFindPeople(q) {
  const { source } = useApi();
  const query = useQuery(q ? 'asc-people:' + JSON.stringify(q) : null, () => source.findPeople(q).then((data) => ({ data })));
  return { query, people: query.data || { contacts: [], byRef: null } };
}

// ------------------------------------------------------------------ provider directory edits (supervisors)
export function useProviderHistory(id) {
  const { source } = useApi();
  const query = useQuery(id && id !== 'new' ? 'provider-history:' + id : null, () => source.getProviderHistory(id).then((data) => ({ data })));
  return { query, history: query.data || { id, added: false, versions: [] } };
}
export function useDirectoryMutations() {
  const { source, dispatch, toast } = useApi();
  const fail = useCallback((e) => { toast((e && e.message ? e.message + ' ' : '') + 'Nothing was saved.', { error: true }); throw e; }, [toast]);
  const saveProvider = useCallback((id, body, done) => source.saveProvider(id, body).then((r) => {
    ['provider-directory', 'provider-history:' + r.provider.id].forEach((prefix) => dispatch({ type: 'invalidate', prefix }));
    toast(done || 'Saved ' + r.provider.name);
    return r;
  }, fail), [source, dispatch, toast, fail]);
  return { saveProvider };
}

// Editing a contact. Text fields save after a short pause; choices save at once. `view` is the contact with any
// unsaved typing applied, so screens never wait for the network. `status` feeds the "Saved" indicator.
// v5.18: what a change replaced, so the toast's Undo can put it back. Sections keep only the fields the change set.
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
function beforeOf(k, patch) {
  const out = {};
  Object.keys(patch).forEach((key) => {
    const v = patch[key], b = k[key];
    if (plain(v) && plain(b)) { out[key] = {}; Object.keys(v).forEach((f) => { out[key][f] = b[f] === undefined ? null : b[f]; }); }
    else out[key] = b === undefined ? null : Array.isArray(b) ? b.slice() : plain(b) ? { ...b } : b;
  });
  return out;
}

export function useContactEditor(contact) {
  const { updateContact } = useAscMutations();
  const { toast } = useApi();
  const [pending, setPending] = useState({});
  const [status, setStatus] = useState('saved');
  const pendingRef = useRef({});
  const contactRef = useRef(contact);
  contactRef.current = contact;
  const timer = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const patch = pendingRef.current;
    const k = contactRef.current;
    if (!k || !Object.keys(patch).length) return Promise.resolve();
    pendingRef.current = {};
    setPending({});
    setStatus('saving');
    return updateContact(k, patch, { kept: true }).then(() => setStatus('saved'), (e) => {
      // A refused change (400, 404) is dropped. A lost connection or a server error keeps what was typed on
      // screen, under anything typed since, so nothing is lost; the next edit or Try Again sends it.
      if (e && e.status >= 400 && e.status < 500) { setStatus('refused'); return; }
      const merged = combinePatches(patch, pendingRef.current);
      pendingRef.current = merged;
      setPending(merged);
      setStatus('error');
    });
  }, [updateContact]);

  const edit = useCallback((patch, opts = {}) => {
    const k = contactRef.current;
    // v5.18: every choice (a change saved at once) offers Undo in the toast at the bottom, so a slip is undone
    // there rather than by finding the field again. Typing doesn't: the field's own undo covers it. A change that
    // shows its own toast, or is itself an Undo, passes undo: false.
    if (opts.now && opts.undo !== false && k && !Object.keys(patch).some((key) => OPS.indexOf(key) >= 0)) {
      const view = mergePatch(k, pendingRef.current);
      const before = beforeOf(view, patch);
      let line = '';
      try { const lines = describePatch(view, patch); line = lines.length ? lines[0].text : ''; } catch (e) { line = ''; }
      toast(line || 'Change saved', { undo: () => edit(before, { now: true, undo: false }) });
    }
    const next = { ...pendingRef.current };
    Object.keys(patch).forEach((key) => {
      const v = patch[key];
      const base = next[key] !== undefined ? next[key] : k && k[key];
      next[key] = v && typeof v === 'object' && !Array.isArray(v) && base && typeof base === 'object' && !Array.isArray(base) ? { ...(next[key] || {}), ...v } : v;
    });
    pendingRef.current = next;
    setPending(next);
    setStatus('editing');
    clearTimeout(timer.current);
    if (opts.now) return flush();
    timer.current = setTimeout(flush, 600);
    return Promise.resolve();
  }, [flush, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saves anything typed when the contact changes or the page closes.
  useEffect(() => () => { flush(); }, [contact && contact.id]);
  useEffect(() => {
    const before = () => { flush(); };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, [flush]);

  const view = useMemo(() => (contact ? mergePatch(contact, pending) : null), [contact, pending]);
  return { view, edit, flush, status };
}

// ------------------------------------------------------------------ supervisor tools and close-outs
export function useTeamWork(enabled = true) {
  const { source } = useApi();
  const query = useQuery(enabled ? 'asc-team' : null, () => source.getTeamWork().then((data) => ({ data })));
  return { query, team: query.data || { staff: [] } };
}
export function useCloseouts() {
  const { source } = useApi();
  const query = useQuery('asc-closeouts', () => source.listCloseouts().then((data) => ({ data })));
  return { query, closeouts: query.data || [] };
}
export function useStateReport(period, enabled = true) {
  const { source } = useApi();
  const query = useQuery(enabled && period ? 'asc-report:' + period : null, () => source.getStateReport(period).then((data) => ({ data })));
  return { query, report: query.data || null };
}

export function useSupervisorMutations() {
  const { source, dispatch, toast } = useApi();
  const refresh = useCallback(() => ['asc-team', 'asc-closeouts', 'asc-report:', 'contacts:', 'history:'].forEach((prefix) => dispatch({ type: 'invalidate', prefix })), [dispatch]);
  const fail = useCallback((e) => { toast((e && e.message ? e.message + ' ' : '') + 'Nothing was changed.', { error: true }); throw e; }, [toast]);
  const statusChanged = useCallback((clientId) => ['client:' + clientId, 'starred', 'asc-people:'].forEach((prefix) => dispatch({ type: 'invalidate', prefix })), [dispatch]);
  const discharged = useCallback((r) => {
    dispatch({ type: 'records', records: { clients: r.client ? [r.client] : undefined, notes: r.notes, removeActions: r.removeActions, actions: r.actions && r.actions.length ? r.actions : undefined } });
    refresh();
    dispatch({ type: 'invalidate', prefix: 'asc-next:' });
    ['notes:', 'actions:', 'myNotes', 'myActions'].forEach((prefix) => dispatch({ type: 'invalidate', prefix }));
    return r;
  }, [dispatch, refresh]);
  return {
    reassign: useCallback((body) => source.reassign(body).then((r) => { dispatch({ type: 'records', records: { contacts: r.contacts, actions: r.actions } }); refresh(); toast(r.moved === 1 ? '1 item reassigned' : r.moved + ' items reassigned'); return r; }, fail), [source, dispatch, refresh, toast, fail]),
    // v5.2: a waiting close-out is the client's status (Pending Close-Out), so their record and lists reload.
    requestCloseout: useCallback((clientId, body) => source.requestCloseout(clientId, body).then((r) => { refresh(); statusChanged(clientId); toast('Close-out sent to a supervisor'); return r; }, fail), [source, refresh, statusChanged, toast, fail]),
    withdrawCloseout: useCallback((id) => source.withdrawCloseout(id).then((r) => { refresh(); statusChanged(r.clientId); toast('Close-out request withdrawn'); return r; }, fail), [source, refresh, statusChanged, toast, fail]),
    decideCloseout: useCallback((id, body) => source.decideCloseout(id, body).then((r) => { discharged(r); toast(body.decision === 'discharge' ? 'Discharged from ASC' : 'Close-out declined'); return r; }, fail), [source, discharged, toast, fail]),
    dischargeClient: useCallback((clientId, body) => source.dischargeClient(clientId, body).then((r) => { discharged(r); toast('Discharged from ASC'); return r; }, fail), [source, discharged, toast, fail]),
    submitStateReport: useCallback((period) => source.submitStateReport(period).then((r) => { refresh(); toast('Report marked submitted'); return r; }, fail), [source, refresh, toast, fail])
  };
}

// The behavioral health provider directory: loaded once, then searched in the browser.
export function useProviderDirectory(enabled = true) {
  const { source } = useApi();
  const query = useQuery(enabled ? 'provider-directory' : null, () => source.getProviderDirectory().then((data) => ({ data })));
  return { query, directory: query.data || null };
}

// ------------------------------------------------------------------ outreach: next up, referrals, call attempts
export function useNextUp(staff) {
  const { source } = useApi();
  const q = staff ? { staff } : {};
  const query = useQuery('asc-next:' + JSON.stringify(q), () => source.getNextUp(q).then((data) => ({ data })));
  return { query, items: query.data || [] };
}
export function useAscReferrals(enabled = true) {
  const { source } = useApi();
  const query = useQuery(enabled ? 'asc-referrals' : null, () => source.listAscReferrals().then((data) => ({ data })));
  return { query, referrals: query.data || [] };
}
export function useOutreachMutations() {
  const { source, dispatch, toast } = useApi();
  const refresh = useCallback(() => ['asc-next:', 'asc-referrals', 'history:', 'contacts:', 'actions:', 'myActions'].forEach((prefix) => dispatch({ type: 'invalidate', prefix })), [dispatch]);
  const fail = useCallback((e) => { toast((e && e.message ? e.message + ' ' : '') + 'Nothing was changed.', { error: true }); throw e; }, [toast]);
  return {
    // A call that didn't become a conversation, on the action item or referral it was for.
    logAttempt: useCallback((body) => source.logAttempt(body).then((r) => {
      dispatch({ type: 'records', records: { actions: r.action ? [r.action] : undefined, contacts: r.contact ? [r.contact] : undefined } });
      refresh(); toast('Call attempt logged: ' + body.result.toLowerCase()); return r;
    }, fail), [source, dispatch, refresh, toast, fail]),
    updateReferral: useCallback((id, body, done) => source.updateAscReferral(id, body).then((r) => { refresh(); if (done) toast(done); return r; }, fail), [source, refresh, toast, fail]),
    simulateReferral: useCallback(() => source.simulateAscReferral().then((r) => { refresh(); toast('New referral from ' + r.source + ': ' + r.person.first + ' ' + r.person.last); return r; }, fail), [source, refresh, toast, fail]),
    resolveNeed: useCallback((contactId, body) => source.resolveNeed(contactId, body).then((r) => {
      dispatch({ type: 'records', records: { contacts: [r.contact] } });
      refresh(); toast(body.need + ' marked resolved: ' + body.outcome.toLowerCase()); return r;
    }, fail), [source, dispatch, refresh, toast, fail])
  };
}
