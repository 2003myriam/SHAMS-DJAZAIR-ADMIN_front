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
import { parsePercent, toInputPercent } from '@/lib/money'
import { API, authHeaders } from '../demandes/pipeline'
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
          quoteValidityDays: String(s.quoteValidityDays),
        })
      })
      .catch(() => toast.error('Impossible de charger les paramètres.'))
  }, [])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const vatRateBp = parsePercent(form.vat)
    const minMarkupBp = parsePercent(form.minMarkup) ?? 0
    const quoteValidityDays = Number(form.quoteValidityDays)
    if (!Number.isInteger(vatRateBp) || vatRateBp < 0 || vatRateBp > 10000) return toast.error('Taux de TVA invalide.')
    if (!Number.isInteger(minMarkupBp) || minMarkupBp < 0) return toast.error('Majoration minimale invalide.')
    if (!Number.isInteger(quoteValidityDays) || quoteValidityDays < 1 || quoteValidityDays > 365) return toast.error('Validité : entre 1 et 365 jours.')

    const body = { vatRateBp, minMarkupBp, quoteValidityDays, defaultDeliveryTerms: form.defaultDeliveryTerms || '', defaultPaymentTerms: form.defaultPaymentTerms || '' }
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

            {canEdit && (
              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
              </div>
            )}
          </form>
        )}
      </Main>
    </>
  )
}

export default CompanySettings
