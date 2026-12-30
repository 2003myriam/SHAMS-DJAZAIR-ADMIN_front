// Détail d'une intervention : client, catégorie, créneau, ingénieurs, lieu, contexte, rapport et historique.
// Boutons de suivi (démarrer, accomplie, clôturer avec le rapport, reporter, annuler) : components/InterventionActions.jsx.
// Bloc Gestion (commercial / admin : reprogrammer, relancer, valider une urgence, rapport envoyé) : components/OfficeActions.jsx.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import {
  ArrowLeft, Building2, CalendarClock, Download, FileText, MapPin, Phone, User, UserCheck, Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { API, authHeaders } from '../demandes/pipeline'
import {
  CATEGORIES, REASONS, STATUS_LABELS, categoryLabel, downloadReportFile, formatSlot, personName, sizeLabel,
} from './interventions'
import { InterventionStatus } from './components/InterventionStatus'
import { InterventionActions } from './components/InterventionActions'
import { OfficeActions } from './components/OfficeActions'
import { AbsencePanel } from './components/AbsencePanel'
import { ServiceCompletionCard } from '../demandes/components/Fulfillment'
import { MissionCard, ResponsibleRow } from './components/MissionCard'
import { BillingCard } from './components/InterventionBilling'
import '../products/Produits.css'
import '../clients/Clients.css'
import '../demandes/Demandes.css'
import './Interventions.css'

function InterventionDetail() {
  const { id } = useParams()
  const [intervention, setIntervention] = useState(null)
  // boutons autorisés pour la personne connectée (calculés par le serveur)
  const [actions, setActions] = useState(null)
  const [notFound, setNotFound] = useState(false)
  // change après chaque action (démarrer, reporter...) : on recharge la fiche
  const [version, setVersion] = useState(0)

  useEffect(() => {
    axios
      .get(`${API}/interventions/${id}`, { headers: authHeaders() })
      .then((res) => { setIntervention(res.data.data); setActions(res.data.actions || null) })
      .catch(() => setNotFound(true))
  }, [id, version])

  if (notFound) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Intervention introuvable.</p>
          <Button asChild variant="outline"><Link to="/interventions">Voir les interventions</Link></Button>
        </Main>
      </>
    )
  }
  if (!intervention) {
    return (
      <>
        <Header />
        <Main><p className="text-sm text-muted-foreground">Chargement...</p></Main>
      </>
    )
  }

  const i = intervention
  const client = i.clientId
  const color = CATEGORIES.find((c) => c.key === i.category)?.color

  return (
    <>
      <Header />
      <Main>
        <Link to="/interventions" className="demande-back">
          <ArrowLeft />
          Interventions
        </Link>

        {/* En-tête */}
        <div className="produits__top">
          <div>
            <h1 className="produits__title flex flex-wrap items-center gap-3">
              {i.number}
              <InterventionStatus status={i.status} />
              {i.urgent && <span className="intervention-urgent-badge">Urgente</span>}
            </h1>
            <p className="produits__subtitle flex items-center">
              <span className="intervention-dot" style={{ background: color }} />
              {categoryLabel(i)} · {client?.fullName}
              {client?.companyId?.name && ` — ${client.companyId.name}`}
            </p>
          </div>
        </div>

        {/* messages selon le statut */}
        {i.status === 'en_attente_validation' && (
          <p className="intervention-notice mb-6">
            Urgente sur un créneau déjà pris
            {i.conflictsWith?.length > 0 && ` (${i.conflictsWith.map((c) => c.number).join(', ')})`} : l'admin doit décider si elle passe avant.
          </p>
        )}
        {i.status === 'a_reprogrammer' && (
          <p className="intervention-notice mb-6">Cette intervention doit être reprogrammée sur un autre créneau.</p>
        )}
        {i.status === 'accomplie' && (
          <p className="intervention-notice mb-6">Travail terminé : il reste le rapport technique à joindre pour clôturer l'intervention.</p>
        )}
        {i.status === 'annulee' && (
          <p className="intervention-notice mb-6">
            Annulée — {i.cancelReason === 'autre' ? i.cancelDetail : REASONS[i.cancelReason] || 'motif non précisé'}
          </p>
        )}

        <div className="demande-detail">
          <div className="demande-detail__main">
            <InterventionActions intervention={i} actions={actions} onDone={() => setVersion((v) => v + 1)} />
            <OfficeActions intervention={i} actions={actions} onDone={() => setVersion((v) => v + 1)} />
            <AbsencePanel intervention={i} onDone={() => setVersion((v) => v + 1)} />

            <section className="demande-card">
              <h2 className="demande-card__title">Intervention</h2>
              <div className="intervention-info">
                <div className="intervention-info__row"><CalendarClock /><span className="first-letter:uppercase">{formatSlot(i.start, i.end)}</span></div>
                <div className="intervention-info__row"><MapPin /><span>{i.location}</span></div>
                {(i.siteContact?.name || i.siteContact?.phone) && (
                  <div className="intervention-info__row">
                    <User />
                    <span>
                      Sur place : {i.siteContact.name}
                      {i.siteContact.phone && <> · <a className="hover:underline" href={`tel:${i.siteContact.phone}`}>{i.siteContact.phone}</a></>}
                    </span>
                  </div>
                )}
                <div className="intervention-info__row"><Users /><span>{i.engineers.map(personName).join(', ')}</span></div>
                <div className="intervention-info__row"><UserCheck /><ResponsibleRow intervention={i} actions={actions} onDone={() => setVersion((v) => v + 1)} /></div>
                {i.demandeId && (
                  <div className="intervention-info__row">
                    <FileText />
                    <span>Demande <Link className="font-medium hover:underline" to={`/demandes/${i.demandeId._id}`}>{i.demandeId.number}</Link></span>
                  </div>
                )}
                {i.auditRequestId && (
                  <div className="intervention-info__row">
                    <FileText />
                    <span>Demande d'audit <Link className="font-medium hover:underline" to={`/audits/${i.auditRequestId._id}`}>{i.auditRequestId.companyName}</Link></span>
                  </div>
                )}
              </div>
              <div className="border-t pt-3">
                <p className="intervention-context">{i.context}</p>
              </div>
            </section>

            <MissionCard intervention={i} />
            <ServiceCompletionCard intervention={i} onChanged={() => setVersion((v) => v + 1)} />
            <BillingCard intervention={i} onChanged={() => setVersion((v) => v + 1)} />

            {i.status === 'cloturee' && (
              <section className="demande-card">
                <h2 className="demande-card__title">Rapport technique</h2>
                {i.report?.summary && <p className="intervention-context">{i.report.summary}</p>}
                <div className="grid gap-1">
                  {(i.report?.files || []).map((f) => (
                    <button
                      type="button"
                      key={f._id}
                      className="demande-client demande-client--option"
                      onClick={() => downloadReportFile(i._id, f)}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-sm">
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{f.originalName}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{sizeLabel(f.size)}</span>
                      </span>
                      <Download className="size-4 text-muted-foreground" />
                    </button>
                  ))}
                </div>
                <p className="intervention-hint">
                  {i.report?.sentAt
                    ? `Envoyé au client le ${new Date(i.report.sentAt).toLocaleDateString('fr-FR')}${i.report.sentBy ? ` par ${personName(i.report.sentBy)}` : ''}.`
                    : "Pas encore envoyé au client."}
                </p>
              </section>
            )}

            <section className="demande-card">
              <h2 className="demande-card__title">Historique</h2>
              <ol className="demande-history">
                {[...i.history].reverse().map((h, index) => (
                  <li key={index} className="demande-history__item">
                    <span className="demande-history__dot" />
                    <div>
                      <div className="font-medium">{STATUS_LABELS[h.status]}</div>
                      {h.note && <div className="text-sm">{h.note}</div>}
                      <div className="text-xs text-muted-foreground">
                        {new Date(h.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        {h.by && ` · ${personName(h.by)}`}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="demande-detail__side">
            <section className="demande-card">
              <h2 className="demande-card__title">Client</h2>
              {client && (
                <div className="grid gap-2 text-sm">
                  <Link to={`/clients-commerciaux/${client._id}`} className="font-medium hover:underline">{client.fullName}</Link>
                  {client.companyId?.name && (
                    <Link className="demande-contact" to={`/entreprises/${client.companyId._id}`}><Building2 />{client.companyId.name}</Link>
                  )}
                  {client.phone && <a className="demande-contact" href={`tel:${client.phone}`}><Phone />{client.phone}</a>}
                </div>
              )}
            </section>
            <section className="demande-card">
              <h2 className="demande-card__title">Suivi</h2>
              <p className="text-sm text-muted-foreground">
                Planifiée le {new Date(i.createdAt).toLocaleDateString('fr-FR')}
                {i.createdBy && ` par ${personName(i.createdBy)}`}
              </p>
              {i.postponements?.length > 0 && (
                <p className="text-sm text-muted-foreground">Reportée {i.postponements.length} fois.</p>
              )}
            </section>
          </aside>
        </div>
      </Main>
    </>
  )
}

export default InterventionDetail
