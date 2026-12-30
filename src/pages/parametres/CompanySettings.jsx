// Paramètres > Société et facturation (/parametres/societe) — admin.
// Coordonnées et identifiants fiscaux imprimés sur les proformas, TVA, validité par défaut des offres.
// Les proformas déjà émises gardent les valeurs du jour de leur émission.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { parseDA, parsePercent, toInputDA, toInputPercent } from '@/lib/money'
import { API, authHeaders } from '../demandes/pipeline'
import { SignatureCachetCard } from './SignatureCachet'
import '../products/Produits.css'
import '../demandes/Demandes.css'

const TEXT_FIELDS = [
  { section: 'Société', fields: [
    { key: 'legalName', label: 'Raison sociale', required: true },
    { key: 'address', label: 'Adresse', required: true },
    { key: 'phones', label: 'Téléphones', required: true },
    { key: 'email', label: 'Email', required: true },
    { key: 'activity', label: 'Activité principale' },
  ] },
  { section: 'Identifiants fiscaux', fields: [
    { key: 'RC', label: 'RC (registre de commerce)' },
    { key: 'NIF', label: "NIF (identification fiscale)" },
    { key: 'NIS', label: 'NIS (identification statistique)' },
    { key: 'AI', label: "AI (article d'imposition)" },
  ] },
  { section: 'Banque', fields: [
    { key: 'bankName', label: 'Banque' },
    { key: 'RIB', label: 'RIB' },
  ] },
]

function CompanySettings() {
  const canEdit = usePermission('settings', 'update')
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    axios
      .get(`${API}/settings/company`, { headers: authHeaders() })
      .then((res) => {
        const s = res.data.data
        setForm({
          ...s,
          vat: toInputPercent(s.vatRateBp),
          minMarkup: toInputPercent(s.minMarkupBp),
          maxDiscount: toInputPercent(s.maxDiscountBp ?? 1000),
          quoteValidityDays: String(s.quoteValidityDays),
          invoiceDueDays: String(s.invoiceDueDays ?? 0),
          stampRate: toInputPercent(s.stampRateBp ?? 100),
          stampMin: toInputDA(s.stampMinimum ?? 500),
          stampCapDA: toInputDA(s.stampCap ?? 250000),
        })
      })
      .catch(() => toast.error('Impossible de charger les paramètres.'))
  }, [])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const vatRateBp = parsePercent(form.vat)
    const minMarkupBp = parsePercent(form.minMarkup) ?? 0
    const maxDiscountBp = parsePercent(form.maxDiscount) ?? 0
    if (!Number.isInteger(maxDiscountBp) || maxDiscountBp < 0 || maxDiscountBp > 10000) return toast.error('Remise maximale : entre 0 et 100 %.')
    const quoteValidityDays = Number(form.quoteValidityDays)
    if (!Number.isInteger(vatRateBp) || vatRateBp < 0 || vatRateBp > 10000) return toast.error('Taux de TVA invalide.')
    if (!Number.isInteger(minMarkupBp) || minMarkupBp < 0) return toast.error('Majoration minimale invalide.')
    if (!Number.isInteger(quoteValidityDays) || quoteValidityDays < 1 || quoteValidityDays > 365) return toast.error('Validité : entre 1 et 365 jours.')
    const invoiceDueDays = Number(form.invoiceDueDays)
    if (!Number.isInteger(invoiceDueDays) || invoiceDueDays < 0 || invoiceDueDays > 365) return toast.error('Échéance : entre 0 et 365 jours.')
    const stampRateBp = parsePercent(form.stampRate) ?? 0
    const stampMinimum = parseDA(form.stampMin) ?? 0
    const stampCap = parseDA(form.stampCapDA) ?? 0
    if (!Number.isInteger(stampRateBp) || stampRateBp < 0 || !Number.isInteger(stampMinimum) || !Number.isInteger(stampCap)) return toast.error('Droit de timbre : valeurs invalides.')

    const body = { vatRateBp, minMarkupBp, maxDiscountBp, quoteValidityDays, invoiceDueDays, stampRateBp, stampMinimum, stampCap, defaultDeliveryTerms: form.defaultDeliveryTerms || '', defaultPaymentTerms: form.defaultPaymentTerms || '' }
    for (const group of TEXT_FIELDS) for (const f of group.fields) body[f.key] = form[f.key] || ''

    setSaving(true)
    try {
      await axios.put(`${API}/settings/company`, body, { headers: authHeaders() })
      toast.success('Paramètres enregistrés')
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Société et facturation</h1>
            <p className="produits__subtitle">
              Imprimé sur les proformas. Les documents déjà émis gardent les valeurs du jour de leur émission.
            </p>
          </div>
        </div>

        {!form ? (
          <p className="text-sm text-muted-foreground">Chargement...</p>
        ) : (
          <form onSubmit={submit} className="demande-form">
            {TEXT_FIELDS.map((group) => (
              <section key={group.section} className="demande-card">
                <h2 className="demande-card__title">{group.section}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {group.fields.map((f) => (
                    <div key={f.key} className="grid gap-1.5">
                      <Label htmlFor={`s-${f.key}`}>{f.label}{f.required && ' *'}</Label>
                      <Input id={`s-${f.key}`} value={form[f.key] || ''} onChange={set(f.key)} disabled={!canEdit} required={f.required} />
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <section className="demande-card">
              <h2 className="demande-card__title">Proformas</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="s-vat">TVA (%)</Label>
                  <Input id="s-vat" inputMode="decimal" value={form.vat} onChange={set('vat')} disabled={!canEdit} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="s-validity">Validité par défaut (jours)</Label>
                  <Input id="s-validity" inputMode="numeric" value={form.quoteValidityDays} onChange={set('quoteValidityDays')} disabled={!canEdit} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="s-minmarkup">Alerte sous la majoration (%)</Label>
                  <Input id="s-minmarkup" inputMode="decimal" value={form.minMarkup} onChange={set('minMarkup')} disabled={!canEdit} placeholder="0 = pas d'alerte" />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="s-delivery">Délais de livraison (par défaut)</Label>
                <Textarea id="s-delivery" value={form.defaultDeliveryTerms || ''} onChange={set('defaultDeliveryTerms')} disabled={!canEdit} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="s-payment">Modalités de paiement (par défaut)</Label>
                <Textarea id="s-payment" value={form.defaultPaymentTerms || ''} onChange={set('defaultPaymentTerms')} disabled={!canEdit} />
              </div>
            </section>

            <section className="demande-card">
              <h2 className="demande-card__title">Factures</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="s-due">Échéance par défaut (jours, 0 = à réception)</Label>
                  <Input id="s-due" inputMode="numeric" value={form.invoiceDueDays} onChange={set('invoiceDueDays')} disabled={!canEdit} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="s-max-discount">Remise maximale des commerciaux (%)</Label>
                  <Input id="s-max-discount" inputMode="decimal" value={form.maxDiscount} onChange={set('maxDiscount')} disabled={!canEdit} />
                  <span className="text-xs text-muted-foreground">Remise sur le HT, avant TVA. Au-delà, seul l'administrateur peut l'accorder.</span>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Droit de timbre : ajouté sous le TTC quand le paiement prévu est en espèces. Faites confirmer ces valeurs par votre comptable.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="s-stamp-rate">Taux du timbre (%)</Label>
                  <Input id="s-stamp-rate" inputMode="decimal" value={form.stampRate} onChange={set('stampRate')} disabled={!canEdit} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="s-stamp-min">Minimum (DA)</Label>
                  <Input id="s-stamp-min" inputMode="decimal" value={form.stampMin} onChange={set('stampMin')} disabled={!canEdit} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="s-stamp-cap">Plafond (DA, 0 = aucun)</Label>
                  <Input id="s-stamp-cap" inputMode="decimal" value={form.stampCapDA} onChange={set('stampCapDA')} disabled={!canEdit} />
                </div>
              </div>
            </section>

            {canEdit && (
              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
              </div>
            )}
          </form>
        )}
        {/* hors du formulaire : chaque image est enregistrée tout de suite */}
        {form && canEdit && <div className="demande-form mt-6"><SignatureCachetCard /></div>}
      </Main>
    </>
  )
}

// jours fériés : retirés des délais de livraison (jours ouvrables, week-end vendredi + samedi)
function HolidaysCard({ canEdit }) {
  const [list, setList] = useState(null)
  const [day, setDay] = useState('')
  const [label, setLabel] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    axios.get(`${API}/settings/holidays`, { headers: authHeaders() })
      .then((res) => {
        setList(res.data.data)
      })
      .catch(() => setList([]))
  }, [])
  const save = async (next) => {
    setSaving(true)
    try {
      const res = await axios.put(`${API}/settings/holidays`, { holidays: next }, { headers: authHeaders() })
      setList(res.data.data)
      toast.success(res.data.message)
      return true
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer les jours fériés.")
      return false
    } finally {
      setSaving(false)
    }
  }
  const add = async () => {
    if (!day) return
    if (list.some((h) => h.day === day)) return toast.error('Cette date est déjà dans la liste.')
    if (await save([...list, { day, label: label.trim() }])) { setDay(''); setLabel('') }
  }
  const fr = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
  return (
    <section className="demande-card">
      <p className="text-sm text-muted-foreground">Retirés des délais de livraison (comptés en jours ouvrables ; vendredi et samedi ne comptent jamais).</p>
      {!list ? <p className="text-sm text-muted-foreground">Chargement...</p> : (
        <>
          {list.length === 0 ? <p className="text-sm">Aucun jour férié enregistré.</p> : (
            <ul className="grid gap-1 text-sm">
              {list.map((h) => (
                <li key={h.day} className="flex items-center gap-3">
                  <span className="w-24 font-medium">{fr(h.day)}</span><span className="flex-1">{h.label}</span>
                  {canEdit && <Button size="sm" variant="ghost" disabled={saving} onClick={() => save(list.filter((x) => x.day !== h.day))}>Retirer</Button>}
                </li>
              ))}
            </ul>
          )}
          {canEdit && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <div className="grid gap-1.5"><Label htmlFor="h-day">Date</Label><Input id="h-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>
              <div className="grid gap-1.5"><Label htmlFor="h-label">Nom (facultatif)</Label><Input id="h-label" maxLength={100} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex : Aïd el-Fitr" /></div>
              <Button type="button" onClick={add} disabled={saving || !day}>Ajouter</Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// page Administration > Jours fériés
export function JoursFeries() {
  const canEdit = usePermission('settings', 'update')
  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Jours fériés</h1>
            <p className="produits__subtitle">Les jours fériés ne comptent pas dans les délais de livraison des bons de commande.</p>
          </div>
        </div>
        <HolidaysCard canEdit={canEdit} />
      </Main>
    </>
  )
}

export default CompanySettings
