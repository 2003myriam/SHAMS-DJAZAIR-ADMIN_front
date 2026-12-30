// Panneau latéral (Sheet) qui s'ouvre pour ajouter un client commercial ou un prospect.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Checkbox } from '@/components/ui/checkbox'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, } from '@/components/ui/sheet'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from "sonner"
import '../../marques/Marque.css'
import './CommercialClientSheet.css'
import { CompanySheet } from '../../entreprises/components/CompanySheet'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CLIENT_SOURCES, SOURCE_DETAIL_PLACEHOLDER } from '../sources'

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  position: '',
  companyId: '',
  address: '',
  status: 'client',
  source: '',
  sourceDetail: '',
  isActive: true,
}

// status : "client" ou "prospect" -> pré-sélectionné selon la page ouverte
// initialValues : champs pré-remplis (ex : le téléphone tapé dans la recherche de "Nouvelle demande")
//   initialValues.company (facultatif) : { name, address, activitySectorIds } -> entreprise à retrouver ou à créer
// onSave(client) : reçoit le client créé
// onUseExisting(client) (facultatif) : « Utiliser ce client » quand un client identique existe déjà
export function CommercialClientSheet({ open, onOpenChange, status, onSave, initialValues, onUseExisting }) {

  const [form, setForm] = useState(EMPTY_FORM)

  // ==========================================
  // Doublons possibles : même email ou même téléphone qu'un client existant.
  // On prévient pendant la saisie (sans bloquer : deux contacts peuvent partager le standard d'une entreprise).
  // ==========================================
  const [duplicates, setDuplicates] = useState({ key: '', list: [] })
  const dupKey = open ? `${form.email.trim()}|${form.phone.replace(/\D/g, '')}` : ''
  useEffect(() => {
    const [email, digits] = dupKey.split('|')
    if (!dupKey || (!email.includes('@') && (digits || '').length < 9)) return
    const timer = setTimeout(() => {
      axios.get(`${import.meta.env.VITE_API_URL}/commercial-clients/duplicates`, {
        params: { email, phone: digits },
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
        .then((res) => setDuplicates({ key: dupKey, list: res.data.data || [] }))
        .catch(() => setDuplicates({ key: dupKey, list: [] }))
    }, 400)
    return () => clearTimeout(timer)
  }, [dupKey])
  const possibleDuplicates = duplicates.key === dupKey ? duplicates.list : []

  const pickExisting = (client) => {
    onUseExisting?.(client)
    onOpenChange(false)
  }
  // entreprises (pour choisir l'entreprise du client)
  const [companies, setCompanies] = useState([])
  const [companySheetOpen, setCompanySheetOpen] = useState(false)
  // ==========================================
  // Récupération des entreprises
  // ==========================================
  const getCompanies = async () => {
    try {
      const token = localStorage.getItem("token")
      // la route est paginée : on demande une grande limite pour avoir toutes les entreprises
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/companies?limit=1000`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })
      const companiesList = response.data.data || []
      setCompanies(companiesList)

      // entreprise de la demande d'audit : si elle existe déjà (même nom), on la sélectionne
      const companyName = initialValues?.company?.name?.trim().toLowerCase()
      if (companyName) {
        const existingCompany = companiesList.find((c) => c.name?.trim().toLowerCase() === companyName)
        if (existingCompany) {
          // on ne remplace pas une entreprise déjà choisie
          setForm((prev) => ({ ...prev, companyId: prev.companyId || existingCompany._id }))
        }
      }
    } catch {
      toast.error("Impossible de récupérer les entreprises.")
    }
  }

  // à chaque ouverture : formulaire vide + liste des entreprises à jour
  useEffect(() => {
    if (!open) return
    // "company" sert seulement à l'entreprise : on ne le met pas dans le formulaire du client
    const { company: _company, ...clientValues } = initialValues || {}
    setForm({ ...EMPTY_FORM, status, ...clientValues })
    getCompanies()
  }, [open, status, initialValues])

  // SOUMISSION DU FORMULAIRE
  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!form.companyId) {
      toast.error("Veuillez choisir une entreprise.")
      return
    }
    if (!form.source) {
      toast.error("Veuillez indiquer la provenance du client.")
      return
    }

    try {
      const token = localStorage.getItem("token")

      const response = await axios.post(`${import.meta.env.VITE_API_URL}/commercial-clients`, form, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      toast.success(form.status === 'prospect' ? "Prospect ajouté avec succès" : "Client commercial ajouté avec succès")
      // recharger la liste dans la page parent (ou sélectionner le client créé)
      onSave?.(response.data.data)
      onOpenChange(false)

    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'ajouter le client.")
    }
  }

  // fonction du 2eme sheet 
  const handleCompanyCreated = (newCompany) => {

    // Ajouter la nouvelle entreprise à la liste
    setCompanies(prev => [...prev, newCompany])

    // Sélectionner automatiquement son ID
    setForm(prev => ({
      ...prev,
      companyId: newCompany._id
    }))

    // Fermer le deuxième Sheet
    setCompanySheetOpen(false)
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>

      <SheetContent className="produit-sheet">
        {/* header du formulaire  */}
        <SheetHeader className="produit-sheet__header">
          <SheetTitle>
            {status === 'prospect' ? 'Ajouter un prospect' : 'Ajouter un client commercial'}
          </SheetTitle>
          <SheetDescription>
            Remplissez les informations puis cliquez sur Enregistrer.
          </SheetDescription>
        </SheetHeader>

        {/* formulaire ici */}
        <form id="commercial-client-form" onSubmit={handleSubmit} className="produit-sheet__form">

          {/* ================= Contact ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Contact</h3>

            {/* ======== nom et prénom =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="fullName">Nom et prénom</Label>
              <Input
                id="fullName"
                placeholder="Ex : Karim Benali"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                required
              />
            </div>

            {/* ======== poste =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="position">Poste</Label>
              <Input
                id="position"
                placeholder="Ex : Responsable achats"
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
                required
              />
            </div>

            {/* ======== email =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="contact@entreprise.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            {/* ======== téléphone =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="phone">Numéro de téléphone</Label>
              <Input
                id="phone"
                placeholder="Ex : 0555 00 00 00"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </div>

            {/* ======== doublons possibles =========== */}
            {possibleDuplicates.length > 0 && (
              <div className="commercial-sheet__duplicates" role="status">
                <p className="commercial-sheet__duplicates-title">Ce client existe peut-être déjà :</p>
                {possibleDuplicates.map((c) => (
                  <div key={c._id} className="commercial-sheet__duplicate">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.fullName}{c.companyId?.name && ` — ${c.companyId.name}`}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[c.email, c.phone].filter(Boolean).join(' · ')}</span>
                    </span>
                    {onUseExisting ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => pickExisting(c)}>Utiliser ce client</Button>
                    ) : (
                      <Button type="button" size="sm" variant="outline" asChild>
                        <Link to={`/clients-commerciaux/${c._id}`} onClick={() => onOpenChange(false)}>Voir sa fiche</Link>
                      </Button>
                    )}
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">Si c'est une autre personne, continuez simplement.</p>
              </div>
            )}
          </section>

          <Separator />

          {/* ================= Entreprise ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Entreprise</h3>

            {/* ======== entreprise =========== */}
            <div className="produit-sheet__field">
              <Label>Entreprise</Label>
              <Select
                value={form.companyId}
                onValueChange={(companyId) => setForm({ ...form, companyId })}
              >
                <SelectTrigger className="produit-sheet__select">
                  <SelectValue placeholder="Choisir une entreprise" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {companies.map((c) => (
                      <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            {/* ======== Entreprise introuvable =========== */}
            <div className="commercial-sheet__company-missing">
              <p className="commercial-sheet__company-missing-text">
                {initialValues?.company?.name && companies.length > 0 && !form.companyId
                  ? `« ${initialValues.company.name} » n'existe pas encore.`
                  : 'Entreprise introuvable ?'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCompanySheetOpen(true)}
              >
                <Plus size={16} />
                Ajouter une entreprise
              </Button>
            </div>


            {/* ======== adresse =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="address">Adresse</Label>
              <Input
                id="address"
                placeholder="Adresse du siège"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                required
              />
            </div>
          </section>

          <Separator />

          {/* ================= Provenance ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Provenance</h3>

            {/* ======== comment nous a-t-il connus =========== */}
            <div className="produit-sheet__field">
              <Label>Comment nous a-t-il connus ?</Label>
              <Select
                value={form.source}
                onValueChange={(source) => setForm({ ...form, source })}
              >
                <SelectTrigger className="produit-sheet__select">
                  <SelectValue placeholder="Choisir une provenance" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {Object.entries(CLIENT_SOURCES).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* ======== précision =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="sourceDetail">Précision</Label>
              <Input
                id="sourceDetail"
                placeholder={SOURCE_DETAIL_PLACEHOLDER[form.source] || 'Facultatif'}
                value={form.sourceDetail}
                onChange={(e) => setForm({ ...form, sourceDetail: e.target.value })}
                required={form.source === 'autre'}
              />
            </div>
          </section>

          <Separator />

          {/* ================= Statut ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Statut</h3>

            {/* ======== client ou prospect =========== */}
            <div className="produit-sheet__field">
              <Label>Type</Label>
              <Select
                value={form.status}
                onValueChange={(value) => setForm({ ...form, status: value })}
              >
                <SelectTrigger className="produit-sheet__select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="client">Client commercial</SelectItem>
                    <SelectItem value="prospect">Prospect</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* ======== actif =========== */}
            <div className="marque-sheet__checkbox-field">
              <Label htmlFor="isActive">Client actif</Label>
              <Checkbox
                id="isActive"
                className="marque-sheet__checkbox"
                checked={form.isActive}
                onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
              />
            </div>
          </section>
        </form>

        {/* footer du formulaire  */}
        <SheetFooter className="produit-sheet__footer">
          <SheetClose asChild>
            <Button type="button" variant="outline">Annuler</Button>
          </SheetClose>
          <Button type="submit" form="commercial-client-form">Enregistrer</Button>
        </SheetFooter>

      </SheetContent>
      <CompanySheet
        open={companySheetOpen}
        onOpenChange={setCompanySheetOpen}
        initialValues={initialValues?.company}
        onCompanyCreated={handleCompanyCreated}
      />

    </Sheet>
  )
}
