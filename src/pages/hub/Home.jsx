import React from 'react';
import { Icon } from '../../ui/icons.jsx';
import { usePref } from '../../state/store.jsx';
import { useStarred, useMyActions, useMyNotes, useClientsById, useSession } from '../../state/data.js';
import { Link } from '../../router.jsx';
import { Segmented, Loaded, Table } from '../../ui/controls.jsx';
import { AscStatus, FlagChips, StatusPill } from '../asc/parts.jsx';
import { usDate } from '../../data/asc.js';
import { ActionRow, NoteRow, StarButton, CopyButton, clientRoute } from '../../ui/records.jsx';
import { byDueAsc, displayName, fullName, isOverdue, sortKey } from '../../lib.js';
import { SearchLaunch, ALL, colabScope } from './HubShell.jsx';

const PER_PAGE = 10;

// Starred clients as a table (v5): where each stands with ASC, when they were last contacted, their last event and
// what's flagged. The star works as in ClientView.
const STAR_SPEC = { grid: '44px minmax(150px,1.4fr) minmax(130px,1fr) minmax(110px,.9fr) minmax(130px,1fr) minmax(180px,2fr)', min: 820 };
function StarredTable({ scope }) {
  const { query, clients } = useStarred();
  const { staffName } = useSession();
  const [pageRaw, setPage] = usePref('home.starPage', 0);
  const starred = clients.filter(scope.client).sort((a, b) => {
    const la = a.asc && a.asc.lastContact ? a.asc.lastContact.at : '', lb = b.asc && b.asc.lastContact ? b.asc.lastContact.at : '';
    return la !== lb ? (la < lb ? 1 : -1) : displayName(a).localeCompare(displayName(b));
  });
  const pages = Math.max(1, Math.ceil(starred.length / PER_PAGE));
  const page = Math.min(pageRaw, pages - 1);
  const shown = starred.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  return (
    <section className="panel-card" aria-labelledby="starred-h">
      <div className="card-head">
        <h2 className="card-title" id="starred-h"><Icon name="star" size={22} />My Starred Clients {query.ready && <span>({starred.length})</span>}</h2>
        <Link className="link-btn is-small is-inline" to="#starred-clients"><Icon name="external" size={14} />View All Starred Clients</Link>
      </div>
      <Loaded query={query} what="starred clients">{() => (starred.length ? (
        <>
          <Table label="Starred clients" spec={STAR_SPEC} empty="No starred clients."
            head={['Star', 'Client', 'Status', 'Last contacted', 'Last event', 'Flags'].map((h) => <div className="th" role="columnheader" key={h}>{h === 'Star' ? <span className="sr-only">Star</span> : h}</div>)}>
            {shown.map((c) => {
              const a = c.asc, last = a && a.lastContact;
              return (
                <div className="tr is-row is-ruled" role="row" key={c.id}>
                  <div className="td is-tight" role="cell"><StarButton client={c} /></div>
                  <div className="td" role="cell"><Link className="link-btn" to={a ? { page: 'client', id: c.id, sub: 'tab', tab: 'asc' } : clientRoute(c.id)}>{displayName(c)}</Link><small>MCI {c.mci}</small></div>
                  <div className="td" role="cell"><AscStatus asc={a} plain /></div>
                  <div className="td" role="cell">{last ? <>{usDate(last.at)}<small>{ago(last.at)} · {staffName(last.staff)}</small></> : <span className="asc-muted">Never</span>}</div>
                  <div className="td" role="cell">{last ? <><Link className="link-btn mono" to={{ page: 'contact', id: last.id, step: last.eventStatus === 'progress' ? 'intake' : 'wrap-up' }}>{last.ref}</Link><StatusPill k={{ eventStatus: last.eventStatus }} /></> : <span className="asc-muted">—</span>}</div>
                  <div className="td" role="cell">{a ? <FlagChips flags={a.flags} max={3} label={'Flags for ' + fullName(c)} /> : <span className="asc-muted">—</span>}</div>
                </div>
              );
            })}
          </Table>
          {pages > 1 && (
            <div className="star-pager">
              <button type="button" className="btn-text" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="chevronLeft" size={16} />Previous</button>
              <span>Page {page + 1} of {pages}</span>
              <button type="button" className="btn-text" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next<Icon name="chevronRight" size={16} /></button>
            </div>
          )}
        </>
      ) : (
        <div className="empty-state"><Icon name="star" size={28} /><strong>No starred clients yet</strong><span>Star a client from search or their profile to keep them here.</span></div>
      ))}</Loaded>
    </section>
  );
}
const ago = (iso) => { const d = Math.round((Date.now() - new Date(iso).getTime()) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };

function RecentActions({ scope }) {
  const lookup = useClientsById();
  const { query, actions } = useMyActions();
  const [tab, setTab] = usePref('home.actionTab', 'open');
  const mine = actions.filter(scope.item);
  const open = mine.filter((a) => !a.done), over = mine.filter(isOverdue);
  const list = (tab === 'overdue' ? over : open).slice().sort(byDueAsc).slice(0, 5);
  return (
    <section className="panel-card" aria-labelledby="recent-a-h">
      <div className="card-head">
        <h2 className="card-title" id="recent-a-h"><Icon name="inbox" size={22} />Recent Action Items {query.ready && <span>({list.length} of {mine.length})</span>}</h2>
        <Link className="link-btn is-small is-inline" to="#my-action-items"><Icon name="external" size={14} />View All Action Items</Link>
      </div>
      <Loaded query={query} what="action items">{() => (
        <>
          <Segmented small fill label="Show action items" value={tab} onChange={setTab}
            options={[{ id: 'open', label: `Open (${open.length})` }, { id: 'overdue', label: `Overdue (${over.length})`, icon: 'alert' }]} />
          <ul className="feed">
            {list.length ? list.map((a) => <ActionRow key={a.id} action={a} client={lookup[a.clientId]} showClient idPrefix="ha" />) : <li className="empty">Nothing here.</li>}
          </ul>
        </>
      )}</Loaded>
    </section>
  );
}

function RecentNotes({ scope }) {
  const lookup = useClientsById();
  const { query, notes } = useMyNotes();
  const mine = notes.filter(scope.item);
  const recent = mine.slice(0, 5);
  return (
    <section className="panel-card" aria-labelledby="recent-n-h">
      <div className="card-head">
        <h2 className="card-title" id="recent-n-h"><Icon name="notes" size={22} />Recent Case Notes {query.ready && <span>({recent.length} of {mine.length})</span>}</h2>
        <Link className="link-btn is-small is-inline" to="#my-case-notes"><Icon name="external" size={14} />View All Case Notes</Link>
      </div>
      <Loaded query={query} what="case notes">{() => (
        <>
          <div className="list-head"><span className="sort-btn" style={{ cursor: 'default' }}>Date <Icon name="sortLines" size={14} /><span>Newest first</span></span></div>
          <ul className="feed is-scroll">
            {recent.length ? recent.map((n) => <NoteRow key={n.id} note={n} client={lookup[n.clientId]} showClient lock clampKey="home" />) : <li className="empty">No case notes yet.</li>}
          </ul>
        </>
      )}</Loaded>
    </section>
  );
}

export function Home() {
  const { user } = useSession();
  return (
    <>
      <div className="page-head"><h1 className="page-title is-welcome">Welcome, {user.first} <span aria-hidden="true">👋</span></h1><SearchLaunch /></div>
      <StarredTable scope={ALL} />
      <div className="home-grid">
        <RecentActions scope={ALL} />
        <RecentNotes scope={ALL} />
      </div>
    </>
  );
}

// A CoLab's own home, for CoLabs without a dedicated one: the same cards, narrowed to that CoLab.
export function ColabHome({ id }) {
  const { colabs } = useSession();
  const c = colabs.find((x) => x.id === id);
  if (!c) return <div className="empty-box" style={{ marginTop: 24 }}><h1 className="title" style={{ fontSize: 18 }}>CoLab not found</h1><p>There's no CoLab called “{id}”.</p><Link className="btn-outline" to="#home"><Icon name="home" />CoLab Home</Link></div>;
  const scope = colabScope(c.id, c.tag);
  return (
    <>
      <div className="page-head"><h1 className="page-title"><Icon name="layers" size={26} />{c.name}</h1><SearchLaunch /></div>
      <StarredTable scope={scope} />
      <div className="home-grid">
        <RecentActions scope={scope} />
        <RecentNotes scope={scope} />
      </div>
    </>
  );
}
