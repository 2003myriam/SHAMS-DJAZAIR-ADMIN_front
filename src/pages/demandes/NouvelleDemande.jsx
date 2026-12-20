// Nouvelle demande (appel, email, visite...) :
// 1. on cherche si le client existe déjà (sinon on le crée)
// 2. on remplit la demande (produits du catalogue et/ou description, canal, responsable, prochaine action)
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Building2, CheckCircle2, Mail, Phone, Plus, SearchIcon, UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { CommercialClientSheet } from '../clients-commerciaux/components/CommercialClientSheet'
import { API, authHeaders, CHANNELS, productsPayload } from './pipeline'
import { useDebounced } from './useDebounced'
import { ProductsEditor } from './components/ProductsEditor'
import '../products/Produits.css'
import '../clients/Clients.css'
import './Demandes.css'

// valeur du Select pour "moi" (un SelectItem ne peut pas avoir value="")
const ME = 'me'

const EMPTY_DEMANDE = {
  channel: 'telephone',
  products: [], // { productId?, productReference, productTitle, quantity, custom? }
  description: '',
  assignedTo: ME,
  nextActionLabel: '',
  nextActionDate: '',
}

function NouvelleDemande() {
  // ==========================================
  // 1. Client
  // ==========================================
  const [clientQuery, setClientQuery] = useState('')
  const [clientResults, setClientResults] = useState([])
  // dernière recherche terminée : tant qu'elle diffère de la saisie, on affiche "Recherche..."
  const [lastSearched, setLastSearched] = useState('')
  const [client, setClient] = useState(null)
  const [clientSheetOpen, setClientSheetOpen] = useState(false)
  const debouncedClientQuery = useDebounced(clientQuery)

  // ouverte depuis la fiche d'un client (?client=<id>) : le client est déjà choisi
  const [searchParams] = useSearchParams()
  const presetClientId = searchParams.get('client')
  useEffect(() => {
    if (!presetClientId) return
    axios
      .get(`${API}/commercial-clients/${presetClientId}`, { headers: authHeaders() })
      .then((res) => setClient(res.data.data))
      .catch(() => toast.error('Client introuvable.'))
  }, [presetClientId])

  // ouverte depuis la fiche d'une entreprise (?company=<id>) :
  // 1 contact -> choisi automatiquement ; plusieurs -> on les propose ; aucun -> création d'un contact
  const presetCompanyId = searchParams.get('company')
  const [company, setCompany] = useState(null)
  const [companyContacts, setCompanyContacts] = useState([])
  useEffect(() => {
    if (!presetCompanyId) return
    const headers = authHeaders()
    Promise.all([
      axios.get(`${API}/companies/${presetCompanyId}`, { headers }),
      axios.get(`${API}/commercial-clients`, { params: { companyId: presetCompanyId, limit: 200 }, headers }),
    ])
      .then(([companyRes, contactsRes]) => {
        const contacts = contactsRes.data.data || []
        setCompany(companyRes.data.data)
        setCompanyContacts(contacts)
        if (contacts.length === 1) setClient(contacts[0])
        if (contacts.length === 0) setClientSheetOpen(true)
      })
      .catch(() => toast.error('Entreprise introuvable.'))
  }, [presetCompanyId])

  useEffect(() => {
    const q = debouncedClientQuery.trim()
    if (q.length < 2) return // les résultats ne sont pas affichés sous 2 caractères
    let cancelled = false
    axios
      .get(`${API}/commercial-clients/search`, { params: { q }, headers: authHeaders() })
      .then((res) => !cancelled && setClientResults(res.data.data || []))
      .catch(() => {
        if (cancelled) return
        setClientResults([])
        toast.error('Impossible de chercher les clients.')
      })
      .finally(() => !cancelled && setLastSearched(q))
    return () => {
      cancelled = true
    }
  }, [debouncedClientQuery])
  const searchingClients = clientQuery.trim() !== lastSearched

  // pré-remplir le formulaire de création avec ce qui a été tapé
  // (et avec l'entreprise si la demande est faite depuis la fiche d'une entreprise)
  const newClientValues = useMemo(() => {
    const q = clientQuery.trim()
    const values = company ? { companyId: company._id } : {}
    if (!q) return values
    if (q.includes('@')) return { ...values, email: q }
    if (q.replace(/\D/g, '').length >= 6) return { ...values, phone: q }
    return { ...values, fullName: q }
  }, [clientSheetOpen]) // eslint-disable-line react-hooks/exhaustive-deps -- figé à l'ouverture

  // client créé : on recharge sa fiche (avec l'entreprise) et on le sélectionne
  const handleClientCreated = async (created) => {
    try {
      const res = await axios.get(`${API}/commercial-clients/${created._id}`, { headers: authHeaders() })
      setClient(res.data.data)
    } catch {
      setClient(created)
    }
  }

  // ==========================================
  // 2. Demande
  // ==========================================
  const [form, setForm] = useState(EMPTY_DEMANDE)
  const [team, setTeam] = useState([])
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState(null)

  useEffect(() => {
    axios
      .get(`${API}/demandes/team`, { headers: authHeaders() })
      .then((res) => setTeam(res.data.data || []))
      .catch(() => {})
  }, [])

  // ==========================================
  // Envoi
  // ==========================================
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!client) return toast.error('Choisissez ou créez le client.')
    const products = productsPayload(form.products)
    if (products.length === 0 && !form.description.trim()) {
      return toast.error('Ajoutez au moins un produit ou une description.')
    }

    setSaving(true)
    try {
      const res = await axios.post(
        `${API}/demandes`,
        {
          clientId: client._id,
          channel: form.channel,
          products,
          description: form.description,
          // vide -> le backend met la personne connectée comme responsable
          assignedTo: form.assignedTo === ME ? undefined : form.assignedTo,
          nextAction: { label: form.nextActionLabel, date: form.nextActionDate || null },
        },
        { headers: authHeaders() }
      )
      setCreated(res.data.data)
      toast.success(`Demande ${res.data.data.number} créée`)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Impossible de créer la demande.')
    } finally {
      setSaving(false)
    }
  }

  const resetAll = () => {
    setCreated(null)
    setClient(null)
    setClientQuery('')
    setForm(EMPTY_DEMANDE)
  }

  // ==========================================
  // Confirmation
  // ==========================================
  if (created) {
    return (
      <>
        <Header />
        <Main>
          <div className="demande-done">
            <CheckCircle2 className="demande-done__icon" />
            <h1 className="demande-done__title">Demande {created.number} créée</h1>
            <p className="demande-done__text">
              Pour {created.clientId?.fullName}
              {created.clientId?.companyId?.name ? ` — ${created.clientId.companyId.name}` : ''}, à l'étape « Reçu ».
            </p>
            <div className="demande-done__actions">
              <Button asChild variant="outline">
                <Link to={`/demandes/${created._id}`}>Voir la demande</Link>
              </Button>
              <Button onClick={resetAll}>
                <Plus />
                Nouvelle demande
              </Button>
            </div>
          </div>
        </Main>
      </>
    )
  }

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Nouvelle demande</h1>
            <p className="produits__subtitle">Une demande reçue par téléphone, email, visite... Commencez par retrouver le client.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="demande-form">
          {/* ================= 1. CLIENT ================= */}
          <section className="demande-card">
            <h2 className="demande-card__title">
              <span className="demande-card__step">1</span>
              Client
            </h2>

            {client ? (
              <div className="demande-client demande-client--selected">
                <ClientSummary client={client} />
                <Button type="button" variant="ghost" size="sm" onClick={() => setClient(null)}>
                  Changer
                </Button>
              </div>
            ) : (
              <>
                {/* depuis la fiche d'une entreprise : ses contacts en premier */}
                {company && companyContacts.length > 1 && (
                  <div className="grid gap-1">
                    <p className="demande-results__hint">Qui a fait la demande chez {company.name} ?</p>
                    <div className="demande-results">
                      {companyContacts.map((c) => (
                        <button type="button" key={c._id} className="demande-client demande-client--option" onClick={() => setClient(c)}>
                          <ClientSummary client={c} />
                        </button>
                      ))}
                    </div>
                    <p className="demande-results__hint">ou cherchez une autre personne :</p>
                  </div>
                )}
                <div className="produits__search demande-search">
                  <SearchIcon className="produits__search-icon" />
                  <Input
                    autoFocus
                    placeholder="Téléphone, nom, email ou entreprise du client..."
                    value={clientQuery}
                    onChange={(e) => setClientQuery(e.target.value)}
                    className="produits__search-input"
                  />
                  {clientQuery && (
                    <button type="button" className="produits__search-clear" onClick={() => setClientQuery('')} aria-label="Effacer">
                      <X />
                    </button>
                  )}
                </div>

                {clientQuery.trim().length >= 2 && (
                  <div className="demande-results">
                    {searchingClients && <p className="demande-results__hint">Recherche...</p>}
                    {!searchingClients && clientResults.length === 0 && (
                      <p className="demande-results__hint">Aucun client trouvé pour « {clientQuery.trim()} ».</p>
                    )}
                    {!searchingClients && clientResults.map((c) => (
                      <button type="button" key={c._id} className="demande-client demande-client--option" onClick={() => setClient(c)}>
                        <ClientSummary client={c} />
                      </button>
                    ))}
                  </div>
                )}

                <div className="demande-newclient">
                  <span>{clientQuery.trim().length >= 2 ? "Ce n'est aucun de ces clients ?" : 'Nouveau client ?'}</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => setClientSheetOpen(true)}>
                    <UserPlus />
                    Créer le client
                  </Button>
                </div>
              </>
            )}
          </section>

          {/* ================= 2. DEMANDE ================= */}
          <section className={`demande-card ${client ? '' : 'demande-card--disabled'}`} aria-disabled={!client}>
            <h2 className="demande-card__title">
              <span className="demande-card__step">2</span>
              Demande
            </h2>

            {!client && <p className="demande-results__hint">Choisissez d'abord le client.</p>}

            {client && (
              <div className="demande-fields">
                {/* canal */}
                <div className="produit-sheet__field">
                  <Label>Reçue par</Label>
                  <Select value={form.channel} onValueChange={(channel) => setForm({ ...form, channel })}>
                    <SelectTrigger className="produit-sheet__select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {Object.entries(CHANNELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                {/* produits */}
                <div className="produit-sheet__field">
                  <Label>Produits</Label>
                  <ProductsEditor value={form.products} onChange={(products) => setForm((f) => ({ ...f, products }))} />
                </div>

                {/* description */}
                <div className="produit-sheet__field">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Ce que le client demande, le contexte, les délais..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>

                <div className="produit-sheet__row">
                  {/* responsable */}
                  <div className="produit-sheet__field">
                    <Label>Responsable</Label>
                    <Select value={form.assignedTo} onValueChange={(assignedTo) => setForm({ ...form, assignedTo })}>
                      <SelectTrigger className="produit-sheet__select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value={ME}>Moi</SelectItem>
                          {team.map((u) => (
                            <SelectItem key={u._id} value={u._id}>{u.firstName} {u.lastName}</SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* prochaine action */}
                <div className="produit-sheet__row">
                  <div className="produit-sheet__field">
                    <Label htmlFor="nextActionLabel">Prochaine action</Label>
                    <Input
                      id="nextActionLabel"
                      placeholder="Ex : demander le prix au fournisseur"
                      value={form.nextActionLabel}
                      onChange={(e) => setForm({ ...form, nextActionLabel: e.target.value })}
                    />
                  </div>
                  <div className="produit-sheet__field">
                    <Label htmlFor="nextActionDate">Pour le</Label>
                    <Input
                      id="nextActionDate"
                      type="date"
                      value={form.nextActionDate}
                      onChange={(e) => setForm({ ...form, nextActionDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className="demande-form__footer">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Création...' : 'Créer la demande'}
                  </Button>
                </div>
              </div>
            )}
          </section>
        </form>
      </Main>

      {/* création d'un client (pré-rempli avec la recherche) — un nouveau contact est un prospect par défaut */}
      <CommercialClientSheet
        open={clientSheetOpen}
        onOpenChange={setClientSheetOpen}
        status="prospect"
        initialValues={newClientValues}
        onSave={handleClientCreated}
      />
    </>
  )
}

// carte résumé d'un client (résultat de recherche ou client choisi)
function ClientSummary({ client }) {
  return (
    <div className="demande-client__body">
      <span className="client__avatar">{(client.fullName?.[0] || '').toUpperCase()}</span>
      <div className="min-w-0">
        <div className="demande-client__name">
          {client.fullName}
          <Badge variant={client.status === 'client' ? 'secondary' : 'outline'}>
            {client.status === 'client' ? 'Client' : 'Prospect'}
          </Badge>
        </div>
        <div className="demande-client__meta">
          {client.companyId?.name && (
            <span><Building2 />{client.companyId.name}</span>
          )}
          {client.phone && (
            <span><Phone />{client.phone}</span>
          )}
          {client.email && (
            <span><Mail />{client.email}</span>
          )}
        </div>
      </div>
    </div>
  )
}

export default NouvelleDemande
