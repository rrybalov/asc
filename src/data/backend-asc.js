// ASC server logic: contacts (calls and in-person visits), identifying and enrolling the client, the automatic
// follow-ups, and contact history. Like backend.js, these run in the browser's sample-data source and in
// tools/mock-api.mjs. docs/API.md describes the endpoints.
import { NotFound, BadRequest, Forbidden, summary, fullRecord, newId, createNote } from './backend.js';
import { followUpPlan, followUpItem, timeByService, clientFlags, isConcern, PH_V55, timeRows, timeFromHelp, LEGACY_SERVICE, serviceCode, ABANDON_REASONS, SCREENING, totals, plural, summaryNote, isSummaryNote, LEGACY, OPEN, CRISIS, SUPERVISOR, addBusinessDays, dayOf, shown, DISCHARGE_REASONS, ageGroupFor, blankReach, blankDemo, REACH_FIELDS, DEMO_FIELDS, ACTION_STATUS, CLOSED_STATUS, ATTEMPT_RESULTS, REFERRAL_STATUS, REFERRAL_SOURCES, MIN_RANGES, unitsFor, weekday } from './asc.js';
const DISCHARGE_REASONS_SET = new Set(DISCHARGE_REASONS);
import { describePatch, appendLog, backfillLog } from './asc-log.js';
import { ASC_ENROLLMENT } from './asc-seed.js';

const pad = (n) => String(n).padStart(2, '0');
const usOf = (d) => pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear();
const findContact = (db, id) => { const k = (db.contacts || []).find((x) => x.id === id); if (!k) throw new NotFound('Contact'); return k; };
const findClient = (db, id) => { const c = db.clients.find((x) => x.id === id); if (!c) throw new NotFound('Client'); return c; };
const clone = (v) => JSON.parse(JSON.stringify(v));
const ensure = (db) => { if (!db.contacts) db.contacts = []; if (!db.contactSeq) db.contactSeq = 184; if (db.ascModel !== 6) migrate(db); if (db.ascV5 !== 1) migrateV5(db); if (db.ascV51 !== 1) migrateV51(db); if (db.ascV55 !== 1) migrateV55(db); if (db.ascV511 !== 1) migrateV511(db); if (db.ascV512 !== 1) migrateV512(db); if (db.ascV513 !== 1) migrateV513(db); if (db.ascX3 !== 1) migrateX3(db); if (db.ascV515 !== 1) migrateV515(db); };

// Three-column trial: the need is "Rides to care"; the MATP name stays on the help it points to.
function migrateX3(db) {
  db.ascX3 = 1;
  const OLD = 'Rides to care (MATP)', NEW = 'Rides to care';
  (db.contacts || []).forEach((k) => (k.needs || []).forEach((n) => { if (n.name === OLD) n.name = NEW; }));
  (db.actions || []).forEach((a) => { if (a.need && a.need.name === OLD) a.need.name = NEW; if (typeof a.text === 'string') a.text = a.text.split(OLD).join(NEW); });
  (db.ascReferrals || []).forEach((r) => { if (Array.isArray(r.needs)) r.needs = r.needs.map((x) => (x === OLD ? NEW : x)); });
}
// v5.15: the Quality of Life answer "Skip" is now "Unknown".
function migrateV515(db) {
  db.ascV515 = 1;
  (db.contacts || []).forEach((k) => { const s = k.screening || {}; Object.keys(s).forEach((q) => { if (s[q] === 'Skip') s[q] = 'Unknown'; }); });
}
// v5.13: urgency is Routine or Urgent; a need marked Crisis becomes Urgent.
function migrateV513(db) {
  db.ascV513 = 1;
  (db.contacts || []).forEach((k) => (k.needs || []).forEach((n) => { if (n.urg === 'Crisis') n.urg = 'Urgent'; }));
}
// v5.12: the placeholder service types move to the real service strings. Time logged under two placeholders that
// now share a string is added together.
function migrateV512(db) {
  db.ascV512 = 1;
  const to = (v) => LEGACY_SERVICE[v] || v;
  (db.contacts || []).forEach((k) => {
    (k.interactions || []).forEach((x) => { if (LEGACY_SERVICE[x.type]) { x.type = to(x.type); x.subtype = x.subtype || ''; } });
    if (!Array.isArray(k.time)) return;
    const out = [];
    k.time.forEach((t) => {
      const service = to(t.service);
      const same = out.find((y) => y.service === service);
      if (!same) { out.push({ ...t, service }); return; }
      const m = (Number(same.min) || 0) + (Number(t.min) || 0);
      same.min = m ? String(m) : ''; same.range = m ? 'custom' : '';
      if (!same.place) same.place = t.place;
    });
    k.time = out;
  });
}
// v5.11: time moves from each piece of help to the contact's service strings, the minutes added up for each.
function migrateV511(db) {
  db.ascV511 = 1;
  (db.contacts || []).forEach((k) => { if (!Array.isArray(k.time)) k.time = timeFromHelp(k.interactions || []); });
}
// v5.5: physical health is asked like mental health ("Any physical health concerns?" Yes/No/Skip), and every need
// left open becomes an action item for the coordinator who handled it, so Next steps is made of action items.
function migrateV55(db) {
  db.ascV55 = 1;
  (db.contacts || []).forEach((k) => { if (k.screening && PH_V55[k.screening.ph]) k.screening.ph = PH_V55[k.screening.ph]; });
  const seen = new Set();
  (db.contacts || []).filter((k) => k.status === 'closed' && k.closedKind !== 'abandoned').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
    .forEach((k) => { needItems(db, k, seen); });
}
// One action item per need left Still open: "Follow up on open need: Housing", for the contact's coordinator, due the
// next business day for an urgent or crisis need and in 7 business days otherwise. Not made twice for the same open
// need of the same person. Resolving the need later marks it done.
function needItems(db, k, seen = new Set()) {
  const c = k.clientId ? db.clients.find((x) => x.id === k.clientId) : null;
  const day = dayOf(k.endedAt || k.startedAt);
  const made = [];
  k.needs.filter((n) => n.outcome === OPEN && !n.resolvedAt).forEach((n) => {
    const key = (k.clientId || k.id) + '|' + n.name;
    if (seen.has(key)) return;
    seen.add(key);
    const pool = c ? db.actions : k.actions;
    if (pool.some((a) => a.need && a.need.name === n.name && !a.done && (c ? a.clientId === c.id : true))) return;
    if (k.links.some((l) => l.auto === 'need' && pool.some((a) => a.id === l.actionId && a.need && a.need.needId === n.id))) return;
    const urgent = n.urg === 'Urgent' || n.urg === 'Crisis';
    const a = { id: newId('a'), tag: 'ASC', text: 'Follow up on open need: ' + n.name, assignee: k.staff, due: addBusinessDays(day, urgent ? 1 : 7),
      done: false, edited: false, status: 'open', attempts: [], createdAt: new Date().toISOString(), need: { contactId: k.id, needId: n.id, name: n.name, urg: n.urg } };
    if (c) { a.clientId = c.id; db.actions.unshift(a); } else k.actions.unshift(a);
    k.links.push({ actionId: a.id, ixId: null, auto: 'need' });
    made.push(a);
  });
  return made;
}

// v4.1 renamed outcomes, merged screening's "Not sure" and "Prefers not to say" into "Skip", shortened the safety
// answer and added roles. Stored data is upgraded once, in place.
const ROLES = { u1: 'ASC Coordinator', u2: 'ASC Coordinator', u6: 'ASC Coordinator', u4: SUPERVISOR };
export const ascReady = (db) => ensure(db);
function migrate(db) {
  (db.contacts || []).forEach((k) => {
    k.needs.forEach((n) => { if (LEGACY.outcome[n.outcome]) n.outcome = LEGACY.outcome[n.outcome]; });
    if (k.intake && k.intake.safety in LEGACY.safety) k.intake.safety = LEGACY.safety[k.intake.safety];
    Object.keys(k.screening || {}).forEach((q) => { if (LEGACY.screening[k.screening[q]]) k.screening[q] = LEGACY.screening[k.screening[q]]; });
    if (!k.corrections) k.corrections = [];
    if (k.correction === undefined) k.correction = null;
    backfillLog(k); // v4.2: a step-by-step log, built from the answers for contacts saved before it existed
    upgradeIntake(db, k); // v4.6
    upgradeOutreach(k); // v4.7
  });
  (db.actions || []).forEach(upgradeAction);
  if (!db.ascReferrals) seedReferrals(db); // v4.7: referrals from other programs, waiting for a call
  (db.staff || []).forEach((s) => { if (!s.role && ROLES[s.id]) s.role = ROLES[s.id]; });
  (db.clients || []).forEach((c) => syncAscService(db, c));
  if (!db.closeouts) seedCloseout(db); // v4.3: one request waiting, so the supervisor's queue isn't empty
  db.ascModel = 6;
}
// v4.7: outreach (who started the conversation, and what it was for), the caller's name and details as separate
// fields, consent to share information, a last name for anonymous and name-only contacts, minute ranges,
// and statuses and call attempts on action items.
function upgradeOutreach(k) {
  if (!k.direction) k.direction = 'in';
  if (k.purpose === undefined) k.purpose = null;
  const i = k.intake;
  ['callerFirst', 'callerLast', 'callerRelation', 'callerPhone', 'consentBy', 'consentAt'].forEach((f) => { if (i[f] === undefined) i[f] = ''; });
  if (i.consent === undefined) i.consent = null;
  if (k.anon && k.anon.last === undefined) k.anon.last = '';
  if (k.unverifiedFirst === undefined) { const p = String(k.unverifiedName || '').trim().split(/\s+/); k.unverifiedFirst = p.length > 1 ? p.slice(0, -1).join(' ') : p[0] || ''; k.unverifiedLast = p.length > 1 ? p[p.length - 1] : ''; }
  (k.interactions || []).forEach((x) => { if (x.range === undefined) x.range = Number(x.min) > 0 ? 'custom' : ''; });
  (k.actions || []).forEach(upgradeAction);
}
function upgradeAction(a) {
  if (!a.status) a.status = a.done ? 'done' : 'open';
  if (!a.attempts) a.attempts = [];
}
// v4.6: one detail box under each caller and "how they found us" answer (replacing "Other" and the caller's name),
// the client's name as the caller gives it, contact info and demographics, and the 18–25 age group.
function upgradeIntake(db, k) {
  const i = k.intake || (k.intake = {});
  if (i.callerDetail === undefined) i.callerDetail = [i.callerName, i.callerOther].filter(Boolean).join(', ');
  if (i.foundDetail === undefined) i.foundDetail = i.foundOther || '';
  delete i.callerName; delete i.callerOther; delete i.foundOther;
  if (i.clientFirst === undefined) { i.clientFirst = ''; i.clientLast = ''; }
  if (LEGACY.age[i.age]) {
    const c = k.clientId && (db.clients || []).find((x) => x.id === k.clientId);
    const fromDob = c && ageGroupFor(c.dob, new Date(k.startedAt));
    i.age = fromDob && fromDob !== 'Child, 0–17' && fromDob !== 'Older adult, 60+' ? fromDob : LEGACY.age[i.age];
  }
  if (!k.reach) k.reach = blankReach();
  if (!k.demo) k.demo = blankDemo();
  if (k.identifiedIn === undefined) k.identifiedIn = k.clientId && (k.log || []).some((l) => /^Started from /.test(l.text)) ? 'profile' : k.clientId ? 'identify' : null;
}
// v5: opting in to ASC (a client stays Unconfirmed until they do), a status a coordinator can set by hand,
// Call Log IDs typed in from the phone system, calls that ended early, and edits to the provider directory.
const usToIso = (us) => { const p = String(us || '').split('/'); return p.length === 3 ? new Date(+p[2], +p[0] - 1, +p[1], 9).toISOString() : ''; };
function migrateV5(db) {
  (db.clients || []).forEach((c) => {
    const e = (c.enrollments || []).find((x) => x.name === ASC_ENROLLMENT);
    if (c.ascOptIn === undefined) c.ascOptIn = e ? { at: usToIso(e.start), by: '', contactId: '' } : null;
    if (c.ascManual === undefined) c.ascManual = null;
  });
  (db.contacts || []).forEach((k) => {
    if (k.intake && k.intake.optIn === undefined) k.intake.optIn = k.clientId ? 'Yes' : null;
    if (k.abandoned === undefined) k.abandoned = null;
    if (k.demo && k.demo.interpreter === undefined) k.demo.interpreter = null;
  });
  if (!db.providerEdits) db.providerEdits = {};
  db.ascV5 = 1;
}
// v5.1: consent to share is kept on the client's record (asked once, not every call), and an untouched new contact
// can be thrown away instead of piling up as "In progress".
function migrateV51(db) {
  (db.clients || []).forEach((c) => {
    if (c.ascConsent !== undefined) return;
    const k = (db.contacts || []).filter((x) => x.clientId === c.id && x.intake && x.intake.consent === 'Yes').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
    c.ascConsent = k ? { at: k.intake.consentAt || k.startedAt, by: k.intake.consentBy || 'Client', contactId: k.id } : null;
  });
  db.ascV51 = 1;
}
// Consent on file goes onto a contact as already given; the contact shows when and who.
function consentFromRecord(k, c) {
  if (!c.ascConsent || k.intake.consent === 'Yes') return;
  Object.assign(k.intake, { consent: 'Yes', consentBy: c.ascConsent.by || 'Client', consentAt: c.ascConsent.at, consentOnFile: c.ascConsent.at });
}
function syncConsent(db, k) {
  const c = findClient(db, k.clientId);
  if (k.intake.consent === 'Yes' && !k.intake.consentOnFile) { c.ascConsent = { at: k.intake.consentAt || new Date().toISOString(), by: k.intake.consentBy || 'Client', contactId: k.id }; return c; }
  if (k.intake.consent !== 'Yes' && c.ascConsent && c.ascConsent.contactId === k.id && k.status === 'open') { c.ascConsent = null; return c; }
  if (k.intake.consent !== 'Yes' && k.intake.consentOnFile) { k.intake.consentOnFile = ''; c.ascConsent = null; return c; }
  return null;
}
// An untouched contact (nothing entered since it was started) that its coordinator leaves is removed.
export function discardContact(db, id) {
  ensure(db);
  const k = findContact(db, id);
  if (!k.fresh || k.status !== 'open' || k.staff !== db.userId || k.notes.length || k.actions.length) return { discarded: false };
  db.contacts.splice(db.contacts.indexOf(k), 1);
  if (k.purpose && k.purpose.actionId) { const a = db.actions.find((x) => x.id === k.purpose.actionId); if (a && a.status === 'progress') a.status = 'open'; }
  return { discarded: true, id: k.id };
}
// v5.16: cancel a contact started by mistake, or one the coordinator just needs to drop. Only while it's open, by the
// coordinator on it or a supervisor. v5.17: it's kept as a cancelled record (see below), not deleted. Anything it set on the client's record is undone: consent and opt-in given on it, and its
// scheduled follow-up. Case notes and action items already saved to the client's record stay there. A next step it
// was started from goes back to open.
export function cancelContact(db, id) {
  ensure(db);
  const k = findContact(db, id);
  if (k.status !== 'open') throw new BadRequest('Only an open contact can be cancelled. Close it, or ask a supervisor to correct it.');
  if (k.staff !== db.userId && !isSupervisor(db)) throw new Forbidden('Only the coordinator on this contact, or a supervisor, can cancel it.');
  const c = k.clientId ? (db.clients || []).find((x) => x.id === k.clientId) : null;
  if (c) {
    if (c.ascConsent && c.ascConsent.contactId === k.id) c.ascConsent = null;
    if (c.ascOptIn && c.ascOptIn.contactId === k.id) c.ascOptIn = null;
  }
  const auto = new Set((k.links || []).filter((l) => l.auto === 'scheduled' || l.auto === 'need').map((l) => l.actionId));
  db.actions = (db.actions || []).filter((a) => !(auto.has(a.id) && !a.done));
  if (k.purpose && k.purpose.actionId) { const a = db.actions.find((x) => x.id === k.purpose.actionId); if (a && a.status === 'progress') a.status = 'open'; }
  // v5.17: the contact is kept, as a record of the cancel, apart from every working list, report and count.
  // Only the Contacts list shows it (status Cancelled), read-only. A call cancelled early usually has no Call Log ID.
  k.status = 'cancelled'; k.closedKind = 'cancelled'; k.endedAt = new Date().toISOString();
  k.cancelled = { at: k.endedAt, by: db.userId };
  k.urgent = null; delete k.fresh;
  appendLog(k, [{ key: 'cancel', text: 'Cancelled the contact' }], db.userId);
  db.contacts.splice(db.contacts.indexOf(k), 1);
  if (!db.cancelled) db.cancelled = [];
  db.cancelled.unshift(k);
  return { cancelled: true, id: k.id, ref: k.ref, clientId: k.clientId || '' };
}
function seedCloseout(db) {
  db.closeouts = [];
  const done = (db.clients || []).find((c) => c.id !== 'c65' && (c.enrollments || []).some((e) => e.name === ASC_ENROLLMENT && e.kind === 'active')
    && (db.contacts || []).some((k) => k.clientId === c.id) && (db.contacts || []).every((k) => k.clientId !== c.id || (k.status === 'closed' && k.needs.every((n) => n.outcome !== OPEN))));
  if (!done) return;
  const k = db.contacts.filter((x) => x.clientId === done.id).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
  db.closeouts.push({ id: 'co1', clientId: done.id, by: k.staff, at: new Date(Date.now() - 26 * 3600000).toISOString(), reason: 'Needs met',
    note: 'Connected and confirmed at the follow-up call. Nothing else they need from us.', status: 'pending', decidedBy: '', decidedAt: '', decisionNote: '' });
}
const me = (db) => (db.staff || []).find((s) => s.id === db.userId) || {};
const isSupervisor = (db) => me(db).role === SUPERVISOR;
const staffLabel = (db, id) => { const s = (db.staff || []).find((x) => x.id === id); return s ? s.first + ' ' + s.last : 'ASC'; };
const clientName = (c) => (c ? c.first + ' ' + c.last : '');

function contactSummary(db, k) {
  const c = k.clientId ? db.clients.find((x) => x.id === k.clientId) : null;
  const t = totals(k);
  return {
    id: k.id, ref: k.ref, channel: k.channel, site: k.site, startedAt: k.startedAt, endedAt: k.endedAt, status: k.status, closedKind: k.closedKind,
    staff: k.staff, clientId: k.clientId, identity: k.identity, path: k.path, clientName: clientName(c) || (k.identity === 'unverified' ? k.unverifiedName : ''),
    anonName: [k.anon.name, k.anon.last].filter(Boolean).join(' '), needs: k.needs.map((n) => ({ name: n.name, urg: n.urg, outcome: n.outcome, resolvedAt: n.resolvedAt || '' })), ixCount: t.count, ixMin: t.min, ixUnits: t.units,
    direction: k.direction || 'in', purpose: k.purpose ? k.purpose.text : '', logId: k.logId || '', eventStatus: eventStatus(db, k), incomplete: k.status === 'cancelled' ? [] : incompleteOf(k)
  };
}

// Where an event stands: in progress while open; ended early; closed with something from it still open (an
// action item from it, or a need left open); or complete. It moves from Open Tasks to Complete on its own.
function eventStatus(db, k) {
  if (k.status === 'cancelled') return 'cancelled';
  if (k.status === 'open') return 'progress';
  if (k.closedKind === 'abandoned') return 'abandoned';
  return k.needs.some((n) => n.outcome === OPEN && !n.resolvedAt) || openItemsFrom(db, k).length ? 'tasks' : 'complete';
}

// Anonymous contacts that may belong to this contact's client: ones flagged as a likely match or tied by a
// reference number the caller gave, and not already on someone's record.
function possibleLinks(db, k) {
  if (!k.clientId) return [];
  return db.contacts.filter((x) => x.id !== k.id && !x.clientId && (x.possibleClientId === k.clientId || (k.group && x.group === k.group)) && k.linkedPrior !== 'no');
}

function full(db, k) {
  const out = clone(k);
  out.client = k.clientId ? summary(findClient(db, k.clientId)) : null;
  out.candidate = k.candidateId && !k.clientId ? summary(findClient(db, k.candidateId)) : null;
  out.possibleLinks = possibleLinks(db, k).map((x) => contactSummary(db, x));
  const known = k.clientId || k.candidateId ? db.clients.find((x) => x.id === (k.clientId || k.candidateId)) : null;
  out.known = known ? knownInfo(known, k.id) : null;
  out.eventStatus = eventStatus(db, k);
  out.incomplete = k.status === 'cancelled' ? [] : incompleteOf(k);
  if (out.client) out.client.asc = ascStatusOf(db, findClient(db, k.clientId));
  return out;
}

export function listContacts(db, q = {}) {
  ensure(db);
  // v5.17: cancelled contacts are listed only when asked for (the Contacts page asks).
  const all = q.cancelled === '1' || q.cancelled === true ? db.contacts.concat(db.cancelled || []) : db.contacts;
  return all
    .filter((k) => (!q.status || k.status === q.status) && (!q.clientId || k.clientId === q.clientId))
    .map((k) => contactSummary(db, k))
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

export const getContact = (db, id) => {
  ensure(db);
  // A cancelled contact can still be opened, read-only, from the Contacts list.
  const gone = (db.cancelled || []).find((x) => x.id === id);
  return full(db, gone || findContact(db, id));
};

export function createContact(db, body = {}) {
  ensure(db);
  const n = db.contactSeq++;
  const channel = body.channel === 'person' ? 'person' : 'phone';
  const k = {
    id: newId('k'), ref: 'EV-26-' + String(n).padStart(6, '0'), channel,
    // A call's Call Log ID comes from the phone system and is typed in; a visit's ID is made here.
    // v5.11: in person has no ID; the provider where it happened is typed in.
    logId: '', site: channel === 'person' ? String(body.site || '') : '',
    startedAt: new Date().toISOString(), endedAt: null, status: 'open', closedKind: null, staff: db.userId,
    clientId: null, identity: null, candidateId: null, possibleClientId: null, path: null, group: '', priorRefs: [], linkedPrior: null,
    anon: { name: '', last: '', zip: '', county: 'Allegheny', language: 'English' }, unverifiedName: '', unverifiedFirst: '', unverifiedLast: '',
    intake: { safety: null, caller: null, callerFirst: '', callerLast: '', callerRelation: '', callerPhone: '', callerDetail: '', clientFirst: '', clientLast: '', age: null, story: '', reason: null, reasonText: '', coverage: null, coverageDetail: '', found: null, foundDetail: '', privacy: null, callerConfirmed: null, coverageConfirmed: null, consent: null, consentBy: '', consentAt: '', consentOnFile: '', optIn: null },
    fresh: true, direction: body.direction === 'out' ? 'out' : 'in', purpose: null,
    reach: blankReach(), demo: blankDemo(), identifiedIn: null,
    screening: { mh: null, ph: null, house: null, food: null, su: null },
    needs: [], interactions: [], time: [], followUp: { ok: null, how: 'Phone call', time: '', date: '', note: '' }, onsite: { idCheck: null, consentSigned: '', docs: [] },
    notes: [], actions: [], links: [], urgent: null, abandoned: null, correction: null, corrections: [], log: [], reminderId: null, createdAt: new Date().toISOString()
  };
  appendLog(k, [{ key: 'start', text: channel === 'person' ? 'Started an in-person visit at ' + k.site : k.direction === 'out' ? 'Started an outreach call' : 'Started a phone call' }], db.userId);
  // Outreach for an action item or a referral: the call is about that item, and the person is usually known.
  let clientId = body.clientId;
  if (body.actionId) {
    const a = db.actions.find((x) => x.id === body.actionId); if (!a) throw new NotFound('Action item');
    k.direction = 'out'; k.purpose = { kind: 'action', actionId: a.id, referralId: '', text: a.text };
    clientId = a.clientId;
    if (!CLOSED_STATUS.includes(a.status)) a.status = 'progress';
  } else if (body.referralId) {
    const r = findReferral(db, body.referralId);
    k.direction = 'out'; k.purpose = { kind: 'referral', actionId: '', referralId: r.id, text: 'Referral from ' + r.source + ': ' + r.reason };
    Object.assign(k.intake, { clientFirst: r.person.first, clientLast: r.person.last });
    if (r.person.dob) k.demo.dob = r.person.dob;
    if (r.person.phone) k.reach.phone = r.person.phone;
    if (r.person.zip) k.reach.zip = r.person.zip;
    const c = r.clientId ? findClient(db, r.clientId) : null;
    if (c && (c.colabs.indexOf('ASC') >= 0 || c.ascDischarge)) clientId = c.id; else if (c) { k.candidateId = c.id; k.path = 'client'; }
    if (r.status === 'new') r.status = 'contacted';
    r.contactIds.push(k.id);
    r.log.push({ at: k.startedAt, by: db.userId, text: 'Reached by phone: ' + k.ref });
  } else if (body.direction === 'out' && body.purpose) k.purpose = { kind: 'other', actionId: '', referralId: '', text: String(body.purpose).slice(0, 300) };
  if (k.purpose) appendLog(k, [{ key: 'purpose', text: 'Calling about: ' + k.purpose.text }], db.userId);
  if (clientId) {
    const c = findClient(db, clientId);
    // v5: a contact can start from anyone's record. Someone new to ASC is Unconfirmed until they opt in.
    const back = !!c.ascDischarge, fresh = c.colabs.indexOf('ASC') < 0 && !back;
    enroll(c); // a discharged client who comes back is re-enrolled
    c.ascManual = null; // a new contact puts their status back on its own rules
    Object.assign(k, { clientId: c.id, identity: 'matched', path: 'client', identifiedIn: 'profile', candidateId: null });
    if (c.ascOptIn) k.intake.optIn = 'Yes';
    consentFromRecord(k, c);
    k.intake.age = ageGroupFor(c.dob);
    appendLog(k, [{ key: 'identity', text: 'Started from ' + c.first + ' ' + c.last + '’s record' + (back ? ', back in ASC after a discharge' : fresh ? ', new to ASC' : '') }], db.userId);
    syncAscService(db, c);
  }
  db.contacts.unshift(k);
  // Calling back after a dropped call: this contact is tied to the one that dropped.
  if (body.actionId) {
    const src = db.contacts.find((x) => x.id !== k.id && x.closedKind === 'abandoned' && x.links.some((l) => l.actionId === body.actionId));
    if (src) {
      k.group = src.group || src.id; if (!src.group) src.group = k.group;
      k.priorRefs = db.contacts.filter((x) => x.id !== k.id && x.group === k.group).map((x) => x.ref);
      appendLog(k, [{ key: 'tie', text: 'Calling back after ' + src.ref + ' ended early' }], db.userId);
    }
  }
  return full(db, k);
}

// v5.13: a follow-up is scheduled or not. When it is, one action item for the coordinator on the date they picked,
// kept in step with the date and note; when it's turned off, that item goes (unless it's done). The 7-day and 90-day
// items made before v5.13 are left as they are. An anonymous contact keeps the item on the contact.
function syncFollowUps(db, k) {
  const changed = [], removed = [];
  const f = k.followUp || {};
  const on = f.ok === 'Yes' && /^\d{4}-\d{2}-\d{2}$/.test(f.date || '');
  if (!k.clientId) {
    const i = k.actions.findIndex((a) => a.auto === 'scheduled');
    const want = on ? followUpItem(k, k.anon && k.anon.name) : null;
    if (!want) { if (i >= 0 && !k.actions[i].done) k.actions.splice(i, 1); }
    else if (i >= 0) { if (!k.actions[i].done) Object.assign(k.actions[i], { text: want.text, due: want.due }); }
    else k.actions.unshift({ id: newId('ka'), text: want.text, assignee: k.staff, due: want.due, done: false, edited: false, auto: 'scheduled' });
    return { changed, removed };
  }
  const link = k.links.find((l) => l.auto === 'scheduled');
  const existing = link && db.actions.find((a) => a.id === link.actionId);
  if (!on) {
    if (existing && !existing.done) { db.actions.splice(db.actions.indexOf(existing), 1); removed.push(existing.id); }
    if (link) k.links = k.links.filter((l) => l !== link);
    return { changed, removed };
  }
  const c = findClient(db, k.clientId);
  const guardian = c.guardian && k.intake.caller === 'Parent or guardian' ? c.guardian.name.split(' ')[0] : c.first;
  const want = followUpItem(k, guardian);
  if (existing) {
    if (!existing.done && (existing.text !== want.text || existing.due !== want.due)) { existing.text = want.text; existing.due = want.due; changed.push(existing); }
    return { changed, removed };
  }
  const a = { id: newId('a'), clientId: c.id, tag: 'ASC', text: want.text, assignee: k.staff, due: want.due, done: false, edited: false };
  db.actions.unshift(a); changed.push(a);
  if (link) link.actionId = a.id; else k.links.push({ actionId: a.id, ixId: null, auto: 'scheduled' });
  return { changed, removed };
}

const SECTIONS = ['intake', 'screening', 'followUp', 'onsite', 'anon', 'reach', 'demo'];
const LISTS = ['needs', 'interactions', 'time', 'notes', 'actions'];

// What can still change once a contact is closed: case notes and action items (and their links).
const AFTER_CLOSE = ['notes', 'actions', 'addLinks', 'removeLinks'];
// What a supervisor can correct on a closed contact. Who the contact is (identity, links) stays as closed.
const CORRECTABLE = ['intake', 'screening', 'needs', 'interactions', 'time', 'followUp', 'onsite', 'anon', 'reach', 'demo', 'site', 'channel', 'dropIxLinks'];
const text = (v, max) => String(v == null ? '' : v).slice(0, max);
const cleanSection = (v) => {
  const out = {};
  Object.keys(v).slice(0, 60).forEach((key) => { const x = v[key]; out[key] = Array.isArray(x) ? x.slice(0, 40).map((y) => text(y, 200)) : typeof x === 'boolean' || x === null ? x : typeof x === 'number' ? x : text(x, 4000); });
  return out;
};
const cleanNeed = (n) => ({ id: text(n.id, 40), name: text(n.name, 120), urg: text(n.urg, 40), outcome: text(n.outcome, 120), outcomeNote: text(n.outcomeNote, 2000), outcomeAuto: n.outcomeAuto === true ? true : n.outcomeAuto === false ? false : null });
// Minutes stay as typed, but no single interaction is recorded as longer than 10 hours.
const cleanMin = (v) => { const t = text(v, 6).trim(); const m = Number(t); return t && m > 600 ? '600' : t; };
// Who they were referred to: a snapshot from the provider directory, or a name typed in for someone not in it.
const cleanReferral = (r) => (!r || typeof r !== 'object' || !text(r.name, 200) ? null
  : { providerId: text(r.providerId, 60), facilityId: text(r.facilityId, 80), name: text(r.name, 200), site: text(r.site, 200), phone: text(r.phone, 40), address: text(r.address, 300) });
// A range sets the minutes to its top (so units come out right); "custom" keeps the minutes typed.
// v5.11: time for one service string on a contact.
const cleanTime = (t) => {
  const range = MIN_RANGES[t.range] || t.range === 'custom' ? t.range : '';
  return { id: text(t.id, 60), service: text(t.service, 160), subtype: text(t.subtype, 160), range, min: MIN_RANGES[range] ? String(MIN_RANGES[range].min) : cleanMin(t.min), place: text(t.place, 120) };
};
const cleanIx = (x) => {
  const range = MIN_RANGES[x.range] || x.range === 'custom' ? x.range : '';
  return { id: text(x.id, 40), what: text(x.what, 300), need: text(x.need, 40), type: text(x.type, 120), subtype: text(x.subtype, 120), how: text(x.how, 60), range, min: MIN_RANGES[range] ? String(MIN_RANGES[range].min) : cleanMin(x.min), place: text(x.place, 120), notes: text(x.notes, 4000), referral: cleanReferral(x.referral) };
};

export function updateContact(db, id, patch = {}) {
  ensure(db);
  const k = findContact(db, id);
  if (k.status === 'closed') {
    // A Call Log ID can still be added to a closed call that has none.
    // A Call Log ID, or an in-person contact's provider, can still be added after closing when it was left out.
    const allowed = (k.correction ? AFTER_CLOSE.concat(CORRECTABLE) : AFTER_CLOSE).concat(k.channel === 'phone' && !k.logId ? ['logId'] : []).concat(k.channel === 'person' && !String(k.site || '').trim() ? ['site'] : []);
    const blocked = Object.keys(patch).filter((key) => allowed.indexOf(key) < 0);
    if (blocked.length) throw new BadRequest(k.correction ? 'Who the contact is can’t change in a correction.' : 'This contact is closed. Only case notes and action items can be added.');
    if (k.correction) Object.keys(patch).filter((key) => CORRECTABLE.indexOf(key) >= 0 && k.correction.changed.indexOf(key) < 0).forEach((key) => k.correction.changed.push(key));
  }
  const lines = describePatch(k, patch);
  delete k.fresh;
  SECTIONS.forEach((s) => { if (patch[s] && typeof patch[s] === 'object' && !Array.isArray(patch[s])) k[s] = { ...k[s], ...cleanSection(patch[s]) }; });
  LISTS.forEach((s) => {
    if (!Array.isArray(patch[s])) return;
    const list = patch[s].filter((x) => x && typeof x === 'object').slice(0, 100);
    k[s] = s === 'needs' ? list.map(cleanNeed) : s === 'interactions' ? list.map(cleanIx) : s === 'time' ? list.map(cleanTime).filter((t) => t.service) : list;
  });
  // Links are added and removed one at a time, so two screens saving at once can't drop each other's.
  if (Array.isArray(patch.addLinks)) patch.addLinks.forEach((l) => { if (l && l.actionId && !k.links.some((x) => x.actionId === l.actionId)) k.links.push({ actionId: String(l.actionId), ixId: l.ixId ? String(l.ixId) : null, auto: null }); });
  if (Array.isArray(patch.removeLinks)) k.links = k.links.filter((l) => patch.removeLinks.indexOf(l.actionId) < 0 || l.auto);
  if (patch.dropIxLinks) k.links = k.links.filter((l) => l.ixId !== patch.dropIxLinks);
  // Contact info a coordinator updates for a known client is kept on their record, as an ASC-reported address.
  const recordChanged = patch.reach && k.clientId ? saveAscAddress(db, k) : null;
  if ('channel' in patch) {
    k.channel = patch.channel === 'person' ? 'person' : 'phone';
    // v5.11: in person there's no Call Log ID; going back to phone, the coordinator types it in.
    if (k.channel === 'person') k.logId = '';
    else if (/^VS-/.test(k.logId)) k.logId = '';
  }
  if ('logId' in patch && k.channel === 'phone') {
    const id = text(patch.logId, 40).trim();
    if (id !== k.logId) lines.push({ key: 'logId', text: id ? 'Call Log ID: ' + id : 'Cleared the Call Log ID' });
    k.logId = id;
  }
  // v5.17: Urgent Routing records the transfer on the open contact; it's reviewed and closed from Wrap Up.
  if ('urgent' in patch && k.status === 'open') {
    const u = patch.urgent;
    const was = k.urgent;
    k.urgent = u && typeof u === 'object' && text(u.dest, 120) ? { dest: text(u.dest, 120), how: text(u.how, 120), need: text(u.need, 120), note: text(u.note, 2000), at: (was && was.at) || new Date().toISOString() } : null;
    if (k.urgent && (!was || was.dest !== k.urgent.dest)) lines.push({ key: 'urgent', text: 'Routed to ' + shown(k.urgent.dest) + ' (' + k.urgent.how.split(':')[0].toLowerCase() + ')' });
    if (!k.urgent && was) lines.push({ key: 'urgent', text: 'Took off the crisis transfer' });
  }
  if ('site' in patch) {
    const site = text(patch.site, 200);
    if (site.trim() !== String(k.site || '').trim()) lines.push({ key: 'site', text: site.trim() ? 'Took place at ' + site.trim() : 'Cleared where it took place' });
    k.site = site;
  }
  if ('path' in patch) k.path = patch.path === 'anon' || patch.path === 'client' ? patch.path : null;
  if ('candidateId' in patch) {
    const cand = patch.candidateId ? findClient(db, patch.candidateId) : null;
    if ((patch.candidateId || null) !== k.candidateId) lines.push({ key: 'candidate', text: cand ? 'Selected ' + cand.first + ' ' + cand.last + ' from MCI' : 'Cleared the MCI match' });
    k.candidateId = patch.candidateId || null;
  }
  if ('unverifiedName' in patch) k.unverifiedName = String(patch.unverifiedName || '');
  ['unverifiedFirst', 'unverifiedLast'].forEach((f) => { if (f in patch) k[f] = text(patch[f], 80); });
  if ('unverifiedFirst' in patch || 'unverifiedLast' in patch) k.unverifiedName = [k.unverifiedFirst, k.unverifiedLast].filter(Boolean).join(' ');
  // When consent is captured, and who gave it.
  if (patch.intake && 'consent' in patch.intake) k.intake.consentAt = k.intake.consent === 'Yes' ? new Date().toISOString() : '';
  // Opting in to ASC is the client's, so it goes on their record (and comes off if it was this contact's and is unchecked).
  let optChanged = null;
  if (patch.intake && 'optIn' in patch.intake && k.clientId) optChanged = syncOptIn(db, k);
  if (patch.intake && 'consent' in patch.intake && k.clientId) optChanged = syncConsent(db, k) || optChanged;
  if ('identity' in patch) {
    if (patch.identity !== 'unverified' && patch.identity !== null) throw new BadRequest('Link a client to set a matched identity.');
    if (k.clientId) throw new BadRequest('This contact is already on a client record.');
    k.identity = patch.identity;
    k.path = patch.identity === 'unverified' ? 'client' : k.path;
  }
  // The caller gave a reference number from an earlier contact.
  if ('priorRef' in patch) {
    const found = findByRef(db, patch.priorRef);
    if (!found) throw new BadRequest('No contact has the reference number ' + patch.priorRef + '.');
    k.group = found.group || found.id;
    if (!found.group) found.group = k.group;
    k.priorRefs = db.contacts.filter((x) => x.id !== k.id && x.group === k.group).map((x) => x.ref);
    if (found.clientId && !k.clientId) k.candidateId = found.clientId;
  }
  const moved = { notes: [], actions: [] };
  if ('linkedPrior' in patch) {
    if (patch.linkedPrior === 'linked') possibleLinks(db, k).forEach((x) => { x.clientId = k.clientId; x.identity = 'matched'; const m = moveToClient(db, x); moved.notes.push(...m.notes); moved.actions.push(...m.actions); });
    k.linkedPrior = patch.linkedPrior === 'linked' || patch.linkedPrior === 'no' ? patch.linkedPrior : null;
  }
  // Notes and action items belong to the client record once there is one.
  if (k.clientId && (k.notes.length || k.actions.length)) { const m = moveToClient(db, k); moved.notes.push(...m.notes); moved.actions.push(...m.actions); }
  const sync = syncFollowUps(db, k);
  appendLog(k, lines, db.userId, { correction: !!k.correction });
  const out = { contact: full(db, k), notes: moved.notes, actions: moved.actions.concat(sync.changed).map(clone), removeActions: sync.removed };
  if (recordChanged || optChanged) out.client = clientOut(db, recordChanged || optChanged);
  return out;
}

// The contact's opt-in answer, on the client's record. Returns the client when it changed.
function syncOptIn(db, k) {
  const c = findClient(db, k.clientId);
  if (k.intake.optIn === 'Yes' && !c.ascOptIn) { c.ascOptIn = { at: new Date().toISOString(), by: db.userId, contactId: k.id }; return c; }
  if (k.intake.optIn !== 'Yes' && c.ascOptIn && c.ascOptIn.contactId === k.id && k.status === 'open') { c.ascOptIn = null; return c; }
  return null;
}

function findByRef(db, text) {
  const d = String(text || '').replace(/\D/g, '');
  if (!d) return null;
  return db.contacts.find((x) => x.ref.replace(/\D/g, '').endsWith(d.padStart(6, '0')) || x.ref.replace(/\D/g, '') === d) || null;
}

// The reference-number lookup for a returning caller, before anything is attached to the contact.
export function lookupContact(db, ref) {
  ensure(db);
  const found = findByRef(db, ref);
  if (!found) throw new NotFound('Contact ' + ref);
  return contactSummary(db, found);
}

function moveToClient(db, k) {
  const moved = { notes: [], actions: [] };
  k.notes.forEach((n) => {
    const note = { id: n.id, clientId: k.clientId, date: n.date, edited: !!n.edited, restricted: !!n.restricted, tag: 'ASC', author: n.author || k.staff, text: n.text };
    db.notes.unshift(note); moved.notes.push(note);
  });
  k.actions.forEach((a) => {
    const act = { id: a.id, clientId: k.clientId, tag: 'ASC', text: a.text, assignee: a.assignee || k.staff, due: a.due || '', done: !!a.done, edited: !!a.edited };
    db.actions.unshift(act); moved.actions.push(act);
  });
  k.notes = []; k.actions = [];
  return moved;
}

// ------------------------------------------------------------------ contact info and demographics
// What's on file for a client, as intake shows it before the coordinator changes anything: the latest contact
// info ASC was given on an earlier contact, or else the address, phone and email on their record.
const ASC_SOURCE = { bucket: 'OBH', name: 'DCS - Administrative Service Coordination', code: 'ASC' };
const isAsc = (a) => (a.specificSources || []).some((x) => x.code === ASC_SOURCE.code) && /^asc-/.test(a.id);
const isoToday = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
function knownInfo(c, contactId) {
  const asc = (c.addresses || []).filter((a) => isAsc(a) && a.id !== 'asc-' + contactId && !a.end).sort((a, b) => (a.start < b.start ? 1 : -1))[0];
  const st = /\(([A-Z]{2})\)/.exec(asc ? asc.county : '');
  const reach = asc
    ? { street: asc.street === NO_STREET ? '' : asc.street, city: asc.city, state: st ? st[1] : 'PA', zip: asc.zip, phone: asc.phone ? asc.phone.number : '', email: asc.email || '' }
    : { street: (c.address && c.address.street) || '', city: (c.address && c.address.city) || '', state: (c.address && c.address.state) || (c.address && c.address.street ? 'PA' : ''), zip: (c.address && c.address.zip) || '', phone: c.phone || '', email: c.email || '' };
  const stamp = asc ? { source: 'ASC', asOf: asc.reports && asc.reports[0] ? asc.reports[0].date : asc.start } : (c.sources && c.sources.address) || { source: '', asOf: '' };
  const demo = {};
  DEMO_FIELDS.forEach(([key]) => { demo[key] = String(c[key] || ''); });
  return { reach, demo, source: stamp.source || '', asOf: stamp.asOf || '' };
}
const NO_STREET = 'No street address given';
// Saves the contact info from this contact on the client's record, as one address record reported to ASC (the
// program the info came from). Earlier ASC-reported records are ended: this one replaces them. Changing it back to
// what was on file removes it. Returns the client when their record changed.
function saveAscAddress(db, k) {
  const c = findClient(db, k.clientId);
  const id = 'asc-' + k.id;
  const known = knownInfo(c, k.id).reach;
  const eff = {};
  REACH_FIELDS.forEach(([key]) => { eff[key] = String(k.reach[key] != null ? k.reach[key] : known[key] || '').trim(); });
  const changed = REACH_FIELDS.some(([key]) => eff[key] !== String(known[key] || '').trim());
  const at = (c.addresses || []).findIndex((a) => a.id === id);
  if (!changed) { if (at < 0) return null; c.addresses.splice(at, 1); return c; }
  const today = isoToday();
  const state = (eff.state || 'PA').toUpperCase().slice(0, 2);
  const rec = {
    id, street: eff.street || NO_STREET, city: eff.city, township: '', county: state === 'PA' ? 'Allegheny' : 'Out of state (' + state + ')', zip: eff.zip,
    schoolDistrict: '', addressType: 'Reported', residential: !!eff.street, kind: 'home', useDescription: 'Given to ASC on ' + k.ref + (k.intake.caller && k.intake.caller !== 'The client' ? ', by the caller (' + k.intake.caller.toLowerCase() + ')' : ''),
    start: today, effDate: today, end: null, sources: [ASC_SOURCE.bucket], specificSources: [{ ...ASC_SOURCE }],
    reports: [{ agency: 'ASC – Allegheny County', date: today, method: k.channel === 'person' ? 'In person' : 'Phone call', county: 'Allegheny' }],
    certainty: k.intake.caller && k.intake.caller !== 'The client' ? 'low' : 'medium', conflict: '', email: eff.email,
    phone: eff.phone ? { number: eff.phone, type: 'Reported', validDate: today } : null, altPhones: [], providerLocation: '', facilityId: ''
  };
  if (!c.addresses) c.addresses = [];
  c.addresses.forEach((a) => { if (isAsc(a) && a.id !== id && !a.end) a.end = today; });
  if (at >= 0) c.addresses[at] = { ...rec, start: c.addresses[at].start, effDate: c.addresses[at].effDate }; else c.addresses.unshift(rec);
  return c;
}


const MCI = (db) => 'R' + String(1100000000 + db.clients.length * 7919 + db.contactSeq).slice(-10);

// Puts the contact on a client's record: an existing client (`clientId`) or one registered now (`newClient`).
// Enrolls the client in ASC, moves the contact's notes and action items over, and schedules follow-ups.
// Enrolls a client in ASC if they aren't already. Coming back after a discharge re-enrolls them.
function enroll(c) {
  const today = usOf(new Date());
  if (c.colabs.indexOf('ASC') < 0) c.colabs.push('ASC');
  if (c.ascDischarge) c.ascDischarge = null;
  if (!(c.enrollments || []).some((e) => e.name === ASC_ENROLLMENT && e.kind === 'active')) {
    c.enrollments = (c.enrollments || []).concat([{ name: ASC_ENROLLMENT, kind: 'active', status: 'Active', pct: 0, start: today, end: 'Ongoing', asOf: 'As of ' + today + ' | Today', stale: false }]);
  }
}

export function linkContact(db, id, body = {}) {
  ensure(db);
  const k = findContact(db, id);
  if (k.clientId) throw new BadRequest('This contact is already on a client record.');
  let c;
  let identity = 'matched';
  if (body.clientId) c = findClient(db, body.clientId);
  else if (body.newClient) {
    const f = body.newClient;
    if (!String(f.first || '').trim() || !String(f.last || '').trim() || !f.dob || !f.gender) throw new BadRequest('First name, last name, date of birth and gender are required.');
    const num = db.clients.length + 1;
    let cid = 'c' + num; while (db.clients.some((x) => x.id === cid)) cid += 'x';
    c = {
      id: cid, first: f.first.trim(), last: f.last.trim(), household: false, members: null, dob: f.dob, gender: f.gender, legalSex: f.gender,
      race: f.race || '', ethnicity: f.ethnicity || '', marital: f.marital || '', living: f.living || '', language: f.language || 'English',
      mci: MCI(db), ssn4: String(f.ssn || '').replace(/\D/g, '').slice(-4), ssnFull: '', dhs: '', dpw: '', phone: f.phone || '', email: f.email || '',
      address: { street: f.street || '', city: f.city || '', state: f.state || 'PA', zip: f.zip || '', school: '', ward: '', facility: null },
      colabs: [], starred: null, favorited: '', guardian: null, coverage: null, enrollments: [], services: [], instances: [], justice: null,
      sources: { address: { source: 'ASC', asOf: usOf(new Date()) }, phone: { source: 'ASC', asOf: usOf(new Date()) }, email: { source: '', asOf: '' } },
      addresses: f.street ? [{ id: 'addr0', street: f.street, city: f.city || '', township: '', county: f.county || 'Allegheny', zip: f.zip || '', schoolDistrict: '', addressType: 'Permanent', residential: true, kind: 'home', useDescription: 'Residence', start: new Date().toISOString().slice(0, 10), effDate: '', end: null, sources: ['Self'], specificSources: [{ bucket: 'Self', name: 'ASC intake', code: 'ASC' }], reports: [{ agency: 'ASC', date: usOf(new Date()), method: 'Phone', county: f.county || 'Allegheny' }], certainty: 'medium', conflict: '', email: f.email || '', phone: f.phone ? { number: f.phone, type: 'Reported', validDate: isoToday() } : null, altPhones: [], providerLocation: '', facilityId: '' }] : []
    };
    db.clients.push(c);
    identity = 'new';
  } else throw new BadRequest('Choose a client or register a new one.');

  // v5.19: what linking changes, so taking the client off again can put it back
  const wasEnrolled = (c.enrollments || []).some((e) => e.name === ASC_ENROLLMENT && e.kind === 'active');
  const hadColab = c.colabs.indexOf('ASC') >= 0;
  const hadOptIn = !!c.ascOptIn, hadConsent = !!c.ascConsent, hadManual = c.ascManual || null;
  enroll(c);
  c.ascManual = null;
  Object.assign(k, { clientId: c.id, identity, path: 'client', candidateId: null, unverifiedName: '', identifiedIn: body.from === 'intake' ? 'intake' : 'identify' });
  delete k.fresh;
  if (c.ascOptIn) k.intake.optIn = 'Yes'; else syncOptIn(db, k);
  if (c.ascConsent) consentFromRecord(k, c); else if (k.intake.consent === 'Yes') syncConsent(db, k);
  // A referral's person who is now on a record and enrolled.
  if (k.purpose && k.purpose.referralId) {
    const r = (db.ascReferrals || []).find((x) => x.id === k.purpose.referralId);
    if (r) { r.clientId = c.id; r.status = 'enrolled'; r.log.push({ at: new Date().toISOString(), by: db.userId, text: 'Enrolled in ASC on ' + k.ref }); }
  }
  if (!k.intake.age) k.intake.age = ageGroupFor(c.dob);
  // Contact info typed before they were found goes on their record. A new client's record was just made from it.
  if (identity !== 'new' && REACH_FIELDS.some(([key]) => k.reach[key] != null)) saveAscAddress(db, k);
  // Earlier calls tied by the caller's reference number are theirs by definition.
  const earlier = { notes: [], actions: [] };
  if (k.group) db.contacts.forEach((x) => {
    if (x.id === k.id || x.group !== k.group || x.clientId) return;
    x.clientId = c.id; x.identity = 'matched';
    const m = moveToClient(db, x); earlier.notes.push(...m.notes); earlier.actions.push(...m.actions);
  });
  if (k.group) k.linkedPrior = 'linked';
  const moved = moveToClient(db, k);
  k.linkUndo = { newEnrollment: !wasEnrolled, colabAdded: !hadColab, hadOptIn, hadConsent, manual: hadManual, notes: moved.notes.map((n) => n.id), actions: moved.actions.map((a) => a.id) };
  const sync = syncFollowUps(db, k);
  syncAscService(db, c);
  appendLog(k, [{ key: 'identity', text: (identity === 'new' ? 'Registered ' + c.first + ' ' + c.last + ' in MCI' : 'Matched ' + c.first + ' ' + c.last + ' in MCI') + ' and put the contact on their record' }].concat(earlier.notes.length || earlier.actions.length || k.group ? [{ key: 'linkedPrior', text: 'Earlier contacts moved to their record' }] : []), db.userId);
  return { contact: full(db, k), client: clientOut(db, c), notes: moved.notes.concat(earlier.notes), actions: moved.actions.concat(earlier.actions, sync.changed).map(clone), removeActions: sync.removed };
}

// v5.19: take the client off an open contact (the wrong person was picked), so another can be found or it can stay
// anonymous. What linking did is undone: the contact's own notes and action items come back to it, the scheduled
// follow-up and the contact info it saved leave their record, and consent and opt-in given on this contact are
// cleared. If this contact is what enrolled them in ASC, and they have no other contact, the enrollment goes too.
// Case notes and action items added to their record during the call stay there.
export function unlinkContact(db, id) {
  ensure(db);
  const k = findContact(db, id);
  if (k.status !== 'open') throw new BadRequest('Only an open contact can change who the client is. Ask a supervisor to correct a closed one.');
  if (!k.clientId) throw new BadRequest('This contact isn’t on a client record.');
  const c = findClient(db, k.clientId);
  const u = k.linkUndo || {};
  const removeActions = [], removeNotes = [];
  // The scheduled follow-up made on their record for this contact
  (k.links || []).filter((l) => l.auto === 'scheduled').forEach((l) => {
    const a = db.actions.find((x) => x.id === l.actionId);
    if (a && !a.done) { db.actions.splice(db.actions.indexOf(a), 1); removeActions.push(a.id); }
  });
  k.links = (k.links || []).filter((l) => l.auto !== 'scheduled');
  // The contact's own notes and action items, moved to their record when they were found, come back
  (u.notes || []).forEach((nid) => {
    const n = db.notes.find((x) => x.id === nid); if (!n) return;
    db.notes.splice(db.notes.indexOf(n), 1); removeNotes.push(n.id);
    k.notes.push({ id: n.id, text: n.text, restricted: !!n.restricted, date: n.date, author: n.author, edited: !!n.edited });
  });
  (u.actions || []).forEach((aid) => {
    const a = db.actions.find((x) => x.id === aid); if (!a) return;
    db.actions.splice(db.actions.indexOf(a), 1); removeActions.push(a.id);
    k.actions.push({ id: a.id, text: a.text, assignee: a.assignee, due: a.due, done: !!a.done, edited: !!a.edited });
  });
  if (c.ascConsent && c.ascConsent.contactId === k.id) c.ascConsent = null;
  if (c.ascOptIn && c.ascOptIn.contactId === k.id) c.ascOptIn = null;
  c.addresses = (c.addresses || []).filter((a) => a.id !== 'asc-' + k.id);
  const others = db.contacts.some((x) => x.id !== k.id && x.clientId === c.id);
  if (u.newEnrollment && !others) {
    c.enrollments = (c.enrollments || []).filter((e) => !(e.name === ASC_ENROLLMENT && e.kind === 'active'));
    if (u.colabAdded) c.colabs = c.colabs.filter((x) => x !== 'ASC');
    c.services = (c.services || []).filter((s) => s.id !== 'asc');
    c.instances = (c.instances || []).filter((i) => i.service !== ASC_SERVICE);
    if (u.manual) c.ascManual = u.manual;
  }
  const name = c.first + ' ' + c.last;
  Object.assign(k, { clientId: null, identity: null, path: null, candidateId: null, identifiedIn: null, linkUndo: null });
  k.intake.optIn = null; k.intake.consentOnFile = ''; k.intake.coverageConfirmed = null; k.intake.callerConfirmed = null;
  if (k.group) k.linkedPrior = null;
  const sync = syncFollowUps(db, k);
  if (u.newEnrollment && !others) { /* no service rows to rebuild */ } else syncAscService(db, c);
  appendLog(k, [{ key: 'identity', text: 'Took ' + name + ' off the contact' }], db.userId);
  return { contact: full(db, k), client: clientOut(db, c), removeNotes, removeActions: removeActions.concat(sync.removed) };
}

// ASC shows on the client's Services tab: one service row, with one instance per contact (its units and site).
const ASC_SERVICE = 'Administrative Service Coordination';
const ASC_PROVIDER = 'DHS ASC';
export function syncAscService(db, c) {
  if (!c || !(c.enrollments || []).some((e) => e.name === ASC_ENROLLMENT)) return;
  const mine = db.contacts.filter((x) => x.clientId === c.id).sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  const all = (c.enrollments || []).filter((e) => e.name === ASC_ENROLLMENT);
  const toKey = (us) => (us ? us.slice(6) + us.slice(0, 2) + us.slice(3, 5) : '');
  const first = all.map((e) => e.start).sort((a, b) => (toKey(a) < toKey(b) ? -1 : 1))[0] || (mine.length ? usOf(new Date(mine[0].startedAt)) : usOf(new Date()));
  const dates = mine.map((x) => usOf(new Date(x.startedAt))).concat(c.ascDischarge ? [usOf(new Date(c.ascDischarge.at))] : []);
  const last = dates.sort((a, b) => (toKey(a) < toKey(b) ? -1 : 1)).pop() || first;
  c.services = (c.services || []).filter((s) => s.id !== 'asc');
  c.services.unshift({ id: 'asc', service: ASC_SERVICE, area: 'Service Coordination', program: 'Service Coordination', first, last, added: first, all: [ASC_PROVIDER], grouped: [ASC_PROVIDER] });
  c.instances = (c.instances || []).filter((i) => i.service !== ASC_SERVICE).concat(mine.map((x) => {
    const t = totals(x);
    return { service: ASC_SERVICE, provider: ASC_PROVIDER, facility: x.channel === 'person' ? x.site || 'ASC site' : 'ASC call center', program: 'Service Coordination', dx: '—', units: String(t.units), rate: 'TBD', rateType: 'Per 15 min', cost: 'TBD', status: x.status === 'open' ? 'Active' : 'Pending', first: usOf(new Date(x.startedAt)), last: usOf(new Date(x.endedAt || x.startedAt)) };
  }));
}

export function closeContact(db, id, body = {}) {
  ensure(db);
  const k = findContact(db, id);
  if (k.status === 'closed') throw new BadRequest('This contact is already closed.');
  if (body.logId != null && k.channel === 'phone') k.logId = text(body.logId, 40).trim();
  // v5.2: nothing stops a contact closing. What's missing is recorded on it (`incomplete`) and shown wherever it's
  // listed, so it can be finished later. Needs with no outcome are kept open.
  const gaps = { logId: k.channel === 'phone' && !k.logId, site: k.channel === 'person' && !String(k.site || '').trim(), needs: false, outcomes: [] };
  if (body.abandoned) {
    const a = body.abandoned;
    if (!ABANDON_REASONS.includes(a.reason)) throw new BadRequest('Choose how it ended.');
    k.abandoned = { reason: a.reason, note: text(a.note, 2000), callback: !!a.callback, at: new Date().toISOString() };
    k.needs = k.needs.map((n) => ({ ...n, outcome: n.outcome || OPEN }));
    k.closedKind = 'abandoned';
  } else if (body.urgent || k.urgent) {
    // v5.17: a transfer recorded from Urgent Routing closes as a transfer when Wrap Up is submitted.
    const u = body.urgent || k.urgent;
    k.urgent = { dest: String(u.dest || ''), how: String(u.how || ''), need: String(u.need || ''), note: String(u.note || ''), at: (k.urgent && k.urgent.at) || new Date().toISOString() };
    k.needs = k.needs.map((n) => ({ ...n, outcome: n.name === u.need ? CRISIS : (n.outcome || OPEN) }));
    k.closedKind = 'urgent';
  } else {
    gaps.needs = !k.needs.length;
    gaps.outcomes = k.needs.filter((n) => !n.outcome).map((n) => n.id);
    k.needs = k.needs.map((n) => ({ ...n, outcome: n.outcome || OPEN }));
    k.closedKind = k.clientId ? 'client' : 'anon';
  }
  k.status = 'closed';
  k.endedAt = new Date().toISOString();
  if (gaps.logId || gaps.site || gaps.needs || gaps.outcomes.length) k.incomplete = gaps; else delete k.incomplete;
  const missing = incompleteOf(k);
  appendLog(k, [{ key: 'close', text: (k.closedKind === 'urgent' ? 'Closed as a transfer to ' + shown(k.urgent.dest) + ' (' + k.urgent.how.split(':')[0].toLowerCase() + ')' : k.closedKind === 'abandoned' ? 'Ended early: ' + k.abandoned.reason.toLowerCase() : 'Closed the contact') + (missing.length ? '. Closed without: ' + missing.join('; ') : '') }], db.userId);
  // The automatic summary: a case note on the client's record, or on the contact while the person is anonymous.
  const notes = [addNote(db, k, summaryNote(k, staffLabel(db, k.staff)), k.staff)].filter(Boolean);
  k.summarized = true; // contacts closed before v4.0.2 have no summary note
  const reminder = remindOpenItems(db, k);
  if (k.clientId) syncAscService(db, findClient(db, k.clientId));
  const changed = reminder ? [clone(reminder)] : [];
  // A call that ended early can leave a reminder to call them back, due today.
  if (k.abandoned && k.abandoned.callback) {
    const c = k.clientId ? findClient(db, k.clientId) : null;
    const who = c ? c.first + ' ' + c.last : callbackName(k);
    const a = { id: newId('a'), tag: 'ASC', text: 'Call back ' + who + ': ' + k.abandoned.reason.toLowerCase() + ' on ' + k.ref, assignee: k.staff, due: isoToday(), done: false, edited: false, status: 'open', attempts: [], createdAt: new Date().toISOString() };
    if (c) { a.clientId = c.id; db.actions.unshift(a); changed.push(clone(a)); } else k.actions.unshift(a);
    k.links.push({ actionId: a.id, ixId: null, auto: null });
    appendLog(k, [{ key: 'callback', text: 'Callback reminder for today: ' + a.text }], k.staff);
  }
  // v5.5: each need left open becomes an action item for this coordinator.
  if (k.closedKind !== 'abandoned') {
    const items = needItems(db, k);
    items.forEach((a) => { if (k.clientId) changed.push(clone(a)); });
    if (items.length) appendLog(k, [{ key: 'need.items', text: 'Follow-up action items for ' + plural(items.length, 'open need', 'open needs') + ': ' + items.map((a) => a.need.name).join(', ') }], k.staff);
  }
  // The call an action item asked for happened, so the item is done. A call that ended early didn't finish it.
  if (k.closedKind === 'abandoned') return { contact: full(db, k), notes, actions: changed, client: k.clientId ? clientOut(db, findClient(db, k.clientId)) : undefined };
  if (k.purpose && k.purpose.actionId) {
    const a = db.actions.find((x) => x.id === k.purpose.actionId);
    if (a && !CLOSED_STATUS.includes(a.status)) { a.status = 'done'; a.done = true; changed.push(clone(a)); appendLog(k, [{ key: 'purpose.done', text: 'Marked “' + a.text + '” done' }], db.userId); }
  }
  return { contact: full(db, k), notes, actions: changed, client: k.clientId ? clientOut(db, findClient(db, k.clientId)) : undefined };
}
// What a contact was closed without, as it stands now: adding the Call Log ID later, or a supervisor's correction,
// takes it off the list.
export function incompleteOf(k) {
  const g = k.status === 'closed' && k.incomplete;
  if (!g) return [];
  const out = [];
  if (g.logId && k.channel === 'phone' && !k.logId) out.push('Call Log ID');
  if (g.site && k.channel === 'person' && !String(k.site || '').trim()) out.push('Provider where it took place');
  if (g.needs && !k.needs.length) out.push('No needs recorded');
  const kept = k.needs.filter((n) => (g.outcomes || []).includes(n.id) && n.outcome === OPEN && !n.resolvedAt);
  if (kept.length) out.push('No outcome chosen for ' + kept.map((n) => n.name).join(', ') + ' (kept open)');
  return out;
}
const callbackName = (k) => [k.anon.name, k.anon.last].filter(Boolean).join(' ') || k.unverifiedName || [k.intake.callerFirst, k.intake.callerLast].filter(Boolean).join(' ') || 'the caller';

// Action items still open from this conversation: ones added during it (or tied to its interactions), not the
// automatic 7-day and 90-day follow-ups. Anonymous contacts keep theirs on the contact.
export function openItemsFrom(db, k) {
  if (!k.clientId) return k.actions.filter((a) => !a.done && a.id !== k.reminderId);
  const autos = k.links.filter((l) => l.auto).map((l) => l.actionId);
  const linked = k.links.filter((l) => !l.auto).map((l) => l.actionId);
  // Reminders from any contact are about other items, never items of their own.
  const reminders = new Set(db.contacts.map((x) => x.reminderId).filter(Boolean));
  return db.actions.filter((a) => a.clientId === k.clientId && !a.done && !reminders.has(a.id) && autos.indexOf(a.id) < 0 &&
    (linked.indexOf(a.id) >= 0 || (a.tag === 'ASC' && a.createdAt && a.createdAt >= k.startedAt)));
}

// When a conversation ends with open action items, the coordinator gets a reminder to check on them in three
// business days. One per contact.
function remindOpenItems(db, k) {
  if (k.reminderId) return null;
  const open = openItemsFrom(db, k);
  if (!open.length) return null;
  const c = k.clientId ? findClient(db, k.clientId) : null;
  const a = { id: newId('a'), tag: 'ASC', text: 'Check on ' + plural(open.length, 'open action item', 'open action items') + ' from ' + k.ref + (c ? ' with ' + c.first : ''), assignee: k.staff, due: addBusinessDays(dayOf(k.endedAt), 3), done: false, edited: false, createdAt: new Date().toISOString() };
  if (c) { a.clientId = c.id; db.actions.unshift(a); } else k.actions.unshift(a);
  k.reminderId = a.id;
  appendLog(k, [{ key: 'reminder', text: 'Reminder set for ' + addBusinessDays(dayOf(k.endedAt), 3).replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1') + ': ' + a.text }], k.staff);
  return c ? a : null;
}

// A case note from the system: on the client's record, or on the contact while the person is anonymous.
function addNote(db, k, text, author) {
  if (k.clientId) return createNote(db, k.clientId, { tag: 'ASC', author, text });
  k.notes.unshift({ id: newId('kn'), text, restricted: false, date: usOf(new Date()), author, edited: false });
  return null;
}

// Supervisors correct closed contacts. Opening a correction needs a reason; every change is saved as it's made,
// and finishing records who changed what and why, as a case note and on the contact.
export function startCorrection(db, id, body = {}) {
  ensure(db);
  const k = findContact(db, id);
  if (!isSupervisor(db)) throw new Forbidden('Only an ASC supervisor can edit a closed contact.');
  if (k.status !== 'closed') throw new BadRequest('This contact is still open. Edit it directly.');
  if (k.correction) throw new BadRequest('This contact is already being corrected by ' + staffLabel(db, k.correction.by) + '.');
  const reason = String(body.reason || '').trim().slice(0, 1000);
  if (!reason) throw new BadRequest('Give a reason for the correction.');
  k.correction = { by: db.userId, at: new Date().toISOString(), reason, changed: [] };
  appendLog(k, [{ key: 'correction.start', text: 'Correction started: “' + reason + '”' }], db.userId, { correction: true });
  return { contact: full(db, k), notes: [] };
}

const FIELD_NAMES = { intake: 'intake', screening: 'screening', needs: 'needs and outcomes', interactions: 'interactions', time: 'time by service', followUp: 'follow-up', onsite: 'on-site steps', anon: 'anonymous details', site: 'site', channel: 'contact type', dropIxLinks: 'interactions' };
export function finishCorrection(db, id) {
  ensure(db);
  const k = findContact(db, id);
  if (!k.correction) throw new BadRequest('This contact isn’t being corrected.');
  if (!isSupervisor(db)) throw new Forbidden('Only an ASC supervisor can edit a closed contact.');
  if (!k.needs.length) throw new BadRequest('Add at least one need before saving.');
  const open = k.needs.filter((n) => !n.outcome);
  if (open.length) throw new BadRequest('Give each need an outcome before saving: ' + open.map((n) => n.name).join(', ') + '.');
  const c = k.correction;
  const changed = [...new Set(c.changed.map((f) => FIELD_NAMES[f] || f))];
  const entry = { by: c.by, at: new Date().toISOString(), reason: c.reason, changed };
  k.corrections.push(entry);
  k.correction = null;
  appendLog(k, [{ key: 'correction.end', text: 'Correction saved' + (changed.length ? ': ' + changed.join(', ') : '') }], entry.by, { correction: true });
  const text = 'ASC correction to ' + k.ref + ', ' + usOf(new Date(entry.at)) + ', ' + staffLabel(db, entry.by) + '.\nReason: ' + entry.reason + '\nChanged: ' + (changed.length ? changed.join(', ') : 'nothing') + '.\n\n' + summaryNote(k, staffLabel(db, k.staff));
  const notes = [addNote(db, k, text, entry.by)].filter(Boolean);
  return { contact: full(db, k), notes };
}

// Prototype only: switch between a coordinator and a supervisor to try both roles.
export const DEMO_USERS = ['u1', 'u4'];
export function switchUser(db, body = {}) {
  ensure(db);
  if (DEMO_USERS.indexOf(body.userId) < 0) throw new BadRequest('Unknown user.');
  db.userId = body.userId;
  return { ok: true };
}

// Everything a coordinator needs when a person comes back: what is still open, then each past contact.
export function contactHistory(db, q = {}) {
  ensure(db);
  let related = [];
  let current = null;
  if (q.contactId) current = findContact(db, q.contactId);
  const clientId = q.clientId || (current && current.clientId);
  const group = current && current.group;
  related = db.contacts.filter((x) => (!current || x.id !== current.id) && (
    (clientId && (x.clientId === clientId || x.possibleClientId === clientId)) || (group && x.group === group)
  ));
  related.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  const staffName = (sid) => { const s = db.staff.find((x) => x.id === sid); return s ? s.first + ' ' + s.last : sid; };
  const open = [];
  const seenNeeds = new Set();
  // Each open item says where it came from, so a screen can act on it: add the need to this contact, mark an
  // action item done, or open the contact it came from.
  const due = (a) => (a.due ? a.due.slice(5, 7) + '/' + a.due.slice(8, 10) + '/' + a.due.slice(0, 4) : 'no date');
  related.forEach((x) => x.needs.forEach((n) => {
    if (seenNeeds.has(n.name)) return;
    seenNeeds.add(n.name);
    if (n.outcome === OPEN && !n.resolvedAt && x.status === 'closed') open.push({ kind: 'Open need', text: n.name, need: n.name, needId: n.id, urg: n.urg, contactId: x.id, ref: x.ref, meta: n.urg + ' · open since ' + usOf(new Date(x.startedAt)) + ' · ' + staffName(x.staff) + ' · ' + x.ref });
  }));
  related.forEach((x) => x.actions.filter((a) => !a.done).forEach((a) => open.push({ kind: 'Action item', text: a.text, contactId: x.id, ref: x.ref, actionId: a.id, meta: staffName(a.assignee) + ' · due ' + due(a) + ' · from ' + x.ref })));
  const tries = (a) => (a.attempts && a.attempts.length ? ' · ' + plural(a.attempts.length, 'call attempt', 'call attempts') : '');
  if (clientId) db.actions.filter((a) => a.clientId === clientId && a.tag === 'ASC' && !a.done).forEach((a) => open.push({ kind: 'Action item', text: a.text, actionId: a.id, clientId, status: a.status || 'open', meta: staffName(a.assignee) + ' · due ' + due(a) + tries(a) }));
  return {
    openItems: open,
    contacts: related.map((x) => ({
      ...contactSummary(db, x), staffName: staffName(x.staff), possible: !x.clientId && !!clientId,
      interactions: x.interactions, notes: ((own) => own.concat(x.intake.story && !own.length ? [x.intake.story] : []))(x.notes.map((n) => n.text).filter((t) => !isSummaryNote(t))),
      screening: SCREENING.filter((s) => x.screening[s.key]).map((s) => s.label + ': ' + x.screening[s.key]),
      minutes: x.endedAt ? Math.round((new Date(x.endedAt) - new Date(x.startedAt)) / 60000) : 0,
      // The full record, for the opt-in view of everything the coordinator filled in, and the step-by-step log.
      record: { id: x.id, ref: x.ref, channel: x.channel, direction: x.direction, purpose: x.purpose, site: x.site, startedAt: x.startedAt, endedAt: x.endedAt, status: x.status, closedKind: x.closedKind, staff: x.staff, identity: x.identity, unverifiedName: x.unverifiedName, path: x.path, anon: x.anon, intake: x.intake, screening: x.screening, needs: x.needs, interactions: x.interactions, time: x.time, followUp: x.followUp, onsite: x.onsite, urgent: x.urgent, corrections: x.corrections, log: x.log, clientId: x.clientId },
      totalsText: plural(x.interactions.length, 'interaction', 'interactions')
    }))
  };
}

// ================================================================== supervisor tools
const requireSupervisor = (db) => { if (!isSupervisor(db)) throw new Forbidden('Only an ASC supervisor can do this.'); };
const ascStaff = (db) => (db.staff || []).filter((s) => s.role === 'ASC Coordinator' || s.role === SUPERVISOR);
const activeEnrollment = (c) => (c.enrollments || []).find((e) => e.name === ASC_ENROLLMENT && e.kind === 'active');
const isoDay = (iso) => (iso ? iso.slice(5, 7) + '/' + iso.slice(8, 10) + '/' + iso.slice(0, 4) : '');

// ------------------------------------------------------------------ reassignment
// Everyone's open ASC work: contacts in progress and open ASC action items (on client records and on anonymous
// contacts), so a supervisor can move it when someone is out or leaves.
export function teamWork(db) {
  ensure(db); requireSupervisor(db);
  const name = (id) => { const c = db.clients.find((x) => x.id === id); return c ? clientName(c) : ''; };
  return {
    staff: ascStaff(db).map((s) => {
      const contacts = db.contacts.filter((k) => k.staff === s.id && k.status === 'open').map((k) => contactSummary(db, k));
      const actions = db.actions.filter((a) => a.assignee === s.id && a.tag === 'ASC' && !a.done).map((a) => ({ id: a.id, text: a.text, due: a.due, clientId: a.clientId, where: name(a.clientId) }))
        .concat(...db.contacts.map((k) => k.actions.filter((a) => a.assignee === s.id && !a.done).map((a) => ({ id: a.id, text: a.text, due: a.due, clientId: '', contactId: k.id, where: k.ref }))));
      actions.sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1));
      return { id: s.id, name: s.first + ' ' + s.last, role: s.role, contacts, actions };
    })
  };
}

export function reassign(db, body = {}) {
  ensure(db); requireSupervisor(db);
  const to = ascStaff(db).find((s) => s.id === body.to);
  if (!to) throw new BadRequest('Choose who to reassign to.');
  const contactIds = Array.isArray(body.contactIds) ? body.contactIds : [];
  const actionIds = Array.isArray(body.actionIds) ? body.actionIds : [];
  if (!contactIds.length && !actionIds.length) throw new BadRequest('Choose at least one contact or action item.');
  const contacts = [], actions = [];
  contactIds.forEach((id) => {
    const k = findContact(db, id);
    if (k.staff === to.id) return;
    const from = staffLabel(db, k.staff);
    k.staff = to.id;
    k.reassigned = { by: db.userId, at: new Date().toISOString() };
    appendLog(k, [{ key: 'reassign', text: 'Reassigned from ' + from + ' to ' + to.first + ' ' + to.last }], db.userId);
    contacts.push(full(db, k));
  });
  actionIds.forEach((id) => {
    const a = db.actions.find((x) => x.id === id);
    const stamp = { by: db.userId, at: new Date().toISOString() };
    if (a) { a.assignee = to.id; a.reassigned = stamp; actions.push(clone(a)); return; }
    const k = db.contacts.find((x) => x.actions.some((y) => y.id === id));
    if (!k) throw new NotFound('Action item');
    Object.assign(k.actions.find((y) => y.id === id), { assignee: to.id, reassigned: stamp });
    if (!contacts.some((c) => c.id === k.id)) contacts.push(full(db, k));
  });
  return { contacts, actions, moved: contacts.length + actions.length };
}

// ------------------------------------------------------------------ close-out requests and discharge
function closeoutView(db, r) {
  const c = findClient(db, r.clientId);
  const contacts = db.contacts.filter((k) => k.clientId === c.id);
  const openNeeds = [...new Set(contacts.flatMap((k) => k.needs.filter((n) => n.outcome === OPEN).map((n) => n.name)))];
  return {
    ...r, client: summary(c), byName: staffLabel(db, r.by), decidedByName: r.decidedBy ? staffLabel(db, r.decidedBy) : '',
    openContacts: contacts.filter((k) => k.status === 'open').length,
    openActions: db.actions.filter((a) => a.clientId === c.id && a.tag === 'ASC' && !a.done).length,
    openNeeds, lastContact: contacts.length ? contacts.map((k) => k.startedAt).sort().pop() : ''
  };
}

export function listCloseouts(db) {
  ensure(db);
  return (db.closeouts || []).slice().sort((a, b) => (a.at < b.at ? 1 : -1)).map((r) => closeoutView(db, r));
}

// A coordinator asks for a client to be closed out; it waits in the supervisor's queue.
export function requestCloseout(db, clientId, body = {}) {
  ensure(db);
  const c = findClient(db, clientId);
  if (!activeEnrollment(c)) throw new BadRequest(c.first + ' isn’t enrolled in ASC.');
  if ((db.closeouts || []).some((r) => r.clientId === c.id && r.status === 'pending')) throw new BadRequest('A close-out is already waiting for a supervisor.');
  const reason = DISCHARGE_REASONS_SET.has(body.reason) ? body.reason : '';
  if (!reason) throw new BadRequest('Choose a reason.');
  const r = { id: newId('co'), clientId: c.id, by: db.userId, at: new Date().toISOString(), reason, note: text(body.note, 2000), status: 'pending', decidedBy: '', decidedAt: '', decisionNote: '' };
  db.closeouts = (db.closeouts || []).concat([r]);
  return closeoutView(db, r);
}

export function cancelCloseout(db, id) {
  ensure(db);
  const r = (db.closeouts || []).find((x) => x.id === id);
  if (!r) throw new NotFound('Close-out request');
  if (r.status !== 'pending') throw new BadRequest('This request has already been decided.');
  if (r.by !== db.userId && !isSupervisor(db)) throw new Forbidden('Only the person who asked, or a supervisor, can withdraw it.');
  r.status = 'withdrawn'; r.decidedBy = db.userId; r.decidedAt = new Date().toISOString();
  return closeoutView(db, r);
}

export function decideCloseout(db, id, body = {}) {
  ensure(db); requireSupervisor(db);
  const r = (db.closeouts || []).find((x) => x.id === id);
  if (!r) throw new NotFound('Close-out request');
  if (r.status !== 'pending') throw new BadRequest('This request has already been decided.');
  if (body.decision === 'decline') {
    const note = text(body.note, 2000).trim();
    if (!note) throw new BadRequest('Say why, so the coordinator knows what to do next.');
    Object.assign(r, { status: 'declined', decidedBy: db.userId, decidedAt: new Date().toISOString(), decisionNote: note });
    // v5.6: the coordinator who asked hears about it where they look: an action item, so it's in their Next steps.
    const c = findClient(db, r.clientId);
    const a = { id: newId('a'), tag: 'ASC', clientId: c.id, text: 'Close-out for ' + c.first + ' ' + c.last + ' declined by ' + staffLabel(db, db.userId) + ': ' + note, assignee: r.by,
      due: isoToday(), done: false, edited: false, status: 'open', attempts: [], createdAt: new Date().toISOString() };
    db.actions.unshift(a);
    return { closeout: closeoutView(db, r), client: clientOut(db, c), removeActions: [], actions: [clone(a)] };
  }
  if (body.decision !== 'discharge') throw new BadRequest('Choose discharge or decline.');
  const out = dischargeClient(db, r.clientId, { reason: r.reason, note: body.note || r.note });
  return { ...out, closeout: closeoutView(db, (db.closeouts || []).find((x) => x.id === id)) };
}

// Ends ASC enrollment. Scheduled 7-day and 90-day follow-ups that haven't happened are removed; other action items
// stay. Any pending close-out request for the client is marked discharged. They're re-enrolled if they come back.
export function dischargeClient(db, clientId, body = {}) {
  ensure(db); requireSupervisor(db);
  const c = findClient(db, clientId);
  const e = activeEnrollment(c);
  if (!e) throw new BadRequest(c.first + ' isn’t enrolled in ASC.');
  if (db.contacts.some((k) => k.clientId === c.id && k.status === 'open')) throw new BadRequest('Close the contact in progress before discharging.');
  const reason = DISCHARGE_REASONS_SET.has(body.reason) ? body.reason : '';
  if (!reason) throw new BadRequest('Choose a reason.');
  const now = new Date();
  const today = usOf(now);
  Object.assign(e, { kind: 'inactive', status: 'Discharged', end: today, pct: 100, asOf: 'Discharged ' + today + ': ' + reason });
  c.colabs = c.colabs.filter((x) => x !== 'ASC');
  c.ascDischarge = { by: db.userId, at: now.toISOString(), reason, note: text(body.note, 2000) };
  const removed = [];
  db.contacts.filter((k) => k.clientId === c.id).forEach((k) => {
    k.links.filter((l) => l.auto).forEach((l) => {
      const i = db.actions.findIndex((a) => a.id === l.actionId && !a.done);
      if (i >= 0) { db.actions.splice(i, 1); removed.push(l.actionId); }
    });
    k.links = k.links.filter((l) => !l.auto || removed.indexOf(l.actionId) < 0);
  });
  (db.closeouts || []).filter((r) => r.clientId === c.id && r.status === 'pending').forEach((r) => Object.assign(r, { status: 'discharged', decidedBy: db.userId, decidedAt: now.toISOString(), decisionNote: text(body.note, 2000) }));
  createNote(db, c.id, { tag: 'ASC', author: db.userId, text: 'Discharged from ASC, ' + today + ', ' + staffLabel(db, db.userId) + '.\nReason: ' + reason + (body.note ? '\n' + text(body.note, 2000) : '') + (removed.length ? '\nRemoved ' + plural(removed.length, 'scheduled follow-up', 'scheduled follow-ups') + '.' : '') });
  syncAscService(db, c);
  return { client: clientOut(db, c), removeActions: removed, notes: db.notes.filter((n) => n.clientId === c.id).slice(0, 1) };
}

// ------------------------------------------------------------------ state reporting
// One month of ASC services for the state: every interaction on a closed contact with a client verified in MCI,
// with anything that would stop it being accepted. Open, anonymous and name-only contacts are counted, not sent.
export function stateReport(db, period) {
  ensure(db); requireSupervisor(db);
  if (!/^\d{4}-\d{2}$/.test(String(period || ''))) throw new BadRequest('Choose a month.');
  const inMonth = db.contacts.filter((k) => dayOf(k.startedAt).slice(0, 7) === period);
  const sent = inMonth.filter((k) => k.status === 'closed' && k.clientId && k.identity !== 'unverified');
  const rows = [];
  sent.forEach((k) => {
    const c = findClient(db, k.clientId);
    const clientProblems = [];
    if (!c.dob) clientProblems.push('Date of birth missing');
    if (!c.gender) clientProblems.push('Gender missing');
    // v5.11: one row for each service string on the contact, its minutes combined across needs (v5.13: and across the
    // rows logged under it).
    const time = timeByService(k);
    if (!time.length) rows.push({ id: k.id + '-none', contactId: k.id, ref: k.ref, clientId: c.id, clientName: clientName(c), mci: c.mci, code: '', date: isoDay(dayOf(k.startedAt)), units: 0, place: '', coordinator: staffLabel(db, k.staff), problems: ['No time logged'].concat(clientProblems) });
    time.forEach((x) => {
      const problems = clientProblems.slice();
      const units = unitsFor(x.min);
      if (!units) problems.push('Minutes missing');
      if (!x.place) problems.push('Place of service missing');
      if (x.missing) problems.push('Subtype or time missing on a row');
      const code = serviceCode(x.service);
      if (code === '[TBD]') problems.push('Service code not set for “' + shown(x.service) + '”');
      rows.push({ id: k.id + '-' + x.id, contactId: k.id, ref: k.ref, clientId: c.id, clientName: clientName(c), mci: c.mci, code: code === '[TBD]' ? '' : code, date: isoDay(dayOf(k.startedAt)), units, place: shown(x.place), coordinator: staffLabel(db, k.staff), problems });
    });
  });
  const saved = (db.ascReports || {})[period] || null;
  const changed = saved ? sent.filter((k) => (k.corrections || []).some((x) => x.at > saved.at)).map((k) => k.ref) : [];
  return {
    period, rows,
    totals: { contacts: sent.length, clients: new Set(sent.map((k) => k.clientId)).size, rows: rows.length, units: rows.reduce((s, r) => s + r.units, 0), problems: rows.filter((r) => r.problems.length).length },
    notSent: { open: inMonth.filter((k) => k.status === 'open').length, anonymous: inMonth.filter((k) => k.status === 'closed' && !k.clientId && k.identity !== 'unverified').length, unverified: inMonth.filter((k) => k.identity === 'unverified').length },
    submission: saved ? { ...saved, byName: staffLabel(db, saved.by), changedSince: changed } : null
  };
}

export function submitReport(db, period) {
  const r = stateReport(db, period);
  if (!r.rows.length) throw new BadRequest('There’s nothing to send for this month.');
  if (r.totals.problems) throw new BadRequest('Fix ' + plural(r.totals.problems, 'row', 'rows') + ' with problems before submitting.');
  const prev = (db.ascReports || {})[period];
  db.ascReports = { ...(db.ascReports || {}), [period]: { by: db.userId, at: new Date().toISOString(), rows: r.totals.rows, units: r.totals.units, contacts: r.totals.contacts, version: prev ? prev.version + 1 : 1 } };
  return stateReport(db, period);
}

// ================================================================== outreach: referrals, call attempts, next up
const DAY = 86400000;
const isoAgo = (days, hour = 10) => { const d = new Date(Date.now() - days * DAY); d.setHours(hour, 15, 0, 0); return d.toISOString(); };
const findReferral = (db, id) => { const r = (db.ascReferrals || []).find((x) => x.id === id); if (!r) throw new NotFound('Referral'); return r; };
const attemptOf = (db, body) => {
  const result = String(body.result || '');
  if (ATTEMPT_RESULTS.indexOf(result) < 0) throw new BadRequest('Choose what happened on the call.');
  return { id: newId('t'), at: new Date().toISOString(), by: db.userId, result, note: String(body.note || '').trim().slice(0, 1000) };
};

// Referrals from other programs. In production these arrive from each program's system; here a few are seeded,
// all fictional, and "Simulate a referral" adds one.
const SAMPLE_REFERRALS = [
  { source: 'CYF', clientId: 'c9', days: 1, status: 'new', assignee: '', referrer: { name: 'Jordan Price', role: 'CYF caseworker, East Region office', phone: '412-555-0190' },
    reason: 'Open CYF case. Caseworker wants her connected to outpatient mental health and a parenting group.', needs: ['Mental health, adult'] },
  { source: 'CYF', clientId: 'c29', days: 3, status: 'new', assignee: 'u1', referrer: { name: 'Renee Castillo', role: 'CYF caseworker, Central Region office', phone: '412-555-0174' },
    reason: 'Drug and alcohol assessment is part of the family service plan.', needs: ['Substance use treatment'], attempts: [[2, 'No answer', '']] },
  { source: 'HMIS', clientId: 'c32', days: 2, status: 'new', assignee: 'u1', referrer: { name: 'Pat Okafor', role: 'Shelter case manager, Smithfield Street shelter', phone: '412-555-0133' },
    reason: 'Staying at the shelter. Asked for help finding a psychiatrist and renewing Medical Assistance.', needs: ['Mental health, adult', 'Health coverage (MA or HealthChoices)'], attempts: [[2, 'Left a voicemail', 'Left the ASC number.'], [1, 'No answer', '']] },
  { source: 'HMIS', person: { first: 'Dana', last: 'Kirby', dob: '1988-06-12', phone: '412-555-0142', zip: '15222' }, days: 0, status: 'new', assignee: '', referrer: { name: 'Sam Reyes', role: 'Street outreach, Operation Safety Net', phone: '412-555-0108' },
    reason: 'Met by street outreach downtown. Interested in detox and a bed.', needs: ['Substance use treatment', 'Housing'] },
  { source: 'JAIL', clientId: 'c17', days: 5, status: 'contacted', assignee: 'u2', referrer: { name: 'Kim Albright', role: 'Reentry specialist, Allegheny County Jail', phone: '412-555-0121' },
    reason: 'Released next week. Needs his MAT continued and outpatient drug and alcohol treatment.', needs: ['Substance use treatment'] },
  { source: 'HOSP', person: { first: 'Luis', last: 'Ortega', dob: '1979-02-03', phone: '412-555-0166', zip: '15210' }, days: 6, status: 'unreachable', assignee: 'u1', referrer: { name: 'Erin Walsh', role: 'Discharge planner, inpatient psychiatry', phone: '412-555-0157' },
    reason: 'Discharged from inpatient psychiatry. Needs an outpatient appointment within 7 days.', needs: ['Mental health, adult'], attempts: [[5, 'No answer', ''], [4, 'Left a voicemail', ''], [3, 'Number disconnected', 'Number from the hospital no longer works.']] },
  { source: 'CYF', clientId: 'c24', days: 9, status: 'declined', assignee: 'u6', referrer: { name: 'Jordan Price', role: 'CYF caseworker, East Region office', phone: '412-555-0190' },
    reason: 'Father asked for help with housing and a mental health evaluation.', needs: ['Housing'], note: 'Already working with a case manager at Mercy. Doesn’t want a second one.' }
];
function referralFrom(db, x, i) {
  const c = x.clientId ? db.clients.find((y) => y.id === x.clientId) : null;
  const iso = (us) => (us ? us.slice(6) + '-' + us.slice(0, 2) + '-' + us.slice(3, 5) : '');
  const person = c ? { first: c.first, last: c.last, dob: iso(c.dob), phone: c.phone || '', zip: (c.address && c.address.zip) || '' } : x.person;
  const at = isoAgo(x.days, 9);
  return {
    id: 'rf' + (i + 1), source: x.source, receivedAt: at, status: x.status, assignee: x.assignee, referrer: x.referrer, reason: x.reason, needs: x.needs || [],
    clientId: c ? c.id : '', person, statusNote: x.note || '', contactIds: [],
    attempts: (x.attempts || []).map(([d, result, note], j) => ({ id: 'rf' + (i + 1) + 't' + j, at: isoAgo(d, 14), by: x.assignee || 'u1', result, note })),
    log: [{ at, by: '', text: 'Received from ' + REFERRAL_SOURCES[x.source] }]
  };
}
function seedReferrals(db) { db.ascReferrals = SAMPLE_REFERRALS.filter((x) => !x.clientId || db.clients.some((c) => c.id === x.clientId)).map((x, i) => referralFrom(db, x, i)); }

const referralView = (db, r) => ({ ...clone(r), assigneeName: r.assignee ? staffLabel(db, r.assignee) : '', enrolled: !!(r.clientId && db.clients.some((c) => c.id === r.clientId && c.colabs.indexOf('ASC') >= 0)) });
export function listAscReferrals(db) {
  ensure(db);
  return db.ascReferrals.slice().sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1)).map((r) => referralView(db, r));
}
export function updateAscReferral(db, id, body = {}) {
  ensure(db);
  const r = findReferral(db, id);
  const now = new Date().toISOString();
  if ('status' in body) {
    if (!REFERRAL_STATUS[body.status]) throw new BadRequest('Unknown referral status.');
    if (body.status !== r.status) r.log.push({ at: now, by: db.userId, text: 'Marked ' + REFERRAL_STATUS[body.status] + (body.statusNote ? ': ' + String(body.statusNote).trim() : '') });
    r.status = body.status;
  }
  if ('statusNote' in body) r.statusNote = String(body.statusNote || '').trim().slice(0, 1000);
  if ('assignee' in body) {
    if (body.assignee && !(db.staff || []).some((s) => s.id === body.assignee)) throw new BadRequest('Unknown coordinator.');
    if ((body.assignee || '') !== r.assignee) r.log.push({ at: now, by: db.userId, text: body.assignee ? 'Assigned to ' + staffLabel(db, body.assignee) : 'Unassigned' });
    r.assignee = body.assignee || '';
  }
  return referralView(db, r);
}
// Prototype only: one more referral arrives, as the import from another program would deliver it.
const SIMULATED = [
  { source: 'HMIS', person: { first: 'Terrell', last: 'Banks', dob: '1994-09-30', phone: '412-555-0118', zip: '15212' }, referrer: { name: 'Pat Okafor', role: 'Shelter case manager, Smithfield Street shelter', phone: '412-555-0133' }, reason: 'New to the shelter. Asked about counseling and getting his ID replaced.', needs: ['Mental health, adult'] },
  { source: 'CYF', clientId: 'c11', referrer: { name: 'Renee Castillo', role: 'CYF caseworker, Central Region office', phone: '412-555-0174' }, reason: 'Grandmother raising two grandchildren. Needs a mental health evaluation for the older one.', needs: ['Mental health services for a child'] },
  { source: 'HOSP', person: { first: 'Grace', last: 'Liu', dob: '1961-11-02', phone: '412-555-0199', zip: '15217' }, referrer: { name: 'Erin Walsh', role: 'Discharge planner, inpatient psychiatry', phone: '412-555-0157' }, reason: 'Going home tomorrow. Needs an outpatient psychiatrist and help with a ride to the first visit.', needs: ['Mental health, adult', 'Rides to care'] }
];
export function simulateAscReferral(db) {
  ensure(db);
  const n = db.ascReferrals.length;
  const x = SIMULATED[n % SIMULATED.length];
  const r = referralFrom(db, { ...x, days: 0, status: 'new', assignee: '' }, n);
  r.receivedAt = new Date().toISOString(); r.log[0].at = r.receivedAt;
  while (db.ascReferrals.some((y) => y.id === r.id)) r.id += 'x';
  db.ascReferrals.unshift(r);
  return referralView(db, r);
}

// A call that didn't become a conversation: logged on the action item or referral it was for. Starting a contact
// is for when they pick up.
export function addAttempt(db, body = {}) {
  ensure(db);
  const t = attemptOf(db, body);
  if (body.referralId) {
    const r = findReferral(db, body.referralId);
    r.attempts.push(t);
    r.log.push({ at: t.at, by: db.userId, text: 'Call attempt: ' + t.result.toLowerCase() + (t.note ? '. ' + t.note : '') });
    return { referral: referralView(db, r), action: null };
  }
  // A call about nothing on file yet (a check-in from the client's record): the attempt becomes an action item, so
  // the call to try again shows in Next Up.
  if (!body.actionId && body.clientId) {
    const c = findClient(db, body.clientId);
    const a = { id: newId('a'), clientId: c.id, tag: 'ASC', text: String(body.text || 'Check-in call').slice(0, 300) + ' with ' + c.first, assignee: db.userId, due: isoToday(), done: false, edited: false, createdAt: new Date().toISOString(), status: 'progress', attempts: [t] };
    db.actions.unshift(a);
    return { referral: null, action: clone(a) };
  }
  const a = db.actions.find((x) => x.id === body.actionId);
  if (!a) {
    const k = (db.contacts || []).find((x) => x.actions.some((y) => y.id === body.actionId));
    if (!k) throw new NotFound('Action item');
    const own = k.actions.find((y) => y.id === body.actionId); upgradeAction(own); own.attempts.push(t);
    appendLog(k, [{ key: 'attempt', text: 'Call attempt for “' + own.text + '”: ' + t.result.toLowerCase() }], db.userId);
    return { referral: null, action: null, contact: full(db, k) };
  }
  upgradeAction(a);
  a.attempts.push(t);
  if (a.status === 'open') a.status = 'progress';
  return { referral: null, action: clone(a) };
}

// A need left "Still open" when its contact closed, resolved later: from the client's ASC tab or the next contact.
// The contact keeps the outcome it closed with; the resolution is recorded beside it.
export function resolveNeed(db, contactId, body = {}) {
  ensure(db);
  const k = findContact(db, contactId);
  const n = k.needs.find((x) => x.id === body.needId || x.name === body.need);
  if (!n) throw new NotFound('Need');
  if (k.status !== 'closed') throw new BadRequest('This contact is still open. Set the outcome in Wrap Up.');
  const outcome = String(body.outcome || '');
  if (!outcome || outcome === OPEN) throw new BadRequest('Choose how the need was resolved.');
  Object.assign(n, { resolvedAt: new Date().toISOString(), resolvedBy: db.userId, resolution: outcome, resolutionNote: String(body.note || '').trim().slice(0, 1000) });
  appendLog(k, [{ key: 'need.' + n.id + '.resolved', text: 'Need resolved later: ' + n.name + ', ' + outcome.toLowerCase() + (n.resolutionNote ? '. ' + n.resolutionNote : '') }], db.userId);
  // v5.5: its follow-up action item is done too.
  const doneItems = [];
  (k.clientId ? db.actions : k.actions).filter((a) => a.need && a.need.name === n.name && !a.done && (!k.clientId || a.clientId === k.clientId)).forEach((a) => { a.done = true; a.status = 'done'; doneItems.push(clone(a)); });
  return { contact: full(db, k), notes: [], actions: k.clientId ? doneItems : [] };
}

// What deserves this person's attention, most pressing first (v5.5: Next steps on Home). Built only from things
// that already exist: their action items (reminders, follow-ups and open needs are all action items), referrals
// waiting for intake, and updates from the last 7 days (work reassigned to them, new case notes others wrote on
// their starred clients).
// Ranks: 1 follow-ups on urgent or crisis needs, 2 overdue, 3 due today, 4 referrals waiting, 4.5 updates,
// 5 everything else by due date. Within a group, items with more failed call attempts come later, so one person who
// can't be reached doesn't hold up the rest.
export function nextUp(db, q = {}) {
  ensure(db);
  const who = q.staff || db.userId;
  const today = isoToday();
  const name = (c) => (c ? c.first + ' ' + c.last : '');
  const phoneOf = (c) => (c ? c.phone || '' : '');
  const recent = (iso) => !!iso && Date.now() - new Date(iso).getTime() < 7 * DAY;
  const items = [];
  const blank = { due: '', attempts: 0, lastAttempt: '', clientId: '', clientName: '', phone: '', contactId: '', needId: '', actionId: '', referralId: '', noteId: '', status: '' };
  const actionItem = (a, c, contactId) => {
    const days = a.due ? Math.round((new Date(today) - new Date(a.due)) / DAY) : null;
    const urgentNeed = a.need && (a.need.urg === 'Urgent' || a.need.urg === 'Crisis');
    const rank = urgentNeed && (days == null || days >= 0) ? 1 : days == null ? 5 : days > 0 ? 2 : days === 0 ? 3 : 5;
    let why = days == null ? 'No due date' : days > 0 ? 'Overdue ' + plural(days, 'day', 'days') : days === 0 ? 'Due today' : 'Due ' + weekday(a.due) + ' ' + a.due.slice(5, 7) + '/' + a.due.slice(8, 10);
    if (urgentNeed) why = a.need.urg + ' need · ' + why.charAt(0).toLowerCase() + why.slice(1);
    if (a.reassigned && recent(a.reassigned.at) && a.reassigned.by !== who) why += ' · reassigned to you by ' + staffLabel(db, a.reassigned.by);
    const tries = a.attempts || [];
    items.push({ ...blank, key: 'a-' + a.id, kind: a.need ? 'need' : 'action', rank, why, text: a.text, due: a.due, attempts: tries.length, lastAttempt: tries.length ? tries[tries.length - 1].result + ', ' + usOf(new Date(tries[tries.length - 1].at)) : '', clientId: c ? c.id : '', clientName: name(c), phone: phoneOf(c), contactId: contactId || (a.need ? a.need.contactId : ''), needId: a.need ? a.need.needId : '', actionId: a.id, status: a.status || 'open' });
  };
  db.actions.filter((a) => a.tag === 'ASC' && a.assignee === who && !a.done).forEach((a) => actionItem(a, db.clients.find((c) => c.id === a.clientId), ''));
  db.contacts.filter((k) => !k.clientId).forEach((k) => k.actions.filter((a) => !a.done && a.assignee === who).forEach((a) => actionItem(a, null, k.id)));
  // Referrals from other programs, waiting for intake
  db.ascReferrals.filter((r) => r.status === 'new' && (r.assignee === who || !r.assignee)).forEach((r) => {
    const days = Math.round((Date.now() - new Date(r.receivedAt)) / DAY);
    const tries = r.attempts;
    items.push({ ...blank, key: 'r-' + r.id, kind: 'referral', rank: 4, why: 'Referral from ' + r.source + (days ? ', ' + plural(days, 'day', 'days') + ' ago' : ', today') + (r.assignee ? '' : ' · not assigned yet'), text: r.reason, attempts: tries.length, lastAttempt: tries.length ? tries[tries.length - 1].result + ', ' + usOf(new Date(tries[tries.length - 1].at)) : '', clientId: r.clientId, clientName: r.person.first + ' ' + r.person.last, phone: r.person.phone, referralId: r.id, status: r.status });
  });
  // Updates: a contact in progress reassigned to them
  db.contacts.filter((k) => k.status === 'open' && k.staff === who && k.reassigned && recent(k.reassigned.at) && k.reassigned.by !== who).forEach((k) => {
    const c = k.clientId ? db.clients.find((x) => x.id === k.clientId) : null;
    items.push({ ...blank, key: 'k-' + k.id, kind: 'contact', rank: 4.5, why: 'Reassigned to you by ' + staffLabel(db, k.reassigned.by) + ', ' + usOf(new Date(k.reassigned.at)), text: 'Finish contact ' + k.ref, clientId: k.clientId || '', clientName: name(c), contactId: k.id, status: 'open' });
  });
  // Updates: new case notes someone else wrote on their starred clients
  const usToIso = (d) => (/^\d{2}\/\d{2}\/\d{4}$/.test(d || '') ? d.slice(6) + '-' + d.slice(0, 2) + '-' + d.slice(3, 5) + 'T12:00:00Z' : '');
  db.notes.filter((n) => n.author !== who && recent(usToIso(n.date))).forEach((n) => {
    const c = db.clients.find((x) => x.id === n.clientId);
    if (!c || !c.starred) return;
    const first = String(n.text || '').split('\n')[0];
    items.push({ ...blank, key: 'note-' + n.id, kind: 'note', rank: 4.5, why: 'New case note by ' + staffLabel(db, n.author) + ', ' + n.date, text: first.length > 110 ? first.slice(0, 107) + '…' : first, clientId: c.id, clientName: name(c), noteId: n.id });
  });
  const order = (x) => x.due || '9999';
  return items.sort((a, b) => a.rank - b.rank || a.attempts - b.attempts || (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0) || a.key.localeCompare(b.key));
}

// ================================================================== v5: client status, people search, provider edits
// Where a client stands with ASC. Unconfirmed until they opt in; Discharged by DHS; otherwise Active while they've
// had a contact in the last 90 days or anything is still open for them, unless a coordinator set them Inactive.
// `flags` are what a list shows beside their name.
export function ascStatusOf(db, c) {
  ensure(db);
  if (c.colabs.indexOf('ASC') < 0 && !c.ascDischarge) return null;
  const mine = db.contacts.filter((k) => k.clientId === c.id).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  const last = mine[0] || null;
  const today = isoToday();
  const items = db.actions.filter((a) => a.clientId === c.id && a.tag === 'ASC' && !a.done);
  const overdue = items.filter((a) => a.due && a.due < today).length;
  // Needs left open, the newest answer for each need counting.
  const seen = new Set(), needs = [];
  mine.forEach((k) => k.needs.forEach((n) => {
    if (seen.has(n.name)) return;
    seen.add(n.name);
    if (k.status === 'closed' && n.outcome === OPEN && !n.resolvedAt) needs.push(n);
  }));
  const openCount = items.length + needs.length + mine.filter((k) => k.status === 'open').length;
  const recent = !!last && Date.now() - new Date(last.startedAt).getTime() < 90 * DAY;
  const m = c.ascManual;
  let status, why;
  // v5.2: a close-out waiting for a supervisor is its own status, until it's decided or withdrawn.
  const co = (db.closeouts || []).find((r) => r.clientId === c.id && r.status === 'pending');
  if (c.ascDischarge && c.colabs.indexOf('ASC') < 0) { status = 'discharged'; why = 'Discharged ' + isoDay(c.ascDischarge.at) + ': ' + c.ascDischarge.reason + '.'; }
  else if (co) { status = 'closeout'; why = 'Close-out asked for by ' + staffLabel(db, co.by) + ' on ' + isoDay(co.at) + ' (' + co.reason.toLowerCase() + '). Waiting for a supervisor.'; }
  else if (!c.ascOptIn) { status = 'unconfirmed'; why = 'Hasn’t opted in to ASC yet.'; }
  else if (m && m.status === 'inactive') { status = 'inactive'; why = 'Set to Inactive by ' + staffLabel(db, m.by) + ' on ' + isoDay(m.at) + (m.note ? ': ' + m.note : '.'); }
  else if (recent || openCount) {
    status = 'active';
    why = recent && openCount ? 'A contact in the last 90 days, and ' + plural(openCount, 'item', 'items') + ' still open.' : recent ? 'A contact in the last 90 days.' : plural(openCount, 'item is', 'items are') + ' still open.';
  } else { status = 'inactive'; why = 'No contact in 90 days, and nothing open.'; }
  const flags = [];
  if (needs.some((n) => n.urg === 'Crisis' || n.urg === 'Urgent')) flags.push({ key: 'urgent', label: 'Urgent need open', tone: 'danger' });
  const screened = clientFlags(mine).current;
  screened.filter((f) => f.key === 'safety').forEach((f) => flags.push({ key: 'safety', label: 'Safety: ' + f.answer.toLowerCase(), tone: 'danger' }));
  if (overdue) flags.push({ key: 'overdue', label: plural(overdue, 'overdue task', 'overdue tasks'), tone: 'warn' });
  if (needs.length) flags.push({ key: 'needs', label: plural(needs.length, 'open need', 'open needs'), tone: 'info' });
  if (mine.length && !c.ascConsent) flags.push({ key: 'consent', label: 'No consent on file', tone: 'warn' });
  ((c.justice && c.justice.highRisk) || []).forEach((r, i) => flags.push({ key: 'risk' + i, label: String(r), tone: 'danger' }));
  screened.filter((f) => f.key !== 'safety').forEach((f) => flags.push({ key: 'screen-' + f.key, label: f.label, tone: 'info' }));
  return {
    status, why, optInAt: c.ascOptIn ? c.ascOptIn.at : '', optInContactId: c.ascOptIn ? c.ascOptIn.contactId || '' : '', manual: m ? { status: m.status, by: m.by, byName: staffLabel(db, m.by), at: m.at, note: m.note || '' } : null,
    lastContact: last ? { id: last.id, ref: last.ref, at: last.startedAt, staff: last.staff, eventStatus: eventStatus(db, last) } : null,
    openCount, overdue, contacts: mine.length, flags,
    closeout: co ? { id: co.id, at: co.at, by: co.by, byName: staffLabel(db, co.by), reason: co.reason } : null,
    consentAt: c.ascConsent ? c.ascConsent.at : '', consentBy: c.ascConsent ? c.ascConsent.by : '',
    // The latest contact that asked all the screening questions, for "screened recently, ask again?".
    lastScreen: (() => { const s = mine.find((k) => k.status === 'closed' && SCREENING.every((q) => k.screening[q.key])); return s ? { at: s.startedAt, ref: s.ref, id: s.id, concerns: SCREENING.filter((q) => isConcern(q, s.screening[q.key])).map((q) => q.key) } : null; })()
  };
}
export const clientOut = (db, c) => ({ ...fullRecord(c), asc: ascStatusOf(db, c) });
export const clientSummaryOut = (db, c) => ({ ...summary(c), asc: ascStatusOf(db, c) });

// Opting in or out, and setting a client Inactive by hand (or back to automatic). Leaves a case note.
export function setAscStatus(db, clientId, body = {}) {
  ensure(db);
  const c = findClient(db, clientId);
  if (c.colabs.indexOf('ASC') < 0) throw new BadRequest(c.first + ' isn’t in ASC' + (c.ascDischarge ? ' since their discharge. A new contact brings them back.' : '.'));
  const note = text(body.note, 1000).trim();
  const lines = [];
  if ('optIn' in body) {
    if (body.optIn && !c.ascOptIn) { c.ascOptIn = { at: new Date().toISOString(), by: db.userId, contactId: '' }; lines.push('Opted in to ASC enrollment.'); }
    else if (!body.optIn && c.ascOptIn) { c.ascOptIn = null; lines.push('Opted out of ASC enrollment. Status is Unconfirmed.'); }
  }
  if ('manual' in body) {
    if (body.manual === 'inactive') {
      if (!c.ascOptIn) throw new BadRequest(c.first + ' hasn’t opted in, so they’re Unconfirmed, not Inactive.');
      if (!note) throw new BadRequest('Say why they’re inactive.');
      c.ascManual = { status: 'inactive', by: db.userId, at: new Date().toISOString(), note };
      lines.push('Set to Enrolled (Inactive): ' + note);
    } else if (c.ascManual) { c.ascManual = null; lines.push('Status set back to automatic.' + (note ? ' ' + note : '')); }
  }
  if (!lines.length) return { client: clientOut(db, c), notes: [] };
  const n = createNote(db, c.id, { tag: 'ASC', author: db.userId, text: 'ASC status, ' + usOf(new Date()) + ', ' + staffLabel(db, db.userId) + '.\n' + lines.join('\n') + (note && !('manual' in body) ? '\n' + note : '') });
  return { client: clientOut(db, c), notes: [n] };
}

// Earlier contacts with no client record (anonymous or name only) that may be this person: by name, a phone
// number they gave, or an event ID. An event ID finds any contact, so a client's own event leads to their record.
const lcText = (s) => String(s || '').trim().toLowerCase();
const digitsOf = (s) => String(s || '').replace(/\D/g, '');
export function findPeople(db, q = {}) {
  ensure(db);
  const first = lcText(q.first), last = lcText(q.last), phone = digitsOf(q.phone);
  const byRef = q.ref ? findByRef(db, q.ref) : null;
  const named = (k) => {
    const firsts = [k.anon.name, k.unverifiedFirst, k.intake.clientFirst].map(lcText).filter(Boolean);
    const lasts = [k.anon.last, k.unverifiedLast, k.intake.clientLast].map(lcText).filter(Boolean);
    if (!first && !last) return false;
    return (!first || firsts.some((f) => f.startsWith(first))) && (!last || lasts.some((l) => l.startsWith(last)));
  };
  const phoned = (k) => phone.length >= 7 && [k.reach && k.reach.phone, k.intake.callerPhone].map(digitsOf).some((p) => p.length >= 7 && p.slice(-7) === phone.slice(-7));
  const contacts = db.contacts.filter((k) => !k.clientId && k.id !== q.exclude && (named(k) || phoned(k)))
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).slice(0, 8)
    .map((k) => ({ ...contactSummary(db, k), phone: (k.reach && k.reach.phone) || k.intake.callerPhone || '', callerName: [k.intake.callerFirst, k.intake.callerLast].filter(Boolean).join(' ') }));
  return { contacts, byRef: byRef && byRef.id !== q.exclude ? contactSummary(db, byRef) : null };
}

// ------------------------------------------------------------------ provider directory edits
// The directory is published as a file (data/bh-providers.json). Supervisors' edits are kept here, every save as a
// version with who, when and why, so any provider can go back to an earlier version. The directory screens see the
// file with the latest version of each edited provider laid over it, and providers added in ASC after it.
const findEdits = (db, id) => (db.providerEdits || {})[id] || null;
export function applyProviderEdits(db, dir) {
  ensure(db);
  const edits = db.providerEdits || {};
  const withMeta = (id) => {
    const rec = edits[id]; const v = rec.versions[rec.versions.length - 1];
    return { ...clone(v.data), edited: { version: v.v, at: v.at, by: v.by, byName: staffLabel(db, v.by), note: v.note, added: !!rec.added } };
  };
  const providers = dir.providers.map((p) => (edits[p.id] ? withMeta(p.id) : p));
  Object.keys(edits).filter((id) => edits[id].added).forEach((id) => providers.push(withMeta(id)));
  return { ...dir, providers };
}
const cleanProvider = (p, id) => {
  if (!p || typeof p !== 'object') throw new BadRequest('Send the provider.');
  const out = clone(p);
  delete out.edited;
  out.id = id;
  out.name = text(out.name, 200).trim();
  if (!out.name) throw new BadRequest('Give the provider a name.');
  out.facilities = Array.isArray(out.facilities) ? out.facilities : [];
  out.services = Array.isArray(out.services) ? out.services : [];
  if (out.facilities.some((f) => !f || !text(f.name, 200).trim())) throw new BadRequest('Give every site a name.');
  if (JSON.stringify(out).length > 60000) throw new BadRequest('That provider is too large to save.');
  return out;
};
export function providerHistory(db, id) {
  ensure(db);
  const rec = findEdits(db, id);
  if (!rec) return { id, added: false, versions: [] };
  return { id, added: !!rec.added, versions: rec.versions.map((v) => ({ ...clone(v), byName: v.by ? staffLabel(db, v.by) : 'Published directory' })).reverse() };
}
export function saveProvider(db, id, body = {}) {
  ensure(db); requireSupervisor(db);
  if (!db.providerEdits) db.providerEdits = {};
  let pid = String(id || '');
  const isNew = pid === 'new';
  if (isNew) {
    const slug = text(body.provider && body.provider.name, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'provider';
    pid = 'asc-' + slug; let n = 2; while (db.providerEdits[pid]) pid = 'asc-' + slug + '-' + n++;
  }
  const data = cleanProvider(body.provider, pid);
  let rec = db.providerEdits[pid];
  if (!rec) {
    rec = db.providerEdits[pid] = { added: isNew, versions: [] };
    // The first edit to a published provider keeps the published version as version 0, to go back to.
    if (!isNew) {
      if (!body.base) throw new BadRequest('Send the published version with the first edit.');
      rec.versions.push({ v: 0, at: text(body.baseAt, 40), by: '', note: 'As published in the directory', data: cleanProvider(body.base, pid), restoredFrom: null });
    }
  }
  const prev = rec.versions[rec.versions.length - 1];
  if (prev && JSON.stringify(prev.data) === JSON.stringify(data)) throw new BadRequest('Nothing changed.');
  const restoredFrom = Number.isInteger(body.restoredFrom) && rec.versions.some((v) => v.v === body.restoredFrom) ? body.restoredFrom : null;
  const note = text(body.note, 500).trim() || (restoredFrom != null ? 'Restored version ' + restoredFrom : isNew ? 'Added in ASC' : '');
  rec.versions.push({ v: rec.versions.length, at: new Date().toISOString(), by: db.userId, note, data, restoredFrom });
  const v = rec.versions[rec.versions.length - 1];
  return { provider: { ...clone(data), edited: { version: v.v, at: v.at, by: v.by, byName: staffLabel(db, v.by), note: v.note, added: !!rec.added } }, history: providerHistory(db, pid) };
}
