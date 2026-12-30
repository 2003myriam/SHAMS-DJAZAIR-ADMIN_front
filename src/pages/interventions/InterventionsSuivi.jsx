// « À traiter » : ce qui attend une action sur les interventions, selon le rôle.
// - Admin : urgences à valider, à reprogrammer, rapports attendus (relancer), rapports à envoyer au client
// - Commercial : ses urgences en attente de l'admin, à reprogrammer, rapports attendus (relancer), rapports reçus
// - Ingénieur : ses rapports attendus
// Les sections vides ne s'affichent pas (vue calme : pas de tableau rempli de zéros).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { BellRing, CalendarClock, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { useAuthStore } from '@/stores/auth-store'
import { API, authHeaders } from '../demandes/pipeline'
import { CATEGORIES, categoryLabel, formatSlot, personName } from './interventions'
import { InterventionStatus } from './components/InterventionStatus'
import '../products/Produits.css'
import './Interventions.css'

const OFFICE = ['admin', 'sales_manager', 'sales']

// sections visibles selon le rôle : view (filtre serveur), titre, explication
const sectionsFor = (role) => {
  const admin = role === 'admin'
  if (!OFFICE.includes(role)) {
    return [{ key: 'late', view: 'report_late', mine: true, title: 'Mes rapports attendus', hint: "La fin prévue est passée : ouvrez l'intervention pour la marquer accomplie, puis la clôturer avec le rapport." }]
  }
  return [
    { key: 'pending', view: 'pending_validation', title: admin ? 'Urgences à valider' : "Urgences en attente de l'admin", hint: admin ? "Ouvrez l'intervention pour valider ou refuser." : "L'admin décide si elles passent avant les interventions déjà prévues." },
    { key: 'reschedule', view: 'to_reschedule', title: 'À reprogrammer', hint: 'Remplacées par une urgence ou urgence refusée : choisissez un nouveau créneau.' },
    { key: 'late', view: 'report_late', title: 'Rapports attendus', hint: "La fin prévue est passée et l'ingénieur n'a pas encore envoyé son rapport.", remind: true },
    { key: 'toSend', view: 'reports_to_send', title: admin ? 'Rapports à envoyer au client' : 'Rapports reçus, pas encore envoyés au client', hint: admin ? 'Envoyez le rapport au client puis marquez-le comme envoyé.' : "L'admin envoie le rapport au client.", markSent: admin },
  ]
}

function Row({ i, children }) {
  const color = CATEGORIES.find((c) => c.key === i.category)?.color
  const lastReminder = i.reminders?.length ? i.reminders[i.reminders.length - 1].at : null
  return (
    <div className="suivi-row" style={{ borderLeftColor: color }}>
      <Link to={`/interventions/${i._id}`} className="suivi-row__main">
        <span className="suivi-row__top">
          <span className="intervention-card__number">{i.number}</span>
          <InterventionStatus status={i.status} />
          {i.urgent && <span className="intervention-urgent-badge">Urgente</span>}
        </span>
        <span className="intervention-card__title">{categoryLabel(i)} · {i.clientId?.fullName}</span>
        <span className="intervention-card__line"><CalendarClock /> {formatSlot(i.start, i.end)} · {(i.engineers || []).map(personName).join(', ')}</span>
        {lastReminder && (
          <span className="intervention-card__line">Dernière relance : {new Date(lastReminder).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
        )}
      </Link>
      <div className="suivi-row__actions">{children}</div>
    </div>
  )
}

function InterventionsSuivi() {
  const role = useAuthStore((s) => s.auth.user?.role)
  const sections = sectionsFor(role)
  const [data, setData] = useState(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(null)

  const sectionsKey = sections.map((s) => `${s.key}:${s.view}:${s.mine ? 1 : 0}`).join('|')
  useEffect(() => {
    const list = sectionsKey.split('|').map((x) => {
      const [key, view, mine] = x.split(':')
      return { key, view, mine: mine === '1' }
    })
    Promise.all(list.map((s) =>
      axios.get(`${API}/interventions`, { headers: authHeaders(), params: { view: s.view, limit: 200, ...(s.mine ? { engineer: 'me' } : {}) } })
        .then((res) => [s.key, res.data.data || []])
        .catch(() => [s.key, []])
    )).then((entries) => setData(Object.fromEntries(entries)))
  }, [sectionsKey, version])

  const post = async (i, path, body, success) => {
    setBusy(`${i._id}:${path}`)
    try {
      await axios.post(`${API}/interventions/${i._id}/${path}`, body, { headers: authHeaders() })
      toast.success(success)
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action impossible.')
    } finally {
      setBusy(null)
    }
  }

  const total = data ? sections.reduce((n, s) => n + (data[s.key]?.length || 0), 0) : 0

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Interventions à traiter</h1>
            <p className="produits__subtitle">Ce qui attend une action de votre part ou de l'équipe.</p>
          </div>
        </div>

        {data === null && <p className="text-sm text-muted-foreground">Chargement...</p>}
        {data !== null && total === 0 && <p className="intervention-empty">Rien à traiter pour le moment.</p>}

        {data !== null && sections.filter((s) => data[s.key]?.length).map((s) => (
          <section key={s.key} className="suivi-section">
            <h2 className="intervention-section-title">{s.title} ({data[s.key].length})</h2>
            <p className="intervention-hint mb-2">{s.hint}</p>
            <div className="grid gap-2">
              {data[s.key].map((i) => (
                <Row key={i._id} i={i}>
                  {s.remind && (
                    <Button size="sm" variant="outline" disabled={busy === `${i._id}:remind`} onClick={() => post(i, 'remind', {}, `Relance envoyée pour ${i.number}`)}>
                      <BellRing /> Relancer
                    </Button>
                  )}
                  {s.markSent && (
                    <Button size="sm" disabled={busy === `${i._id}:report-sent`} onClick={() => post(i, 'report-sent', { sent: true }, `Rapport ${i.number} marqué comme envoyé`)}>
                      <Send /> Envoyé au client
                    </Button>
                  )}
                  {!s.remind && !s.markSent && (
                    <Button size="sm" variant="outline" asChild><Link to={`/interventions/${i._id}`}>Ouvrir</Link></Button>
                  )}
                </Row>
              ))}
            </div>
          </section>
        ))}
      </Main>
    </>
  )
}

export default InterventionsSuivi
