// Planifier une intervention (commercial / admin), sur le même modèle que « Nouvelle demande » :
// 1. Client  2. Intervention (catégorie, contexte)  3. Quand et qui (dates, ingénieurs, urgente)  4. Où
// Le créneau est vérifié pendant la saisie : on voit tout de suite quel ingénieur est libre ou pris.
// Ouverture possible depuis une demande (?demande=), une fiche client (?client=) ou une entreprise (?company=).
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, CalendarCheck, CheckCircle2, Clock, FileText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { API, authHeaders } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { ClientPicker } from '../demandes/components/ClientPicker'
import { auditTypeLabel } from '../audits/auditLabels'
import { CATEGORIES, DURATIONS, addHours, formatSlot, personName, toDate, toDayInput } from './interventions'
import { ResponsiblePicker, responsibleFor } from './components/ResponsiblePicker'
import '../products/Produits.css'
import '../clients/Clients.css'
import '../demandes/Demandes.css'
import './Interventions.css'

const EMPTY_FORM = {
  category: '',
  categoryDetail: '',
  context: '',
  day: '',
  startTime: '09:00',
  endTime: '11:00',
  multiDay: false,
  endDay: '',
  engineers: [],
  responsible: '',
  urgent: false,
  location: '',
  siteContactName: '',
  siteContactPhone: '',
}

function NouvelleIntervention() {
  const canCreate = usePermission('interventions', 'create')
  const [searchParams] = useSearchParams()

  // ==========================================
  // 1. Client (+ demande liée)
  // ==========================================
  const [client, setClient] = useState(null)
  const [clientSheetOpen, setClientSheetOpen] = useState(false)
  const [demande, setDemande] = useState(null)
  // demande d'audit d'origine (ouvert depuis « Planifier l'audit »)
  const [auditRequest, setAuditRequest] = useState(null)
  const [company, setCompany] = useState(null)
  const [companyContacts, setCompanyContacts] = useState([])
  // ?date=AAAA-MM-JJ : ouvert depuis un jour du calendrier
  const [form, setForm] = useState(() => {
    const date = searchParams.get('date')
    return /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? { ...EMPTY_FORM, day: date } : EMPTY_FORM
  })
  const set = (changes) => setForm((f) => ({ ...f, ...changes }))

  // nouveau client : le lieu prend son adresse (sauf si on l'a déjà modifié à la main)
  const chooseClient = (next) => {
    setForm((f) => ({
      ...f,
      location: !f.location || f.location === client?.address ? next?.address || '' : f.location,
    }))
    setClient(next)
  }

  const loadClient = (id) =>
    axios
      .get(`${API}/commercial-clients/${id}`, { headers: authHeaders() })
      .then((res) => chooseClient(res.data.data))
      .catch(() => toast.error('Client introuvable.'))

  const presetClientId = searchParams.get('client')
  const presetDemandeId = searchParams.get('demande')
  const presetCompanyId = searchParams.get('company')
  const presetAuditId = searchParams.get('audit')
  // contact d'une demande d'audit pas encore client : pré-remplit la création du client
  const [clientPrefill, setClientPrefill] = useState(null)

  // ==========================================
  // Ouvert depuis « Planifier l'audit » (?audit=<id>) :
  // on récupère la demande d'audit et on pré-remplit le formulaire
  // ==========================================
  useEffect(() => {
    if (!presetAuditId) return // pas ouvert depuis un audit : rien à faire

    const getAudit = async () => {
      try {
        const token = localStorage.getItem('token')

        // 1. Récupérer la demande d'audit (GET /audit-requests/:id)
        const response = await axios.get(`${import.meta.env.VITE_API_URL}/audit-requests/${presetAuditId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const audit = response.data.data
        setAuditRequest(audit)

        const fullName = `${audit.firstName || ''} ${audit.lastName || ''}`.trim()

        // adresse complète : "adresse, ville, wilaya" (sans les champs vides)
        const address = [audit.site?.address, audit.site?.city, audit.site?.wilaya].filter(Boolean).join(', ')

        // 2. Contexte : une ligne par information remplie par le client
        const lines = [`Demande d'audit du site — ${audit.companyName}`]
        if (audit.auditTypes?.length > 0) {
          const types = audit.auditTypes.map((type) => auditTypeLabel(type, audit))
          lines.push(`Type(s) : ${types.join(', ')}`)
        }
        if (audit.installation?.description) lines.push(`Installation : ${audit.installation.description}`)
        if (audit.installation?.knownIssues) lines.push(`Problèmes constatés : ${audit.installation.knownIssues}`)
        if (audit.message) lines.push(`Message du client : ${audit.message}`)

        // 3. Date souhaitée par le client : seulement si elle n'est pas déjà passée
        let day = ''
        if (audit.preferredDate && new Date(audit.preferredDate) > new Date()) {
          day = toDayInput(new Date(audit.preferredDate))
        }

        // 4. Remplir le formulaire (sans écraser ce qui est déjà saisi)
        setForm((prev) => ({
          ...prev,
          category: 'audit_energetique',
          context: prev.context || lines.join('\n'),
          location: prev.location || address,
          day: prev.day || day,
          siteContactName: prev.siteContactName || fullName,
          siteContactPhone: prev.siteContactPhone || audit.phone || '',
        }))

        // 5. Chercher si ce contact existe déjà dans les clients (même email ou même téléphone)
        let duplicates = []
        try {
          const duplicatesResponse = await axios.get(`${import.meta.env.VITE_API_URL}/commercial-clients/duplicates`, {
            params: { email: audit.email, phone: audit.phone },
            headers: { Authorization: `Bearer ${token}` },
          })
          duplicates = duplicatesResponse.data.data || []
        } catch {
          // la recherche a échoué : on continue, le client pourra être créé ou cherché à la main
          duplicates = []
        }

        if (duplicates.length === 1) {
          // un seul client trouvé : on le choisit automatiquement
          loadClient(duplicates[0]._id)
        } else {
          // aucun client (ou plusieurs) : on ouvre « Créer le client » pré-rempli
          setClientPrefill({
            fullName,
            email: audit.email || '',
            phone: audit.phone || '',
            position: audit.jobTitle || '',
            address,
            source: 'site_web',
            // entreprise de l'audit : sélectionnée si elle existe déjà, sinon pré-remplit « Ajouter une entreprise »
            // (pas d'email : l'audit contient seulement celui du contact)
            company: {
              name: audit.companyName || '',
              address,
              activitySectorIds: audit.activitySectorId ? [audit.activitySectorId._id] : [],
            },
          })
          setClientSheetOpen(true)
        }
      } catch (error) {
        toast.error(error.response?.data?.message || "Impossible de récupérer la demande d'audit.")
      }
    }
    getAudit()
  }, [presetAuditId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ouvert depuis une demande (?demande=), un client (?client=) ou une entreprise (?company=)
  useEffect(() => {
    if (presetAuditId) return // déjà géré au-dessus

    if (presetDemandeId) {
      axios
        .get(`${API}/demandes/${presetDemandeId}`, { headers: authHeaders() })
        .then((res) => {
          const d = res.data.data
          setDemande(d)
          if (d.clientId?._id) loadClient(d.clientId._id)
          if (d.description) setForm((f) => ({ ...f, context: f.context || d.description }))
        })
        .catch(() => toast.error('Demande introuvable.'))
    } else if (presetClientId) {
      loadClient(presetClientId)
    } else if (presetCompanyId) {
      const headers = authHeaders()
      Promise.all([
        axios.get(`${API}/companies/${presetCompanyId}`, { headers }),
        axios.get(`${API}/commercial-clients`, { params: { companyId: presetCompanyId, limit: 200 }, headers }),
      ])
        .then(([companyRes, contactsRes]) => {
          const contacts = contactsRes.data.data || []
          setCompany(companyRes.data.data)
          setCompanyContacts(contacts)
          if (contacts.length === 1) loadClient(contacts[0]._id)
          if (contacts.length === 0) setClientSheetOpen(true)
        })
        .catch(() => toast.error('Entreprise introuvable.'))
    }
  }, [presetAuditId, presetDemandeId, presetClientId, presetCompanyId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ==========================================
  // 3. Quand et qui : créneau + disponibilité des ingénieurs
  // ==========================================
  const [engineers, setEngineers] = useState([])
  useEffect(() => {
    axios
      .get(`${API}/interventions/engineers`, { headers: authHeaders() })
      .then((res) => setEngineers(res.data.data || []))
      .catch(() => toast.error('Impossible de récupérer les ingénieurs.'))
  }, [])

  const start = toDate(form.day, form.startTime)
  const end = toDate(form.multiDay ? form.endDay : form.day, form.endTime)
  const slotError =
    !form.day ? '' :
    form.multiDay && !form.endDay ? '' :
    !start || !end ? 'Indiquez les heures.' :
    end <= start ? 'La fin doit être après le début.' : ''
  const slotReady = Boolean(start && end && !slotError)

  // on vérifie le créneau pour TOUS les ingénieurs : chacun est affiché « libre » ou « pris »
  const slotKey = slotReady ? `${start.toISOString()}|${end.toISOString()}|${engineers.length}` : ''
  const debouncedSlotKey = useDebounced(slotKey, 300)
  const [availability, setAvailability] = useState({ key: '', conflicts: [], absences: [] })
  useEffect(() => {
    if (!debouncedSlotKey || engineers.length === 0) return
    const [s, e] = debouncedSlotKey.split('|')
    let cancelled = false
    axios
      .post(
        `${API}/interventions/check-conflicts`,
        { engineers: engineers.map((u) => u._id), start: s, end: e },
        { headers: authHeaders() }
      )
      .then((res) => !cancelled && setAvailability({ key: debouncedSlotKey, conflicts: res.data.conflicts || [], absences: res.data.absences || [] }))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [debouncedSlotKey, engineers])
  const checked = slotReady && availability.key === slotKey
  const conflicts = checked ? availability.conflicts : []
  // RH (29/12) : ingénieurs en arrêt maladie sur ce créneau (avertissement seulement)
  const absentBy = Object.fromEntries((checked ? availability.absences || [] : []).map((a) => [a.userId, a]))
  const selectedAbsent = form.engineers.map((id) => absentBy[id]).filter(Boolean)

  // ingénieur -> interventions qui le bloquent sur ce créneau
  const busyByEngineer = {}
  conflicts.forEach((c) => c.engineers.forEach((e) => (busyByEngineer[e._id] = [...(busyByEngineer[e._id] || []), c])))
  const selectedConflicts = conflicts.filter((c) => c.engineers.some((e) => form.engineers.includes(e._id)))
  const hasConflict = selectedConflicts.length > 0

  const toggleEngineer = (id) =>
    set({ engineers: form.engineers.includes(id) ? form.engineers.filter((x) => x !== id) : [...form.engineers, id] })

  const applyDuration = (d) => {
    if (d.hours) set({ endTime: addHours(form.startTime || '09:00', d.hours), multiDay: false })
    else set({ startTime: d.start, endTime: d.end, multiDay: false })
  }

  // ==========================================
  // Envoi
  // ==========================================
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!client) return toast.error('Choisissez ou créez le client.')
    if (!form.category) return toast.error("Choisissez la catégorie de l'intervention.")
    if (form.category === 'autre' && !form.categoryDetail.trim()) return toast.error('Précisez la catégorie « Autre ».')
    if (!form.context.trim()) return toast.error('Décrivez ce qu’il faut faire (contexte).')
    if (!slotReady) return toast.error(slotError || 'Indiquez la date et les heures.')
    if (form.engineers.length === 0) return toast.error('Choisissez au moins un ingénieur.')
    const responsible = responsibleFor(form.engineers, form.responsible)
    if (!responsible) return toast.error("Désignez l'ingénieur responsable.")
    if (hasConflict && !form.urgent) return toast.error('Ce créneau est déjà pris : changez l’heure, l’ingénieur, ou cochez « Urgente ».')
    if (!form.location.trim()) return toast.error("Indiquez le lieu de l'intervention.")

    setSaving(true)
    try {
      const res = await axios.post(
        `${API}/interventions`,
        {
          clientId: client._id,
          demandeId: demande?._id,
          auditRequestId: auditRequest?._id,
          category: form.category,
          categoryDetail: form.categoryDetail,
          context: form.context,
          engineers: form.engineers,
          responsible,
          start: start.toISOString(),
          end: end.toISOString(),
          urgent: form.urgent,
          location: form.location,
          siteContact: { name: form.siteContactName, phone: form.siteContactPhone },
        },
        { headers: authHeaders() }
      )
      setCreated(res.data.data)
      toast.success(res.data.message)
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible de planifier l'intervention.")
      // le créneau a pu être pris entre-temps : on revérifie
      if (error.response?.status === 409) setAvailability({ key: '', conflicts: [], absences: [] })
    } finally {
      setSaving(false)
    }
  }

  const resetAll = () => {
    setCreated(null)
    setClient(null)
    setDemande(null)
    setAuditRequest(null)
    setForm(EMPTY_FORM)
  }

  if (!canCreate) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Seuls les commerciaux et l'admin planifient les interventions.</p>
        </Main>
      </>
    )
  }

  // ==========================================
  // Confirmation
  // ==========================================
  if (created) {
    const pending = created.status === 'en_attente_validation'
    return (
      <>
        <Header />
        <Main>
          <div className="demande-done">
            {pending ? <Clock className="demande-done__icon intervention-done__icon--pending" /> : <CheckCircle2 className="demande-done__icon" />}
            <h1 className="demande-done__title">
              Intervention {created.number} {pending ? "envoyée à l'admin" : 'planifiée'}
            </h1>
            <p className="demande-done__text">
              {created.clientId?.fullName}
              {created.clientId?.companyId?.name ? ` — ${created.clientId.companyId.name}` : ''} · {formatSlot(created.start, created.end)}
            </p>
            <p className="demande-done__text">
              {pending
                ? "Le créneau est déjà pris : l'admin décide si l'urgence passe. Vous serez prévenu de sa décision."
                : `${created.engineers.map(personName).join(', ')} ${created.engineers.length > 1 ? 'ont été prévenus' : 'a été prévenu'}.`}
            </p>
            <div className="demande-done__actions">
              <Button asChild variant="outline">
                <Link to={`/interventions/${created._id}`}>Voir l'intervention</Link>
              </Button>
              <Button onClick={resetAll}>
                <Plus />
                Planifier une autre intervention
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
            <h1 className="produits__title">Planifier une intervention</h1>
            <p className="produits__subtitle">Étude, réalisation, maintenance, diagnostic... Commencez par retrouver le client.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="demande-form">
          {/* ================= 1. CLIENT ================= */}
          <section className="demande-card">
            <h2 className="demande-card__title">
              <span className="demande-card__step">1</span>
              Client
            </h2>
            {demande && (
              <p className="intervention-linked">
                <FileText />
                Liée à la demande <Link to={`/demandes/${demande._id}`}>{demande.number}</Link>
              </p>
            )}
            {auditRequest && (
              <p className="intervention-linked">
                <FileText />
                Liée à la <Link to={`/audits/${auditRequest._id}`}>demande d'audit de {auditRequest.companyName}</Link>
              </p>
            )}
            <ClientPicker
              client={client}
              onChange={chooseClient}
              company={company}
              companyContacts={companyContacts}
              companyQuestion={company ? `Pour quel contact chez ${company.name} ?` : undefined}
              sheetOpen={clientSheetOpen}
              onSheetOpenChange={setClientSheetOpen}
              prefill={clientPrefill}
            />
          </section>

          {/* ================= 2. INTERVENTION ================= */}
          <Step number={2} title="Intervention" disabled={!client}>
            <div className="produit-sheet__row">
              <div className="produit-sheet__field">
                <Label>Catégorie</Label>
                <Select value={form.category} onValueChange={(category) => set({ category })}>
                  <SelectTrigger className="produit-sheet__select">
                    <SelectValue placeholder="Choisir..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.key} value={c.key}>
                          <span className="intervention-dot" style={{ background: c.color }} />
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              {form.category === 'autre' && (
                <div className="produit-sheet__field">
                  <Label htmlFor="categoryDetail">Précision</Label>
                  <Input
                    id="categoryDetail"
                    placeholder="Ex : expertise après sinistre"
                    value={form.categoryDetail}
                    onChange={(e) => set({ categoryDetail: e.target.value })}
                  />
                </div>
              )}
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="context">Contexte</Label>
              <Textarea
                id="context"
                rows={4}
                placeholder="Ce qu'il faut faire, le problème signalé, le matériel à prévoir..."
                value={form.context}
                onChange={(e) => set({ context: e.target.value })}
              />
            </div>
          </Step>

          {/* ================= 3. QUAND ET QUI ================= */}
          <Step number={3} title="Quand et qui" disabled={!client}>
            <div className="produit-sheet__row">
              <div className="produit-sheet__field">
                <Label htmlFor="day">{form.multiDay ? 'Du' : 'Date'}</Label>
                <Input id="day" type="date" value={form.day} onChange={(e) => set({ day: e.target.value })} />
              </div>
              <div className="produit-sheet__field">
                <Label htmlFor="startTime">De</Label>
                <Input id="startTime" type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} />
              </div>
              {form.multiDay && (
                <div className="produit-sheet__field">
                  <Label htmlFor="endDay">Au</Label>
                  <Input id="endDay" type="date" min={form.day} value={form.endDay} onChange={(e) => set({ endDay: e.target.value })} />
                </div>
              )}
              <div className="produit-sheet__field">
                <Label htmlFor="endTime">À</Label>
                <Input id="endTime" type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
              </div>
            </div>

            <div className="intervention-durations">
              {DURATIONS.map((d) => (
                <button type="button" key={d.key} className="intervention-chip" onClick={() => applyDuration(d)}>
                  {d.label}
                </button>
              ))}
              <label className="intervention-chip intervention-chip--check">
                <Checkbox checked={form.multiDay} onCheckedChange={(v) => set({ multiDay: v === true, endDay: form.endDay || form.day })} />
                Sur plusieurs jours
              </label>
            </div>
            {slotError && <p className="intervention-hint intervention-hint--error">{slotError}</p>}

            <div className="produit-sheet__field">
              <Label>Ingénieurs</Label>
              {!slotReady && <p className="intervention-hint">Choisissez la date pour voir qui est libre.</p>}
              <div className="intervention-engineers">
                {engineers.length === 0 && <p className="intervention-hint">Aucun ingénieur actif.</p>}
                {engineers.map((u) => {
                  const selected = form.engineers.includes(u._id)
                  const busy = busyByEngineer[u._id]
                  return (
                    <button
                      type="button"
                      key={u._id}
                      className={`intervention-engineer ${selected ? 'is-selected' : ''} ${busy ? 'is-busy' : ''}`}
                      aria-pressed={selected}
                      onClick={() => toggleEngineer(u._id)}
                    >
                      <span className="client__avatar">{(u.firstName?.[0] || '').toUpperCase()}</span>
                      <span className="intervention-engineer__name">{personName(u)}</span>
                      {checked && (
                        <span className="intervention-engineer__state">{busy ? `pris (${busy.map((c) => c.number).join(', ')})` : absentBy[u._id] ? 'en arrêt maladie' : 'libre'}</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
            <ResponsiblePicker engineers={engineers} selectedIds={form.engineers} value={form.responsible} onChange={(v) => set({ responsible: v })} />

            {selectedAbsent.length > 0 && (
              <div className="intervention-conflict">
                <AlertTriangle />
                <div>
                  {selectedAbsent.map((a) => <p key={a.leaveId}><strong>{a.name}</strong> est en arrêt maladie du {a.startDay.slice(8, 10)}/{a.startDay.slice(5, 7)} au {a.endDay.slice(8, 10)}/{a.endDay.slice(5, 7)}.</p>)}
                  <p className="intervention-hint">Vous pouvez le garder : l'admin sera prévenu pour le contacter et le maintenir, ou refuser (vous serez alors notifié pour le remplacer).</p>
                </div>
              </div>
            )}
            {/* chevauchement : message calme + explication */}
            {hasConflict && (
              <div className="intervention-conflict">
                <AlertTriangle />
                <div>
                  {selectedConflicts.map((c) => (
                    <p key={c._id}>
                      <strong>{c.engineers.filter((e) => form.engineers.includes(e._id)).map((e) => e.name).join(', ')}</strong>{' '}
                      {c.engineers.filter((e) => form.engineers.includes(e._id)).length > 1 ? 'sont' : 'est'} déjà sur {c.number}
                      {c.client ? ` chez ${c.client}` : ''} · {formatSlot(c.start, c.end)}
                    </p>
                  ))}
                  <p className="intervention-hint">
                    Changez l'heure ou l'ingénieur. Si c'est vraiment urgent, cochez « Urgente » : l'admin décidera si elle passe avant.
                  </p>
                </div>
              </div>
            )}

            <label className="intervention-urgent">
              <Checkbox checked={form.urgent} onCheckedChange={(v) => set({ urgent: v === true })} />
              <span>
                <strong>Urgente</strong>
                <span className="intervention-hint">
                  {hasConflict
                    ? "Elle sera envoyée à l'admin, qui décidera si elle remplace l'autre intervention."
                    : 'À cocher seulement si elle ne peut pas attendre.'}
                </span>
              </span>
            </label>
          </Step>

          {/* ================= 4. OÙ ================= */}
          <Step number={4} title="Où" disabled={!client}>
            <div className="produit-sheet__field">
              <Label htmlFor="location">Lieu</Label>
              <Input
                id="location"
                placeholder="Adresse du site"
                value={form.location}
                onChange={(e) => set({ location: e.target.value })}
              />
              {client?.address && form.location === client.address && (
                <p className="intervention-hint">Adresse du client — modifiable si l'intervention a lieu ailleurs.</p>
              )}
            </div>
            <div className="produit-sheet__row">
              <div className="produit-sheet__field">
                <Label htmlFor="siteContactName">Contact sur place</Label>
                <Input
                  id="siteContactName"
                  placeholder="Nom (facultatif)"
                  value={form.siteContactName}
                  onChange={(e) => set({ siteContactName: e.target.value })}
                />
              </div>
              <div className="produit-sheet__field">
                <Label htmlFor="siteContactPhone">Téléphone</Label>
                <Input
                  id="siteContactPhone"
                  placeholder="Facultatif"
                  value={form.siteContactPhone}
                  onChange={(e) => set({ siteContactPhone: e.target.value })}
                />
              </div>
            </div>

            <div className="demande-form__footer">
              <Button type="submit" disabled={saving || (hasConflict && !form.urgent)}>
                <CalendarCheck />
                {saving ? 'Envoi...' : hasConflict && form.urgent ? "Envoyer à l'admin pour validation" : "Planifier l'intervention"}
              </Button>
            </div>
          </Step>
        </form>
      </Main>
    </>
  )
}

// un bloc numéroté du formulaire (grisé tant que le client n'est pas choisi)
function Step({ number, title, disabled, children }) {
  return (
    <section className={`demande-card ${disabled ? 'demande-card--disabled' : ''}`} aria-disabled={disabled}>
      <h2 className="demande-card__title">
        <span className="demande-card__step">{number}</span>
        {title}
      </h2>
      {disabled ? <p className="demande-results__hint">Choisissez d'abord le client.</p> : <div className="demande-fields">{children}</div>}
    </section>
  )
}

export default NouvelleIntervention
