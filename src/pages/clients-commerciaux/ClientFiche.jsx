// Fiche d'un client commercial / prospect : ses informations et toutes ses demandes.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { ArrowLeft, Briefcase, Building2, Mail, MapPin, Phone, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { API, authHeaders, CLOSED_STAGES, formatDate, timeAgo } from '../demandes/pipeline'
import { StageBadge, StaleDot } from '../demandes/components/StageBadge'
import { CLIENT_SOURCES } from './sources'
import '../products/Produits.css'
import '../clients/Clients.css'
import '../demandes/Demandes.css'

// étapes où l'affaire est gagnée (bon de commande reçu et après)
const WON_STAGES = ['bon_commande', 'attente_paiement', 'paiement_partiel', 'paiement_recu', 'cloture']

function ClientFiche() {
  const { id } = useParams()
  const navigate = useNavigate()
  const canReadDemandes = usePermission('devis', 'read')
  const canCreateDemande = usePermission('devis', 'create')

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
  const inProgress = demandes.filter((d) => !CLOSED_STAGES.includes(d.stage)).length
  const won = demandes.filter((d) => WON_STAGES.includes(d.stage)).length
  const lost = demandes.filter((d) => d.stage === 'perdu').length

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
                {[client.position, client.companyId?.name].filter(Boolean).join(' — ')}
              </p>
            </div>
          </div>
          {canCreateDemande && (
            <div className="produits__toolbar">
              <Button asChild>
                <Link to={`/demandes/nouvelle?client=${client._id}`}>
                  <Plus />
                  Nouvelle demande
                </Link>
              </Button>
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
                  {demandes.length > 0 && (
                    <p className="text-sm text-muted-foreground">
                      {demandes.length} au total · {inProgress} en cours · {won} gagnée{won > 1 ? 's' : ''} · {lost} perdue{lost > 1 ? 's' : ''}
                    </p>
                  )}
                </div>
                {demandes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune demande pour ce client.</p>
                ) : (
                  <div className="produits__table">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>N°</TableHead>
                          <TableHead>Étape</TableHead>
                          <TableHead>Contenu</TableHead>
                          <TableHead>Prochaine action</TableHead>
                          <TableHead>Mise à jour</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {demandes.map((d) => (
                          <TableRow key={d._id} className="cursor-pointer" onClick={() => navigate(`/demandes/${d._id}`)}>
                            <TableCell className="font-medium">{d.number}</TableCell>
                            <TableCell><StageBadge stage={d.stage} /></TableCell>
                            <TableCell className="max-w-xs">
                              <span className="line-clamp-2 whitespace-normal text-sm">
                                {d.products?.length
                                  ? d.products.map((p) => `${p.quantity} × ${p.productReference}`).join(', ')
                                  : d.description || '-'}
                              </span>
                            </TableCell>
                            <TableCell>
                              {d.nextAction?.label ? (
                                <>
                                  <div>{d.nextAction.label}</div>
                                  {d.nextAction.date && <div className="text-xs text-muted-foreground">{formatDate(d.nextAction.date)}</div>}
                                </>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                                {timeAgo(d.lastActivityAt)}
                                <StaleDot demande={d} />
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* ===== Informations ===== */}
          <aside className="demande-detail__side">
            <section className="demande-card">
              <h2 className="demande-card__title">Coordonnées</h2>
              <div className="grid gap-2 text-sm">
                {client.position && <div className="demande-contact"><Briefcase />{client.position}</div>}
                {client.companyId?.name && <div className="demande-contact"><Building2 />{client.companyId.name}</div>}
                {client.phone && <a className="demande-contact" href={`tel:${client.phone}`}><Phone />{client.phone}</a>}
                {client.email && <a className="demande-contact" href={`mailto:${client.email}`}><Mail />{client.email}</a>}
                {client.address && <div className="demande-contact"><MapPin />{client.address}</div>}
                {client.companyId?.activitySectorIds?.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {client.companyId.activitySectorIds.map((s) => (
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
