import React from 'react';
import { Icon } from '../../ui/icons.jsx';
import { usePref } from '../../state/store.jsx';
import { useStarred, useMyActions, useMyNotes, useClientsById, useSession } from '../../state/data.js';
import { Link } from '../../router.jsx';
import { Segmented, Loaded, Table } from '../../ui/controls.jsx';
import { AscStatus, FlagChips, StatusPill, RowActions } from '../asc/parts.jsx';
import { useStartContact } from '../asc/Start.jsx';
import { useModalControls } from '../../state/modal.js';
import { usDate, SUPERVISOR, plural } from '../../data/asc.js';
import { useNextUp, useContacts, useCloseouts, useTeamWork } from '../../state/asc.js';
import { NextSteps } from '../asc/Outreach.jsx';
import { ActionRow, NoteRow, StarButton, CopyButton, clientRoute } from '../../ui/records.jsx';
import { byDueAsc, displayName, fullName, isOverdue, sortKey } from '../../lib.js';
import { PageHead, ALL, colabScope } from './HubShell.jsx';

const PER_PAGE = 10;

// Starred clients as a table (v5): where each stands with ASC, when they were last contacted, their last event and
// what's flagged. The star works as in ClientView.
// Compact (v5.1): four to a page, one line each, so Recent Action Items and Recent Case Notes show without scrolling.
const STAR_SPEC = { grid: '36px minmax(120px,1fr) minmax(124px,.9fr) minmax(180px,1.2fr) minmax(184px,1.2fr) minmax(184px,1.4fr)', min: 860 };
const STAR_PAGE = 4;
function StarredTable({ scope }) {
  const { query, clients } = useStarred();
  const { staffName } = useSession();
  const [pageRaw, setPage] = usePref('home.starPage', 0);
  const starred = clients.filter(scope.client).sort((a, b) => {
    const la = a.asc && a.asc.lastContact ? a.asc.lastContact.at : '', lb = b.asc && b.asc.lastContact ? b.asc.lastContact.at : '';
    return la !== lb ? (la < lb ? 1 : -1) : displayName(a).localeCompare(displayName(b));
  });
  const pages = Math.max(1, Math.ceil(starred.length / STAR_PAGE));
  const page = Math.min(pageRaw, pages - 1);
  const shown = starred.slice(page * STAR_PAGE, page * STAR_PAGE + STAR_PAGE);
  return (
    <section className="panel-card is-compact-star" aria-labelledby="starred-h">
      <div className="card-head">
        <h2 className="card-title" id="starred-h"><Icon name="star" size={22} />My Starred Clients {query.ready && <span>({starred.length})</span>}</h2>
        <div className="star-head-right">
          {pages > 1 && (
            <div className="star-pager" role="group" aria-label="Starred client pages">
              <button type="button" className="icon-btn" aria-label="Previous starred clients" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="chevronLeft" size={18} /></button>
              <span aria-live="polite">{page + 1} of {pages}</span>
              <button type="button" className="icon-btn" aria-label="Next starred clients" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><Icon name="chevronRight" size={18} /></button>
            </div>
          )}
          <Link className="link-btn is-small is-inline" to="#starred-clients">View All<Icon name="arrowRight" size={14} /></Link>
        </div>
      </div>
      <Loaded query={query} what="starred clients">{() => (starred.length ? (
        <Table label="Starred clients" spec={STAR_SPEC} empty="No starred clients."
          head={['Star', 'Client', 'Status', 'Last contacted', 'Last event', 'Flags'].map((h) => <div className="th" role="columnheader" key={h}>{h === 'Star' ? <span className="sr-only">Star</span> : h}</div>)}>
          {shown.map((c) => {
            const a = c.asc, last = a && a.lastContact;
            return (
              <div className="tr is-row is-ruled" role="row" key={c.id}>
                <div className="td is-tight" role="cell"><StarButton client={c} /></div>
                <div className="td" role="cell"><Link className="link-btn" to={a ? { page: 'client', id: c.id, sub: 'tab', tab: 'asc' } : clientRoute(c.id)}>{displayName(c)}</Link></div>
                <div className="td" role="cell"><AscStatus asc={a} plain /></div>
                <div className="td is-nowrap" role="cell">{last ? <span title={'By ' + staffName(last.staff)}>{usDate(last.at)} <span className="asc-muted">· {ago(last.at)}</span></span> : <span className="asc-muted">Never</span>}</div>
                <div className="td star-event" role="cell">{last ? <><Link className="link-btn mono" to={{ page: 'contact', id: last.id, step: last.eventStatus === 'progress' ? 'intake' : 'wrap-up' }}>{last.ref}</Link><StatusPill k={{ eventStatus: last.eventStatus }} /></> : <span className="asc-muted">—</span>}</div>
                <div className="td" role="cell">{a ? <FlagChips flags={a.flags} max={1} label={'Flags for ' + fullName(c)} /> : <span className="asc-muted">—</span>}
                  <StarActions c={c} /></div>
              </div>
            );
          })}
        </Table>
      ) : (
        <div className="empty-state"><Icon name="star" size={28} /><strong>No starred clients yet</strong><span>Star a client from search or their profile to keep them here.</span></div>
      ))}</Loaded>
    </section>
  );
}
// v5.3: start a contact with a starred client from their row.
export function StarActions({ c }) {
  const start = useStartContact(c.id);
  const { openModal } = useModalControls();
  return (
    <RowActions label={'Actions for ' + fullName(c)}>
      <button type="button" className="btn-outline is-small" onClick={() => openModal('peek', { clientId: c.id })}><Icon name="eye" size={14} />Preview<span className="sr-only"> {fullName(c)}</span></button>
      <button type="button" className="btn-outline is-small" onClick={() => start('phone')}><Icon name="phone" size={14} />Call<span className="sr-only"> {fullName(c)}</span></button>
      <button type="button" className="btn-outline is-small" onClick={() => start('person')}><Icon name="door" size={14} />In Person<span className="sr-only"> with {fullName(c)}</span></button>
    </RowActions>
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
        <Link className="link-btn is-small is-inline" to="#my-action-items">View All Action Items<Icon name="arrowRight" size={14} /></Link>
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
        <Link className="link-btn is-small is-inline" to="#my-case-notes">View All Case Notes<Icon name="arrowRight" size={14} /></Link>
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

// v5.4: Home is the day's starting point, and different by role. A greeting with what's due, four counts that
// each lead somewhere, then your next steps (what used to be the Next Up page), then starred clients and recent work.
const partOfDay = (d) => (d.getHours() < 12 ? 'Good morning' : d.getHours() < 17 ? 'Good afternoon' : 'Good evening');
const longDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const toSteps = (open) => { open(true); const h = document.getElementById('asc-next-h'); if (h) { h.scrollIntoView({ block: 'start', behavior: 'smooth' }); h.focus({ preventScroll: true }); } };

function useDay() {
  const { user, me } = useSession();
  const sup = user.role === SUPERVISOR;
  const { query, items } = useNextUp('');
  const { contacts } = useContacts({});
  const { closeouts } = useCloseouts();
  const { team } = useTeamWork(sup);
  const today = new Date().toISOString().slice(0, 10);
  const urgent = items.filter((x) => x.rank <= 2 && x.kind !== 'referral').length;
  const due = items.filter((x) => x.rank === 3).length;
  return {
    sup, ready: query.ready, urgent, due,
    mineOpen: contacts.filter((k) => k.status === 'open' && k.staff === me).length,
    allOpen: contacts.filter((k) => k.status === 'open').length,
    myCloseouts: closeouts.filter((r) => r.status === 'pending' && r.by === me).length,
    reviews: closeouts.filter((r) => r.status === 'pending').length,
    teamOverdue: team.staff.reduce((n, s) => n + s.actions.filter((a) => a.due && a.due < today).length, 0)
  };
}

function Tile({ n, label, tone, to, onClick, hint }) {
  const body = <><strong className="tile-n">{n}</strong><span className="tile-label">{label}</span>{hint && <span className="tile-hint">{hint}</span>}</>;
  const cls = 'tile' + (n > 0 && tone ? ' is-' + tone : '');
  return <li>{to ? <Link className={cls} to={to}>{body}</Link> : <button type="button" className={cls} onClick={onClick}>{body}</button>}</li>;
}

function TodayTiles({ day }) {
  // A count that leads to next steps opens them all.
  const [, setOpened] = usePref('home.nextOpen', false);
  const go = () => toSteps(setOpened);
  return (
    <ul className="today-tiles" aria-label="Today at a glance">
      {day.sup ? (
        <>
          <Tile n={day.reviews} label="Close-outs to review" tone="warn" to="#asc/closeouts" />
          <Tile n={day.allOpen} label="Team contacts in progress" to="#asc/in-progress" />
          <Tile n={day.teamOverdue} label="Team items overdue" tone="danger" to="#asc/team" />
          <Tile n={day.urgent + day.due} label="Your urgent, overdue and due today" tone="danger" onClick={go} />
        </>
      ) : (
        <>
          <Tile n={day.urgent} label="Urgent or overdue" tone="danger" onClick={go} />
          <Tile n={day.due} label="Due today" tone="warn" onClick={go} />
          <Tile n={day.mineOpen} label="Your contacts in progress" tone="info" to="#asc/in-progress" />
          <Tile n={day.myCloseouts} label="Your close-outs pending" to="#asc/closeouts" />
        </>
      )}
    </ul>
  );
}

export function Home({ route }) {
  const { user } = useSession();
  const day = useDay();
  const now = new Date();
  const lead = !day.ready ? longDate(now) : longDate(now) + ' · ' + (day.urgent + day.due ? [day.urgent && plural(day.urgent, 'thing', 'things') + ' urgent or overdue', day.due && day.due + ' due today'].filter(Boolean).join(', ') : 'Nothing due today');
  return (
    <>
      <PageHead welcome title={partOfDay(now) + ', ' + user.first} after={<p className="page-lead">{lead}</p>} />
      <TodayTiles day={day} />
      <NextSteps focus={route && route.focus === 'next'} />
      <StarredTable scope={ALL} />
      {/* v5.5: action items are in Next steps (View All Action Items opens the full list), so only case notes here */}
      <RecentNotes scope={ALL} />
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
      <PageHead icon="layers" iconSize={26} title={c.name} />
      <StarredTable scope={scope} />
      <div className="home-grid">
        <RecentActions scope={scope} />
        <RecentNotes scope={scope} />
      </div>
    </>
  );
}
