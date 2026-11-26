import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bicycle, BookOpen, Brain, Check, Drop, Globe, Moon, PersonSimpleWalk,
  Plus, Trash, X,
} from '@phosphor-icons/react'
import { useI18n } from './i18n.ts'

const SAVE_KEY = 'habitly-habits'
const LANG_KEY = 'habitly-lang'
const SEEDED_KEY = 'habitly-seeded'

type Habit = {
  id: string
  name: string
  icon: string
  color: string
  target: number
  goal: string
  days: Record<string, boolean>
  demo: boolean
}

const ICONS = ['water', 'reading', 'exercise', 'sleep', 'meditate', 'walk'] as const
const COLORS = ['#6D28D9', '#0F766E', '#B45309', '#1D4ED8', '#BE123C', '#15803D']

function iconFor(name: string, size = 20) {
  switch (name) {
    case 'water': return <Drop size={size} weight="fill" />
    case 'reading': return <BookOpen size={size} weight="fill" />
    case 'exercise': return <Bicycle size={size} weight="fill" />
    case 'sleep': return <Moon size={size} weight="fill" />
    case 'meditate': return <Brain size={size} weight="fill" />
    default: return <PersonSimpleWalk size={size} weight="fill" />
  }
}

function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function lastNDays(n: number): Date[] {
  const out: Date[] = []
  const today = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    out.push(d)
  }
  return out
}

function streakOf(h: Habit): number {
  let streak = 0
  const d = new Date()
  if (!h.days[dayKey(d)]) d.setDate(d.getDate() - 1)
  while (h.days[dayKey(d)]) {
    streak += 1
    d.setDate(d.getDate() - 1)
  }
  return streak
}

function bestStreakOf(h: Habit): number {
  const keys = Object.keys(h.days).filter((k) => h.days[k]).sort()
  let best = 0
  let run = 0
  let prev: Date | null = null
  for (const k of keys) {
    const d = new Date(`${k}T00:00:00`)
    if (prev && d.getTime() - prev.getTime() === 86400000) run += 1
    else run = 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

function seedDemo(): Habit[] {
  const now = new Date()
  const mk = (id: string, name: string, icon: string, color: string, target: number, goal: string, pattern: number[]): Habit => {
    const days: Record<string, boolean> = {}
    for (let i = 0; i < 14; i++) {
      const d = new Date(now)
      d.setDate(now.getDate() - i)
      days[dayKey(d)] = pattern[i % pattern.length] === 1
    }
    return { id, name, icon, color, target, goal, days, demo: true }
  }
  return [
    mk('demo-water', 'Drink 2 litres of water', 'water', '#1D4ED8', 7, 'Keep a bottle on the desk', [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]),
    mk('demo-read', 'Read 10 pages', 'reading', '#B45309', 5, 'Before bed, no phone', [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 0]),
    mk('demo-walk', 'Walk 30 minutes', 'walk', '#15803D', 4, 'After lunch', [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1]),
  ]
}

function Tagline({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold: 0.4 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <p ref={ref} className="heading-3 mx-auto max-w-2xl text-center text-[#181818]">
      {text.split(' ').map((w, i) => (
        <span key={i} className="inline-block transition-opacity duration-500" style={{ transitionTimingFunction: 'cubic-bezier(0.22,1,0.36,1)', transitionDelay: `${i * 70}ms`, opacity: visible ? 1 : 0.3 }}>
          {w}&nbsp;
        </span>
      ))}
    </p>
  )
}

function Ring({ value, color, size = 72 }: { value: number; color: string; size?: number }) {
  const r = (size - 12) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, value))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(pct * 100)}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e5e5" strokeWidth={8} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={8}
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.22,1,0.36,1)' }}
      />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" fontSize={16} fontWeight={600} fill="#181818">
        {Math.round(pct * 100)}%
      </text>
    </svg>
  )
}

export default function App() {
  const { lang, setLang, t } = useI18n(LANG_KEY)
  const [habits, setHabits] = useState<Habit[]>(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY)
      if (raw) return JSON.parse(raw) as Habit[]
      const seeded = seedDemo()
      localStorage.setItem(SAVE_KEY, JSON.stringify(seeded))
      localStorage.setItem(SEEDED_KEY, '1')
      return seeded
    } catch {
      return seedDemo()
    }
  })
  const [name, setName] = useState('')
  const [icon, setIcon] = useState<string>('water')
  const [color, setColor] = useState(COLORS[0])
  const [target, setTarget] = useState(5)
  const [goal, setGoal] = useState('')
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all')
  const [confirmDelete, setConfirmDelete] = useState('')

  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(habits)) } catch { /* ignore */ }
  }, [habits])

  const todayKey = dayKey(new Date())
  const week = useMemo(() => lastNDays(7), [])
  const last14 = useMemo(() => lastNDays(14), [])

  const toggleDay = (id: string, key: string) => {
    setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, days: { ...h.days, [key]: !h.days[key] } } : h)))
  }

  const addHabit = () => {
    if (!name.trim()) { setError(t('habitNameRequired')); return }
    setError('')
    setHabits((prev) => [
      ...prev,
      { id: `habit-${Date.now()}`, name: name.trim(), icon, color, target, goal: goal.trim(), days: {}, demo: false },
    ])
    setName('')
    setGoal('')
  }

  const clearDemo = () => setHabits((prev) => prev.filter((h) => !h.demo))
  const loadDemo = () => setHabits((prev) => [...prev.filter((h) => !h.demo), ...seedDemo()])

  const filtered = habits.filter((h) => {
    if (filter === 'done') return !!h.days[todayKey]
    if (filter === 'active') return !h.days[todayKey]
    return true
  })

  const doneToday = habits.filter((h) => h.days[todayKey]).length
  const weekDone = habits.reduce((sum, h) => sum + week.filter((d) => h.days[dayKey(d)]).length, 0)
  const weekTotal = habits.length * 7
  const weekRate = weekTotal > 0 ? weekDone / weekTotal : 0
  const hasDemo = habits.some((h) => h.demo)

  const chartData = last14.map((d) => {
    const k = dayKey(d)
    const done = habits.filter((h) => h.days[k]).length
    return { key: k, label: d.toLocaleDateString(lang === 'ar' ? 'ar' : 'en', { weekday: 'short' }), pct: habits.length > 0 ? done / habits.length : 0 }
  })

  const inputCls = 'w-full rounded-xl border border-[#d4d4d4] bg-white px-4 py-3 text-base text-[#181818] outline-none focus:border-[#BE123C]'
  const labelCls = 'mb-2 block text-sm font-semibold text-[#181818]'

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#181818]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold">
        {t('skipToContent')}
      </a>
      <header className="sticky top-4 z-20 mx-auto flex max-w-6xl items-center justify-between rounded-2xl border border-[#e5e5e5] bg-white/90 px-4 py-3 shadow-sm backdrop-blur sm:px-6">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#BE123C] text-white">
            <Check size={20} weight="bold" />
          </span>
          <span className="text-xl font-semibold">{t('appName')}</span>
        </div>
        <div className="flex items-center gap-2" role="group" aria-label={t('language')}>
          <Globe size={18} className="text-[#666666]" />
          <button type="button" onClick={() => setLang('en')} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-300 ${lang === 'en' ? 'bg-[#BE123C] text-white' : 'bg-[#f5f5f5] text-[#181818]'}`}>{t('english')}</button>
          <button type="button" onClick={() => setLang('ar')} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-300 ${lang === 'ar' ? 'bg-[#BE123C] text-white' : 'bg-[#f5f5f5] text-[#181818]'}`}>{t('arabic')}</button>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="py-16 text-center sm:py-24">
          <p className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full bg-[#FFE4E6] px-4 py-2 text-xs font-semibold text-[#BE123C]">
            <Check size={14} weight="bold" /> {t('demoNote')}
          </p>
          <h1 className="hero-gradient heading-1 mx-auto max-w-2xl">{t('heroTitle')}</h1>
          <p className="body-3 mx-auto mt-4 max-w-2xl text-[#525252]">{t('heroSub')}</p>
        </section>

        <section className="pb-16"><Tagline text={t('tagline')} /></section>

        <section className="pb-16" aria-label={t('stats')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6">
              <p className="caption-4 mb-2 text-[#666666]">{t('totalHabits')}</p>
              <p className="heading-3">{habits.length}</p>
            </div>
            <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6">
              <p className="caption-4 mb-2 text-[#666666]">{t('doneToday')}</p>
              <p className="heading-3">{doneToday} / {habits.length}</p>
            </div>
            <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6">
              <p className="caption-4 mb-2 text-[#666666]">{t('completionRate')}</p>
              <p className="heading-3">{Math.round(weekRate * 100)}%</p>
            </div>
            <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6">
              <p className="caption-4 mb-2 text-[#666666]">{t('bestStreak')}</p>
              <p className="heading-3">{habits.reduce((m, h) => Math.max(m, bestStreakOf(h)), 0)} {t('days')}</p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-[#e5e5e5] bg-white p-6">
            <h2 className="heading-6 mb-4">{t('last14Days')}</h2>
            {habits.length === 0 ? (
              <p className="body-3 text-[#525252]">{t('demoNote')}</p>
            ) : (
              <div className="flex h-32 items-end gap-2" role="img" aria-label={t('last14Days')}>
                {chartData.map((d) => (
                  <div key={d.key} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-24 w-full items-end">
                      <div
                        className="w-full rounded-t-lg transition-all duration-500"
                        style={{ height: `${Math.max(4, d.pct * 100)}%`, backgroundColor: '#BE123C', transitionTimingFunction: 'cubic-bezier(0.22,1,0.36,1)' }}
                      />
                    </div>
                    <span className="text-xs text-[#666666]">{d.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="grid gap-6 pb-16 lg:grid-cols-5" aria-label={t('yourHabits')}>
          <form className="h-fit rounded-2xl border border-[#e5e5e5] bg-white p-6 lg:col-span-2" onSubmit={(e) => { e.preventDefault(); addHabit() }}>
            <h2 className="heading-6 mb-6">{t('addHabit')}</h2>
            <div className="mb-4">
              <label htmlFor="habitName" className={labelCls}>{t('habitName')}</label>
              <input id="habitName" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('habitNamePlaceholder')} className={inputCls} />
              {error && <p className="mt-2 text-sm font-medium text-[#B91C1C]" role="alert">{error}</p>}
            </div>
            <fieldset className="mb-4">
              <legend className={labelCls}>{t('icon')}</legend>
              <div className="flex flex-wrap gap-2">
                {ICONS.map((ic) => (
                  <button key={ic} type="button" aria-pressed={icon === ic} aria-label={t(`icon${ic[0].toUpperCase()}${ic.slice(1)}`)} onClick={() => setIcon(ic)} className={`flex h-12 w-12 items-center justify-center rounded-xl border transition-colors duration-300 ${icon === ic ? 'border-[#BE123C] bg-[#FFE4E6] text-[#BE123C]' : 'border-[#d4d4d4] bg-white text-[#525252]'}`}>
                    {iconFor(ic, 22)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="mb-4">
              <legend className={labelCls}>{t('color')}</legend>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" aria-pressed={color === c} aria-label={c} onClick={() => setColor(c)} className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-300 ${color === c ? 'ring-2 ring-[#181818] ring-offset-2' : ''}`} style={{ backgroundColor: c }}>
                    {color === c && <Check size={16} weight="bold" className="text-white" />}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mb-4">
              <label htmlFor="target" className={labelCls}>{t('targetDays')}</label>
              <select id="target" value={target} onChange={(e) => setTarget(Number(e.target.value))} className={inputCls}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} {t('days')}</option>)}
              </select>
            </div>
            <div className="mb-6">
              <label htmlFor="goal" className={labelCls}>{t('goal')}</label>
              <input id="goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder={t('goalPlaceholder')} className={inputCls} />
            </div>
            <button type="submit" className="button-md flex w-full items-center justify-center gap-2 rounded-xl bg-[#BE123C] px-3 py-2 text-white transition-colors duration-300 hover:bg-[#9F1239]">
              <Plus size={18} weight="bold" /> {t('add')}
            </button>
            {hasDemo ? (
              <button type="button" onClick={clearDemo} className="mt-2 w-full rounded-xl bg-[#f5f5f5] px-3 py-2 text-sm font-semibold transition-colors duration-300">{t('clearDemo')}</button>
            ) : (
              <button type="button" onClick={loadDemo} className="mt-2 w-full rounded-xl bg-[#f5f5f5] px-3 py-2 text-sm font-semibold transition-colors duration-300">{t('loadDemo')}</button>
            )}
          </form>

          <div className="lg:col-span-3">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <h2 className="heading-5">{t('yourHabits')} ({habits.length})</h2>
              <div className="flex gap-2" role="group" aria-label={t('yourHabits')}>
                {(['all', 'active', 'done'] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-300 ${filter === f ? 'bg-[#BE123C] text-white' : 'border border-[#d4d4d4] bg-white text-[#181818]'}`}>
                    {t(`filter${f[0].toUpperCase()}${f.slice(1)}`)}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#d4d4d4] bg-white p-12 text-center">
                <Check size={40} className="mb-4 text-[#BE123C]" />
                <p className="body-3 text-[#525252]">{t('notDone')}</p>
              </div>
            ) : (
              <ul className="space-y-4">
                {filtered.map((h) => {
                  const weekDoneCount = week.filter((d) => h.days[dayKey(d)]).length
                  const progress = h.target > 0 ? weekDoneCount / h.target : 0
                  return (
                    <li key={h.id} className="rise-in rounded-2xl border border-[#e5e5e5] bg-white p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: h.color }}>
                            {iconFor(h.icon, 24)}
                          </span>
                          <div>
                            <h3 className="title-1 flex flex-wrap items-center gap-2">
                              {h.name}
                              {h.demo && <span className="rounded-full bg-[#FFE4E6] px-2 py-1 text-xs font-semibold text-[#BE123C]">{t('demoData')}</span>}
                            </h3>
                            {h.goal && <p className="body-6 mt-1 text-[#525252]">{h.goal}</p>}
                            <p className="caption-4 mt-1 text-[#666666]">
                              {t('currentStreak')}: {streakOf(h)} · {t('bestStreak')}: {bestStreakOf(h)}
                            </p>
                          </div>
                        </div>
                        <Ring value={progress} color={h.color} />
                      </div>

                      <div className="mt-4">
                        <p className="mb-2 text-sm font-semibold">{t('weekView')}</p>
                        <div className="grid grid-cols-7 gap-2">
                          {week.map((d) => {
                            const k = dayKey(d)
                            const done = !!h.days[k]
                            const isToday = k === todayKey
                            return (
                              <button
                                key={k}
                                type="button"
                                aria-pressed={done}
                                aria-label={`${d.toLocaleDateString(lang === 'ar' ? 'ar' : 'en', { weekday: 'long', day: 'numeric', month: 'short' })}: ${done ? t('doneToday') : t('notDone')}`}
                                onClick={() => toggleDay(h.id, k)}
                                className={`flex flex-col items-center rounded-xl border px-1 py-2 transition-colors duration-300 ${done ? 'text-white' : 'border-[#d4d4d4] bg-white text-[#181818]'} ${isToday && !done ? 'border-[#BE123C]' : ''}`}
                                style={done ? { backgroundColor: h.color, borderColor: h.color } : undefined}
                              >
                                <span className="text-xs font-semibold">{d.toLocaleDateString(lang === 'ar' ? 'ar' : 'en', { weekday: 'short' })}</span>
                                <span className="text-sm font-semibold">{d.getDate()}</span>
                                {done && <Check size={14} weight="bold" />}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#e5e5e5] pt-4">
                        <button
                          type="button"
                          onClick={() => toggleDay(h.id, todayKey)}
                          className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors duration-300 ${h.days[todayKey] ? 'bg-[#FFE4E6] text-[#BE123C]' : 'bg-[#BE123C] text-white'}`}
                        >
                          {h.days[todayKey] ? t('markUndone') : t('markDone')}
                        </button>
                        <span className="text-sm text-[#666666]">
                          {t('weeklyProgress')}: {weekDoneCount} / {h.target} {t('days')}
                        </span>
                        {confirmDelete === h.id ? (
                          <span className="ms-auto flex gap-2">
                            <button type="button" onClick={() => { setHabits((prev) => prev.filter((x) => x.id !== h.id)); setConfirmDelete('') }} className="rounded-xl bg-[#B91C1C] px-3 py-2 text-sm font-semibold text-white">{t('deleteHabit')}</button>
                            <button type="button" onClick={() => setConfirmDelete('')} className="rounded-xl bg-[#f5f5f5] px-3 py-2 text-sm font-semibold"><X size={16} /></button>
                          </span>
                        ) : (
                          <button type="button" aria-label={t('deleteHabit')} onClick={() => setConfirmDelete(h.id)} className="ms-auto rounded-xl p-2 text-[#666666] transition-colors duration-300 hover:bg-[#f5f5f5]">
                            <Trash size={16} />
                          </button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="pb-16" aria-label={t('howTitle')}>
          <h2 className="heading-5 mb-6 text-center">{t('howTitle')}</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-2xl border border-[#e5e5e5] bg-white p-6">
                <span className="mb-4 flex h-8 w-8 items-center justify-center rounded-full bg-[#BE123C] text-sm font-semibold text-white">{n}</span>
                <h3 className="title-2 mb-2">{t(`howStep${n}Title`)}</h3>
                <p className="body-6 text-[#525252]">{t(`howStep${n}Body`)}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e5e5e5] bg-white py-8">
        <p className="caption-5 mx-auto max-w-6xl px-4 text-center text-[#666666] sm:px-6">{t('footerNote')}</p>
      </footer>
    </div>
  )
}
