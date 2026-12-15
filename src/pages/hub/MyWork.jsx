// Action Items and Case Notes: the signed-in person's own work across every client, filtered by CoLab on the page.
import React from 'react';
import { Icon } from '../../ui/icons.jsx';
import { usePref } from '../../state/store.jsx';
import { useMyActions, useTeamActions, useMyNotes, useClientsById, useSession, useMutations } from '../../state/data.js';
import { FilterCards, Segmented, SelectBox, usePaged, Pager, Loaded } from '../../ui/controls.jsx';
import { ActionRow, NoteRow } from '../../ui/records.jsx';
import { byDueAsc, byDueDesc, isOverdue } from '../../lib.js';
import { PageHead } from './HubShell.jsx';

// Filter cards like Starred Clients: everything, personal, then one per CoLab (by its tag).
function useScopes(list, allLabel) {
  const { colabs } = useSession();
  const tags = { personal: 'PERSONAL' };
  colabs.forEach((c) => { tags[c.id] = c.tag; });
  const pick = (scope) => (scope === 'all' || !tags[scope] ? list : list.filter((x) => x.tag === tags[scope]));
  const cards = [{ id: 'all', label: allLabel, count: list.length }, { id: 'personal', label: 'Personal', count: pick('personal').length }]
    .concat(colabs.map((c) => ({ id: c.id, label: c.name, count: pick(c.id).length })));
  return { cards, pick };
}

// v5.11: Mine, or everyone's. Everyone's is a shared feed so a coordinator can pick up a colleague's action items
// while they're out: filter by who it's assigned to, then Take It (Undo hands it back) or just mark it done.
export function MyActions() {
  const lookup = useClientsById();
  const { me, staff, staffName } = useSession();
  const [whose, setWhose] = usePref('myActions.whose', 'mine');
  const team = whose === 'team';
  const mine = useMyActions();
  const all = useTeamActions(team);
  const { query, actions } = team ? all : mine;
  const { takeAction } = useMutations();
  const [who, setWho] = usePref('myActions.who', '');
  const [filter, setFilter] = usePref('myActions.filter', 'all');
  const [status, setStatus] = usePref('myActions.status', 'open');
  const forWho = team && who ? actions.filter((a) => a.assignee === who) : actions;
  const { cards, pick } = useScopes(forWho, 'All action items');
  const scoped = team ? forWho : pick(filter);
  const open = scoped.filter((a) => !a.done), over = scoped.filter(isOverdue), done = scoped.filter((a) => a.done);
  const list = (status === 'overdue' ? over : status === 'completed' ? done : open).slice().sort(status === 'completed' ? byDueDesc : byDueAsc);
  const p = usePaged('myActions', list);
  const take = (a) => takeAction(a, me, '“' + (a.text.length > 40 ? a.text.slice(0, 40) + '…' : a.text) + '” is yours now, from ' + (staffName(a.assignee) || 'a colleague')).catch(() => {});
  return (
    <>
      <PageHead icon="inbox" iconSize={26} title="Action Items" />
      <section className="panel-card">
        <div className="feed-scope">
          <Segmented label="Whose action items" value={whose} onChange={(v) => { setWhose(v); p.reset(); }}
            options={[{ id: 'mine', label: 'Mine' }, { id: 'team', label: 'Everyone’s' }]} />
          {team && <SelectBox id="team-who" label="Assigned to" placeholder="Anyone" value={who} onChange={(v) => { setWho(v); p.reset(); }}
            options={staff.map((x) => [x.id, x.first + ' ' + x.last + (x.id === me ? ' (me)' : '')])} />}
        </div>
        <Loaded query={query} what={team ? 'everyone’s action items' : 'your action items'} block>{() => (
          <>
            {!team && <FilterCards value={filter} onChange={(v) => { setFilter(v); p.reset(); }} cards={cards} />}
            <Segmented small fill label="Status" value={status} onChange={(v) => { setStatus(v); p.reset(); }}
              options={[{ id: 'open', label: `Open (${open.length})` }, { id: 'overdue', label: `Overdue (${over.length})`, icon: 'alert' }, { id: 'completed', label: `Completed (${done.length})` }]} />
            <ul className="feed">
              {p.items.length ? p.items.map((a) => (
                <ActionRow key={a.id} action={a} client={lookup[a.clientId]} showClient showAssignee
                  extra={team && !a.done && a.assignee !== me ? <button type="button" className="btn-outline is-small feed-take" onClick={() => take(a)}>Take It<span className="sr-only">: {a.text}, from {staffName(a.assignee)}</span></button> : null} />
              )) : <li className="empty">No action items here. Try another filter.</li>}
            </ul>
            <Pager p={p} />
          </>
        )}</Loaded>
      </section>
    </>
  );
}

export function MyNotes() {
  const lookup = useClientsById();
  const { query, notes } = useMyNotes();
  const [filter, setFilter] = usePref('myNotes.filter', 'all');
  const [sort, setSort] = usePref('myNotes.sort', 'desc');
  const { cards, pick } = useScopes(notes, 'All case notes');
  const list = pick(filter);
  const ordered = sort === 'asc' ? list.slice().reverse() : list;
  const p = usePaged('myNotes', ordered);
  const sortText = sort === 'asc' ? 'Oldest first' : 'Newest first';
  return (
    <>
      <PageHead icon="notes" iconSize={26} title="Case Notes" />
      <section className="panel-card">
        <Loaded query={query} what="your case notes" block>{() => (
          <>
            <FilterCards value={filter} onChange={(v) => { setFilter(v); p.reset(); }} cards={cards} />
            <div className="list-head">
              <button type="button" className="sort-btn" aria-label={'Date, ' + sortText.toLowerCase() + '. Reverse order'} onClick={() => setSort(sort === 'asc' ? 'desc' : 'asc')}>
                Date <Icon name="sortLines" size={14} className={sort === 'asc' ? 'flip' : ''} /><span>{sortText}</span>
              </button>
            </div>
            <ul className="feed">
              {p.items.length ? p.items.map((n) => <NoteRow key={n.id} note={n} client={lookup[n.clientId]} showClient lock />) : <li className="empty">No case notes here. Try another filter.</li>}
            </ul>
            <Pager p={p} />
          </>
        )}</Loaded>
      </section>
    </>
  );
}
