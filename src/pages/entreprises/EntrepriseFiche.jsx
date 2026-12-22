// Fiche d'une entreprise : ses informations, ses contacts (clients / prospects) et toutes leurs demandes.
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { ArrowLeft, Clock, Globe, Mail, MapPin, Phone, Plus, UserPlus, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { API, authHeaders } from '../demandes/pipeline'
import { DemandesSummary, DemandesTable } from '../demandes/components/DemandesTable'
import { CommercialClientSheet } from '../clients-commerciaux/components/CommercialClientSheet'
import { ClientAccount } from '../finance/ClientAccount'
import '../products/Produits.css'
import '../clients/Clients.css'
import '../demandes/Demandes.css'

function EntrepriseFiche() {
  const { id } = useParams()
  const navigate = useNavigate()
  const canReadDemandes = usePermission('devis', 'read')
  const canCreateDemande = usePermission('devis', 'create')
  const canCreateContact = usePermission('customers', 'create')
  const canPlanIntervention = usePermission('interventions', 'create')
  // argent : factures, ce qu'elle doit, encaissements (commerciaux, admin, comptable)
  const canReadInvoices = usePermission('invoices', 'read')

  const [company, setCompany] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [contacts, setContacts] = useState([])
  const [demandes, setDemandes] = useState([])
  const [contactSheetOpen, setContactSheetOpen] = useState(false)

  const getContacts = () =>
    axios
      .get(`${API}/commercial-clients`, { params: { companyId: id, limit: 200 }, headers: authHeaders() })
      .then((res) => setContacts(res.data.data || []))
      .catch(() => {})

  useEffect(() => {
    axios
      .get(`${API}/companies/${id}`, { headers: authHeaders() })
      .then((res) => setCompany(res.data.data))
      .catch(() => setNotFound(true))
    getContacts()
    if (canReadDemandes) {
      axios
        .get(`${API}/demandes`, { params: { companyId: id, view: 'all', limit: 500 }, headers: authHeaders() })
        .then((res) => setDemandes(res.data.data || []))
        .catch(() => {})
    }
  }, [id, canReadDemandes]) // eslint-disable-line react-hooks/exhaustive-deps

  // nouveau contact : l'entreprise est déjà choisie
  const contactInitialValues = useMemo(() => ({ companyId: id }), [id])

  if (notFound) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Entreprise introuvable.</p>
          <Button asChild variant="outline"><Link to="/entreprises">Retour aux entreprises</Link></Button>
        </Main>
      </>
    )
  }
  if (!company) {
    return (
      <>
        <Header />
        <Main><p className="text-sm text-muted-foreground">Chargement...</p></Main>
      </>
    )
  }

  return (
    <>
      <Header />
      <Main>
        <Link to="/entreprises" className="demande-back">
          <ArrowLeft />
          Entreprises
        </Link>

        {/* En-tête */}
        <div className="produits__top">
          <div className="flex items-center gap-4">
            {company.logo ? (
              <img src={company.logo} alt={company.name} className="size-12 rounded-md border object-cover" />
            ) : (
              <span className="client__avatar size-12! text-base!">{(company.name?.[0] || '').toUpperCase()}</span>
            )}
            <div>
              <h1 className="produits__title flex flex-wrap items-center gap-3">
                {company.name}
                {!company.isActive && <Badge className="client__status--inactive">Inactive</Badge>}
              </h1>
              {company.activitySectorIds?.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {company.activitySectorIds.map((s) => (
                    <Badge key={s._id} variant="secondary">{s.name}</Badge>
                  ))}
                </div>
              )}
            </div>
          </div>
          {(canCreateDemande || canPlanIntervention) && (
            <div className="produits__toolbar">
              {canPlanIntervention && (
                <Button asChild variant="outline">
                  <Link to={`/interventions/nouvelle?company=${company._id}`}>
                    <Wrench />
                    Planifier une intervention
                  </Link>
                </Button>
              )}
              {canCreateDemande && (
                <Button asChild>
                  <Link to={`/demandes/nouvelle?company=${company._id}`}>
                    <Plus />
                    Ajouter une demande
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="demande-detail">
          <div className="demande-detail__main">
            {/* ===== Demandes de tous les contacts ===== */}
            {canReadDemandes && (
              <section className="demande-card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="demande-card__title">Demandes</h2>
                  <DemandesSummary demandes={demandes} />
                </div>
                <DemandesTable demandes={demandes} showContact emptyText="Aucune demande pour cette entreprise." />
              </section>
            )}

            {/* ===== Finances : factures, reste dû, ancienneté, encaissements ===== */}
            {canReadInvoices && (
              <section className="demande-card">
                <h2 className="demande-card__title">Finances</h2>
                <ClientAccount companyId={id} />
              </section>
            )}

            {/* ===== Contacts ===== */}
            <section className="demande-card">
              <div className="flex items-center justify-between">
                <h2 className="demande-card__title">Contacts</h2>
                {canCreateContact && (
                  <Button variant="ghost" size="sm" onClick={() => setContactSheetOpen(true)}>
                    <UserPlus />
                    Ajouter un contact
                  </Button>
                )}
              </div>
              {contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun contact enregistré pour cette entreprise.</p>
              ) : (
                <div className="grid gap-1">
                  {contacts.map((c) => (
                    <button
                      type="button"
                      key={c._id}
                      className="demande-client demande-client--option"
                      onClick={() => navigate(`/clients-commerciaux/${c._id}`)}
                    >
                      <div className="demande-client__body">
                        <span className="client__avatar">{(c.fullName?.[0] || '').toUpperCase()}</span>
                        <div className="min-w-0">
                          <div className="demande-client__name">
                            {c.fullName}
                            <Badge variant={c.status === 'client' ? 'secondary' : 'outline'}>
                              {c.status === 'client' ? 'Client' : 'Prospect'}
                            </Badge>
                          </div>
                          <div className="demande-client__meta">
                            {c.position && <span>{c.position}</span>}
                            {c.phone && <span><Phone />{c.phone}</span>}
                            {c.email && <span><Mail />{c.email}</span>}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* ===== Coordonnées ===== */}
          <aside className="demande-detail__side">
            <section className="demande-card">
              <h2 className="demande-card__title">Coordonnées</h2>
              <div className="grid gap-2 text-sm">
                {company.phone && <a className="demande-contact" href={`tel:${company.phone}`}><Phone />{company.phone}</a>}
                {company.email && <a className="demande-contact" href={`mailto:${company.email}`}><Mail />{company.email}</a>}
                {company.address && <div className="demande-contact"><MapPin />{company.address}</div>}
                {company.website && (
                  <a className="demande-contact" href={company.website} target="_blank" rel="noreferrer"><Globe />{company.website}</a>
                )}
                {company.workingHours && <div className="demande-contact"><Clock />{company.workingHours}</div>}
              </div>
              {(company.NIF || company.NIS || company.RC) && (
                <div className="grid gap-1 border-t pt-3 text-xs text-muted-foreground">
                  {company.NIF && <span><strong>NIF :</strong> {company.NIF}</span>}
                  {company.NIS && <span><strong>NIS :</strong> {company.NIS}</span>}
                  {company.RC && <span><strong>RC :</strong> {company.RC}</span>}
                </div>
              )}
            </section>
            {company.description && (
              <section className="demande-card">
                <h2 className="demande-card__title">Description</h2>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{company.description}</p>
              </section>
            )}
          </aside>
        </div>
      </Main>

      {/* ajout d'un contact : l'entreprise est déjà remplie */}
      <CommercialClientSheet
        open={contactSheetOpen}
        onOpenChange={setContactSheetOpen}
        status="client"
        initialValues={contactInitialValues}
        onSave={getContacts}
      />
    </>
  )
}

export default EntrepriseFiche
