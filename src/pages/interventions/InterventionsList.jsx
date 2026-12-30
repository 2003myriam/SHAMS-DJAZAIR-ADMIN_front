// Liste des interventions à venir (aujourd'hui + 60 jours).
// Ingénieur : « Mes interventions » (affecté) par défaut. Commercial / admin : « Toute l'équipe » par défaut,
// ou « Planifiées par moi ». Repère « Rapport attendu » quand la fin prévue est passée sans rapport.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { CalendarClock, CalendarDays, MapPin, Plus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { useAuthStore } from '@/stores/auth-store'
import { API, authHeaders } from '../demandes/pipeline'
import { CATEGORIES, categoryLabel, formatSlot, personName, toDayInput } from './interventions'
import { InterventionStatus } from './components/InterventionStatus'
import '../products/Produits.css'
import './Interventions.css'

const DAYS_AHEAD = 60

function InterventionCard({ i }) {
  const color = CATEGORIES.find((c) => c.key === i.category)?.color
  const client = i.clientId
  return (
    <Link to={`/interventions/${i._id}`} className="intervention-card" style={{ borderLeftColor: color }}>
      <div className="intervention-card__top">
        <span className="intervention-card__number">{i.number}</span>
        <InterventionStatus status={i.status} />
        {i.urgent && <span className="intervention-urgent-badge">Urgente</span>}
        {['planifiee', 'en_cours'].includes(i.status) && new Date(i.end) < new Date() && (
          <span className="intervention-late-badge">Rapport attendu</span>
        )}
      </div>
      <p className="intervention-card__title">
        {categoryLabel(i)} · {client?.fullName}
        {client?.companyId?.name && ` — ${client.companyId.name}`}
      </p>
      <p className="intervention-card__line"><CalendarClock /> {formatSlot(i.start, i.end)}</p>
      {i.location && <p className="intervention-card__line"><MapPin /> {i.location}</p>}
      <p className="intervention-card__line"><Users /> {(i.engineers || []).map(personName).join(', ')}</p>
    </Link>
  )
}

function InterventionsList() {
  const role = useAuthStore((s) => s.auth.user?.role)
  const canCreate = usePermission('interventions', 'create')
  const isEngineer = role === 'engineer'
  // "me" = ingénieur : celles où il est affecté ; commercial / admin : celles qu'il a planifiées. "all" = toute l'équipe
  const [scope, setScope] = useState(isEngineer ? 'me' : 'all')
  const [items, setItems] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const from = new Date()
    from.setHours(0, 0, 0, 0)
    const to = new Date(from)
    to.setDate(to.getDate() + DAYS_AHEAD)
    axios
      .get(`${API}/interventions`, {
        headers: authHeaders(),
        params: {
          from: from.toISOString(),
          to: to.toISOString(),
          status: 'en_attente_validation,planifiee,en_cours,a_reprogrammer,accomplie,cloturee',
          ...(scope === 'me' ? (isEngineer ? { engineer: 'me' } : { createdBy: 'me' }) : {}),
        },
      })
      .then((res) => { setItems(res.data.data || []); setError(false) })
      .catch(() => setError(true))
  }, [scope, isEngineer])

  const today = toDayInput(new Date())
  const todayItems = (items || []).filter((i) => toDayInput(new Date(i.start)) <= today && toDayInput(new Date(i.end)) >= today)
  const laterItems = (items || []).filter((i) => toDayInput(new Date(i.start)) > today)

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Interventions à venir</h1>
            <p className="produits__subtitle">Aujourd'hui et les {DAYS_AHEAD} prochains jours.</p>
          </div>
          <div className="produits__toolbar">
            <Button asChild variant="outline">
              <Link to="/interventions/calendrier"><CalendarDays /> Calendrier</Link>
            </Button>
            {canCreate && (
              <Button asChild>
                <Link to="/interventions/nouvelle"><Plus /> Planifier une intervention</Link>
              </Button>
            )}
          </div>
        </div>

        <div className="intervention-scope">
          <Button size="sm" variant={scope === 'me' ? 'default' : 'outline'} onClick={() => setScope('me')}>
            {isEngineer ? 'Mes interventions' : 'Planifiées par moi'}
          </Button>
          <Button size="sm" variant={scope === 'all' ? 'default' : 'outline'} onClick={() => setScope('all')}>
            Toute l'équipe
          </Button>
        </div>

        {error && <p className="produits__empty">Impossible de charger les interventions.</p>}
        {!error && items === null && <p className="text-sm text-muted-foreground">Chargement...</p>}
        {!error && items !== null && (
          <>
            <h2 className="intervention-section-title">Aujourd'hui ({todayItems.length})</h2>
            {todayItems.length === 0
              ? <p className="intervention-empty">Rien de prévu aujourd'hui.</p>
              : <div className="intervention-list">{todayItems.map((i) => <InterventionCard key={i._id} i={i} />)}</div>}

            <h2 className="intervention-section-title">Plus tard ({laterItems.length})</h2>
            {laterItems.length === 0
              ? <p className="intervention-empty">Aucune intervention prévue.</p>
              : <div className="intervention-list">{laterItems.map((i) => <InterventionCard key={i._id} i={i} />)}</div>}
          </>
        )}
      </Main>
    </>
  )
}

export default InterventionsList
