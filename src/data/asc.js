// Administrative Service Coordination (ASC): reference lists and the rules every screen and the server share.
// Pure functions only, so the browser, the in-browser data source and tools/mock-api.mjs all agree on
// units, follow-up dates and what the state report needs.

export const CHANNELS = { phone: 'Phone call', person: 'In person' };
// Who started the conversation. Outreach is a call the coordinator makes: a follow-up, a referral, a check-in.
export const DIRECTIONS = { in: 'They reached us', out: 'We reached out' };

// Action item statuses. The last three close the item (it counts as done everywhere else in CoLab).
export const ACTION_STATUS = { open: 'Open', progress: 'In progress', waiting: 'Waiting on them', done: 'Done', unreachable: 'Unable to reach', cant: 'Can’t complete' };
export const CLOSED_STATUS = ['done', 'unreachable', 'cant'];
export const statusOf = (a) => (a.status && ACTION_STATUS[a.status] ? a.status : a.done ? 'done' : 'open');
// What happened on a call that didn't turn into a conversation. Logged on the item it was for.
export const ATTEMPT_RESULTS = ['No answer', 'Left a voicemail', 'Left a message with someone', 'Wrong number', 'Number disconnected', 'Sent a text', 'Sent an email'];

// Referrals from other programs, waiting for ASC to reach out.
export const REFERRAL_STATUS = { new: 'New', contacted: 'Contacted', enrolled: 'Enrolled', declined: 'Declined', unreachable: 'Unable to reach' };
export const REFERRAL_SOURCES = { CYF: 'Children, Youth and Families', HMIS: 'Homeless Management Information System', JAIL: 'Allegheny County Jail reentry', HOSP: 'Hospital discharge', IPV: 'IPV case conference' };

// Interaction time, picked as a range. Units are 15-minute increments, so each range is a whole number of units;
// "Custom" takes exact minutes and rounds up to the next increment.
export const MIN_RANGES = { lt15: { label: 'Under 15 min', short: '<15 min', min: 15, low: 1, units: 1 }, '15-30': { label: '15–30 min', short: '15–30 min', min: 30, low: 15, units: 2 }, '30-45': { label: '30–45 min', short: '30–45 min', min: 45, low: 30, units: 3 } };
export const minutesText = (x) => (MIN_RANGES[x.range] ? MIN_RANGES[x.range].short : Number(x.min) > 0 ? x.min + ' min' : '');
// The role that can correct a closed contact.
export const SUPERVISOR = 'ASC Supervisor';

// v5 statuses. A client's comes from their activity (Discharged and a manual Inactive aside); an event's from
// how it ended and whether anything from it is still open.
export const ASC_STATUS = { unconfirmed: 'Unconfirmed', active: 'Enrolled (Active)', inactive: 'Enrolled (Inactive)', closeout: 'Pending Close-Out', discharged: 'Discharged' };
export const ASC_STATUS_TONE = { unconfirmed: 'is-pending', active: 'is-active', inactive: 'is-inactive', closeout: 'is-ending', discharged: 'is-ended' };
export const EVENT_STATUS = { progress: 'In progress', tasks: 'Open tasks', complete: 'Complete', abandoned: 'Abandoned' };
export const EVENT_STATUS_TONE = { progress: 'is-active', tasks: 'is-pending', complete: 'is-done', abandoned: 'is-ended' };
// How a contact that ended early ended.
export const ABANDON_REASONS = ['The call dropped', 'They hung up', 'They left before we finished', 'Ended early for another reason'];

// Safety: No, or Yes (which opens urgent routing). Nothing chosen means it hasn't been asked yet.
export const SAFETY = ['No'];
export const CALLERS = ['The client', 'Parent or guardian', 'Other family', 'Provider for their client', 'School, CYF, hospital or jail', 'Other'];
// What more to ask about the caller, under whichever answer is chosen.
export const CALLER_DETAIL = {
  'The client': { label: 'Anything to note about them', placeholder: 'For example: calling from a friend’s phone' },
  'Parent or guardian': { label: 'Their name and relationship', placeholder: 'For example: Maria Ruiz, mother' },
  'Other family': { label: 'Their name and relationship', placeholder: 'For example: Sam, older brother' },
  'Provider for their client': { label: 'Their name, agency and callback number', placeholder: 'For example: Dana Ruiz, case manager at Mercy, 412-555-0100' },
  'School, CYF, hospital or jail': { label: 'Their name, where they work and callback number', placeholder: 'For example: Ms. Park, counselor at Allderdice' },
  Other: { label: 'Who is calling?', placeholder: 'For example: neighbor, pastor, landlord' }
};
// Callers other than the client: who they are, for copying into a record field by field.
export const CALLER_RELATION = {
  'Parent or guardian': 'Relationship', 'Other family': 'Relationship', 'Provider for their client': 'Agency and role',
  'School, CYF, hospital or jail': 'Where they work and role', Other: 'Who they are to the client'
};
export const callerName = (i) => [i.callerFirst, i.callerLast].filter(Boolean).join(' ');
// Age groups don't overlap. Transition-age youth (18–25) is its own group because many services are set up for it.
export const AGES = ['Child, 0–17', 'Transition-age youth, 18–25', 'Adult, 26–59', 'Older adult, 60+', 'Not sure'];
export const CHILD = AGES[0];
// The age group for a date of birth (MM/DD/YYYY or YYYY-MM-DD), or null when there isn't one.
export function ageGroupFor(dob, now = new Date()) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dob || '') || /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || '');
  if (!m) return null;
  const [y, mo, d] = m[1].length === 4 ? [+m[1], +m[2], +m[3]] : [+m[3], +m[1], +m[2]];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age < 18 ? AGES[0] : age <= 25 ? AGES[1] : age < 60 ? AGES[2] : AGES[3];
}
export const REASONS = ['Find services', 'Question about coverage', 'Following up on an earlier contact', 'Referring someone', 'Something else'];
export const COVERAGE = ['Medical Assistance or HealthChoices', 'Medicare', 'Private insurance', 'None', 'Doesn’t know'];
export const FOUND = ['On their own', 'Provider', 'School', 'CYF', 'Hospital', 'Jail', '211', 'Other'];
export const FOUND_DETAIL = {
  'On their own': { label: 'How? (optional)', placeholder: 'For example: web search, a flyer, a friend' },
  Provider: { label: 'Which provider? (optional)', placeholder: 'For example: their therapist at Mercy' },
  School: { label: 'Which school? (optional)', placeholder: 'For example: the counselor at Allderdice' },
  CYF: { label: 'Caseworker or office (optional)', placeholder: 'For example: their CYF caseworker in Hazelwood' },
  Hospital: { label: 'Which hospital? (optional)', placeholder: 'For example: discharge planner at UPMC Mercy' },
  Jail: { label: 'Which facility? (optional)', placeholder: 'For example: Allegheny County Jail reentry' },
  '211': { label: 'Anything else? (optional)', placeholder: 'For example: 211 text line' },
  Other: { label: 'How did they find us?', placeholder: 'For example: flyer at the library' }
};
// How to reach the person, and demographics: shown in intake. For a known client both start from what's on file.
export const REACH_FIELDS = [['street', 'Street address'], ['city', 'City'], ['state', 'State'], ['zip', 'ZIP'], ['phone', 'Phone'], ['email', 'Email']];
export const DEMO_FIELDS = [['dob', 'Date of birth'], ['gender', 'Gender'], ['legalSex', 'Legal sex'], ['race', 'Race'], ['ethnicity', 'Ethnicity'], ['marital', 'Marital status'], ['living', 'Living arrangement']];
export const DEMO_OPTIONS = {
  gender: ['Female', 'Male', 'Nonbinary', 'Another identity', 'Prefers not to say'],
  legalSex: ['Female', 'Male', 'X', 'Unknown'],
  race: ['American Indian or Alaska Native', 'Asian', 'Black or African American', 'Native Hawaiian or Pacific Islander', 'White', 'Two or more races', 'Unknown', 'Prefers not to say'],
  ethnicity: ['Hispanic/Latinx', 'Not Hispanic/Latinx', 'Unknown', 'Prefers not to say'],
  language: ['English', 'Spanish', 'Nepali', 'Arabic', 'Swahili', 'Mandarin', 'Russian', 'French', 'Ukrainian', 'Haitian Creole', 'American Sign Language', 'Other'],
  interpreter: ['No', 'Yes'],
  marital: ['Never Married/Single', 'Married', 'Divorced', 'Separated', 'Widowed', 'Unknown'],
  living: ['Independent', 'With family', 'Shelter', 'Supported housing', 'Unhoused', 'In jail', 'Unknown']
};
export const blankReach = () => ({ street: null, city: null, state: null, zip: null, phone: null, email: null });
export const blankDemo = () => ({ dob: null, gender: null, legalSex: null, race: null, ethnicity: null, language: null, interpreter: null, marital: null, living: null });
// What shows in a field: what the coordinator typed on this contact, or else what's on file. null means "not changed".
export const effective = (mine, known, key) => (mine && mine[key] != null ? mine[key] : (known && known[key]) || '');
export const reachChanged = (k) => Object.keys(k.reach || {}).some((key) => k.reach[key] != null && k.reach[key] !== ((k.known && k.known.reach[key]) || ''));
export const PRIVACY = ['Private room', 'Shared space, like a lobby'];
// v5.13: Routine or Urgent. Crisis is routed with Urgent Routing (the Safety question), not picked on a need.
export const URGENCY = ['Routine', 'Urgent'];
export const NEED_OPTIONS = ['Mental health services for a child', 'Mental health, adult', 'Substance use treatment', 'Health coverage (MA or HealthChoices)', 'Housing', 'Food or other benefits', 'Physical health care', 'Rides to care (MATP)'];

// The screening asked on every contact. A concern answer offers to add the matching need.
// v5.5: every question lists the concern first, so the same place means the same thing (a Yes isn't always good).
// Physical health asks like mental health does ("Any … concerns?"); older answers are converted (PH_V55).
export const PH_V55 = { 'Yes, OK': 'No', Concern: 'Yes' };
export const SCREENING = [
  { key: 'mh', label: 'Mental health', short: 'mental health', question: 'Any mental health concerns?', options: ['Yes', 'No', 'Skip'], concern: ['Yes'], need: 'MH' },
  { key: 'ph', label: 'Physical health', short: 'physical health', question: 'Any physical health concerns?', options: ['Yes', 'No', 'Skip'], concern: ['Yes'], need: 'Physical health care' },
  { key: 'house', label: 'Housing', short: 'housing', question: 'Do they have housing?', options: ['No housing', 'At risk of losing it', 'Yes, stable', 'Skip'], concern: ['At risk of losing it', 'No housing'], need: 'Housing' },
  { key: 'food', label: 'Access to food', short: 'food', question: 'Do they have access to food?', options: ['No', 'Sometimes', 'Yes', 'Skip'], concern: ['Sometimes', 'No'], need: 'Food or other benefits' },
  { key: 'su', label: 'Substance use', short: 'substance use', question: 'Is there a substance use concern?', options: ['Yes', 'No', 'Skip'], concern: ['Yes'], need: 'Substance use treatment' }
];
// "Skip" replaced "Not sure" and "Prefers not to say" (v4.1). Older answers keep their meaning.
export const SKIP = 'Skip';
export const needForScreen = (q, age) => (q.need === 'MH' ? (age === CHILD ? 'Mental health services for a child' : 'Mental health, adult') : q.need);
export const isConcern = (q, answer) => q.concern.indexOf(answer) >= 0;

// The placeholder service types used up to v5.11. Kept so older contacts can be moved to the real list (v5.12).
export const IX_TYPES = ['Information and resources [code TBD]', 'Benefit Assistance · T1016BA', 'Service Planning and Coordination · T1016SP', 'Casefinding [code TBD]', 'Liability determination [code TBD]'];
// v5.12: the service strings (interaction types) and their subtypes, from the interaction_type_subtypes list. A piece of
// help names its service string and, where it has them, a subtype. Time is logged once for each service string, so
// subtypes under one string are combined for reporting. `id` is the list's record id, for matching back to it.
export const SERVICE_LIST = [
  { id: 'recuE0N9x6dtn4Rdm', type: 'Intake', subtype: '' },
  { id: 'recEmFIsDP7NMeAdQ', type: 'Administrative Management Services', subtype: '' },
  { id: 'rec9nVF9f8O0TPMMl', type: 'Benefit Assistance', subtype: 'SSI' },
  { id: 'recZrUU3h4fGVTior', type: 'Benefit Assistance', subtype: 'SSD' },
  { id: 'reciePJzhlfAWy5iw', type: 'Benefit Assistance', subtype: 'MA' },
  { id: 'recwErvgTd2V53dlT', type: 'Liability', subtype: '' },
  { id: 'rec4B8EazApQDENxW', type: 'Casefinding', subtype: '' },
  { id: 'recebpq4jdl42lgmn', type: 'Referral to BH Services', subtype: 'Concrete Goods' },
  { id: 'recCQwm1mCBOEB7KP', type: 'Referral to BH Services', subtype: 'Social Rehabilitation Services' },
  { id: 'recU4N8qqF4jhhWNu', type: 'Referral to BH Services', subtype: 'Peer Support Services' },
  { id: 'reckJcIdj2KtwNMQ0', type: 'Referral to BH Services', subtype: 'Administrative Support' },
  { id: 'recus4ZPUxxDu8xai', type: 'Referral to BH Services', subtype: 'Community Services' },
  { id: 'rec1LxlO6D9EZIhJ5', type: 'Referral to BH Services', subtype: 'Consumer Driven Services' },
  { id: 'reco2yMn7PCbUdIfe', type: 'Referral to BH Services', subtype: 'Housing Support Services' },
  { id: 'recIDkEuKO9mHmLUZ', type: 'Referral to BH Services', subtype: 'Family Based Mental Health' },
  { id: 'recHUusg4TFTLaS0S', type: 'Referral to BH Services', subtype: 'Community Residential Services' },
  { id: 'recKwE6mghiJezoDu', type: 'Referral to BH Services', subtype: 'Outpatient Services' },
  { id: 'recuLKkeaNxD0Ifyk', type: 'Referral to BH Services', subtype: 'Transition and Community Integration' },
  { id: 'recBjZMHyZnJcJ8Md', type: 'Referral to BH Services', subtype: 'Family Support Services' },
  { id: 'rec5twAydunCfC8de', type: 'Referral to BH Services', subtype: 'Psychiatric Rehabilitation Services' },
  { id: 'recMtvXPEkB5tvOkK', type: 'Referral to BH Services', subtype: 'Targeted Case Management' },
  { id: 'rec3qkZy8KV87JKC5', type: 'Referral to BH Services', subtype: 'Community Treatment Team' },
  { id: 'recvZecOupQOzzQOP', type: 'Referral to BH Services', subtype: 'Community Employment' },
  { id: 'rech8pXwbxEBZUXFe', type: 'Referral to BH Services', subtype: 'Mental Health Crisis Intervention Service' },
  { id: 'rec3UbVdG2HJgZhLC', type: 'Referral to BH Services', subtype: 'Partial Hospitalization' },
  { id: 'rec0JJxgqV2fjrfpP', type: 'Referral to BH Services', subtype: 'Inpatient Psychiatric Hospitalization' },
  { id: 'rec0fqRPVrBtr2kIj', type: 'Referral to BH Services', subtype: 'Children Psychosocial Rehabilitation' },
  { id: 'rec5ER5LwVbsjvIFo', type: 'Referral to BH Services', subtype: 'Emergency Services' }
];
export const SERVICE_TYPES = Array.from(new Set(SERVICE_LIST.map((x) => x.type)));
export const subtypesOf = (type) => SERVICE_LIST.filter((x) => x.type === type && x.subtype).map((x) => x.subtype);
export const serviceRecord = (type, subtype) => SERVICE_LIST.find((x) => x.type === type && x.subtype === (subtype || '')) || null;
// Billing codes for each service string. Only Benefit Assistance's is known; the rest are still to come.
export const SERVICE_CODES = { 'Benefit Assistance': 'T1016BA' };
// Older contacts: the placeholder types move to the closest real service string. Service Planning and Coordination
// and Information and resources have no exact match; they're a best guess to confirm.
export const LEGACY_SERVICE = {
  'Information and resources [code TBD]': 'Intake',
  'Benefit Assistance · T1016BA': 'Benefit Assistance',
  'Service Planning and Coordination · T1016SP': 'Administrative Management Services',
  'Casefinding [code TBD]': 'Casefinding',
  'Liability determination [code TBD]': 'Liability'
};
export const PLACES = ['Telephone [code TBD]', 'Office [code TBD]', 'Community [code TBD]'];
export const HOWS = ['Explained by phone', 'Explained in person', 'Number given', 'Warm transfer', 'Walked them to the provider', 'Transferred', 'Sent in writing [not decided]'];
export const defaultPlace = (channel) => (channel === 'person' ? PLACES[1] : PLACES[0]);
export const SITES = ['Mercy Behavioral Health', 'Steel Valley Recovery Center', 'Northside Community Health Clinic'];
// Switching between phone and in person: interactions logged as Telephone become Office, and back.
export function channelPatch(contact, channel) {
  const swap = { [PLACES[0]]: defaultPlace(channel), [PLACES[1]]: defaultPlace(channel) };
  // v5.11: in person, the coordinator types the provider where it happened (no default); time logged as Telephone
  // becomes Office, and back.
  return { channel, site: channel === 'person' ? contact.site || '' : '', time: (contact.time || []).map((t) => ({ ...t, place: swap[t.place] || t.place })) };
}
export function howFor(channel, how) {
  if (channel !== 'person') return how;
  return how === 'Explained by phone' ? 'Explained in person' : how === 'Warm transfer' ? 'Walked them to the provider' : how;
}

// Resources a coordinator gives often. `need` picks the need the interaction counts toward.
export const PRESETS = [
  // v5.12: each common resource names its service string and subtype (a best guess to confirm with the team)
  { label: 'IBHS evaluation info', what: 'How to get a child’s mental health evaluation (IBHS)', need: 'MH', type: 'Referral to BH Services', subtype: 'Children Psychosocial Rehabilitation', how: 'Explained by phone' },
  { label: 'CCBH Member Services', what: 'CCBH Member Services', need: 'Health coverage (MA or HealthChoices)', type: 'Benefit Assistance', subtype: 'MA', how: 'Number given' },
  { label: 'Allegheny Link', what: 'Allegheny Link', need: 'Housing', type: 'Referral to BH Services', subtype: 'Housing Support Services', how: 'Number given' },
  { label: '211', what: '211', need: 'Food or other benefits', type: 'Referral to BH Services', subtype: 'Concrete Goods', how: 'Warm transfer' },
  { label: 'MATP', what: 'MATP, rides to medical appointments', need: 'Rides to care (MATP)', type: 'Benefit Assistance', subtype: 'MA', how: 'Number given' }
];

export const OUTCOMES = ['Still open', 'Info given', 'Connected', 'Handed off', 'Sent to crisis', 'Couldn’t help', 'Declined'];
export const OPEN = OUTCOMES[0];
export const CRISIS = OUTCOMES[4];
// The outcome a need's interactions point to, so the coordinator confirms it rather than picks it. The strongest
// hand-off wins: walked over or warm-transferred is Connected, a cold transfer is Handed off, a name or number is
// Info given. A reminder still open on one of its interactions keeps the need open. Returns null with nothing to go on.
const HOW_OUTCOME = { 'Warm transfer': 'Connected', 'Walked them to the provider': 'Connected', Transferred: 'Handed off' };
export function suggestOutcome(k, need, isOpenAction = () => false) {
  if (k.urgent && k.urgent.need === need.name) return { outcome: CRISIS, why: 'Sent to ' + shown(k.urgent.dest) + '.' };
  const real = (x) => String(x.what || '').trim() || (x.referral && x.referral.name);
  let list = k.interactions.filter((x) => x.need === need.name && real(x));
  if (!list.length && k.needs.length === 1) list = k.interactions.filter(real); // one need: everything was for it
  if (!list.length) return null;
  const name = (x) => (x.referral && x.referral.name ? x.referral.name + (x.referral.site && x.referral.site !== x.referral.name ? ', ' + x.referral.site : '') : shown(x.what));
  const open = list.find((x) => k.links.some((l) => !l.auto && l.ixId === x.id && isOpenAction(l.actionId)));
  if (open) return { outcome: OPEN, why: 'A reminder on ' + name(open) + ' is still open.' };
  const by = (o) => list.find((x) => HOW_OUTCOME[x.how] === o);
  const c = by('Connected'), h = by('Handed off');
  if (c) return { outcome: 'Connected', why: (c.how === 'Warm transfer' ? 'Warm transfer to ' : 'Walked them to ') + name(c) + '.' };
  if (h) return { outcome: 'Handed off', why: 'Transferred to ' + name(h) + '.' };
  const r = list.find((x) => x.referral && x.referral.name) || list[0];
  return { outcome: 'Info given', why: (r.referral && r.referral.name ? 'Referred to ' : '') + name(r) + ' (' + shown(r.how).toLowerCase() + ').' };
}
// Names used before v4.1, and what they are now. The server upgrades stored contacts once.
export const LEGACY = {
  outcome: { 'Keep open with a follow-up': OPEN, 'Information given': 'Info given', 'Transferred to crisis': CRISIS, 'Unable to assist': 'Couldn’t help' },
  safety: { 'Asked: no danger now': 'No', 'Not asked yet': null, 'Yes: routed to crisis': 'Yes' },
  screening: { 'Not sure': SKIP, 'Prefers not to say': SKIP },
  // v4.6 split 18–59 into 18–25 and 26–59. Contacts without a date of birth to go by become 26–59.
  age: { 'Adult, 18–59': 'Adult, 26–59' }
};
// Placeholders like "[code TBD]" stay in the data for the team, and are hidden from coordinators.
export const shown = (s) => String(s == null ? '' : s).replace(/\s*\[[^\]]*\]/g, '').trim();
export const URGENT_DESTINATIONS = [
  { id: '911', label: '911', text: 'Immediate danger to life or safety' },
  { id: '988', label: '988 Lifeline', text: 'Thoughts of suicide or emotional crisis' },
  { id: 'resolve', label: 'resolve Crisis Services', text: 'County crisis line, mobile team and walk-in center [confirm number]' }
];
export const URGENT_HOWS = ['Warm transfer: stayed on until connected', 'Transferred', 'Gave them the number'];

export const FOLLOW_HOWS = ['Phone call', 'Text', 'Email', 'Mail'];
const FOLLOW_VERB = { 'Phone call': 'call', Text: 'text', Email: 'email', Mail: 'letter' };

// ------------------------------------------------------------------ dates
const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
// A yyyy-mm-dd date, or the local calendar day of an ISO timestamp.
export const dayOf = (iso) => (String(iso || '').indexOf('T') > 0 ? isoDate(new Date(iso)) : String(iso || '').slice(0, 10));
export const usDate = (iso) => { const p = dayOf(iso).split('-'); return p.length === 3 ? p[1] + '/' + p[2] + '/' + p[0] : ''; };
const atMidnight = (iso) => { const p = String(iso).slice(0, 10).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
export function addBusinessDays(iso, n) {
  const d = atMidnight(iso);
  while (n > 0) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6) n--; }
  return isoDate(d);
}
// Calendar days, moved forward to Monday when they land on a weekend.
export function addDaysOnWeekday(iso, n) {
  const d = atMidnight(iso);
  d.setDate(d.getDate() + n);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return isoDate(d);
}
export const weekday = (iso) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][atMidnight(iso).getDay()];
export function clockTime(iso) {
  const d = new Date(iso);
  const h = d.getHours();
  return ((h % 12) || 12) + ':' + pad(d.getMinutes()) + ' ' + (h < 12 ? 'AM' : 'PM');
}
export const minutesBetween = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000));

// The two follow-ups scheduled once the person says it's OK to follow up.
// v5.13: a scheduled follow-up is one action item for the coordinator, on the date they picked.
export function followUpItem(contact, firstName) {
  const f = contact.followUp;
  return { key: 'scheduled', text: 'Follow up with ' + (firstName || 'them') + (f.note && f.note.trim() ? ': ' + f.note.trim() : ''), due: f.date };
}
// Up to v5.12 a follow-up was asked as permission and made two automatic items (7-day and 90-day). Kept for those.
export function followUpPlan(contact, firstName) {
  const start = dayOf(contact.startedAt);
  const how = contact.followUp.how;
  const who = firstName || 'them';
  const when = contact.followUp.time ? ', ' + contact.followUp.time.charAt(0).toLowerCase() + contact.followUp.time.slice(1) : '';
  return [
    { key: 'd7', text: '7-day follow-up ' + (FOLLOW_VERB[how] || 'call') + ' with ' + who + when, due: addBusinessDays(start, 7), label: 'Auto · 7 business days' },
    { key: 'd90', text: '90-day check-in: are they connected to care?', due: addDaysOnWeekday(start, 90), label: 'Auto · 90 days' }
  ];
}

// ------------------------------------------------------------------ interactions and reporting
export const unitsFor = (min) => { const m = Number(min); return m > 0 ? Math.ceil(m / 15) : 0; };
// v5.11: a piece of help only needs to say what was given. Time and place moved to the service strings.
// v5.13: so did the service string and subtype (logged by hand in Wrap Up).
export function missingFor(ix) {
  return String(ix.what || '').trim() ? [] : ['what was given'];
}
export const serviceLabel = (type, subtype) => (subtype ? type + ': ' + subtype : type || '');

// v5.11: time is logged in Wrap Up for each service string, not for each piece of help. A coordinator can spend time
// on several needs under one service string, and the state counts it once, so minutes are combined per string.
// SERVICES are the service strings (v5.12: the real list).
export const SERVICES = SERVICE_TYPES;
const slug = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// v5.13: the coordinator adds each row by hand in Wrap Up: a service string, its subtype where it has them, the time
// and the place of service. Nothing is taken from the help on Contact Content.
export function timeRows(k) {
  return (k.time || []).slice();
}
export function timeMissing(r) {
  const m = [];
  if (subtypesOf(r.service).length && !r.subtype) m.push('subtype');
  if (!(Number(r.min) > 0)) m.push('time');
  if (!r.place) m.push('place of service');
  return m;
}
// Rows under the same service string are reported once: minutes added up, then rounded to units.
export function timeByService(k) {
  const out = [];
  timeRows(k).forEach((r) => {
    let g = out.find((x) => x.service === r.service);
    if (!g) { g = { id: r.id, service: r.service, subtypes: [], min: 0, place: '', rows: [] }; out.push(g); }
    g.rows.push(r);
    if (r.subtype && g.subtypes.indexOf(r.subtype) < 0) g.subtypes.push(r.subtype);
    g.min += Number(r.min) > 0 ? Number(r.min) : 0;
    if (!g.place && r.place) g.place = r.place;
  });
  out.forEach((g) => { g.units = unitsFor(g.min); g.missing = g.rows.some((r) => timeMissing(r).length); });
  return out;
}
export function timeTotals(k) {
  const rows = timeRows(k), groups = timeByService(k);
  return { rows, groups, count: rows.length, services: groups.length, min: groups.reduce((n, g) => n + g.min, 0), units: groups.reduce((n, g) => n + g.units, 0), incomplete: rows.filter((r) => timeMissing(r).length).length };
}
// Older contacts logged time on each piece of help: their minutes are added up for each service string, keeping
// the first place of service given.
export function timeFromHelp(interactions) {
  const out = [];
  interactions.forEach((x) => {
    if (!x.type || !(Number(x.min) > 0 || x.place)) return;
    let r = out.find((y) => y.service === x.type);
    if (!r) { r = { id: 't-' + slug(x.type), service: x.type, range: '', min: '', place: '' }; out.push(r); }
    const m = (Number(r.min) || 0) + (Number(x.min) > 0 ? Number(x.min) : 0);
    r.min = m ? String(m) : '';
    r.range = m ? 'custom' : '';
    if (!r.place && x.place) r.place = x.place;
  });
  return out;
}
export const serviceCode = (type) => { if (SERVICE_CODES[type]) return SERVICE_CODES[type]; const m = /T1016\w+/.exec(type || ''); return m ? m[0] : '[TBD]'; };
// Counts for a contact: pieces of help, and the time logged across its service strings.
export function totals(k) {
  const t = timeTotals(k);
  return { count: k.interactions.length, min: t.min, units: t.units, incomplete: t.incomplete + k.interactions.filter((x) => missingFor(x).length).length };
}
export const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
export const totalsText = (t) => plural(t.count, 'interaction', 'interactions') + ' · ' + t.min + ' min · ' + plural(t.units, 'unit', 'units');

// Documented time that runs past the contact itself (with five minutes' grace for rounding). A warning, not a block:
// a coordinator can document work done after the call ended, but a typo like 300 for 30 should be caught.
export function overtime(contact, now) {
  const length = minutesBetween(contact.startedAt, contact.endedAt || now || new Date().toISOString());
  // A range counts at its low end here, so picking "15–30" for a 20-minute call isn't flagged.
  const documented = timeRows(contact).reduce((s, x) => s + (MIN_RANGES[x.range] ? MIN_RANGES[x.range].low : Number(x.min) > 0 ? Number(x.min) : 0), 0);
  return documented > length + 5 ? { documented, length } : null;
}

// What still blocks state reporting for an identified contact; empty when it is ready.
export function reportingIssues(contact) {
  const out = [];
  const t = timeTotals(contact);
  if (!t.count) out.push({ id: 'none', step: 'wrap-up', anchor: 'h-time', title: 'No time logged.', text: 'Add the time you spent under a service in Wrap Up.' });
  else if (t.incomplete) out.push({ id: 'ix', step: 'wrap-up', anchor: 'h-time', title: 'Time or place of service missing', text: 'for ' + plural(t.incomplete, 'service', 'services') + '.' });
  if (contact.identity === 'unverified') out.push({ id: 'verify', step: 'intake', anchor: 'h-client', title: 'Identity not verified.', text: 'Name-only contacts are counted in ASC reports but not sent to the state.' });
  return out;
}

// Steps of a contact, in order, with whether each is done.
// v5: two tabs. Intake is the conversation (who, safety, needs and the help given); Wrap Up is the state's
// logging for that help, outcomes, follow-up and closing. Old links to Identify or Interactions open Intake.
// v5.13: the first step is called Contact Content (its route stays /intake).
export const STEPS = [['intake', 'Contact Content'], ['wrap-up', 'Wrap Up']];
export const stepsFor = () => STEPS;
// v5.1: what's already known isn't asked again. Screened in the last 90 days, the screening is optional; a client
// with earlier contacts isn't asked how they found us; an outreach call needs neither.
const DAY_MS = 86400000;
export const screenedRecently = (k) => { const l = k.client && k.client.asc && k.client.asc.lastScreen; return !!l && Date.now() - new Date(l.at).getTime() < 90 * DAY_MS; };
export const returningClient = (k) => !!(k.client && k.client.asc && k.client.asc.contacts > 1);
export const needsFound = (k) => k.direction !== 'out' && !returningClient(k);
export const needsScreening = (k) => k.direction !== 'out' && !screenedRecently(k);
export function stepState(contact) {
  const i = contact.intake;
  const screened = SCREENING.filter((q) => contact.screening[q.key]).length;
  return {
    intake: !!i.safety && contact.needs.length > 0 && (screened === SCREENING.length || !needsScreening(contact)) && !!i.coverage && (!!i.found || !needsFound(contact)) && (contact.channel !== 'phone' || !!contact.logId) && (contact.channel !== 'person' || !!String(contact.site || '').trim())
      && contact.needs.every((n) => n.outcome) && !contact.interactions.some((x) => missingFor(x).length),
    'wrap-up': contact.status === 'closed'
  };
}
export function intakeGaps(contact) {
  const i = contact.intake, gaps = [];
  if (!i.safety) gaps.push('safety');
  const screened = SCREENING.filter((q) => contact.screening[q.key]).length;
  if (screened < SCREENING.length) gaps.push('screening (' + screened + ' of ' + SCREENING.length + ')');
  if (!contact.needs.length) gaps.push('needs');
  if (!i.coverage) gaps.push('coverage');
  if (!i.found && contact.direction !== 'out') gaps.push('how they found us');
  return gaps;
}
export function screeningLine(screening) {
  const asked = SCREENING.filter((q) => screening[q.key]);
  if (!asked.length) return 'Not asked yet';
  const concerns = SCREENING.filter((q) => isConcern(q, screening[q.key])).map((q) => q.short);
  return (concerns.length ? 'Concerns: ' + concerns.join(', ') : 'No concerns') + ' · ' + asked.length + ' of ' + SCREENING.length + ' asked';
}

// ------------------------------------------------------------------ client flags
// What a person has said about themselves across their ASC contacts. Each screening area uses their most recent
// answer: a concern there is a current flag; a concern only in earlier answers shows as earlier. Skip doesn't count.
export const FLAG_LABELS = { mh: 'Mental health', ph: 'Physical health', house: 'Housing insecurity', food: 'Food access', su: 'Substance use' };
export function clientFlags(records) {
  const list = records.slice().sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  const current = [], earlier = [];
  SCREENING.forEach((q) => {
    const answered = list.filter((r) => r.screening[q.key] && r.screening[q.key] !== SKIP);
    if (!answered.length) return;
    const latest = answered[0];
    const flag = { key: q.key, label: FLAG_LABELS[q.key], answer: latest.screening[q.key], date: latest.startedAt, ref: latest.ref };
    if (isConcern(q, latest.screening[q.key])) current.push(flag);
    else {
      const past = answered.find((r) => isConcern(q, r.screening[q.key]));
      if (past) earlier.push({ ...flag, answer: past.screening[q.key], date: past.startedAt, ref: past.ref });
    }
  });
  const crisis = list.find((r) => r.intake.safety === 'Yes' || r.closedKind === 'urgent');
  if (crisis) current.unshift({ key: 'safety', label: 'Safety', answer: 'Routed to crisis', date: crisis.startedAt, ref: crisis.ref });
  return { current, earlier };
}

// ------------------------------------------------------------------ automatic case note
// Written when a contact closes and saved as a case note: on the client's record, or on the contact itself while the
// person is anonymous (it moves to their record if they identify later). Plain lines, no judgment: what was asked,
// what was done, what happens next. The first line is what shows in a collapsed note.
const plain = (s) => String(s || '').replace(/\s*\[[^\]]*\]/g, '').replace(/\s*·\s*T1016\w+/, '').trim();
const lower = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
export const isSummaryNote = (text) => /^ASC (phone call|in person) summary, /.test(String(text || ''));
export function summaryNote(k, staffName) {
  const end = k.endedAt || new Date().toISOString();
  const lines = [];
  lines.push('ASC ' + lower(CHANNELS[k.channel] || CHANNELS.phone) + ' summary, ' + usDate(k.startedAt) + ', ' + clockTime(k.startedAt) + ', ' + staffName + '.'); // v5.5: no call length; nothing measures it yet
  if (k.abandoned) lines.push('Ended early: ' + lower(k.abandoned.reason) + '.' + (k.abandoned.note ? ' ' + k.abandoned.note.trim() : '') + (k.abandoned.callback ? ' Callback reminder set for today.' : ''));
  const i = k.intake;
  if (k.direction === 'out') lines.push('Outreach call' + (k.purpose && k.purpose.text ? ': ' + k.purpose.text.trim() : '') + '.');
  const who = [callerName(i), i.callerRelation, i.callerPhone].filter(Boolean).join(', ');
  if (i.caller) lines.push((k.direction === 'out' ? 'Spoke with: ' : 'Caller: ') + lower(i.caller) + (who ? ' (' + who + ')' : '') + '.' + (i.callerDetail ? ' ' + i.callerDetail.trim() : ''));
  lines.push(i.consent === 'Yes' ? 'Consent to share information: given by ' + (i.consentBy === 'Caller' && i.caller !== 'The client' ? 'the caller' : 'the client') + '.' : 'Consent to share information: not captured.');
  const given = [i.clientFirst, i.clientLast].filter(Boolean).join(' ');
  if (!k.clientId && given) lines.push('Client, as given: ' + given + '.');
  if (i.age) lines.push('Age group: ' + lower(i.age) + '.');
  const reason = k.intake.reason === 'Something else' ? k.intake.reasonText || 'something else' : k.intake.reason;
  if (reason) lines.push('Reason: ' + lower(reason) + '.');
  // v5.9: the call notes, as typed (they used to be "In their words")
  if (k.intake.story) lines.push('Notes from the ' + (k.channel === 'person' ? 'visit' : 'call') + ':\n' + k.intake.story.trim());
  if (k.urgent) lines.push('Urgent: ' + lower(k.urgent.how.split(':')[0]) + ' to ' + plain(k.urgent.dest) + (k.urgent.need ? ' for ' + lower(k.urgent.need) : '') + '.' + (k.urgent.note ? ' ' + k.urgent.note.trim() : ''));
  const asked = SCREENING.filter((q) => k.screening[q.key]);
  const concerns = SCREENING.filter((q) => isConcern(q, k.screening[q.key])).map((q) => lower(q.short));
  lines.push('Screening: ' + (!asked.length ? 'not asked.' : (concerns.length ? 'concerns with ' + concerns.join(', ') : 'no concerns') + ' (' + asked.length + ' of ' + SCREENING.length + ' asked).'));
  k.needs.forEach((n) => lines.push('Need: ' + n.name + ' (' + lower(n.urg || 'Routine') + '). Outcome: ' + lower(n.outcome || 'none chosen') + '.'));
  k.interactions.filter((x) => x.what).forEach((x) => lines.push('Interaction: ' + x.what + '. ' + [serviceLabel(plain(x.type), x.subtype), lower(x.how)].filter(Boolean).join(', ') + '.' + (x.referral && x.referral.name ? ' Referred to ' + x.referral.name + (x.referral.site && x.referral.site !== x.referral.name ? ', ' + x.referral.site : '') + (x.referral.phone ? ' (' + x.referral.phone + ')' : '') + '.' : '') + (x.notes ? ' ' + x.notes.trim() : '')));
  // v5.11: time, once for each service string (v5.13: rows under one string added together)
  timeByService(k).filter((g) => g.min > 0).forEach((g) => lines.push('Time: ' + plain(g.service) + (g.subtypes.length ? ' (' + g.subtypes.join(', ') + ')' : '') + (serviceCode(g.service) !== '[TBD]' ? ', ' + serviceCode(g.service) : '') + ', ' + g.min + ' min, ' + plural(g.units, 'unit', 'units') + (g.place ? ', ' + lower(plain(g.place)) : '') + '.'));
  // v5.13: a follow-up is just scheduled or not
  const f = k.followUp;
  if (f.ok === 'Yes' && f.date) lines.push('Follow-up: scheduled for ' + usDate(f.date) + (f.note ? ' (' + f.note.trim() + ')' : '') + '.');
  else if (f.ok === 'Yes' && k.clientId) { const p = followUpPlan(k, ''); lines.push('Follow-up: OK by ' + lower(f.how) + '. 7-day on ' + usDate(p[0].due) + ', 90-day on ' + usDate(p[1].due) + '.'); }
  else lines.push('Follow-up: none scheduled.');
  // v5.11: in person is a Type, with the provider where it happened. On-site steps are hidden for the MVP.
  if (k.channel === 'person') lines.push('In person at ' + (k.site || 'a provider not given') + '.');
  if (!k.clientId) lines.push(k.identity === 'unverified' ? 'Not verified in MCI yet.' : 'Anonymous. Reference number ' + k.ref + '.');
  lines.push('Event ID ' + k.ref + (k.logId ? ' · ' + (k.channel === 'person' ? 'Visit ID ' : 'Call Log ID ') + k.logId : '') + '.');
  return lines.join('\n');
}

// ------------------------------------------------------------------ close-out and discharge
export const DISCHARGE_REASONS = ['Needs met', 'Connected to ongoing services', 'Declined further services', 'Unable to reach', 'Moved out of county', 'Other'];
// The months a state report can cover: this month and the five before it, as YYYY-MM.
export function reportPeriods(now = new Date(), n = 6) {
  const out = [];
  for (let i = 0; i < n; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); }
  return out;
}
export const periodLabel = (p) => { const [y, m] = p.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }); };
