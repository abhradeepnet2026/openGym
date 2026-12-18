import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { lastBW } from '../lib/history.js'
import { fmtNum, uid } from '../lib/format.js'
import { bwSheet, measurementLogSheet, confirmSheet } from '../sheets.jsx'
import { Button, NumberField } from '../components/ui.jsx'
import Icon from '../components/Icon.jsx'
import { StudioEyebrow, StudioProgress, StudioSurface, StudioSectionHeading } from '../components/StudioUI.jsx'

const DEFAULTS = { startWeight: 86, targetMin: 78, targetMax: 81, calories: 2000, protein: 160, days: 3 }
const readGoals = S => ({ ...DEFAULTS, ...(S.transformationGoals || {}) })
const saveGoals = goals => useStore.getState().update(s => { s.transformationGoals = goals })

function Metric({ label, value, unit, hint }) {
  return <div className="card" style={{ margin: 0, minWidth: 0 }}>
    <div className="small muted">{label}</div>
    <div style={{ fontSize: 25, fontWeight: 650, letterSpacing: '-.04em', marginTop: 5 }}>{value}{unit && <span className="muted" style={{ fontSize: 13, marginLeft: 4 }}>{unit}</span>}</div>
    {hint && <div className="small muted" style={{ marginTop: 4 }}>{hint}</div>}
  </main>
}

function GoalEditor({ goals, close }) {
  const [draft, setDraft] = useState(goals)
  const fields = [
    ['startWeight', 'Starting weight (kg)'],
    ['targetMin', 'Target range — lower (kg)'],
    ['targetMax', 'Target range — upper (kg)'],
    ['calories', 'Daily calorie target (kcal)'],
    ['protein', 'Daily protein target (g)'],
    ['days', 'Training days per week'],
  ]
  const save = () => {
    if (!(draft.startWeight > 0 && draft.targetMin > 0 && draft.targetMax >= draft.targetMin && draft.calories >= 1000 && draft.protein >= 1 && draft.days >= 1 && draft.days <= 7)) {
      useUI.getState().toast('Check the values and try again.')
      return
    }
    saveGoals(Object.fromEntries(fields.map(([key]) => [key, Number(draft[key])])))
    close()
    useUI.getState().toast('Transformation targets saved')
  }
  return <div>
    <h3>Transformation targets</h3>
    <div className="muted small" style={{ margin: '8px 0 14px' }}>These are editable starting targets, not medical or body-composition measurements.</div>
    {fields.map(([key, label]) => <label key={key} style={{ display: 'block', marginBottom: 12 }}>
      <span className="small muted" style={{ display: 'block', marginBottom: 5 }}>{label}</span>
      <NumberField value={draft[key]} onChange={v => setDraft(d => ({ ...d, [key]: v }))} />
    </label>)}
    <Button variant="primary" onClick={save}>Save targets</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" onClick={close}>Cancel</Button>
  </div>
}


const HOME_ROUTINES = [
  { name: 'Upper A · Home Dumbbells', emoji: 'arm', exercises: [
    ['2393', 4, 12], ['2982', 3, 12], ['0334', 3, 15], ['2487', 3, 15], ['0294', 3, 12], ['1771', 2, 12],
  ] },
  { name: 'Lower + Core · Home', emoji: 'legs', exercises: [
    ['2290', 3, 10], ['1459', 4, 12], ['1760', 3, 15], ['3335', 3, 15], ['1178', 3, 15], ['0872', 3, 15],
  ] },
  { name: 'Upper B · Home Dumbbells', emoji: 'arm', exercises: [
    ['2921', 3, 8], ['5093', 3, 12], ['2393', 3, 15], ['0334', 3, 15], ['0298', 3, 12], ['2487', 2, 15],
  ] },
]
const HOME_DAYS = [1, 3, 5]

function installHomeProgram() {
  const state = useStore.getState().S
  const taken = HOME_DAYS.some(day => [].concat(state.week?.[day] || []).some(id => state.routines.some(r => r.id === id)))
  const apply = () => {
    useStore.getState().update(s => {
      const ids = HOME_ROUTINES.map(def => {
        const exerciseIds = def.exercises.map(([id]) => id)
        const existing = s.routines.find(r => r.name === def.name && r.ex?.length === exerciseIds.length && r.ex.every((e, i) => e.id === exerciseIds[i]))
        if (existing) return existing.id
        const routine = { id: uid(), name: def.name, emoji: def.emoji, ex: def.exercises.map(([id, sets, reps]) => ({ id, sets, reps, weight: 0 })) }
        s.routines.push(routine)
        return routine.id
      })
      HOME_DAYS.forEach((day, i) => { s.week[day] = [ids[i]] })
    })
    useUI.getState().toast('Your 3-day home program is in Plan')
  }
  if (taken) {
    confirmSheet({
      title: 'Add your 3-day home program?',
      message: 'Your existing routines will stay saved. Monday, Wednesday and Friday assignments will be replaced by this program.',
      confirmText: 'Add program',
      onConfirm: apply,
    })
  } else apply()
}

export default function Transformation() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const goals = readGoals(S)
  const current = lastBW(S)
  const weight = current?.w ?? null
  const remaining = weight == null ? null : Math.max(0, weight - goals.targetMax)
  const progress = weight == null ? 0 : Math.max(0, Math.min(100, ((goals.startWeight - weight) / Math.max(1, goals.startWeight - goals.targetMax)) * 100))
  const recentWorkouts = useMemo(() => (S.workouts || []).filter(w => w.d >= new Date(Date.now() - 7 * 86400000).toISOString().slice(0,10)).length, [S.workouts])
  const unit = S.unit || 'kg'

  return <main className="narrow transformation-redesign">
    <header className="hdr transformation-header">
      <div><StudioEyebrow>YOUR PERSONAL PROGRAM</StudioEyebrow><h1>Transformation</h1><div className="sub">Lean, strong, athletic — measured over time.</div></div>
      <button className="iconbtn" onClick={() => useUI.getState().openSheet(close => <GoalEditor goals={goals} close={close} />)} aria-label="Edit targets"><Icon name="gear" /></button>
    </header>

    <StudioSurface className="transformation-hero">
      <div className="row between" style={{ marginBottom: 12 }}>
        <div><div className="small muted">CURRENT WEIGHT</div><div className="big">{weight == null ? '—' : fmtNum(weight)} <span className="muted" style={{ fontSize: 15 }}>{unit}</span></div></div>
        <div style={{ textAlign: 'right' }}><div className="small muted">TARGET RANGE</div><div style={{ fontSize: 20, fontWeight: 650 }}>{goals.targetMin}–{goals.targetMax} kg</div></div>
      </div>
      <StudioProgress value={progress} label="Transformation progress" />
      <div className="row between small muted" style={{ marginTop: 7 }}><span>Starting point: {goals.startWeight} kg</span><span>{Math.round(progress)}% of range progress</span></div>
      {weight != null && <div className="small muted" style={{ marginTop: 8 }}>{remaining === 0 ? 'You are within or below your target range.' : fmtNum(remaining) + ' ' + unit + ' to the upper end of your target range.'}</div>}
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button size="sm" variant="primary" icon="plus" onClick={() => bwSheet()}>Log weight</Button>
        <Button size="sm" icon="ruler" onClick={() => measurementLogSheet()}>Measurements</Button>
      </div>
    </StudioSurface>

    <section className="transformation-metrics">
      <StudioSectionHeading eyebrow="YOUR DAILY TARGETS" title="The numbers" />
    <div className="grid2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      <Metric label="Daily calories" value={goals.calories.toLocaleString()} unit="kcal" hint="Initial estimate" />
      <Metric label="Daily protein" value={goals.protein} unit="g" hint="Muscle retention support" />
      <Metric label="Training target" value={goals.days} unit="days/week" hint="Home dumbbell training" />
      <Metric label="Workouts this week" value={recentWorkouts} hint="From your workout log" />
    </div>
    </section>

    <StudioSurface className="transformation-plan">
      <div className="row between"><h2 style={{ margin: 0 }}>Training plan</h2><span className="tag acc">3 days / week</span></div>
      <div className="muted small" style={{ margin: '7px 0 12px' }}>Built around two 5–10 kg dumbbells and bodyweight. Start with controlled reps and finish most sets with 1–3 good reps left.</div>
      {[
        ['MON · UPPER A', 'One-arm dumbbell row · floor press · lateral raise · push-ups · reverse fly · curls'],
        ['WED · LOWER + CORE', 'Bulgarian split squat · dumbbell Romanian deadlift · goblet squat · glute bridge · calf raise · plank'],
        ['FRI · UPPER B', 'One-arm row · pike push-up · floor press · lateral raise · hammer curl · overhead triceps extension'],
      ].map(([day, exercises]) => <div key={day} style={{ padding: '11px 0', borderTop: '1px solid var(--sep)' }}>
        <div className="small" style={{ fontWeight: 650, color: 'var(--acc)' }}>{day}</div>
        <div className="small" style={{ lineHeight: 1.5, marginTop: 4 }}>{exercises}</div>
      </div>)}
      <Button block variant="primary" onClick={installHomeProgram}>Add this 3-day program to my Plan</Button>
      <div style={{ height: 8 }} />
      <Button block variant="tinted" onClick={() => nav('/plan')}>Open workout planner <Icon name="chevronRight" /></Button>
      <div className="small muted" style={{ marginTop: 9 }}>Uses exercises from the app catalogue. The 5–10 kg dumbbells may require slow reps, single-side work and gradual progression. Existing routines are kept; only occupied Monday, Wednesday or Friday slots are reassigned after confirmation.</div>
    </StudioSurface>

    <StudioSurface className="transformation-tracking">
      <h2 style={{ margin: '0 0 7px' }}>Track your physique</h2>
      <div className="row between" style={{ padding: '9px 0', borderBottom: '1px solid var(--sep)' }}>
        <div><div style={{ fontWeight: 550 }}>Body measurements</div><div className="small muted">Chest, waist, shoulders, arms and more</div></div>
        <Button size="sm" variant="ghost" onClick={() => nav('/measurements')}>Open</Button>
      </div>
      <div className="row between" style={{ padding: '9px 0', borderBottom: '1px solid var(--sep)' }}>
        <div><div style={{ fontWeight: 550 }}>Progress photos</div><div className="small muted">Compare dated photos over time</div></div>
        <Button size="sm" variant="ghost" onClick={() => nav('/progress-photos')}>Open</Button>
      </div>
      <div className="row between" style={{ padding: '9px 0' }}>
        <div><div style={{ fontWeight: 550 }}>Workout history & strength</div><div className="small muted">Review consistency and lifting progress</div></div>
        <Button size="sm" variant="ghost" onClick={() => nav('/stats')}>Open</Button>
      </div>
    </StudioSurface>
    <div className="small muted transformation-disclaimer" style={{ lineHeight: 1.5, padding: '0 4px 12px' }}>Calorie and protein numbers are provisional estimates. Use weekly average weight trends over 2–3 weeks to adjust gradually; daily scale changes are noisy. A target weight is a checkpoint, not a required final physique.</div>
  </main>
}
