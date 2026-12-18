import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { effectiveRoutines, effectiveRoutineIds, nextTrainingDay, streakWeeks, lastBW, setsDoneActive } from '../lib/history.js'
import { fmtNum, fmtDate, todayISO, isoOf, weekStartOf, weekDayOffset, DAYS, DAYN } from '../lib/format.js'
import { t, tn, dateLocale } from '../lib/i18n.js'
import { bwSheet, goalSheet, dayOverrideSheet, calendarSheet, startFlow, starterPlanSheet, bwDeltaColor, weighInsSheet } from '../sheets.jsx'
import LineChart from '../components/LineChart.jsx'
import Icon from '../components/Icon.jsx'
import QueueRow from '../components/QueueRow.jsx'
import { queueOf, queueView, weekTally, pinState } from '../lib/queue.js'
import { scheduleModeOf } from '../lib/rotation.js'
import { useConnectionTrouble } from '../components/SyncBanner.jsx'
import { Button } from '../components/ui.jsx'
import { tappable } from '../lib/use-sheet-keyboard.js'
import { glyphOf } from '../lib/glyphs.js'
import { dayNoteOf } from '../lib/day-notes.js'
import { weighInAt } from '../lib/bodyweight.js'

// Home = what to do now + a quick glance. Deep charts & history live in Stats.
export default function Home() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const user = useStore(s => s.user)
  // The banner switched off and the sync stuck: a dot on the gear (Settings → Show connection status).
  const trouble = useConnectionTrouble()
  const [weekOffset, setWeekOffset] = useState(0)

  const today = new Date()
  // A weekday can hold several routines. `todayRoutines` is the whole day; `routine` is the
  // first, kept for the one-routine glyph. The derived session name joins them (§9).
  const todayRoutines = effectiveRoutines(S, todayISO())
  const routine = todayRoutines[0] || null
  const todayName = todayRoutines.map(r => r.name).join(' + ')
  // A fulfilled pin (a coach session pinned to today and since done) reads as no override.
  const todayOvr = S.dayPlan[todayISO()] !== undefined && pinState(S, S.dayPlan[todayISO()]) !== 'done'
  // An open editor on a saved workout (lib/session-edit.js) holds S.active too, but it is not a
  // session in progress: the row takes you back to it as an edit, the way the tab bar does.
  const editingSaved = !!S.active?.editingWorkoutId
  const bw = lastBW(S)
  const prevBW = S.bodyweight.length > 1 ? S.bodyweight[S.bodyweight.length - 2] : null
  const delta = bw && prevBW ? bw.w - prevBW.w : null

  const ws = weekStartOf(S)
  // The first day of the shown week. Named for the role, not for Monday — which day that is
  // is the setting.
  const wkStart = new Date(today)
  wkStart.setDate(today.getDate() - weekDayOffset(today.getDay(), ws) + weekOffset * 7)
  const doneDays = new Set(S.workouts.map(w => w.d))
  // The last session logged for today, if any — what the row below reports instead of asking
  // you to start the one you already did. Last wins, so a second session names itself. Only once
  // today's plan is covered, though: a freestyle session on a planned day, or the rotation's
  // first session done when its next one is today's too, leaves the row offering what is still
  // to do, as Start and the progress row already do. A queue session is never "covered" by an
  // earlier workout: the queue only names one it does not count as done yet.
  const loggedToday = S.workouts.filter(w => w.d === todayISO())
  const queueIds = queueOf(S)?.ids || []
  const coveredToday = id => !queueIds.includes(id) && loggedToday.some(w => (Array.isArray(w.routineIds) ? w.routineIds : [w.routineId]).includes(id))
  const doneToday = (todayRoutines.every(r => coveredToday(r.id)) && loggedToday.at(-1)) || null
  const strip = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(wkStart); d.setDate(wkStart.getDate() + i)
    const iso = isoOf(d)
    const eff = effectiveRoutineIds(S, iso).length > 0, ovr = S.dayPlan[iso] !== undefined, done = doneDays.has(iso)
    // A day off with a note (#261) reads as excused, not as a plan that went by.
    const dot = done ? ' done' : dayNoteOf(S, iso) ? ' noted' : ovr && eff ? ' ovr' : eff ? ' plan' : ''
    strip.push(<div key={i} className={'wday' + (iso === todayISO() ? ' today' : '')} {...tappable(() => dayOverrideSheet(iso))}>
      <div className="lbl">{t(DAYS[d.getDay()])}</div><div className="num">{d.getDate()}</div><div className={'dot' + dot} /></div>)
  }
  const wkEnd = new Date(wkStart); wkEnd.setDate(wkStart.getDate() + 6)
  const wkLabel = weekOffset === 0 ? t('This week') : `${wkStart.getDate()} ${wkStart.toLocaleDateString(dateLocale(), { month: 'short' })} – ${wkEnd.getDate()} ${wkEnd.toLocaleDateString(dateLocale(), { month: 'short' })}`

  // A coach week (S.queue) read through the same tolerant reader QueueRow uses, so a malformed
  // queue from another client shows the weekday dots, never an empty card.
  const queue = queueView(S, todayISO())
  // This card shows one thing or the other — QueueRow for a live queue, or Rotation chosen with
  // nothing built yet (S.scheduleMode), in which case there is no queue for QueueRow to render and
  // an empty-state card takes its place. Plan does the same in rotation mode: no weekday grid, only
  // the days that add a routine the loop does not have (Plan.jsx, "Also on fixed days").
  const rotating = scheduleModeOf(S) === 'rotation'
  // A planner-written queue (no rotationId) still names its weekday when it hasn't started yet —
  // that copy predates rotation and stays as it is. Our own rotation has no weekday of its own
  // (lib/rotation.js): naming one here — including on the pass's own one-day empty gap (THE
  // ONE-DAY BOUNDARY, rotation.js) or before a first routine is even added — would be the
  // fixed-week model leaking into a schedule that was never weekday-based.
  const liveQ = queueOf(S)
  const plannerQueue = !!queue && !liveQ?.rotationId
  // Ownership, not mere presence of a rotationId: a stale id left over from a rebuilt rotation
  // would otherwise still read as "this app manages it" (lib/rotation.js).
  const managedQueue = !!liveQ && !!S.rotation && liveQ.rotationId === S.rotation.id
  // On a rest day, saying when you train next beats leaving the row as a full stop.
  const next = !S.active && !todayRoutines.length && !(rotating && !plannerQueue) ? nextTrainingDay(S, todayISO()) : null
  // The streak card's fraction: this calendar week's workouts over the weekdays with a plan, or,
  // in a coach week, the queue's sessions and your own days together (lib/queue.js weekTally).
  const { done: doneThisWeek, planned: plannedPerWeek } = weekTally(S, todayISO())
  const bwPoints = S.bodyweight.slice(-30).map(b => ({ t: weighInAt(b), y: b.w, d: b.d }))

  // today's session shown right under the week strip
  const onToday = () => { if (S.active) nav('/workout'); else if (todayRoutines.length) startFlow(effectiveRoutineIds(S, todayISO())); else dayOverrideSheet(todayISO()) }
  // A chip on the coach week's progress row starts that one routine, in any order. A session
  // already in progress wins, as on the today row — starting another would overwrite it.
  const onQueueStart = id => { if (S.active) nav('/workout'); else startFlow([id]) }

  const weightProgress = bw && S.targetW
    ? Math.max(0, Math.min(100, Math.round((1 - Math.abs(S.targetW - bw.w) / Math.max(bw.w, S.targetW, 1)) * 100)))
    : null
  const greeting = today.getHours() < 12 ? 'Good morning' : today.getHours() < 18 ? 'Good afternoon' : 'Good evening'

  return <main className="narrow home-redesign">
    <header className="home-top">
      <div>
        <div className="home-eyebrow">{t('YOUR TRAINING SPACE')}</div>
        <h1>{user ? t('Hi {0}', user.name) : 'openGym'}</h1>
        <div className="home-date">{today.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      </div>
      <button className="home-settings iconbtn" onClick={() => nav('/settings')} aria-label={trouble ? t('Settings') + ', ' + t('Connection problem') : t('Settings')}>
        <Icon name="gear" />{trouble && <span className="tab-dot" aria-hidden="true" />}
      </button>
    </header>

    <section className="home-welcome">
      <div className="home-welcome-copy">
        <span className="home-eyebrow">{t('YOUR PERSONAL PLAN')}</span>
        <h2>{t('Build your strongest self.')}</h2>
        <p>{t('A simple plan. Consistent work. Measurable progress.')}</p>
        <button className="home-cta" onClick={() => nav('/transformation')}>
          {t('View transformation')} <Icon name="arrowUpRight" />
        </button>
      </div>
      <div className="home-welcome-mark" aria-hidden="true"><Icon name="dumbbell" /></div>
    </section>

    <section className="home-section">
      <div className="home-section-head">
        <div><div className="home-eyebrow">{t('STAY CONSISTENT')}</div><h2>{t('This week')}</h2></div>
        <button className="home-text-action" onClick={() => nav('/stats')}>{t('Activity')} <Icon name="chevronRight" /></button>
      </div>
      <div className="home-week-card">
        {rotating ? (queue
          ? <QueueRow S={S} today={todayISO()} onStart={onQueueStart} managed={managedQueue} />
          : <div className="home-empty">{t('No rotation yet. Add routines to it in Plan.')} <Button size="sm" variant="tinted" onClick={() => nav('/plan')}>{t('Set up in Plan')}</Button></div>)
          : <>
            <div className="home-week-head">
              <button className="iconbtn" onClick={() => setWeekOffset(w => w - 1)} aria-label={t('Previous week')}><Icon name="chevronLeft" /></button>
              <span>{wkLabel}</span>
              <button className="iconbtn" onClick={() => setWeekOffset(w => w + 1)} aria-label={t('Next week')}><Icon name="chevronRight" /></button>
            </div>
            <div className="home-week-days">{strip}</div>
          </>}
        <div className="home-week-summary">
          <div><strong>{doneThisWeek}</strong><span>{t('workouts completed')}</span></div>
          <div className="home-week-track"><span style={{ width: (plannedPerWeek ? Math.min(100, doneThisWeek / plannedPerWeek * 100) : 0) + '%' }} /></div>
          <div className="home-week-count">{plannedPerWeek ? doneThisWeek + ' / ' + plannedPerWeek : doneThisWeek}</div>
        </div>
      </div>
    </section>

    <section className="home-section">
      <div className="home-section-head"><div><div className="home-eyebrow">{t('YOUR SCHEDULE')}</div><h2>{t('Today')}</h2></div><span className={'home-status' + (doneToday ? ' is-done' : S.active ? ' is-active' : '')}>{S.active ? t('In progress') : doneToday ? t('Completed') : routine ? t('Planned') : t('Rest day')}</span></div>
      <button className="home-today-card" onClick={onToday}>
        <span className="home-today-icon"><Icon name={S.active ? 'play' : doneToday ? 'checkCircle' : routine ? glyphOf(routine.emoji) : 'moon'} /></span>
        <span className="home-today-copy">
          <strong>{S.active ? (editingSaved ? S.active.name : t('{0} (in progress)', S.active.name)) : doneToday ? (doneToday.name ? t('{0} (done)', doneToday.name) : t('Workout done')) : routine ? todayName : t('Rest day')}</strong>
          <small>{next && !doneToday ? t('Next session: {0}, {1}', t(DAYN[next.weekday]), next.routine.name) : routine ? t('Your planned session is ready') : t('Take time to recover or plan ahead')}</small>
        </span>
        <span className="home-today-action"><Icon name="chevronRight" /></span>
      </button>
      {!S.active && <button className="home-alternative" onClick={() => nav('/workout')}><Icon name="shuffle" /> {t('Choose a different workout')}</button>}
    </section>

    {!S.routines.length && !S.active && <section className="home-empty-plan">
      <span className="home-empty-icon"><Icon name="calendar" /></span>
      <h3>{t('Welcome!')}</h3>
      <p>{t('Set up your weekly routine to get going, or grab a ready-made starter plan.')}</p>
      <Button variant="primary" icon="clipboard" onClick={starterPlanSheet}>{t('Load starter plan')}</Button>
      <Button variant="tinted" onClick={() => nav('/plan')}>{t('Build my own plan')}</Button>
    </section>}

    <section className="home-section">
      <div className="home-section-head"><div><div className="home-eyebrow">{t('YOUR NUMBERS')}</div><h2>{t('Body weight')}</h2></div><button className="home-text-action" onClick={() => nav('/measurements')}>{t('Measurements')} <Icon name="chevronRight" /></button></div>
      {S.showWeightCard !== false && <div className="home-weight-card">
        {bw ? <>
          <div className="home-weight-main">
            <div><strong>{fmtNum(bw.w)}</strong><span>{S.unit}</span></div>
            <Button size="sm" icon="plus" onClick={() => bwSheet()}>{t('Log weight')}</Button>
          </div>
          <div className="home-weight-meta">
            <span>{fmtDate(bw.d, true)}</span>
            {S.targetW ? <span>{t('Target')}: {fmtNum(S.targetW)} {S.unit}</span> : <button onClick={goalSheet}>{t('Set a goal')}</button>}
          </div>
          {S.targetW && <div className="home-weight-progress"><span style={{ width: weightProgress + '%' }} /></div>}
          <div className="home-weight-chart"><LineChart points={bwPoints} h={112} unit={S.unit} goal={S.targetW} axes={false} /></div>
          <div className="home-weight-foot"><span>{delta == null || !delta ? t('Keep logging to see your trend') : (delta < 0 ? t('Down') : t('Up')) + ' ' + fmtNum(Math.abs(delta)) + ' ' + S.unit + ' ' + t('since last entry')}</span><button onClick={() => nav('/stats')}>{t('See progress')} <Icon name="arrowUpRight" /></button></div>
        </> : <div className="home-weight-empty"><p>{t('No weigh-ins yet. Log your weight to start the curve.')}</p><Button size="sm" icon="plus" onClick={() => bwSheet()}>{t('Log first weight')}</Button></div>}
      </div>}
    </section>

    <div className="home-quick-grid">
      <button className="home-quick-card" onClick={() => nav('/progress-photos')}><span className="home-quick-icon"><Icon name="image" /></span><strong>{t('Progress photos')}</strong><small>{t('Compare your changes')}</small><Icon name="chevronRight" /></button>
      <button className="home-quick-card" onClick={() => nav('/library')}><span className="home-quick-icon"><Icon name="dumbbell" /></span><strong>{t('Exercise library')}</strong><small>{t('Find your next movement')}</small><Icon name="chevronRight" /></button>
    </div>

    <section className="home-streak-card" onClick={() => calendarSheet()} {...tappable(() => calendarSheet())}>
      <span className="home-streak-icon"><Icon name="flame" /></span>
      <div><strong>{t('{0} week streak', streakWeeks(S))}</strong><small>{doneThisWeek} {t('workouts this week')} · {tn('{0} workout total', '{0} workouts total', S.workouts.length)}</small></div>
      <Icon name="chevronRight" />
    </section>

    {S.checkIn !== false && <button className="home-checkin-card" onClick={() => nav('/checkin')}>
      <Icon name="qr" /><span><strong>{t('Gym check-in')}</strong><small>{t('Your membership cards')}</small></span><Icon name="chevronRight" />
    </button>}
  </main>
}
