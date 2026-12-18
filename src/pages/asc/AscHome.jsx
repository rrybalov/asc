// ASC Contacts, the ASC CoLab's home: every call and visit, filtered and sorted, and where to start a new one.
import React, { useEffect } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { usePref } from '../../state/store.jsx';
import { useSession } from '../../state/data.js';
import { useContacts, useCloseouts } from '../../state/asc.js';
import { Link, ASC_VIEWS, OLD_VIEWS } from '../../router.jsx';
import { Loaded, Table, ViewBar, usePaged, Pager, SortHead, useSort, SearchBox, SelectBox } from '../../ui/controls.jsx';
import { plural, CHANNELS, EVENT_STATUS, SUPERVISOR, usDate, clockTime } from '../../data/asc.js';
import { sortRows } from '../../lib.js';
import { channelIcon, channelLabel, personLabel, StatusPill, whenText, RowActions } from './parts.jsx';
import { useStartContact } from './Start.jsx';
import { useModalControls } from '../../state/modal.js';
import { CloseoutList, TeamPage, ReportingPage } from './Supervisor.jsx';
import { PageHead } from '../hub/HubShell.jsx';
import { ReferralsPage } from './Outreach.jsx';
import { DirectoryPage } from './Directory.jsx';

// Contact type and coordinator are their own columns, so they can be sorted and filtered.
const COLS = [
  { key: 'startedTs', label: 'Started', type: 'num' }, { key: 'ref', label: 'Event ID', type: 'text' }, { key: 'person', label: 'Person', type: 'text' },
  { key: 'typeLabel', label: 'Contact type', type: 'text' }, { key: 'staffLabel', label: 'Coordinator', type: 'text' }, { key: 'statusLabel', label: 'Status', type: 'text' }
];
const SPEC = { grid: 'minmax(84px,.8fr) 118px minmax(104px,1.2fr) 92px minmax(96px,1fr) 100px minmax(100px,1.4fr)', min: 700 };
const STATUS = EVENT_STATUS;

export { useStartContact, StartButtons } from './Start.jsx';

function Row({ k }) {
  const to = { page: 'contact', id: k.id, step: k.status === 'open' ? 'intake' : 'wrap-up' };
  const start = useStartContact(k.clientId);
  const { openModal } = useModalControls();
  return (
    <div className="tr is-row is-ruled" role="row">
      <div className="td" role="cell">{usDate(k.startedAt)}<small>{clockTime(k.startedAt)}</small></div>
      <div className="td" role="cell"><Link className="link-btn mono" to={to}>{k.ref}</Link>{k.channel === 'phone' && (k.logId || k.status !== 'cancelled') && <small className={'asc-logid' + (k.logId ? '' : ' is-missing')}>{k.logId ? 'Call Log ' + k.logId : 'No Call Log ID'}</small>}</div>
      <div className="td" role="cell">{k.clientId ? <Link className="link-btn" to={{ page: 'client', id: k.clientId, sub: 'tab', tab: 'asc' }}>{k.clientName}</Link> : k.person}</div>
      <div className="td asc-cell-icon" role="cell"><Icon name={channelIcon(k.channel)} size={15} />{k.typeLabel}</div>
      <div className="td" role="cell">{k.staffLabel}</div>
      <div className="td" role="cell"><StatusPill k={k} />{k.incomplete.length > 0 && <small className="asc-incomplete" title={k.incomplete.join('; ')}><Icon name="alert" size={12} />Closed incomplete<span className="sr-only">: {k.incomplete.join('; ')}</span></small>}</div>
      <div className="td" role="cell">{k.needs.length ? k.needs.map((n) => n.name).join(', ') : '—'}<small>{k.ixCount ? plural(k.ixCount, 'interaction', 'interactions') : ''}</small>
        <RowActions label={'Actions for ' + k.ref}>
          <button type="button" className="btn-outline is-small" onClick={() => openModal('peek', { contactId: k.id })}><Icon name="eye" size={14} />Preview<span className="sr-only"> {k.ref}</span></button>
          <Link className="btn-outline is-small" to={to}>{k.status === 'open' ? 'Continue' : 'Open'}<span className="sr-only"> {k.ref}</span></Link>
          {k.clientId && <button type="button" className="btn-outline is-small" onClick={() => start('phone')}><Icon name="phone" size={14} />Call<span className="sr-only"> {k.person}</span></button>}
        </RowActions>
      </div>
    </div>
  );
}

const SUBPAGES = { referrals: ReferralsPage, team: TeamPage, reporting: ReportingPage, directory: DirectoryPage };

export function AscHome({ route }) {
  const Sub = route && SUBPAGES[route.sub];
  return Sub ? <Sub route={route} /> : <Contacts route={route || {}} />;
}

// v5.2: In Progress, My Clients, Pending Close-Out (close-out requests, not contacts) and All Contacts.
const VIEW_LIST = { 'in-progress': 'open', 'my-clients': 'mine', closeouts: 'closeouts', closed: 'closed', all: 'all' };
// Closed contacts are found with the Status filter now that Closed isn't its own view.
const STATUS_FILTER = Object.entries(EVENT_STATUS).concat([['incomplete', 'Closed incomplete']]);

function Contacts({ route }) {
  const { me, staffName, user } = useSession();
  const sup = user.role === SUPERVISOR;
  // v5.17: cancelled contacts come too, so All, Mine and the Cancelled status can show them
  const { query, contacts: raw } = useContacts({ cancelled: '1' });
  const { closeouts } = useCloseouts();
  const waiting = closeouts.filter((r) => r.status === 'pending' && (sup || r.by === me)).length;
  const [status, setStatus] = usePref('asc.status', '');
  const [saved, setSaved] = usePref('asc.view', null);
  const [type, setType] = usePref('asc.type', '');
  const [worker, setWorker] = usePref('asc.worker', '');
  const [search, setSearch] = usePref('asc.query', '');
  const [sort, onSort] = useSort('asc', { key: 'startedTs', dir: 'desc' });
  const contacts = raw.map((k) => ({ ...k, startedTs: new Date(k.startedAt).getTime(), person: k.clientId ? k.clientName : personLabel(k), typeLabel: channelLabel(k.channel), staffLabel: staffName(k.staff), statusLabel: STATUS[k.eventStatus] }));
  const mine = contacts.filter((k) => k.staff === me);
  const lists = { open: contacts.filter((k) => k.status === 'open'), mine, closed: contacts.filter((k) => k.status === 'closed'), all: contacts };
  // Starts on contacts in progress, or on all of them when none are. The view is in the address (#asc/all).
  const view = route.view || (ASC_VIEWS[saved] ? saved : OLD_VIEWS[saved]) || (lists.open.length ? 'in-progress' : 'all');
  const filter = VIEW_LIST[view];
  useEffect(() => { if (query.ready && view !== saved) { setSaved(view); p.reset(); } }, [view, query.ready]);
  const q = search.trim().toLowerCase();
  const list = sortRows((lists[filter] || lists.open).filter((k) => (!type || k.channel === type) && (!worker || k.staff === worker)
    && (!status || (status === 'incomplete' ? k.incomplete.length > 0 : k.eventStatus === status))
    && (!q || (k.ref + ' ' + k.person + ' ' + k.needs.map((n) => n.name).join(' ')).toLowerCase().indexOf(q) >= 0)), sort, COLS);
  const workers = [...new Set(contacts.map((k) => k.staff))].map((id) => [id, staffName(id)]).sort((a, b) => (a[1] < b[1] ? -1 : 1));
  const p = usePaged('asc.contacts', list, [10, 25, 50]);
  const reset = (fn) => (v) => { fn(v); p.reset(); };
  return (
    <>
      <PageHead icon="headset" title="Contacts" />
      <ViewBar label="Contact views" items={Object.keys(ASC_VIEWS).map((id) => ({ to: '#asc/' + id, label: ASC_VIEWS[id], count: id === 'closeouts' ? waiting : query.ready ? lists[VIEW_LIST[id]].length : null, current: id === view }))} />
      {filter === 'closeouts' ? <CloseoutList /> : <section className="panel-card" aria-labelledby="asc-list-h">
        <div className="card-head"><h2 className="card-title" id="asc-list-h"><Icon name="history" size={22} />Contacts {query.ready && <span>({list.length} of {contacts.length})</span>}</h2></div>
        <Loaded query={query} what="contacts">{() => (
          <>
            <div className="toolbar">
              <SearchBox id="asc-search" label="Search contacts" placeholder="Search by person, event ID or need" value={search} onChange={reset(setSearch)} />
              <SelectBox id="asc-type" label="Contact type" placeholder="All contact types" value={type} onChange={reset(setType)} options={Object.entries(CHANNELS)} />
              <SelectBox id="asc-worker" label="Coordinator" placeholder="All coordinators" value={worker} onChange={reset(setWorker)} options={workers} />
              <SelectBox id="asc-status" label="Status" placeholder="All statuses" value={status} onChange={reset(setStatus)} options={STATUS_FILTER} />
            </div>
            <Table label="ASC contacts" spec={SPEC} empty={filter === 'open' && !type && !worker && !status && !q ? 'No contacts in progress. Start one above.' : 'No contacts match. Clear the search or pick another filter.'}
              head={<><SortHead defs={COLS} sort={sort} onSort={(d) => { onSort(d); p.reset(); }} /><div className="th" role="columnheader">Needs</div></>}>
              {p.items.map((k) => <Row key={k.id} k={k} />)}
            </Table>
            <Pager p={p} />
          </>
        )}</Loaded>
      </section>}
    </>
  );
}
