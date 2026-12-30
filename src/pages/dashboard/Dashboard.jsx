// Page d'accueil "/" : « Ma journée ».
// Une seule question : qu'est-ce que je dois faire aujourd'hui ?
// - Ingénieur : ses interventions du jour (sinon la prochaine) + ses rapports à rendre
// - Commercial : ses actions prévues du pipeline + les interventions qu'il a planifiées aujourd'hui + ce qui est à traiter
// - Admin / responsable : urgences, rapports à envoyer, interventions de l'équipe aujourd'hui
// Les blocs vides ne s'affichent pas : quand tout est fait, la page le dit simplement.
// (le catalogue produits reste dans le menu Produits)
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { CalendarClock, CalendarPlus, CheckCircle2, FilePlus2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { useAuthStore } from '@/stores/auth-store'
import { usePermission } from '@/hooks/usePermission'
import { useSearch } from '@/context/search-provider'
import { formatDA } from '@/lib/money'
import { API, authHeaders, clientName, companyName, formatDate, STAGE_LABELS } from '../demandes/pipeline'
import { CATEGORIES, categoryLabel, formatSlot, personName } from '../interventions/interventions'
import { InterventionStatus } from '../interventions/components/InterventionStatus'
import '../products/Produits.css'
import '../interventions/Interventions.css'
import './dashboard.css'

// libellés des compteurs « à traiter » (mêmes rubriques que la page À traiter)
const TODO_LABELS = {
  pending: { admin: 'urgence(s) à valider', other: "urgence(s) en attente de l'admin" },
  reschedule: { admin: 'intervention(s) à reprogrammer' },
  late: { admin: 'rapport(s) attendu(s)', engineer: 'rapport(s) à rendre' },
  toSend: { admin: 'rapport(s) à envoyer au client', other: 'rapport(s) reçu(s), pas encore envoyé(s)' },
}
const todoLabel = (key, role) => {
  const l = TODO_LABELS[key] || {}
  if (role === 'engineer') return l.engineer || l.admin
  if (role === 'admin') return l.admin
  return l.other || l.admin
}

const greeting = () => (new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir')
const todayLabel = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const startOfToday = () => new Date(new Date().setHours(0, 0, 0, 0))

function InterventionRow({ i }) {
  const color = CATEGORIES.find((c) => c.key === i.category)?.color
  return (
    <Link to={`/interventions/${i._id}`} className="suivi-row myday-row" style={{ borderLeftColor: color }}>
      <span className="suivi-row__main">
        <span className="suivi-row__top">
          <span className="intervention-card__number">{i.number}</span>
          <InterventionStatus status={i.status} />
          {i.urgent && <span className="intervention-urgent-badge">Urgente</span>}
        </span>
        <span className="intervention-card__title">{categoryLabel(i)} · {i.clientId?.fullName}{i.clientId?.companyId?.name && ` (${i.clientId.companyId.name})`}</span>
        <span className="intervention-card__line"><CalendarClock /> {formatSlot(i.start, i.end)}{i.location && ` · ${i.location}`}</span>
        {i.engineers?.length > 0 && <span className="intervention-card__line">{i.engineers.map(personName).join(', ')}</span>}
      </span>
    </Link>
  )
}

export function Dashboard() {
  const role = useAuthStore((s) => s.auth.user?.role)
  const canPlan = usePermission('interventions', 'create')
  const canCreateDemande = usePermission('devis', 'create')
  const { setOpen: openSearch } = useSearch()
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    axios.get(`${API}/my-day`, { headers: authHeaders() })
      .then((res) => setData(res.data.data))
      .catch(() => setError(true))
  }, [])

  const todo = data?.todo || { counts: {}, total: 0 }
  const todoEntries = Object.entries(todo.counts || {}).filter(([, n]) => n > 0)
  const today = data?.today || []
  const actions = data?.pipeline?.actions || []
  const alerts = data?.alerts || {}
  const alertCount = (alerts.lateOrders?.length || 0) + (alerts.unansweredPOs?.length || 0) + (alerts.unsignedDocs?.length || 0) + (alerts.interventionsToInvoice?.count || 0)
  // comptable / admin (29/12) : chèques à remettre ou en attente, pièces non déclarées des mois passés
  const fin = data?.finance || {}
  const financeAlerts = [
    fin.cheques?.toDeposit?.count > 0 && { key: 'dep', to: '/tresorerie?onglet=cheques', badge: 'Chèques', text: `${fin.cheques.toDeposit.count} chèque(s) reçu(s) à remettre en banque · ${formatDA(fin.cheques.toDeposit.amount)} DA` },
    fin.cheques?.staleDeposited > 0 && { key: 'stale', to: '/tresorerie?onglet=cheques', badge: 'Chèques', text: `${fin.cheques.staleDeposited} chèque(s) remis depuis plus de ${fin.cheques.staleDays} jours, pas encore encaissé(s) : vérifiez le relevé` },
    fin.undeclared?.count > 0 && { key: 'decl', to: '/factures?declarer=1', badge: 'Déclaration', text: `${fin.undeclared.count} facture(s) ou avoir(s) des mois passés non déclaré(s) · TVA ${formatDA(fin.undeclared.tva)} DA` },
  ].filter(Boolean)
  // RH (29/12) : demandes et arrêts à traiter (RH), arrêts maladie sur des interventions (admin), mes documents (tous)
  const hr = data?.hr || {}
  const hrAlerts = [
    ...(data?.absencesToDecide || []).map((i) => ({ key: `abs-${i._id}`, to: `/interventions/${i._id}`, badge: 'Arrêt maladie', text: `${i.number} : un ingénieur affecté est en arrêt maladie — maintenir ou refuser` })),
    hr.requests > 0 && { key: 'req', to: '/rh?onglet=demandes', badge: 'RH', text: `${hr.requests} demande(s) de document à traiter` },
    hr.toConfirm > 0 && { key: 'sick', to: '/rh?onglet=arrets', badge: 'RH', text: `${hr.toConfirm} arrêt(s) maladie : certificat à recevoir${hr.noCertificate ? ` (${hr.noCertificate} sans certificat déposé)` : ''}` },
    data?.myHr?.newPayslips > 0 && { key: 'slip', to: '/mon-espace-rh', badge: 'Mon espace RH', text: `${data.myHr.newPayslips} nouvelle(s) fiche(s) de paie disponible(s)` },
    data?.myHr?.readyDocs > 0 && { key: 'doc', to: '/mon-espace-rh?onglet=demandes', badge: 'Mon espace RH', text: `${data.myHr.readyDocs} document(s) prêt(s) à télécharger` },
  ].filter(Boolean)
  const nothing = data && !todo.total && !today.length && !actions.length && !alertCount && !financeAlerts.length && !hrAlerts.length && !data?.mission?.length && !data?.missionToSettle

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">{greeting()}</h1>
            <p className="produits__subtitle myday-date">{todayLabel()}</p>
          </div>
          {/* raccourcis : seulement ce que le rôle peut faire */}
          <div className="myday-shortcuts">
            <Button variant="outline" size="sm" onClick={() => openSearch(true)}><Search /> Rechercher <kbd className="myday-kbd">Ctrl K</kbd></Button>
            {canCreateDemande && role !== 'engineer' && (
              <Button variant="outline" size="sm" asChild><Link to="/demandes/nouvelle"><FilePlus2 /> Ajouter une demande</Link></Button>
            )}
            {canPlan && <Button size="sm" asChild><Link to="/interventions/nouvelle"><CalendarPlus /> Planifier</Link></Button>}
          </div>
        </div>

        {data === null && !error && <p className="text-sm text-muted-foreground">Chargement...</p>}
        {error && <p className="intervention-empty">Impossible de charger votre journée. Les menus restent disponibles à gauche.</p>}

        {nothing && (
          <div className="myday-calm">
            <CheckCircle2 />
            <p>Rien d'urgent aujourd'hui.</p>
          </div>
        )}

        {/* ===== à traiter : un résumé d'une ligne, qui ouvre la page ===== */}
        {todoEntries.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">À traiter</h2>
            <Link to="/interventions/a-traiter" className="myday-todo">
              {todoEntries.map(([key, n]) => (
                <span key={key} className="myday-todo__item"><strong>{n}</strong> {todoLabel(key, role)}</span>
              ))}
              <span className="myday-todo__open">Ouvrir →</span>
            </Link>
          </section>
        )}

        {/* ===== pipeline : mes actions prévues aujourd'hui (ou en retard) ===== */}
        {actions.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Mes actions prévues ({actions.length})</h2>
            <div className="grid gap-2">
              {actions.map((d) => (
                <Link key={d._id} to={`/demandes/${d._id}`} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top">
                      <span className="intervention-card__number">{d.number}</span>
                      <span className="text-xs text-muted-foreground">{STAGE_LABELS[d.stage]}</span>
                      {new Date(d.nextAction.date) < startOfToday() && (
                        <span className="intervention-late-badge">Prévue le {formatDate(d.nextAction.date)}</span>
                      )}
                    </span>
                    <span className="intervention-card__title">{d.nextAction.label || 'Action prévue'}</span>
                    <span className="intervention-card__line">{clientName(d)}{companyName(d) && ` · ${companyName(d)}`}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* ===== alertes : commandes en retard de livraison, bons d'achat sans réponse ===== */}
        {data?.alerts?.lateOrders?.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Commandes en retard de livraison ({data.alerts.lateOrders.length})</h2>
            <div className="grid gap-2">
              {data.alerts.lateOrders.map((o) => (
                <Link key={o.demandeId} to={`/demandes/${o.demandeId}`} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top">
                      <span className="intervention-card__number">{o.number}</span>
                      <span className="intervention-late-badge">En retard de {o.daysLate} j ouvrable{o.daysLate > 1 ? 's' : ''}</span>
                    </span>
                    <span className="intervention-card__line">{o.clientName} · BC {o.poNumber} · livraison prévue le {o.dueDay.split('-').reverse().join('/')}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {data?.alerts?.unansweredPOs?.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Bons d'achat sans réponse du fournisseur ({data.alerts.unansweredPOs.length})</h2>
            <div className="grid gap-2">
              {data.alerts.unansweredPOs.map((o) => (
                <Link key={o._id} to={o.demandeId ? `/demandes/${o.demandeId}` : '/bons-achat'} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top">
                      <span className="intervention-card__number">{o.number}</span>
                      <span className="intervention-late-badge">Envoyé il y a {o.days} j ouvrables</span>
                    </span>
                    <span className="intervention-card__line">{o.party.name} · {o.demandeId ? `demande ${o.demandeNumber}` : `achat libre (${o.quoteRequestNumber})`} · à relancer</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {data?.alerts?.unsignedDocs?.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Copies signées à récupérer ({data.alerts.unsignedDocs.length})</h2>
            <div className="grid gap-2">
              {data.alerts.unsignedDocs.map((d) => (
                <Link key={d._id} to={d.link} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top">
                      <span className="intervention-card__number">{d.number}</span>
                      <span className="intervention-late-badge">{d.kind === 'bl' ? 'Bon de livraison' : 'Service fait'} non signé</span>
                    </span>
                    <span className="intervention-card__line">{d.client || '-'} · {d.ref} · du {new Date(d.date).toLocaleDateString('fr-FR')}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {financeAlerts.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Finance</h2>
            <div className="grid gap-2">
              {financeAlerts.map((a) => (
                <Link key={a.key} to={a.to} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top"><span className="intervention-late-badge">{a.badge}</span></span>
                    <span className="intervention-card__line">{a.text}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {hrAlerts.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">RH</h2>
            <div className="grid gap-2">
              {hrAlerts.map((a) => (
                <Link key={a.key} to={a.to} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top"><span className="intervention-late-badge">{a.badge}</span></span>
                    <span className="intervention-card__line">{a.text}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* bloc E : interventions accomplies ni facturées ni « non facturables » */}
        {data?.alerts?.interventionsToInvoice?.count > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Interventions à facturer ({data.alerts.interventionsToInvoice.count})</h2>
            <div className="grid gap-2">
              {data.alerts.interventionsToInvoice.rows.map((r) => (
                <Link key={r._id} to={`/interventions/${r._id}`} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top">
                      <span className="intervention-card__number">{r.number}</span>
                      <span className="intervention-late-badge">À facturer</span>
                    </span>
                    <span className="intervention-card__line">{r.clientName || '-'} · {r.category} · terminée le {new Date(r.end).toLocaleDateString('fr-FR')}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* bloc D : argent de mission */}
        {data?.mission?.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Mes frais de mission ({data.mission.length})</h2>
            <div className="grid gap-2">
              {data.mission.map((m) => (
                <Link key={m.interventionId} to={`/interventions/${m.interventionId}`} className="suivi-row myday-row">
                  <span className="suivi-row__main">
                    <span className="suivi-row__top">
                      <span className="intervention-card__number">{m.interventionNumber}</span>
                      {m.missingReceipts > 0 && <span className="intervention-late-badge">{m.missingReceipts} justificatif{m.missingReceipts > 1 ? 's' : ''} à ajouter</span>}
                    </span>
                    <span className="intervention-card__line">{m.balance === 0 ? 'Soldé' : m.balance > 0 ? `Vous devez rendre ${formatDA(m.balance)} DA` : `La société vous doit ${formatDA(-m.balance)} DA`}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {data?.missionToSettle && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Frais de mission à régler ({data.missionToSettle.count})</h2>
            <Link to="/frais-mission" className="suivi-row myday-row">
              <span className="suivi-row__main">
                <span className="intervention-card__line">
                  {data.missionToSettle.toReimburse > 0 && `À rembourser aux ingénieurs : ${formatDA(data.missionToSettle.toReimburse)} DA`}
                  {data.missionToSettle.toReimburse > 0 && data.missionToSettle.toReturn > 0 && ' · '}
                  {data.missionToSettle.toReturn > 0 && `Reste d'avance à récupérer : ${formatDA(data.missionToSettle.toReturn)} DA`}
                </span>
              </span>
            </Link>
          </section>
        )}

        {/* ===== interventions du jour ===== */}
        {today.length > 0 && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">
              {role === 'engineer' ? "Mes interventions aujourd'hui" : role === 'sales' ? "Mes interventions planifiées aujourd'hui" : "Interventions de l'équipe aujourd'hui"} ({today.length})
            </h2>
            <div className="grid gap-2">{today.map((i) => <InterventionRow key={i._id} i={i} />)}</div>
          </section>
        )}
        {data && !today.length && data.next && (
          <section className="suivi-section">
            <h2 className="intervention-section-title">Prochaine intervention</h2>
            <InterventionRow i={data.next} />
          </section>
        )}

        {/* ===== petits rappels du pipeline (un chiffre, pas de liste : la vue reste légère) ===== */}
        {data?.pipeline && (data.pipeline.stale > 0 || data.pipeline.unassigned > 0) && (
          <p className="myday-notes">
            {data.pipeline.stale > 0 && <Link to="/demandes">{data.pipeline.stale} de vos demandes sans nouvelles depuis 7 jours</Link>}
            {data.pipeline.stale > 0 && data.pipeline.unassigned > 0 && ' · '}
            {data.pipeline.unassigned > 0 && <Link to="/demandes">{data.pipeline.unassigned} demande(s) sans responsable</Link>}
          </p>
        )}
      </Main>
    </>
  )
}
