import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Newspaper, Search, Building2, Send, FileUser, Mail,
  Fingerprint, ChartLine, Settings as SettingsIcon,
} from 'lucide-react'
import api, { authFailure } from './api'
import { useTheme, themeAttrs, appearanceTitle, MODE_ICON, MODES } from './theme'
import { initTelemetry, track, trackPage } from './telemetry'
import { Avatar, CheckGlyph, Helper, Menu, MenuHead, MenuItem, kb } from './ui'
import { useToasts, ToastStack } from './Toast'
import { useVersionWarning } from './versionCheck'
import { useUpdateNotice } from './UpdateCheck'
import { loadDemo } from './demoHooks'
import {
  useAccounts, switchAccount, finishSwitch, openPicker, takeSwitchedNote,
  switchShortcutIndex, roleLabel, SWITCH_MOD, MAX_SHORTCUTS, MAX_ACCOUNTS,
} from './accounts'
import './theme.css'
import './kanvas-native.css'

// App shell: dark grouped rail, 206 <-> 50px.
//
// Expanded rail is pure text; icons exist only collapsed and cross-fade as
// labels fade, so both never show at once. Warnings survive collapse as an
// amber dot beside the icon since the label/count are gone.
const GROUPS = [
  { label: 'Find', items: [
    { to: '/feed', label: 'Jobs', ready: true, countKey: 'jobs', Icon: Newspaper },
    { to: '/searches', label: 'Searches', ready: true, countKey: 'searches', Icon: Search, warnKey: 'searches' },
    { to: '/companies', label: 'Companies', ready: true, countKey: 'companies', Icon: Building2, warnKey: 'companies' },
  ]},
  { label: 'Apply', items: [
    { to: '/applications', label: 'Applications', ready: true, countKey: 'apps', Icon: Send },
    { to: '/resumes', label: 'Résumés', ready: true, countKey: 'resumes', Icon: FileUser },
    { to: '/cover-letters', label: 'Cover Letters', ready: true, countKey: 'letters', Icon: Mail },
  ]},
  { label: 'You', items: [
    { to: '/persona', label: 'Persona', ready: true, Icon: Fingerprint },
    { to: '/stats', label: 'Stats', ready: true, Icon: ChartLine },
    { to: '/settings', label: 'Settings', ready: true, Icon: SettingsIcon },
    // API docs link lives in the Settings footer instead
  ]},
]

const ago = (iso) => {
  if (!iso) return null
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`
}

// Badges and health are cached and read back synchronously on init so the
// rail paints with numbers instead of popping them in one endpoint at a time.
// NB `jobnavigator_v2_rail` is taken: it holds the expanded/collapsed state.
const CACHE_KEY = 'jobnavigator_v2_railcache'
const COUNT_KEYS = ['jobs', 'searches', 'companies', 'apps', 'resumes', 'letters']
// only the three fields the rail reads — keeps the equality check honest
const slimHealth = (h) => (h ? { status: h.status, started_at: h.started_at, finished_at: h.finished_at } : null)
const readCache = () => {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
    return v && typeof v === 'object' ? v : {}
  } catch { return {} }
}
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const sameCounts = (a, b) => COUNT_KEYS.every((k) => a[k] === b[k])
const sameWarn = (a, b) => (a.companies || 0) === (b.companies || 0) && (a.searches || 0) === (b.searches || 0)
const sameHealth = (a, b) => (!a && !b) || !!(a && b && a.status === b.status && a.started_at === b.started_at && a.finished_at === b.finished_at)

// ── account switcher (MT-12) ────────────────────────────────────────────────
// The demo marker lives in the demo layer; the import is dead code (and so left out) in the normal build.
let demoMarker
const getDemoMarker = () => (demoMarker ||= lazy(() => loadDemo('DemoMarker.jsx')))

// Rail footer row: avatar + name + role + ▴, opening a menu of the install's
// accounts (✓ on this browser's, ⌘⇧1–5 hints), "Add account…" (owner) and
// "Manage accounts". Collapsed rail: the avatar alone, same menu. ⌘⇧1–5 /
// Ctrl+Shift+1–5 switch from anywhere. Renders NOTHING with one account — a
// single-user install keeps the rail it always had, pixel for pixel.
//
// A switch to an account without a PIN happens here; one with a PIN opens the
// picker overlay (App.jsx) on its PIN pad. Either way the switch ends in a reload
// (accounts.js `finishSwitch`), and the "Switched to …" toast is raised by this
// component on the next load. The menu and the toast stack are children of the
// row (position: fixed), so the rail's footer rows stay adjacent siblings — the
// win98 status band is built from `.v2-railfoot + .v2-railfoot`.
const MENU_W = 264
function AccountSwitcher({ open, placement = 'rail' }) {
  const navigate = useNavigate()
  const { me, accounts, multi } = useAccounts()
  const [menu, setMenu] = useState(null)        // { left, bottom } while open
  const [busy, setBusy] = useState(false)
  const trig = useRef(null)
  const { toasts, push, dismiss } = useToasts()

  useEffect(() => {
    if (!multi) return
    const note = takeSwitchedNote()
    if (note) push({ kind: 'success', msg: `Switched to ${note.name}` })
  }, [multi, push])

  const switchTo = useCallback(async (a) => {
    setMenu(null)
    if (!a || !me || a.id === me.id || busy || a.disabled) return
    if (a.has_pin) { openPicker(a); return }
    setBusy(true)
    try {
      const acc = await switchAccount(a.id)
      finishSwitch(acc || a)
    } catch (err) {
      const f = authFailure(err)
      if (f && ['pin_required', 'wrong_pin', 'pin_cooldown'].includes(f.kind)) openPicker(a)
      else if (!f) push({ kind: 'error', msg: `Could not switch to ${a.name}` })
      setBusy(false)
    }
  }, [me, busy, push])

  useEffect(() => {
    if (!multi) return undefined
    const onKey = (e) => {
      const i = switchShortcutIndex(e)
      if (i < 0 || i >= accounts.length) return
      e.preventDefault()
      switchTo(accounts[i])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [multi, accounts, switchTo])

  useEffect(() => {
    if (!menu) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setMenu(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menu])

  if (!multi) return null
  const toggle = () => setMenu((m) => {
    if (m) return null
    const r = trig.current?.getBoundingClientRect()
    if (!r) return null
    if (placement === 'header') return { top: Math.round(r.bottom + 7), left: Math.max(8, Math.min(Math.round(r.right - MENU_W), window.innerWidth - MENU_W - 8)) }
    // open rail: above the row, flush with its left edge; collapsed: beside the avatar
    return open
      ? { left: Math.round(r.left), bottom: Math.round(window.innerHeight - r.top + 6) }
      : { left: Math.round(r.right + 8), bottom: Math.round(window.innerHeight - r.bottom) }
  })
  const go = (path) => { setMenu(null); navigate(path) }
  const owner = me.role === 'owner'
  const full = accounts.length >= MAX_ACCOUNTS
  return (
    <div className={placement === 'header' ? 'jn-kanvas-account' : 'v2-railfoot v2-railacct'} style={{ flex: '0 0 auto', padding: open ? '6px 8px' : '6px 0', borderTop: '1px solid var(--rail-line)', transition: 'padding .32s ease' }}>
      <div ref={trig} onClick={toggle} {...kb(toggle)} aria-haspopup="menu" aria-expanded={menu ? 'true' : 'false'}
        aria-label={`${me.name}, ${roleLabel(me)} — switch account`} title={open ? 'Switch account' : `${me.name} · ${roleLabel(me)}`}
        data-account-switcher="" className="v2-navdark"
        style={{ display: 'flex', alignItems: 'center', justifyContent: open ? 'flex-start' : 'center', gap: 9, height: placement === 'header' ? 44 : 36, width: placement === 'header' ? 44 : undefined, padding: open ? '0 8px' : 0, cursor: 'pointer', whiteSpace: 'nowrap', color: 'var(--rail-dim)', opacity: busy ? 0.6 : 1 }}>
        <Avatar name={me.name} color={me.color} size={22} />
        {open && (
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 12.5, lineHeight: '16px', fontWeight: 500, color: 'var(--rail-ink)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{me.name}</span>
            <span style={{ fontSize: 10.5, lineHeight: '14px', color: 'var(--rail-dim)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{roleLabel(me)}</span>
          </span>
        )}
        {open && <span aria-hidden="true" style={{ flex: '0 0 auto', fontSize: 9, color: 'var(--rail-dim)' }}>{menu ? '▾' : '▴'}</span>}
      </div>
      {menu && (
        <Menu ariaLabel="Accounts" onDismiss={() => setMenu(null)}
          style={{ position: 'fixed', left: menu.left, ...(menu.top != null ? { top: menu.top, maxHeight: 'min(60dvh, 24rem)', overflowY: 'auto' } : {bottom: menu.bottom}), width: MENU_W, zIndex: 60, whiteSpace: 'normal' }}>
          <MenuHead>Switch account</MenuHead>
          {accounts.map((a, i) => {
            const cur = a.id === me.id
            return (
              <MenuItem key={a.id} selected={cur} onClick={() => switchTo(a)} disabled={!!a.disabled}
                hint={i < MAX_SHORTCUTS ? `${SWITCH_MOD}${i + 1}` : undefined} hintMono
                ariaLabel={`${a.name}, ${roleLabel(a)}${cur ? ', current' : ''}`}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <Avatar name={a.name} color={a.color} size={20} />
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <span style={{ lineHeight: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                    <Helper size="xs">{roleLabel(a)}{a.has_pin ? ' · PIN' : ''}</Helper>
                  </span>
                  {cur && <CheckGlyph size={11} title="Current account" />}
                </span>
              </MenuItem>
            )
          })}
          {/* R6-11: at the cap the item stays visible, disabled, and says why */}
          {owner && (full
            ? <MenuItem icon="+" divider disabled hint={`${MAX_ACCOUNTS} max`} ariaLabel={`Add account — the limit is ${MAX_ACCOUNTS} accounts`}>Add account…</MenuItem>
            : <MenuItem icon="+" divider onClick={() => go('/settings#add-account')}>Add account…</MenuItem>)}
          <MenuItem icon="⚙" divider={!owner} hint="Settings" onClick={() => go('/settings#accounts')}>Manage accounts</MenuItem>
        </Menu>
      )}
      {toasts.length > 0 && <ToastStack toasts={toasts} onClose={dismiss} />}
    </div>
  )
}

export default function Shell() {
  const loc = useLocation()
  const navigate = useNavigate()
  // one read of the warm-start snapshot, before the first paint
  const [boot] = useState(readCache)
  const [counts, setCounts] = useState(() => obj(boot.counts))
  const [warn, setWarn] = useState(() => obj(boot.warn))
  const [health, setHealth] = useState(() => slimHealth(boot.health))
  // "unknown", the third state the dot used to be missing: an unreachable
  // backend read as green, indistinguishable from a healthy fresh install.
  const [down, setDown] = useState(false)
  // a badge that changes from its cached value fades in (renders at .6 for one
  // frame, then transitions to 1); unchanged badges never dim.
  const [fade, setFade] = useState(false)
  const countsRef = useRef(counts)
  const warnRef = useRef(warn)
  const healthRef = useRef(health)
  const rafRef = useRef([])
  const flash = useCallback(() => {
    rafRef.current.forEach((id) => cancelAnimationFrame(id)); rafRef.current = []
    setFade(true)
    // two frames: first guarantees a painted frame at .6, second starts the
    // transition back up (one frame alone can be coalesced away)
    rafRef.current = [requestAnimationFrame(() => { rafRef.current = [requestAnimationFrame(() => setFade(false))] })]
  }, [])
  useEffect(() => () => { rafRef.current.forEach((id) => cancelAnimationFrame(id)) }, [])
  // theme.js is the one store for both axes: rail and global overlays
  // all read it, so a click here moves every one without a reload.
  const look = useTheme()
  const appearanceTip = appearanceTitle(look.mode)
  // backend image older than its code, or this dashboard on another release than
  // the backend: an error toast once per session + the health line below
  const versionToasts = useToasts()
  const versionWarn = useVersionWarning(__APP_VERSION__, versionToasts.push)
  useUpdateNotice(versionToasts.push)   // owner only, once per new release or head commit
  const [needAccount, setNeedAccount] = useState(false)
  useEffect(() => {
    const on = () => setNeedAccount(true)
    window.addEventListener('jn:account-required', on)
    return () => window.removeEventListener('jn:account-required', on)
  }, [])

  // Telemetry (telemetry.js): what the owner allowed; page views carry no ids or query.
  const [telemetry, setTelemetry] = useState(null)
  useEffect(() => {
    initTelemetry().then((s) => {
      setTelemetry(s)
      const w = window.innerWidth
      track('session_start', { appearance: look.mode, theme: look.theme, device: w < 700 ? 'phone' : w < 1100 ? 'tablet' : 'desktop' })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { if (telemetry) trackPage(loc.pathname) }, [telemetry, loc.pathname])
  const cycleLook = () => { const next = MODES[(MODES.indexOf(look.mode) + 1) % MODES.length]; look.cycle(); track('theme_changed', { appearance: next }) }

  const loadCounts = useCallback(() => {
    const len = (d) => (Array.isArray(d) ? d.length : undefined)
    // One settle, not six: every badge lands in a single setCounts, and a
    // failed request leaves its cached number in place rather than blanking.
    Promise.allSettled([
      api.get('/jobs', { params: { status: 'new', limit: 1 } }),
      api.get('/resumes', { params: { is_base: true } }),
      // /applications returns {applications, total} — ask for one row, read total
      api.get('/applications', { params: { limit: 1 } }),
      api.get('/companies'),
      api.get('/searches'),
      api.get('/cover-letters'),
    ]).then((r) => {
      const data = (i) => (r[i].status === 'fulfilled' ? r[i].value?.data : undefined)
      const prev = countsRef.current
      const next = { ...prev }
      if (r[0].status === 'fulfilled') next.jobs = data(0)?.total
      if (r[1].status === 'fulfilled') next.resumes = len(data(1))
      if (r[2].status === 'fulfilled') { const d = data(2); next.apps = Array.isArray(d) ? d.length : d?.total }
      if (r[3].status === 'fulfilled') next.companies = len(data(3))
      if (r[4].status === 'fulfilled') next.searches = len(data(4))
      if (r[5].status === 'fulfilled') next.letters = len(data(5))
      if (sameCounts(next, prev)) return  // cache was right: no render, no fade
      const warmed = COUNT_KEYS.some((k) => prev[k] != null)
      countsRef.current = next
      setCounts(next)
      if (warmed) flash()  // first ever load has nothing to cross-fade from
    }).catch(() => { /* silent: a nav badge — the screen behind it owns the error state */ })
    // health pair settles together: sources needing attention + last scrape sweep
    Promise.allSettled([
      api.get('/health/entities'),
      api.get('/monitor/history', { params: { limit: 1, job_type: 'scrape_all' } }),
    ]).then(([w, h]) => {
      // A rejection carrying a `response` is the server answering (500, 401…) —
      // the screen behind the rail owns that. Only a rejection with NO response
      // at all is "we could not reach the backend", and it has to be both.
      const netErr = (r) => r.status === 'rejected' && !r.reason?.response
      setDown(netErr(w) && netErr(h))
      if (w.status === 'fulfilled') {
        const d = w.value?.data
        const nw = { companies: (d?.companies || []).length, searches: (d?.searches || []).length }
        if (!sameWarn(nw, warnRef.current)) { warnRef.current = nw; setWarn(nw) }
      }
      if (h.status === 'fulfilled') {
        const nh = slimHealth((h.value?.data || [])[0] || null)
        if (!sameHealth(nh, healthRef.current)) { healthRef.current = nh; setHealth(nh) }
      }
    }).catch(() => { /* silent: the rail's health line — it just stays as it was */ })
  }, [flash])
  // screens dispatch jn:counts-changed after a create/delete so badges follow
  useEffect(() => { loadCounts(); window.addEventListener('jn:counts-changed', loadCounts); return () => window.removeEventListener('jn:counts-changed', loadCounts) }, [loadCounts])
  // keep the warm-start snapshot current — best effort, never a blocker
  useEffect(() => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ counts, warn, health })) } catch {} }, [counts, warn, health])

  const failing = (warn.companies || 0) + (warn.searches || 0)
  const healthy = !down && !versionWarn && failing === 0 && health?.status !== 'failed'
  // rail gives this line ~166px at 11.5px; unhealthy variant drops the
  // timestamp rather than ellipsing away the part that matters
  const healthText = down
    ? 'Backend unreachable'
    : versionWarn
    ? versionWarn.short
    : failing
      ? `${failing} source${failing === 1 ? ' needs' : 's need'} attention`
      : health
        ? `Scraper ${health.status === 'failed' ? 'run failed' : 'healthy'} · ${ago(health.finished_at || health.started_at) || '—'}`
        : 'No scrape recorded yet'
  // label merges both signals into one number; tooltip names them separately
  const nC = warn.companies || 0
  const nS = warn.searches || 0
  const lastSweep = health ? (ago(health.finished_at || health.started_at) || '—') : 'no scrape run recorded yet'
  const healthTip = down
    ? 'The dashboard could not reach the backend. Nothing below is live — check that the server is running.'
    : versionWarn
    ? versionWarn.message
    : failing
    ? `${nC} compan${nC === 1 ? 'y' : 'ies'} and ${nS} search${nS === 1 ? '' : 'es'} need attention. Click to open Run history.`
    : health?.status === 'failed'
      ? `All companies and searches are healthy, but the last scrape run failed ${lastSweep}. Click to open Run history.`
      : `All companies and searches healthy · last scrape run ${lastSweep}. Click to open Run history.`

  const items = GROUPS.flatMap(g => g.items)
  const primary = ['/applications','/feed','/persona','/settings']
  const navLabel = { '/applications':'Tablero', '/feed':'Scraper', '/resumes':'Currículums', '/settings':'Ajustes', '/searches':'Búsquedas', '/companies':'Empresas', '/cover-letters':'Cartas', '/persona':'Perfil y CV', '/stats':'Estadísticas' }
  const link = (it, close) => {
    const { Icon } = it
    const count = it.countKey ? counts[it.countKey] : null
    const warned = it.warnKey && (warn[it.warnKey] || 0) > 0
    return <NavLink key={it.to} to={it.to} title={it.label} onClick={close}>
      <Icon aria-hidden="true" size={15} strokeWidth={1.8} /><span>{navLabel[it.to] || it.label}</span>
      {count != null && <small className="jn-native-nav-count" data-fading={fade}>{count}</small>}
      {warned && <span className="jn-native-warning" aria-label="Requiere atención">•</span>}
    </NavLink>
  }
  return (
    <div className="jn-v2 jn-native-shell" {...themeAttrs({...look,theme:'kanvas'})}>
      <header className="jn-native-header">
        <h1>JobNavigator</h1>
        <details className="jn-native-menu jn-board-mainmenu" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
          <summary className="jn-native-icon" aria-label="Navegación de JobNavigator"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></summary>
          <nav className="jn-native-menu-items" aria-label="Secciones principales">
            {primary.map(to=>items.find(it=>it.to===to)).filter(Boolean).map(it=>link(it,e=>{const menu=e.currentTarget.closest('details');if(menu)menu.open=false}))}
          </nav>
        </details>
        <h1 className="jn-board-desktop-title">Candidaturas</h1>
        <div id="jn-board-top-filters" />

        <div className="jn-native-actions">
          <button type="button" className="jn-native-icon" onClick={cycleLook} aria-label={appearanceTip} title={appearanceTip}>{MODE_ICON[look.mode]}</button>
          <details className="jn-native-menu" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
            <summary className="jn-native-icon" aria-label="Abrir menú de JobNavigator" title="Opciones">•••</summary>
            <nav className="jn-native-menu-items" aria-label="Más secciones">
              {items.filter(it=>!primary.includes(it.to)).map(it=>link(it,e=>{const menu=e.currentTarget.closest('details');if(menu)menu.open=false}))}
              <button type="button" className="jn-native-health" title={healthTip} onClick={e=>{e.currentTarget.closest('details').open=false;navigate('/stats#runs')}}>
                <span data-ok={healthy}>●</span> {healthText}
              </button>
            </nav>
          </details>
          <AccountSwitcher open={false} placement="header" />
        </div>
      </header>
      <nav className="jn-native-nav" aria-label="Secciones de JobNavigator">
        {primary.map(to=>items.find(it=>it.to===to)).filter(Boolean).map(it=>link(it))}
      </nav>
      {__DEMO__ && <Suspense fallback={null}>{React.createElement(getDemoMarker(), { open: true })}</Suspense>}
      <main className="jn-native-main">
        {needAccount ? null : <Suspense fallback={<p role="status">Cargando…</p>}><Outlet /></Suspense>}
      </main>
      {versionToasts.toasts.length > 0 && <ToastStack toasts={versionToasts.toasts} onClose={versionToasts.dismiss} />}
    </div>
  )
}
