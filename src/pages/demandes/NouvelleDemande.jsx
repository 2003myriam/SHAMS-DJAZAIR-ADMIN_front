// Nouvelle demande (appel, email, visite...) :
// 1. on cherche si le client existe déjà (sinon on le crée)
// 2. on remplit la demande (produits du catalogue et/ou description, canal, responsable, prochaine action)
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { CheckCircle2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { useAuthStore } from '@/stores/auth-store'
import { API, authHeaders, canAssignDemandes, CHANNELS, productsPayload } from './pipeline'
import { ProductsEditor } from './components/ProductsEditor'
import { ClientPicker } from './components/ClientPicker'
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
  const canCreate = usePermission('devis', 'create')
  // un commercial crée la demande pour lui : seuls l'admin et le responsable commercial choisissent un autre responsable
  const canAssign = canAssignDemandes(useAuthStore((s) => s.auth.user?.role))
  // ==========================================
  // 1. Client
  // ==========================================
  const [client, setClient] = useState(null)
  const [clientSheetOpen, setClientSheetOpen] = useState(false)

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
    setForm(EMPTY_DEMANDE)
  }

  // l'ingénieur (lecture seule sur les demandes) ne peut pas en créer : on le dit tout de suite
  if (!canCreate) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Vous pouvez consulter les demandes, mais seuls les commerciaux et l'admin en créent.</p>
          <Button asChild variant="outline"><Link to="/demandes">Voir le pipeline</Link></Button>
        </Main>
      </>
    )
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

            <ClientPicker
              client={client}
              onChange={setClient}
              company={company}
              companyContacts={companyContacts}
              companyQuestion={company ? `Qui a fait la demande chez ${company.name} ?` : undefined}
              sheetOpen={clientSheetOpen}
              onSheetOpenChange={setClientSheetOpen}
            />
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
                    <Select value={form.assignedTo} disabled={!canAssign} onValueChange={(assignedTo) => setForm({ ...form, assignedTo })}>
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
    </>
  )
}

export default NouvelleDemande
