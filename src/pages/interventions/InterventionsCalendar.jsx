// Calendrier des interventions (visible par tous) : vue mois / semaine / jour.
// - couleur = catégorie ; repères : urgente (!), en attente de l'admin (pointillés), à reprogrammer (estompée),
//   accomplie ou clôturée (✓), annulée (barrée, seulement si on filtre sur « Annulée »)
// - filtres : ingénieur (« Moi » par défaut pour un ingénieur), catégorie, statut
// - clic sur une intervention : sa fiche ; bouton + sur un jour (commercial / admin) : planifier à cette date
// La vue et la date sont gardées dans l'adresse (?vue=mois&date=2027-01-01) : le bouton retour y ramène.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { ChevronLeft, ChevronRight, MapPin, Plus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { useAuthStore } from '@/stores/auth-store'
import { API, authHeaders } from '../demandes/pipeline'
import { CATEGORIES, STATUS_LABELS, categoryLabel, formatSlot, personName, toDayInput, toTimeInput } from './interventions'
import { InterventionStatus } from './components/InterventionStatus'
import '../products/Produits.css'
import './Interventions.css'

const VIEWS = { mois: 'Mois', semaine: 'Semaine', jour: 'Jour' }
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
// statuts affichés par défaut : tout sauf les annulées
const ACTIVE_STATUSES = 'en_attente_validation,planifiee,en_cours,a_reprogrammer,accomplie,cloturee'

// ---------- dates (heure locale) ----------
const parseDay = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const startOfWeek = (d) => addDays(d, -((d.getDay() + 6) % 7)) // lundi
const sameDay = (a, b) => toDayInput(a) === toDayInput(b)

// jours affichés selon la vue
const visibleDays = (view, ref) => {
  if (view === 'jour') return [ref]
  if (view === 'semaine') return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(ref), i))
  // mois : semaines complètes du lundi au dimanche
  const first = startOfWeek(new Date(ref.getFullYear(), ref.getMonth(), 1))
  const last = new Date(ref.getFullYear(), ref.getMonth() + 1, 0)
  const days = []
  for (let d = first; d <= last || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d)
  return days
}

const title = (view, ref, days) => {
  if (view === 'mois') return ref.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  if (view === 'jour') return ref.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const a = days[0], b = days[6]
  return `${a.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${b.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`
}

// interventions qui touchent ce jour (une intervention sur plusieurs jours apparaît chaque jour)
const onDay = (items, day) => {
  const from = day, to = addDays(day, 1)
  return items.filter((i) => new Date(i.start) < to && new Date(i.end) > from)
}

// ---------- une intervention dans une case ----------
function Chip({ i, day, weekStart, detailed }) {
  const color = CATEGORIES.find((c) => c.key === i.category)?.color || '#64748b'
  const s = new Date(i.start), e = new Date(i.end)
  const startsToday = sameDay(s, day)
  const endsToday = sameDay(e, day)
  // suite d'une intervention sur plusieurs jours : on ne répète le texte qu'en début de semaine
  const continued = !startsToday
  const showText = startsToday || sameDay(day, weekStart) || detailed
  const client = i.clientId
  const cls = [
    'cal-chip',
    continued && 'cal-chip--cont',
    !endsToday && 'cal-chip--more',
    `cal-chip--${i.status}`,
  ].filter(Boolean).join(' ')

  return (
    <Link
      to={`/interventions/${i._id}`}
      className={cls}
      style={{ '--chip': color }}
      title={`${i.number} · ${categoryLabel(i)} · ${client?.fullName || ''}\n${formatSlot(i.start, i.end)}\n${STATUS_LABELS[i.status] || ''}`}
    >
      {showText ? (
        <>
          {i.urgent && <span className="cal-chip__urgent">!</span>}
          {['accomplie', 'cloturee'].includes(i.status) && <span className="cal-chip__done">✓</span>}
          <span className="cal-chip__time">{startsToday ? toTimeInput(s) : '↳'}</span>
          <span className="cal-chip__text">{categoryLabel(i)} · {client?.fullName}</span>
        </>
      ) : (
        <span className="cal-chip__text">&nbsp;</span>
      )}
    </Link>
  )
}

function InterventionsCalendar() {
  const navigate = useNavigate()
  const role = useAuthStore((s) => s.auth.user?.role)
  const canCreate = usePermission('interventions', 'create')
  const [params, setParams] = useSearchParams()

  // sur téléphone, la vue « Jour » par défaut (le mois en 7 colonnes est illisible sur un petit écran)
  const defaultView = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches ? 'jour' : 'mois'
  const view = VIEWS[params.get('vue')] ? params.get('vue') : defaultView
  const ref = parseDay(params.get('date')) || parseDay(toDayInput(new Date()))
  const engineer = params.get('ingenieur') || (role === 'engineer' ? 'me' : 'all')
  const category = params.get('categorie') || 'all'
  const status = params.get('statut') || 'actives'

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => next.set(k, v))
    setParams(next, { replace: true })
  }
  const go = (dir) => {
    if (view === 'mois') update({ date: toDayInput(new Date(ref.getFullYear(), ref.getMonth() + dir, 1)) })
    else update({ date: toDayInput(addDays(ref, view === 'semaine' ? 7 * dir : dir)) })
  }

  const days = visibleDays(view, ref)
  const rangeFrom = days[0]
  const rangeTo = addDays(days[days.length - 1], 1)
  const rangeKey = `${toDayInput(rangeFrom)}|${toDayInput(rangeTo)}`

  // ingénieurs pour le filtre
  const [engineers, setEngineers] = useState([])
  useEffect(() => {
    axios.get(`${API}/interventions/engineers`, { headers: authHeaders() })
      .then((res) => setEngineers(res.data.data || []))
      .catch(() => setEngineers([]))
  }, [])

  // interventions de la période affichée
  const [result, setResult] = useState({ key: '', items: [], error: false })
  const fetchKey = `${rangeKey}|${engineer}|${status}`
  useEffect(() => {
    const [from, to] = rangeKey.split('|').map(parseDay)
    axios
      .get(`${API}/interventions`, {
        headers: authHeaders(),
        params: {
          from: from.toISOString(),
          to: to.toISOString(),
          limit: 1000,
          status: status === 'actives' ? ACTIVE_STATUSES : status,
          ...(engineer !== 'all' ? { engineer } : {}),
        },
      })
      .then((res) => setResult({ key: fetchKey, items: res.data.data || [], error: false }))
      .catch(() => setResult({ key: fetchKey, items: [], error: true }))
  }, [fetchKey, rangeKey, engineer, status])

  const loading = result.key !== fetchKey
  const items = result.items.filter((i) => category === 'all' || i.category === category)
  const usedCategories = CATEGORIES.filter((c) => items.some((i) => i.category === c.key))
  const today = new Date()

  const plan = (day) => navigate(`/interventions/nouvelle?date=${toDayInput(day)}`)
  const openDay = (day) => update({ vue: 'jour', date: toDayInput(day) })

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Calendrier des interventions</h1>
            <p className="produits__subtitle">Cliquez sur une intervention pour ouvrir sa fiche.</p>
          </div>
          {canCreate && (
            <Button asChild>
              <Link to={`/interventions/nouvelle${view === 'jour' ? `?date=${toDayInput(ref)}` : ''}`}><Plus /> Planifier une intervention</Link>
            </Button>
          )}
        </div>

        {/* navigation + vue */}
        <div className="cal-toolbar">
          <div className="cal-nav">
            <Button variant="outline" size="icon" onClick={() => go(-1)} aria-label="Précédent"><ChevronLeft /></Button>
            <Button variant="outline" size="sm" onClick={() => update({ date: toDayInput(new Date()) })}>Aujourd'hui</Button>
            <Button variant="outline" size="icon" onClick={() => go(1)} aria-label="Suivant"><ChevronRight /></Button>
            <h2 className="cal-title">{title(view, ref, days)}</h2>
          </div>
          <div className="cal-views" role="tablist" aria-label="Vue">
            {Object.entries(VIEWS).map(([k, label]) => (
              <Button key={k} size="sm" variant={view === k ? 'default' : 'outline'} onClick={() => update({ vue: k })}>{label}</Button>
            ))}
          </div>
        </div>

        {/* filtres */}
        <div className="cal-filters">
          <Select value={engineer} onValueChange={(v) => update({ ingenieur: v })}>
            <SelectTrigger className="cal-filter" aria-label="Ingénieur"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Tous les ingénieurs</SelectItem>
                {role === 'engineer' && <SelectItem value="me">Moi</SelectItem>}
                {engineers.map((u) => <SelectItem key={u._id} value={u._id}>{personName(u)}</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select value={category} onValueChange={(v) => update({ categorie: v })}>
            <SelectTrigger className="cal-filter" aria-label="Catégorie"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Toutes les catégories</SelectItem>
                {CATEGORIES.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => update({ statut: v })}>
            <SelectTrigger className="cal-filter" aria-label="Statut"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="actives">Tous (sauf annulées)</SelectItem>
                {Object.entries(STATUS_LABELS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
          {loading && <span className="text-xs text-muted-foreground">Chargement...</span>}
        </div>

        {result.error && !loading && <p className="produits__empty">Impossible de charger les interventions.</p>}

        {/* vue jour : liste détaillée */}
        {view === 'jour' && (
          <div className="cal-day">
            {onDay(items, ref).length === 0 && !loading && (
              <p className="intervention-empty">
                Aucune intervention ce jour-là.
                {canCreate && <> <button type="button" className="cal-link" onClick={() => plan(ref)}>Planifier à cette date</button></>}
              </p>
            )}
            {onDay(items, ref).map((i) => {
              const color = CATEGORIES.find((c) => c.key === i.category)?.color
              return (
                <Link key={i._id} to={`/interventions/${i._id}`} className="intervention-card" style={{ borderLeftColor: color }}>
                  <div className="intervention-card__top">
                    <span className="intervention-card__number">{i.number}</span>
                    <InterventionStatus status={i.status} />
                    {i.urgent && <span className="intervention-urgent-badge">Urgente</span>}
                  </div>
                  <p className="intervention-card__title">
                    {categoryLabel(i)} · {i.clientId?.fullName}
                    {i.clientId?.companyId?.name && ` — ${i.clientId.companyId.name}`}
                  </p>
                  <p className="intervention-card__line">{formatSlot(i.start, i.end)}</p>
                  {i.location && <p className="intervention-card__line"><MapPin /> {i.location}</p>}
                  <p className="intervention-card__line"><Users /> {(i.engineers || []).map(personName).join(', ')}</p>
                </Link>
              )
            })}
          </div>
        )}

        {/* vues mois / semaine : grille */}
        {view !== 'jour' && (
          <div className={`cal-grid ${view === 'semaine' ? 'cal-grid--week' : ''}`}>
            {WEEKDAYS.map((d) => <div key={d} className="cal-grid__head">{d}</div>)}
            {days.map((day, idx) => {
              const dayItems = onDay(items, day)
              const outside = view === 'mois' && day.getMonth() !== ref.getMonth()
              const max = view === 'mois' ? 3 : 12
              const weekStart = days[idx - (idx % 7)]
              return (
                <div
                  key={toDayInput(day)}
                  className={`cal-cell ${outside ? 'cal-cell--outside' : ''} ${sameDay(day, today) ? 'cal-cell--today' : ''}`}
                >
                  <div className="cal-cell__top">
                    <button type="button" className="cal-cell__day" onClick={() => openDay(day)} title="Voir la journée">
                      {view === 'semaine' ? day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : day.getDate()}
                    </button>
                    {canCreate && (
                      <button type="button" className="cal-cell__add" onClick={() => plan(day)} aria-label="Planifier ce jour" title="Planifier ce jour">
                        <Plus />
                      </button>
                    )}
                  </div>
                  <div className="cal-cell__items">
                    {dayItems.slice(0, max).map((i) => (
                      <Chip key={i._id} i={i} day={day} weekStart={weekStart} detailed={view === 'semaine'} />
                    ))}
                    {dayItems.length > max && (
                      <button type="button" className="cal-more" onClick={() => openDay(day)}>+ {dayItems.length - max} autre(s)</button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* légende : seulement les catégories présentes */}
        {usedCategories.length > 0 && (
          <div className="cal-legend">
            {usedCategories.map((c) => (
              <span key={c.key} className="cal-legend__item"><span className="intervention-dot" style={{ background: c.color }} />{c.label}</span>
            ))}
            <span className="cal-legend__item"><span className="cal-chip__urgent">!</span>Urgente</span>
            <span className="cal-legend__item"><span className="cal-legend__dashed" />En attente de l'admin</span>
          </div>
        )}
      </Main>
    </>
  )
}

export default InterventionsCalendar
