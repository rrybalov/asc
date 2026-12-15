// Hash routing. Every page has its own address, so links, reloads and the back button all work.
import React, { useEffect, useState } from 'react';

// The ASC tab only shows for clients enrolled in ASC (see ClientPage).
export const CLIENT_TABS = [['overview', 'Client Overview'], ['services', 'Services'], ['program-info', 'Program Info'], ['providers', 'Providers'], ['benefits', 'Benefits'], ['asc', 'ASC']];
export const HUB_PAGES = { home: 'Home', 'my-action-items': 'Action Items', 'my-case-notes': 'Case Notes', 'starred-clients': 'Starred Clients', asc: 'Contacts' };
// v5 is ASC on its own. The other CoLabs' pages (IPV, the generic CoLab home) are kept in the code but not routed;
// set this to true to bring them back.
export const OTHER_COLABS = false;
// Each CoLab's own home. ASC has a dedicated one (#asc); the others share a generic one (#colab/<id>).
export const colabHome = (id) => (!id ? '#home' : id === 'ASC' ? '#asc' : id === 'IPV' ? '#ipv' : '#colab/' + encodeURIComponent(id));
export const CONTACT_STEPS = ['intake', 'wrap-up'];
// Steps from before v5. Their links open Intake, where that work now happens.
const OLD_STEPS = ['identify', 'interactions'];
// The ASC home's own pages, after Contacts (#asc). Team and State Reporting are for supervisors.
// Referrals from other programs are kept but hidden for the MVP (REFERRALS); Provider Directory is for supervisors.
export const REFERRALS = false;
// v5.2: State Reporting is hidden for now (its page and data are kept); set this to true to bring it back.
export const STATE_REPORTING = false;
// v5.4: Next Up is a section of Home (next steps); #asc/next opens Home there.
export const ASC_PAGES = { team: 'Team', ...(STATE_REPORTING ? { reporting: 'State Reporting' } : {}), directory: 'Provider Directory', ...(REFERRALS ? { referrals: 'Referrals' } : {}) };
export const REFERRAL_VIEWS = { new: 'New', contacted: 'Contacted', enrolled: 'Enrolled', closed: 'Declined or Unreachable', all: 'All' };
// ASC Contacts views, and IPV's referral views. Each is its own address, so the sidebar and the page's status bar agree.
// v5.2: Close-Outs is a Contacts view (Pending Close-Out), not its own page. Old addresses still work.
// v5.6: Closed is back, between Pending Close-Out and All Contacts.
export const ASC_VIEWS = { 'in-progress': 'In Progress', 'my-clients': 'My Clients', closeouts: 'Pending Close-Out', closed: 'Closed', all: 'All Contacts' };
export const OLD_VIEWS = { mine: 'my-clients' };
export const IPV_VIEWS = { all: 'All Referrals', intake: 'Intake', review: 'For Review', reviewed: 'Reviewed' };

export function parse(hash) {
  const parts = decodeURIComponent((hash || '').replace(/^#\/?/, '')).split('/').filter(Boolean);
  if (!parts.length || parts[0] === 'home') return { page: 'home' };
  if (parts[0] === 'asc' && parts[1] === 'contact' && parts[2]) return { page: 'contact', id: parts[2], step: CONTACT_STEPS.includes(parts[3]) ? parts[3] : 'intake', old: OLD_STEPS.includes(parts[3]) };
  if (parts[0] === 'asc' && parts[1] === 'referrals' && !REFERRALS) return { page: 'home', focus: 'next' };
  if (parts[0] === 'asc' && parts[1] === 'next') return { page: 'home', focus: 'next' };
  if (parts[0] === 'asc' && parts[1] === 'referrals') return { page: 'asc', sub: 'referrals', view: REFERRAL_VIEWS[parts[2]] ? parts[2] : 'new' };
  if (parts[0] === 'asc' && parts[1] === 'directory') return { page: 'asc', sub: 'directory', id: parts[2] || '' };
  if (!OTHER_COLABS && (parts[0] === 'ipv' || parts[0] === 'colab')) return parts[0] === 'colab' && parts[1] === 'ASC' ? { page: 'asc' } : { page: 'home' };
  if (parts[0] === 'asc' && ASC_PAGES[parts[1]]) return { page: 'asc', sub: parts[1] };
  if (parts[0] === 'asc' && ASC_VIEWS[parts[1]]) return { page: 'asc', view: parts[1] };
  if (parts[0] === 'asc' && OLD_VIEWS[parts[1]]) return { page: 'asc', view: OLD_VIEWS[parts[1]] };
  if (parts[0] === 'asc' && parts[1] === 'reporting') return { page: 'home', focus: 'next' };
  if (parts[0] === 'ipv' && parts[1] === 'referral' && parts[2]) return { page: 'referral', id: parts[2] };
  if (parts[0] === 'ipv') return { page: 'ipv', view: IPV_VIEWS[parts[1]] ? parts[1] : 'intake' };
  if (parts[0] === 'colab' && parts[1] === 'IPV') return { page: 'ipv', view: 'intake' };
  if (parts[0] === 'colab' && parts[1] === 'ASC') return { page: 'asc' };
  if (parts[0] === 'colab' && parts[1]) return { page: 'colab', id: parts[1] };
  if (HUB_PAGES[parts[0]]) return { page: parts[0] };
  if (CLIENT_TABS.some((t) => t[0] === parts[0])) return { page: 'client', id: 'c1', sub: 'tab', tab: parts[0] };
  if (parts[0] === 'client') {
    const id = parts[1] || 'c1';
    const sub = parts[2] || 'overview';
    if (sub === 'case-notes') return { page: 'client', id, sub: 'notes' };
    if (sub === 'action-items') return { page: 'client', id, sub: 'actions' };
    if (sub === 'address-history') return { page: 'client', id, sub: 'addresses' };
    if (sub === 'service' && parts[3]) return { page: 'client', id, sub: 'service', key: parts[3] };
    if (sub === 'provider' && parts[3]) return { page: 'client', id, sub: 'provider', key: parts.slice(3).join('/') };
    return { page: 'client', id, sub: 'tab', tab: CLIENT_TABS.some((t) => t[0] === sub) ? sub : 'overview' };
  }
  return { page: 'home' };
}

export function href(r) {
  if (r.page === 'contact') return '#asc/contact/' + r.id + '/' + (r.step || 'intake');
  if (r.page === 'colab') return colabHome(r.id);
  if (r.page === 'asc' && r.sub) return '#asc/' + r.sub + (r.sub === 'referrals' && r.view && r.view !== 'new' ? '/' + r.view : '') + (r.sub === 'directory' && r.id ? '/' + encodeURIComponent(r.id) : '');
  if (r.page === 'asc' && r.view) return '#asc/' + r.view;
  if (r.page === 'ipv') return '#ipv/' + (r.view || 'intake');
  if (r.page === 'referral') return '#ipv/referral/' + r.id;
  if (r.page !== 'client') return '#' + r.page;
  const base = '#client/' + r.id + '/';
  if (r.sub === 'notes') return base + 'case-notes';
  if (r.sub === 'actions') return base + 'action-items';
  if (r.sub === 'addresses') return base + 'address-history';
  if (r.sub === 'service') return base + 'service/' + r.key;
  if (r.sub === 'provider') return base + 'provider/' + encodeURIComponent(r.key);
  return base + (r.tab || 'overview');
}

const listeners = new Set();
export function navigate(to, opts) {
  const target = typeof to === 'string' ? to : href(to);
  if (location.hash !== target) history[opts && opts.replace ? 'replaceState' : 'pushState'](null, '', target);
  listeners.forEach((fn) => fn(opts || {}));
}

export function useRoute() {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const onChange = (opts) => {
      setRoute(parse(location.hash));
      if (!opts.keepScroll) {
        window.scrollTo(0, 0);
        requestAnimationFrame(() => {
          const m = document.getElementById('main');
          if (m) { m.scrollTop = 0; if (opts.focus !== false) m.focus({ preventScroll: true }); }
        });
      }
    };
    const onPop = () => onChange({ focus: false });
    listeners.add(onChange);
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    if (!location.hash) history.replaceState(null, '', '#home');
    return () => { listeners.delete(onChange); window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onPop); };
  }, []);
  return route;
}

// An in-app link: a real <a href> (so open-in-new-tab works) that routes without a page load.
export function Link({ to, children, focus, ...rest }) {
  const target = typeof to === 'string' ? to : href(to);
  const onClick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    if (rest.onClick) rest.onClick(e);
    navigate(target, { focus });
  };
  return <a {...rest} href={target} onClick={onClick}>{children}</a>;
}
