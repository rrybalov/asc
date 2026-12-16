# ASC API contract

What the app needs from a backend. Build these endpoints, set `dataSource: 'api'` in `config.js`, and the app runs on real data with no code changes.

`tools/mock-api.mjs` implements every endpoint here from the sample data. Use it as a working reference, and run `npm test` against a new backend to check it behaves the same.

## Conventions

- All paths are relative to `api.baseUrl` in `config.js` (default `/api`).
- Requests and responses are JSON. Send `Content-Type: application/json` on bodies.
- Errors return a 4xx or 5xx status with `{ "error": "A sentence a person can read." }`. The app shows that sentence.
  - `404` for a missing client, note, action item or provider. The app shows "Client not found" for a 404 on `GET /clients/:id`.
  - `400` for invalid input.
- Authentication is the server's job. The app sends cookies (`credentials` in `config.js`) and any `headers` you list there, such as a bearer token.
- Dates shown to people use `mm/dd/yyyy`. Action-item `due` dates use `yyyy-mm-dd`, because they feed a date input.
- Unknown fields are ignored. Missing optional fields become empty values (see `src/data/schema.js`, which normalizes every response).

## Records

The shapes are defined in full, with types, in `src/data/schema.js`.

**Staff** `{ id, first, last, org, email, initials, role }`. `role` is `ASC Coordinator`, `ASC Supervisor` or empty. Only an `ASC Supervisor` can correct a closed contact.

**CoLab** `{ id, name, tag }`. `tag` is the uppercase label on notes and action items, such as `IPV` or `WELLNESS CHECKS`.

**ClientSummary**: what lists, cards and search results need.

```json
{
  "id": "c1", "first": "Jimothy", "last": "Jones", "household": false, "dob": "02/09/2000",
  "mci": "1234567890", "ssn4": "1234", "phone": "(412) 123-4567", "email": "…",
  "address": { "street": "999 Murray Avenue, Apt 502", "city": "Pittsburgh", "state": "PA", "zip": "15217",
               "school": "Pittsburgh City School District", "ward": "Ward 15, District 8 (Pittsburgh)", "facility": null },
  "colabs": ["IPV", "ACGO"],
  "starred": "IPV",
  "favorited": "01/06/2026"
}
```

- `starred`: `null` when not starred. Otherwise `"private"` (starred by this person) or the id of the CoLab it was starred in.
- For a household, `first` is the family name, `last` is `"Household"`, and `dob` is empty.

**Client**: a ClientSummary plus:

- identity and demographics: `members` (household member names or `null`), `dhs`, `dpw`, `gender`, `legalSex`, `race`, `ethnicity`, `marital`, `living`, `language`
- `sources`: where each contact detail came from and when, as `{ address, phone, email }`. Each is `{ source: "PA DHS", asOf: "10/14/2026" }`.
- `services`: `[{ id, service, area, program, first, last, added, all: [provider], grouped: [provider] }]`
- `instances`: `[{ service, provider, facility, program, dx, units, rate, rateType, cost, status, first, last }]`
- `enrollments`: `[{ name, kind, status, pct, start, end, asOf, stale }]`. `kind` is one of `active`, `ending`, `presumed` or `inactive`.
- `justice`: `null`, or `{ highRisk, jail, involvement, bip, cases, probation, incarceration, custody }`. See the schema for the inner fields. Custody events carry `facility`, `agency`, `admission` and `release`.
- `addresses`: every address any program has reported for the client, as AddressRecords (below). Send them in any order.

`address` is the one address the profile leads with. It should be the most recent open AddressRecord (`end: null`, latest `start`); the overview, the Address Details dialog and the Address History page all read `addresses`.

**AddressRecord**: one address, as the programs that reported it saw it.

```json
{
  "id": "a01", "street": "999 Murray Ave, Unit 500", "city": "Pittsburgh", "township": "Pittsburgh",
  "county": "Allegheny", "zip": "15217", "schoolDistrict": "Pittsburgh City School District",
  "addressType": "Permanent", "residential": true, "kind": "home", "useDescription": "Primary residence — client re-housed via OBH rapid re-housing program",
  "start": "2025-04-01", "effDate": "2025-04-03", "end": null,
  "sources": ["OBH", "Provider"],
  "specificSources": [{ "bucket": "OBH", "name": "DCS - HealthChoices - CCBH Eligibility", "code": "CCBHEL" }, …],
  "reports": [{ "agency": "OBH – Allegheny County", "date": "2025-04-01", "method": "Intake form", "county": "Allegheny" }, …],
  "certainty": "high", "conflict": "",
  "email": "dmwilliams84@gmail.com", "phone": { "number": "(412) 555-0183", "type": "Mobile", "validDate": "2025-04-01" },
  "altPhones": [{ "number": "(412) 555-0297", "type": "Work", "validDate": "2025-04-15" }], "providerLocation": "Mercy Behavioral Health, 1 Smithfield St, Pittsburgh, PA 15222",
  "facilityId": "PA-OBH-MBH-00017"
}
```

- Dates are `yyyy-mm-dd` calendar days, shown as the same day everywhere. `end: null` means the address is still open (current). `effDate` is optional.
- **Concurrent addresses.** Records whose date ranges overlap (an open record runs to today and beyond) form a concurrent period. Several open records at once is normal: a mailing address, a shelter stay and a residence can all be current. The app works this out from the dates; the API doesn't group them.
- `sources` are program tags, from `OBH`, `DHS`, `Medicare`, `SNAP`, `CYF`, `ACHD`, `Shelter`, `Provider`, `Self`. `specificSources` names the systems behind each tag; when a tag has none, the app lists the `reports` whose `agency` contains the tag name.
- `county` may end with a state code in brackets, such as `"Brooke (WV)"`. Without one the state is PA.
- `kind` picks the icon: `home`, `shelter`, `transitional` or `incarcerated`.
- `conflict` is a free-text note; when it is present the table marks the row "concurrent".
- `providerLocation` is `"Name, street, city, ST zip"`; the name is everything before the first part that starts with a number.

It **never** includes the full SSN.

**Note** `{ id, clientId, date, edited, restricted, tag, author, text }`. `author` is a staff id.

**ActionItem** `{ id, clientId, tag, text, assignee, due, done, edited }`. `assignee` is a staff id.

**Provider** `{ name, address, phone, email, facilities }`

**Client** also carries two optional ASC fields: `guardian: { name, relationship, phone, note } | null` and `coverage: { plan, status, asOf } | null` (coverage on file, shown as a quick check during intake).

### ASC (Administrative Service Coordination)

A **Contact** is one phone call or in-person visit. It starts anonymous. `clientId` is set once the person is identified and enrolled in ASC; until then its case notes and action items live on the contact itself.

**Contact** `{ id, ref, channel, logId, site, startedAt, endedAt, status, closedKind, staff, clientId, identity, candidateId, path, group, priorRefs, linkedPrior, unverifiedName, anon, intake, reach, demo, identifiedIn, screening, needs, interactions, followUp, onsite, notes, actions, links, urgent, correction, corrections, client, candidate, possibleLinks, known }`. `correction` is `{ by, at, reason, changed[] }` while a supervisor is correcting a closed contact, else `null`; `corrections` lists finished ones. `log` is the step-by-step record `{ at, by, key, text, correction }[]`, written by the server as changes are saved (repeated edits to one field within five minutes merge into one line); it can't be set by a client. `reminderId` is the 3-business-day reminder made at close, if any.

| Field | Meaning |
| --- | --- |
| `ref` | Event ID given to the caller, `EV-26-000184`. A returning caller reads it back. |
| `channel` | `phone` or `person`. `logId` is the Call Log ID or Visit ID; `site` is where an in-person visit happens. |
| `startedAt`, `endedAt` | ISO 8601 timestamps. `status` is `open` or `closed`; `closedKind` is `anon`, `client` or `urgent`. |
| `identity` | `matched` (found in MCI), `new` (registered during the contact), `unverified` (name only, no MCI record) or `null`. |
| `candidateId` | A client picked during intake but not yet confirmed and enrolled. |
| `path` | `anon` once they choose to stay anonymous, `client` once they share info. |
| `group`, `priorRefs` | Contacts tied together by a returning caller's reference number. Linking the contact to a client links the whole group. |
| `direction`, `purpose` | `direction` is `in` (they reached us) or `out` (outreach). `purpose` is `{ kind: action/referral/other, actionId, referralId, text }` for an outreach call, else `null`. Outreach contacts don't ask how they found us. |
| `intake` | `{ safety, caller, callerFirst, callerLast, callerRelation, callerPhone, callerDetail, consent, consentBy, consentAt, clientFirst, clientLast, age, story, reason, reasonText, coverage, coverageDetail, found, foundDetail, privacy, callerConfirmed, coverageConfirmed }`. `callerFirst`, `callerLast`, `callerRelation` and `callerPhone` describe a caller who isn't the client, field by field; `callerDetail` is notes. `consent` is `"Yes"` once consent to share the client's information with providers is captured (`consentBy`: `Client` or `Caller`; `consentAt` is set by the server), else `null`. `foundDetail` is free text about the chosen answer. `clientFirst`/`clientLast` are who the caller says the client is. `age` is one of `Child, 0–17`, `Transition-age youth, 18–25`, `Adult, 26–59`, `Older adult, 60+`, `Not sure` (v4.6; stored `Adult, 18–59` is upgraded by date of birth when known, else to 26–59). |
| `reach` | `{ street, city, state, zip, phone, email }` given on this contact. `null` means "not changed": screens show `known.reach`. For a client, a change is saved on their record as an address record `asc-<contactId>` sourced to OBH / DCS - Administrative Service Coordination (code `ASC`); earlier ASC-reported records are ended. Setting every field back to `null` (or to what's on file) removes it. |
| `demo` | `{ dob, gender, legalSex, race, ethnicity, language, marital, living }` given on this contact. Kept on the contact; never changes MCI. |
| `known` | Read-only. What's on file for the client or candidate before this contact: `{ reach, demo, source, asOf }`, from the latest ASC-reported address if there is one, else the client's address, phone and email. `null` while anonymous. |
| `identifiedIn` | `profile` (started from their record), `intake` (found during intake), `identify`, or `null`. Screens leave out the Identify step for `profile` and `intake`. |
| `screening` | `{ mh, ph, house, food, su }`, each an answer string or `null` (not asked). |
| `needs` | `[{ id, name, urg: Routine/Urgent/Crisis, outcome, outcomeNote, outcomeAuto, resolvedAt, resolvedBy, resolution, resolutionNote }]`. A need closed as `Still open` can be resolved later (see below); its outcome at close stays as it was. `outcomeAuto` is `true` when the outcome was filled in from the need's interactions (`suggestOutcome` in `src/data/asc.js`), `false` once the coordinator chose it (even blank), `null` before either. |
| `interactions` | `[{ id, what, need, type, how, range, min, place, notes }]`, one per resource or hand-off. `range` is `lt15`, `15-30`, `30-45` or `custom`; a range sets `min` to its top (15, 30, 45), so it's 1, 2 or 3 units. Units are 15-minute increments, rounded up: `ceil(min / 15)`. The service code is the `T1016…` code in `type`. |
| `followUp` | `{ ok: Yes/No/null, how, time }`. Follow-ups are scheduled only after `ok` is `Yes`. |
| `onsite` | `{ idCheck, consentSigned, docs }`, in person only. `idCheck` records that an ID was seen, never its number. |
| `links` | `[{ actionId, ixId, auto }]`: action items made from this contact. `ixId` is the interaction a reminder came from; `auto` is `d7` or `d90` for the automatic follow-ups. |
| `client`, `candidate`, `possibleLinks` | Read-only, added by the server: summaries of the client, the candidate, and earlier anonymous contacts that may be the same person. |

**ActionItem** gains `status` (see `PATCH /action-items/:id`) and `attempts: [{ id, at, by, result, note }]`, the calls that didn't reach the person. `result` is one of `No answer`, `Left a voicemail`, `Left a message with someone`, `Wrong number`, `Number disconnected`, `Sent a text`, `Sent an email`.

**AscReferral** (v4.7) `{ id, source: CYF/HMIS/JAIL/HOSP/IPV, receivedAt, status: new/contacted/enrolled/declined/unreachable, assignee, assigneeName, referrer: { name, role, phone }, reason, needs[], clientId, enrolled, person: { first, last, dob, phone, zip }, statusNote, contactIds[], attempts[], log: [{ at, by, text }] }`. A person from another program waiting for ASC to reach out. In production these arrive from each program's system; the prototype seeds a few (all fictional). Starting a contact about one marks it `contacted`; enrolling its person marks it `enrolled`.

**NextUpItem** `{ key, kind: need/action/referral, rank, why, text, due, attempts, lastAttempt, clientId, clientName, phone, contactId, needId, actionId, referralId, status }`. `rank`: 1 urgent or crisis need still open, 2 overdue, 3 due today, 4 new referral, 5 the rest.

**CloseoutRequest** `{ id, clientId, by, at, reason, note, status: pending/discharged/declined/withdrawn, decidedBy, decidedAt, decisionNote }`, plus read-only `client` (summary), `byName`, `decidedByName`, `openContacts`, `openActions`, `openNeeds[]` and `lastContact`. `reason` is one of: Needs met, Connected to ongoing services, Declined further services, Unable to reach, Moved out of county, Other.

**Client** gains `ascDischarge: { by, at, reason, note } | null` once a supervisor discharges them. Discharge sets the ASC enrollment to `kind: "inactive", status: "Discharged"` with an end date; re-enrolling clears `ascDischarge` and adds a new active enrollment.

**StateReport** `{ period: "YYYY-MM", rows, totals, notSent, submission }`. `rows` are `[{ id, contactId, ref, clientId, clientName, mci, code, date, units, place, coordinator, problems[] }]`, one per interaction on a closed contact with a verified client started in that month. `totals` is `{ contacts, clients, rows, units, problems }`; `notSent` is `{ open, anonymous, unverified }`; `submission` is `{ by, byName, at, rows, units, contacts, version, changedSince[] } | null`, where `changedSince` lists Event IDs corrected after it was marked submitted.

**Interaction referral.** Each interaction has `referral: { providerId, facilityId, name, site, phone, address } | null`. It's a snapshot taken when the coordinator picks a site from the provider directory, so the record still reads right if the directory changes later. `providerId` and `facilityId` are empty when a name was typed in for a provider that isn't in the directory. Changing it adds a "Referred to …" line to the contact log.

| Method and path | Returns | Notes |
|---|---|---|
| `GET /asc/provider-directory` | The behavioral health provider directory | v5: with supervisors' edits laid over it (see `PUT /asc/providers/:id`). The published `data/bh-providers.json` (schema in `data/bh-providers.schema.json`), plus `zips`: ZIP centroids from `data/zip-centroids.json` (`{ "15213": [lat, lon, city] }`) used to sort by distance. The app searches it in the browser. |

### ASC v5: statuses, Call Log ID, ended-early contacts, provider edits

**Session** gains `hiddenTags: string[]`: the tags of CoLabs that are hidden (v5 shows only ASC). `colabs` lists only the shown ones. Items with a hidden tag stay in the data but aren't listed.

**Client** and **ClientSummary** gain `asc`, the client's ASC status, or `null` if they've never been in ASC. It's sent by `GET /clients/:id`, `GET /clients?starred=true`, `PUT /clients/:id/star`, search, and every ASC response that returns a client. A response without `asc` leaves what the app has.

`asc` is `{ status, why, optInAt, optInContactId, manual, lastContact, openCount, overdue, contacts, flags }`:

| Field | Meaning |
| --- | --- |
| `status` | One of the four below. `why` says which rule applied, in a sentence. |
| | `unconfirmed`: they haven't opted in to ASC enrollment. |
| | `active`: opted in, and a contact in the last 90 days or anything still open (open ASC action items, needs left open, a contact in progress). |
| | `inactive`: opted in, with no contact in 90 days and nothing open, or set Inactive by hand. |
| | `discharged`: discharged by a supervisor. |
| `optInAt`, `optInContactId` | When they opted in, and the contact it happened on (`''` if recorded on their record). |
| `manual` | `{ status: "inactive", by, byName, at, note } \| null`. A coordinator set them Inactive. Open items then don't keep them Active. A new contact clears it. |
| `lastContact` | `{ id, ref, at, staff, eventStatus } \| null`. |
| `flags` | `[{ key, label, tone: danger/warn/info }]`: an urgent need open, a safety concern, overdue tasks, open needs, no consent on file, risk flags on their record, screening concerns. |

**Contact** changes:

| Field | Meaning |
| --- | --- |
| `logId` | For a phone call, the **Call Log ID** from the phone system. It starts `''` and is typed in (`PATCH { logId }`). Every call should have one; a call closed without one is marked incomplete (v5.2) and can still get one after closing. A visit's ID (`VS-…`) is made by the server. Changing `channel` switches between the two. |
| `eventStatus` | Read-only. `progress` (open), `tasks` (closed with an action item from it or a need left `Still open`), `complete`, or `abandoned`. Also on **ContactSummary**, with `logId`. |
| `abandoned` | `{ reason, note, callback, at } \| null`. Set when the contact ended early; `closedKind` is then `abandoned`. |
| `intake.optIn` | `Yes` or `null`: the client opted in to ASC on this contact. Saved on their record as `ascOptIn` once they're on the contact; unchecking it during the same contact takes it back. |
| `demo.interpreter` | `Yes`, `No` or `null`. `demo.language` is their preferred language. |
| `identifiedIn` | `identify` no longer happens: clients are found on Intake. Older contacts keep it. |

The contact has two steps now, `intake` and `wrap-up`. The help given (`interactions`) is entered on Intake: `what`, `need`, `referral` and `notes`. Its state fields (`type`, `how`, `place`, `range`/`min`) are filled in on Wrap Up. The record is the same.

### ASC v5.5: Next steps made of action items

**Open needs become action items.** When a contact closes (not one that ended early), each need left `Still open` gets an ASC action item: `Follow up on open need: <need>`, assigned to the contact's coordinator. It's due the next business day for an `Urgent` or `Crisis` need and in 7 business days otherwise. It isn't made twice for the same open need of the same person. Resolving the need (`POST /asc/contacts/:id/resolve-need`) marks it done and returns it in `actions`. The contact links it with `auto: "need"`. Existing data gets these items once, on upgrade.

**Action** gains:

| Field | Meaning |
| --- | --- |
| `need` | `{ contactId, needId, name, urg } \| null`: the open need this item follows up on. |
| `reassigned` | `{ by, at } \| null`: set when a supervisor reassigns it (`POST /asc/reassign`). A reassigned contact carries the same as `reassigned`. |

**NextUpItem** (`GET /asc/next-up`) is built only from what already exists:

| `kind` | `rank` | What it is |
| --- | --- | --- |
| `need` | 1, or by due date | A follow-up on an urgent or crisis need (rank 1 until it's overdue), otherwise by its due date. Has `actionId`. |
| `action` | 2 overdue, 3 due today, 5 later | Any other ASC action item assigned to them: reminders, the 7-day and 90-day follow-ups, call-backs. `why` adds "reassigned to you by …" for 7 days. |
| `referral` | 4 | A referral from another program waiting for intake, theirs or not assigned yet. The Referrals page stays hidden; these show here. |
| `contact` | 4.5 | An update: a contact in progress reassigned to them in the last 7 days. |
| `note` | 4.5 | An update: a case note someone else wrote on one of their starred clients in the last 7 days. Has `noteId`. |

A supervisor's close-out requests are added in the app from `GET /asc/closeouts` (rank 3.5).

**Screening.** Physical health is asked like mental health: `Any physical health concerns?`, with `Yes`, `No` or `Skip`, where `Yes` is the concern. Stored answers convert: `Yes, OK` becomes `No`, and `Concern` becomes `Yes`. Every question lists the concern first.

**No call length.** The summary note's first line has the start time only. Nothing measures a call's length yet: no Cisco connection, and the start and close times are only when the screen was opened and closed. Interaction time ranges, which the coordinator picks for state units, are unchanged.

### ASC v5.13: services by hand, a simple follow-up

**`Contact.time[]`** is `{ id, service, subtype, range, min, place }`, added by hand in Wrap Up.
- `subtype` is required when the service string has subtypes.
- Rows under one service string are combined for the state report: minutes added up, then units.
- `Interaction.type` and `subtype` are no longer set on new help.

**`Contact.followUp`** adds `date` (YYYY-MM-DD) and `note`. `ok: 'Yes'` with a date means a follow-up is scheduled: one action item for the coordinator on that date, linked with `auto: 'scheduled'` (or kept in `Contact.actions` while anonymous). Turning it off removes the item unless it's done. `how` and `time` are kept only for older contacts.

**Need `urg`** is `Routine` or `Urgent`. Older `Crisis` needs are upgraded to `Urgent`.

### ASC v5.12: service strings and subtypes

**`Interaction.type`** is one of six service strings:
- Intake
- Administrative Management Services
- Benefit Assistance
- Liability
- Casefinding
- Referral to BH Services

**`Interaction.subtype`** (new) is required when the string has subtypes:
- Benefit Assistance: SSI, SSD or MA
- Referral to BH Services: 21 program types

`Contact.time[].service` is the service string, so subtypes under one string share its time.

The list, with each entry's record id, is `SERVICE_LIST` in `src/data/asc.js`. Billing codes are in `SERVICE_CODES`; only Benefit Assistance (T1016BA) is known so far.

### ASC v5.11: time by service string, one contact flow, everyone's action items

**`Contact.time`** is a list of `{ id, service, range, min, place }`, with one entry for each service string on the contact.
- Time and place of service are logged here, in Wrap Up, not on each piece of help.
- Minutes spent on several needs under the same service string are combined.
- The state report has one row for each entry. Units come from the combined minutes, rounded up to 15-minute units.

**`Interaction`** still has `type`, which is its service string, and `how`.
- Its `range`, `min` and `place` are no longer written.
- On older data they're read once, at upgrade: the minutes are added up into `Contact.time` for each service string, and the first place of service given is kept.

**The Type of a contact** is `channel`: `phone` or `person`.
- In person has no `logId`, and no Visit ID is made.
- `site` is the provider where it took place. It's typed in, with no default.
- Closing without it marks the contact incomplete ("Provider where it took place"). Like a missing Call Log ID, it can still be added after closing.

**`PATCH /action-items/:id` with `assignee`** moves the item and stamps `reassigned: { by, at, from }`.
- Any coordinator can do this. It's how Take It works in the shared feed, and Undo sends the earlier assignee back.
- A change of assignee alone doesn't mark the item edited.

### ASC v5.2: closing incomplete, Pending Close-Out

**Closing incomplete.** `POST /asc/contacts/:id/close` no longer refuses a contact for something missing. A phone call with no `logId`, a contact with no needs, or needs with no `outcome` close anyway: needs with no outcome become `Still open`, the log line says what it closed without, and the contact carries what's missing.

| Field | Meaning |
| --- | --- |
| `incomplete` | On **Contact** and **ContactSummary**. Read-only. `string[]`, empty unless the contact was closed with something missing: `Call Log ID`, `No needs recorded`, or `No outcome chosen for … (kept open)`. Each comes off as it's fixed (a Call Log ID added after closing, or a supervisor's correction), so it always says what's still missing. |

The server stores what was missing at close as `{ logId, needs, outcomes: [needId] }` and works out `incomplete` from it each time.

**Pending Close-Out.** `asc.status` has a fifth value, `closeout`: a close-out request for the client is waiting for a supervisor (`why` says who asked, when and why). It applies from the request until it's decided or withdrawn, ahead of every rule but `discharged`. `asc` also carries `closeout: { id, at, by, byName, reason } \| null`. Requesting or withdrawing a close-out changes the client's status, so the app reloads their record and the starred list after either.

The app shows close-out requests as a Contacts view (`#asc/closeouts`, Pending Close-Out), and a supervisor's pending requests as tasks in their Next Up. Both are built from `GET /asc/closeouts`; `GET /asc/next` is unchanged.

State Reporting is hidden in the app (`STATE_REPORTING` in `src/router.jsx`). Its endpoints are unchanged.

**ProviderHistory** `{ id, added, versions: [{ v, at, by, byName, note, data, restoredFrom }] }`, newest first. `v` 0 is the published version, kept on the first edit (`by` is `''`). `data` is the whole provider as saved.

**Provider** (in the directory) may carry:
- `status: "inactive"`: hidden from Find a Provider, never deleted.
- `edited: { version, at, by, byName, note, added }`: the latest saved version.

**v5.1.**
- **Client** `asc` gains:
  - `consentAt`, `consentBy`: consent to share, kept on the client's record as `ascConsent`.
  - `lastScreen: { at, ref, id, concerns[] } | null`: the latest closed contact that asked every screening question.
- **Contact** gains:
  - `fresh`: true until anything is saved.
  - `intake.consentOnFile`: when consent came from the record rather than this contact.
- A contact for a client with consent on file starts with `intake.consent: "Yes"`. Setting consent on a contact saves it to the record; clearing it withdraws it.

### IPV (High Risk Team Review)

**Referral** `{ id, clientId, status: intake/review/reviewed, sid, doc, source: arrest/manual, arrest: { otn, date, agency, charge, filed, effective } | null, risk[], activity: [{ at, by, byName, text }] }`, plus read-only `client` (summary), `mci`, `agencyGroup` (`pittsburgh` or `other`, from the arresting agency) and `lastActivity` (the newest activity time). `activity` is newest first and can't be set by a client.

**ContactSummary** (lists) `{ id, ref, channel, site, startedAt, endedAt, status, closedKind, staff, clientId, identity, path, clientName, anonName, needs: [{ name, urg, outcome }], ixCount, ixMin, ixUnits }`

## Endpoints

| Method and path | Returns | Notes |
| --- | --- | --- |
| `GET /session` | `{ user: Staff, staff: Staff[], colabs: CoLab[], switchUsers?: string[] }` | The signed-in person, everyone who can be assigned work, and the CoLabs. Loaded once at start. `switchUsers` is prototype only. |
| `PUT /session` | `{ ok }` | Prototype only. Body `{ userId }`, one of `switchUsers`: sign in as that demo user (a coordinator or a supervisor). A real deployment takes the user from sign-in instead. |
| `GET /clients?starred=true` | `ClientSummary[]` | Every client this person has starred. |
| `GET /clients/search?first=&last=&phone=&email=&mci=&dhs=&ssn=` (v5.5 advanced: `&dob=&street=&city=&zip=&ref=`) | `{ total, results: ClientSummary[] }` | Any combination of fields; empty ones are left out. `dob` is yyyy-mm-dd; `street` and `city` are case-insensitive substrings; `zip` matches from the start; `ref` is an ASC event ID or Call Log ID and finds the client on that contact. Matching: first and last names are case-insensitive substrings, and a household matches on a member's name. Phone and DHS ID compare digits only. `ssn` is the last 4. When more than 15 match, return the `total` and an empty `results`: the app asks the person to narrow the search. With no fields, return `400`. |
| `GET /clients/:id` | `Client` | `404` if the client doesn't exist or this person can't see them. |
| `GET /clients/:id/ssn` | `{ ssn: "123-45-6789" }` | Called only when someone clicks Show SSN or Copy SSN. Log it. |
| `PUT /clients/:id/star` | `ClientSummary` | Body `{ starred: "private", favorited?: "mm/dd/yyyy" }` to star, or `{ starred: null }` to unstar. |
| `GET /clients/:id/notes` | `Note[]` | Every note on this client. Newest first is fine; the app sorts by date. |
| `POST /clients/:id/notes` | `Note` (201) | Body `{ text, restricted }`. The server sets `id`, `date`, `author` and `tag` (`PERSONAL` unless given). Undo of a delete sends the old note back with its `id`, `date`, `author` and `tag`; keep them if you can, or assign new ones. |
| `PATCH /notes/:id` | `Note` | Body: any of `{ text, restricted }`. Marks the note `edited`. |
| `DELETE /notes/:id` | 204 | |
| `GET /clients/:id/action-items` | `ActionItem[]` | Newest first. The panel shows the first five. |
| `POST /clients/:id/action-items` | `ActionItem` (201) | Body `{ text, assignee, due }`. `due` may be empty. Undo of a delete sends the old item back, as for notes. |
| `PATCH /action-items/:id` | `ActionItem` | Body: any of `{ text, assignee, due, done, status }`. Changing `text`, `assignee` or `due` marks it `edited`; `done` and `status` don't. `status` is `open`, `progress`, `waiting`, `done`, `unreachable` or `cant`; the last three set `done: true`. Setting `done` alone sets `status` to `done` or `open`. |
| `DELETE /action-items/:id` | 204 | |
| `GET /me/notes` | `{ notes: Note[], clients: ClientSummary[] }` | Notes the signed-in person wrote, plus a summary of each client they mention. |
| `GET /me/action-items` | `{ actionItems: ActionItem[], clients: ClientSummary[] }` | Action items assigned to the signed-in person, plus their clients. |
| `GET /action-items` | `{ actionItems: ActionItem[], clients: ClientSummary[] }` | v5.11: every ASC action item, whoever it's assigned to, plus their clients. This is the shared feed for covering a colleague. Personal and other CoLabs' items aren't included. |
| `GET /providers/:name` | `Provider` | Contact details for the provider details page. |
| `POST /reports` | `{ id }` (201) | Report Missing Client (`kind: "missing"`) and Report an Issue (`kind: "issue"`). Stores the form fields and the page they came from (`page`). |
| `GET /clients/search?…&dob=&zip=` | as above | ASC adds `dob` (`yyyy-mm-dd` or `mm/dd/yyyy`, exact) and `zip` (prefix). |
| `GET /asc/contacts?status=&clientId=` | `ContactSummary[]` | Newest first. Both filters optional. |
| `POST /asc/contacts` | `Contact` (201) | Body `{ channel, clientId?, direction?, actionId?, referralId?, purpose? }`. v5.1: an `actionId` for a dropped call's callback ties the new contact to the dropped one. v5: `clientId` can be any client; one new to ASC is added as Unconfirmed. `actionId` or `referralId` starts an outreach call about that item (`direction: out`), on the item's client when they're enrolled (a referral's person who isn't enrolled becomes the candidate, so Identify confirms them). Closing a call about an action item marks it `done`. Starts the clock and assigns `ref` and `logId`. With `clientId` (started from a client's ASC tab) the client must be in ASC or discharged from it; a discharged client is re-enrolled. |
| `GET /asc/contacts/lookup?ref=` | `ContactSummary` | A returning caller's reference number; the digits are enough. `404` if none. |
| `GET /asc/contacts/:id` | `Contact` | |
| `PATCH /asc/contacts/:id` | `{ contact, notes, actions, removeActions }` | Body: any of `intake`, `screening`, `followUp`, `onsite`, `anon`, `reach`, `demo` (merged one level deep; a `reach` change on a client's contact also returns the updated `client`); `needs`, `interactions`, `notes`, `actions` (replaced whole); `channel`, `site`, `path`, `candidateId`, `unverifiedName`, `identity: "unverified"|null`, `linkedPrior: "linked"|"no"`, `priorRef` (attach a returning caller's earlier contacts), and the link operations `addLinks: [{ actionId, ixId }]`, `removeLinks: [actionId]`, `dropIxLinks: ixId`. The server keeps the two automatic follow-ups in step with `followUp` and returns the client action items it created or removed. |
| `POST /asc/contacts/:id/link` | `{ contact, client, notes, actions, removeActions }` | Body `{ clientId, from? }` for a client found in MCI (`from: "intake"` when found during intake, which sets `identifiedIn`), or `{ newClient: { first, last, dob, gender, ssn?, phone?, email?, street?, city?, zip?, county?, living?, language?, race?, ethnicity?, marital? } }` to register one. Contact info already given on the contact (`reach`) is saved to an existing client's record; the age group is set from their date of birth if intake didn't have one. Enrolls them in ASC (adds the `ASC` CoLab and an enrollment), moves the contact's notes and action items (and those of every contact in its group) to the client tagged `ASC`, and schedules follow-ups if allowed. Returns everything that changed. |
| `POST /asc/contacts/:id/close` | `{ contact, notes }` | Body `{}` to close normally. v5.2: nothing missing stops it; see **Closing incomplete** below. Or `{ urgent: { dest, how, need, note } }` for urgent routing: that need closes as Transferred to crisis and the others stay open. Either way the server writes an automatic summary (`ASC phone call summary, …`): a client `Note` tagged `ASC` (returned in `notes`), or, for an anonymous contact, the first entry in `contact.notes`. A closed contact's answers can't change after this (`400`); notes and action items still can. If the contact ends with open action items (added during it, or tied to its interactions, not the automatic 7-day and 90-day follow-ups), the server adds a reminder for the coordinator due in 3 business days, returned in `actions` for a client. Closing also refreshes the client's Administrative Service Coordination service on the Services tab. v5: the body may carry the Call Log ID as `{ logId }`. Or `{ abandoned: { reason, note, callback } }` for a contact that ended early: `reason` is one of `The call dropped`, `They hung up`, `They left before we finished`, `Ended early for another reason`. Needs without an outcome become `Still open`. `callback: true` adds an action item to call them back today. A client's response includes `client` with their new status. |
| `POST /asc/contacts/:id/correction` | `{ contact, notes }` | Supervisors only (`403` otherwise). Body `{ reason }` (required). Unlocks a closed contact's answers: intake, screening, needs, interactions, follow-up, on-site steps, anonymous details, site and channel. Who the contact is (client, identity, links) can't change. |
| `POST /asc/contacts/:id/correction/finish` | `{ contact, notes }` | Supervisors only. Every need still needs an outcome. Logs `{ by, at, reason, changed }` in `corrections` and writes a case note: `ASC correction to EV-…`, the reason, what changed and the updated summary. |
| `GET /asc/history?contactId=` or `?clientId=` | `{ openItems, contacts }` | What a coordinator sees when someone comes back: open needs and open ASC action items first, then each earlier contact with who handled it, its needs and outcomes, interactions, screening and notes. Each open item carries what it came from (`need`, `contactId`, `ref`, `actionId`, `clientId`) so a screen can act on it; each contact carries `record`, the full contact with its `log`. |

| `PUT /clients/:id/asc/status` | `{ client, notes }` | v5. Body any of `{ optIn: true\|false }`, `{ manual: "inactive", note }` (a note is required) or `{ manual: "auto" }`. The client must be in ASC (`400` after a discharge: a new contact brings them back). Writes a case note. |
| `GET /asc/people?first=&last=&phone=&ref=&exclude=` | `{ contacts: ContactSummary[], byRef: ContactSummary \| null }` | v5. Earlier contacts with no client record that match a name (prefix), or a phone number given on them (last 7 digits). `byRef` is the contact with that event ID, on a record or not. `exclude` leaves out the contact being worked on. Each contact adds `phone` and `callerName`. |
| `GET /asc/providers/:id/history` | `ProviderHistory` | v5. Empty `versions` for a provider never edited. |
| `PUT /asc/providers/:id` | `{ provider, history }` | v5, supervisors only. Body `{ provider, note?, base?, baseAt?, restoredFrom? }`. `:id` is `new` to add one. The first edit to a published provider sends `base` (the published version), kept as version 0. `400` if nothing changed, or if the provider or a site has no name. |
| `POST /asc/contacts/:id/discard` | `{ discarded, id? }` | v5.1. Removes a contact that is still `fresh`, open, the caller's own, and has no notes or action items; otherwise `{ discarded: false }`. The app calls it when someone leaves a contact they never touched. |
| `GET /asc/next-up?staff=` | `NextUpItem[]` | One coordinator's list (the signed-in user unless `staff`), most pressing first; within a rank, fewer call attempts first, then by due date. v5.5: see **Next steps** below. |
| `GET /asc/referrals` | `AscReferral[]` | Newest first. |
| `PATCH /asc/referrals/:id` | `AscReferral` | Body: any of `{ status, statusNote, assignee }`. Each change is logged on the referral. |
| `POST /asc/referrals/simulate` | `AscReferral` (201) | Prototype only: one more referral arrives. |
| `POST /asc/attempts` | `{ action, referral, contact }` | A call that didn't reach the person. Body `{ actionId \| referralId \| clientId, result, note }`. With `clientId` alone (a check-in from the client's record), the attempt becomes a new ASC action item due today, so the retry shows in Next Up. An attempt moves an `open` action item to `progress`. |
| `POST /asc/contacts/:id/needs/resolve` | `{ contact, notes, actions }` | Body `{ needId \| need, outcome, note }`. Only on a closed contact; records the resolution beside the need and logs it. `GET /asc/history` stops listing it as open. |
| `GET /asc/closeouts` | `CloseoutRequest[]` | Newest first. Everyone can read them; the app shows coordinators their own. |
| `POST /clients/:id/asc/closeout` | `CloseoutRequest` (201) | Body `{ reason, note }`. The client must be enrolled; one request can wait at a time (`400` otherwise). |
| `POST /asc/closeouts/:id/withdraw` | `CloseoutRequest` | The person who asked, or a supervisor. Only while `pending`. |
| `POST /asc/closeouts/:id/decide` | `{ closeout, client, notes, removeActions, actions }` | Supervisors only. Body `{ decision: "discharge"|"decline", note }`; declining needs a `note`. v5.6: declining also creates an ASC action item for the coordinator who asked ("Close-out for … declined by …: <note>", due today), returned in `actions`. Discharging does what `discharge` does, with the request's reason. |
| `POST /clients/:id/asc/discharge` | `{ client, notes, removeActions }` | Supervisors only. Body `{ reason, note }`. `400` while a contact is in progress. Ends the enrollment, removes `ASC` from `colabs`, deletes 7-day and 90-day follow-ups that aren't done (their ids in `removeActions`), marks any pending request `discharged`, writes an ASC case note and updates the Services row. |
| `GET /asc/team` | `{ staff: [{ id, name, role, contacts: ContactSummary[], actions: [{ id, text, due, clientId, contactId, where }] }] }` | Supervisors only. Each ASC staff member's contacts in progress and open ASC action items (on client records, or on anonymous contacts with `contactId`). |
| `POST /asc/reassign` | `{ contacts, actions, moved }` | Supervisors only. Body `{ to, contactIds[], actionIds[] }`. Moves contacts (logged on each) and action items to `to`. Returns what changed. |
| `GET /asc/reports/:period` | `StateReport` | Supervisors only. `period` is `YYYY-MM`. |
| `POST /asc/reports/:period/submit` | `StateReport` | Supervisors only. Records that the file was sent; `400` if there are no lines or any line has problems. Submitting again bumps `version`. |

| `GET /ipv/referrals` | `Referral[]` | Every IPV referral. The app splits them by status, filters and sorts. |
| `GET /ipv/referrals/:id` | `Referral` | |
| `PUT /ipv/referrals/:id/status` | `Referral` | Body `{ status }`. Adds an activity line with who and when. `400` for any other status. |
| `POST /ipv/referrals/status` | `Referral[]` | Body `{ ids[], status }`: move several at once. |

**Automatic follow-ups.** When a contact has a client and `followUp.ok` is `Yes`, the server creates two action items, tagged `ASC` and assigned to the contact's coordinator: a follow-up 7 business days after the contact (weekends skipped) and a check-in 90 days after, moved to Monday if it lands on a weekend. Changing the way to reach them rewrites the first one's text; answering `No` deletes any that aren't done. County holidays are not skipped yet [not decided].

## What the app does with responses

- It changes the screen as soon as someone acts, then sends the request. If the request fails, it undoes the change and shows the server's error.
- Undo is the opposite request (re-create, toggle back, re-star), sent after the original finishes.
- It loads each screen's data when the screen opens and keeps it while the person moves around. With the sample data it also reloads when another tab changes something. An API source can add the same by calling the store's `invalidate` (see `src/state/store.jsx`).

## Not yet in the contract

- Paging for very long note or action-item lists. Today each client's list comes back whole.
- Who may see restricted notes. The server should filter them; the app shows whatever it receives.
- Choosing a CoLab tag for a new note or action item. The design has no control for it yet, so new ones are `PERSONAL`, except during an ASC contact, where they are `ASC`.
- Provider directory: who maintains it, how often it's re-verified, and whether HealthChoices network status and openings come from Community Care.
- IPV: where referrals come from (the arrest data feed), who may move them, the case conference calendar, and what the Reports link opens.
- ASC: the state's file format for the monthly report (the CSV columns are a placeholder) and how it's sent, real service codes and place-of-service codes (shown as `[code TBD]`), the state's unit rounding rule, county holidays in the 7-day follow-up, consent forms and document scanning (the prototype records that they happened), and the referral step that follows intake.
