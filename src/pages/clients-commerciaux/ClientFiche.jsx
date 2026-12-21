// Fiche d'un client commercial / prospect (une personne) : ses informations et toutes ses demandes.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { ArrowLeft, Briefcase, Building2, Mail, MapPin, Phone, Plus, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { DemandesSummary, DemandesTable } from '../demandes/components/DemandesTable'
import { CLIENT_SOURCES } from './sources'
import '../products/Produits.css'
import '../clients/Clients.css'
import '../demandes/Demandes.css'

function ClientFiche() {
  const { id } = useParams()
  const canReadDemandes = usePermission('devis', 'read')
  const canCreateDemande = usePermission('devis', 'create')
  const canPlanIntervention = usePermission('interventions', 'create')

  const [client, setClient] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [demandes, setDemandes] = useState([])

  useEffect(() => {
    axios
      .get(`${API}/commercial-clients/${id}`, { headers: authHeaders() })
      .then((res) => setClient(res.data.data))
      .catch(() => setNotFound(true))
    if (canReadDemandes) {
      axios
        .get(`${API}/demandes`, { params: { clientId: id, view: 'all', limit: 500 }, headers: authHeaders() })
        .then((res) => setDemandes(res.data.data || []))
        .catch(() => {})
    }
  }, [id, canReadDemandes])

  if (notFound) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Client introuvable.</p>
          <Button asChild variant="outline"><Link to="/clients-commerciaux">Retour aux clients</Link></Button>
        </Main>
      </>
    )
  }
  if (!client) {
    return (
      <>
        <Header />
        <Main><p className="text-sm text-muted-foreground">Chargement...</p></Main>
      </>
    )
  }

  const isProspect = client.status === 'prospect'
  const company = client.companyId

  return (
    <>
      <Header />
      <Main>
        <Link to={isProspect ? '/prospects' : '/clients-commerciaux'} className="demande-back">
          <ArrowLeft />
          {isProspect ? 'Prospects' : 'Clients commerciaux'}
        </Link>

        {/* En-tête */}
        <div className="produits__top">
          <div className="flex items-center gap-4">
            <span className="client__avatar size-12! text-base!">{(client.fullName?.[0] || '').toUpperCase()}</span>
            <div>
              <h1 className="produits__title flex flex-wrap items-center gap-3">
                {client.fullName}
                <Badge variant={isProspect ? 'outline' : 'secondary'}>{isProspect ? 'Prospect' : 'Client'}</Badge>
                {!client.isActive && <Badge className="client__status--inactive">Inactif</Badge>}
              </h1>
              <p className="produits__subtitle">
                {client.position}
                {client.position && company?.name && ' — '}
                {company?.name && (
                  <Link to={`/entreprises/${company._id}`} className="hover:underline">{company.name}</Link>
                )}
              </p>
            </div>
          </div>
          {(canCreateDemande || canPlanIntervention) && (
            <div className="produits__toolbar">
              {canPlanIntervention && (
                <Button asChild variant="outline">
                  <Link to={`/interventions/nouvelle?client=${client._id}`}>
                    <Wrench />
                    Planifier une intervention
                  </Link>
                </Button>
              )}
              {canCreateDemande && (
                <Button asChild>
                  <Link to={`/demandes/nouvelle?client=${client._id}`}>
                    <Plus />
                    Ajouter une demande
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="demande-detail">
          {/* ===== Demandes ===== */}
          <div className="demande-detail__main">
            {canReadDemandes && (
              <section className="demande-card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="demande-card__title">Demandes</h2>
                  <DemandesSummary demandes={demandes} />
                </div>
                <DemandesTable demandes={demandes} emptyText="Aucune demande pour ce client." />
              </section>
            )}
          </div>

          {/* ===== Informations ===== */}
          <aside className="demande-detail__side">
            <section className="demande-card">
              <h2 className="demande-card__title">Coordonnées</h2>
              <div className="grid gap-2 text-sm">
                {client.position && <div className="demande-contact"><Briefcase />{client.position}</div>}
                {company?.name && (
                  <Link className="demande-contact" to={`/entreprises/${company._id}`}><Building2 />{company.name}</Link>
                )}
                {client.phone && <a className="demande-contact" href={`tel:${client.phone}`}><Phone />{client.phone}</a>}
                {client.email && <a className="demande-contact" href={`mailto:${client.email}`}><Mail />{client.email}</a>}
                {client.address && <div className="demande-contact"><MapPin />{client.address}</div>}
                {company?.activitySectorIds?.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {company.activitySectorIds.map((s) => (
                      <Badge key={s._id} variant="secondary">{s.name}</Badge>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="demande-card">
              <h2 className="demande-card__title">Provenance</h2>
              <div className="grid gap-1 text-sm">
                <Badge variant="outline" className="w-fit">{CLIENT_SOURCES[client.source] || 'Non renseignée'}</Badge>
                {client.sourceDetail && <p className="text-muted-foreground">{client.sourceDetail}</p>}
                <p className="pt-1 text-xs text-muted-foreground">Ajouté le {formatDate(client.createdAt)}</p>
              </div>
            </section>
          </aside>
        </div>
      </Main>
    </>
  )
}

export default ClientFiche
