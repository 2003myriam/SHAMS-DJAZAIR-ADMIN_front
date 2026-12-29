// Créance reprise de Fatoura (29/12) : une facture émise dans Fatoura avant la bascule et pas encore payée.
// Elle s'encaisse ensuite comme une facture (Factures, Qui doit quoi, chèques), mais ne compte ni dans la TVA,
// ni dans la déclaration, ni dans le bénéfice (déjà déclarée dans Fatoura).
import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { parseDA } from '@/lib/money'
import { API, authHeaders } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { Field, SelectField, errorMessage } from '../finance/common'
import { PAYMENT_MODES, todayDZ } from './invoiceLabels'

const EMPTY = { company: null, originalNumber: '', issuedAt: '', dueDate: '', originalTotal: '', amount: '', paymentMode: 'virement', note: '' }

function CompanyPicker({ value, onChange }) {
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 250)
  const [results, setResults] = useState([])
  useEffect(() => {
    if (!debounced.trim()) return undefined
    let alive = true
    axios.get(`${API}/companies`, { headers: authHeaders(), params: { search: debounced.trim(), limit: 8 } })
      .then((r) => alive && setResults(r.data.data || []))
      .catch(() => alive && setResults([]))
    return () => { alive = false }
  }, [debounced])
  if (value) {
    return (
      <div className="grid gap-1.5">
        <Label>Client</Label>
        <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span className="font-medium">{value.name}</span>
          <Button variant="ghost" size="icon" className="ms-auto size-6" title="Changer" onClick={() => onChange(null)}><X /></Button>
        </div>
      </div>
    )
  }
  return (
    <div className="relative grid gap-1.5">
      <Label htmlFor="rep-company">Client (entreprise)</Label>
      <Input id="rep-company" placeholder="Nom de l'entreprise..." value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
      {search.trim() && debounced.trim() && (
        <div className="absolute top-full z-50 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
          {results.length === 0 ? <p className="px-2 py-1.5 text-sm text-muted-foreground">Aucune entreprise (importez ou ajoutez-la dans Clients → Entreprises).</p>
            : results.map((c) => (
              <button key={c._id} type="button" className="w-full rounded px-2 py-1.5 text-start text-sm hover:bg-muted" onClick={() => { onChange({ id: c._id, name: c.name }); setSearch('') }}>
                {c.name}{c.NIF ? <span className="ms-2 text-xs text-muted-foreground">NIF {c.NIF}</span> : null}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

export function RepriseDialog({ open, onOpenChange, onSaved }) {
  const [form, setForm] = useState(EMPTY)
  const [sending, setSending] = useState(false)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const close = (o) => { if (!o) setForm(EMPTY); onOpenChange(o) }

  const submit = async (again) => {
    const amount = parseDA(form.amount)
    const originalTotal = form.originalTotal.trim() ? parseDA(form.originalTotal) : undefined
    if (!Number.isInteger(amount) || amount <= 0) return toast.error('Reste à payer invalide.')
    if (originalTotal !== undefined && !Number.isInteger(originalTotal)) return toast.error('Montant de la facture invalide.')
    setSending(true)
    try {
      const res = await axios.post(`${API}/invoices/reprises`, {
        companyId: form.company.id, originalNumber: form.originalNumber.trim(), issuedAt: form.issuedAt, dueDate: form.dueDate || form.issuedAt,
        originalTotal, amount, paymentMode: form.paymentMode, note: form.note.trim(),
      }, { headers: authHeaders() })
      toast.success(res.data.message)
      onSaved?.()
      if (again) setForm({ ...EMPTY, company: form.company })
      else close(false)
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer la créance."))
    } finally {
      setSending(false)
    }
  }
  const ready = form.company && form.originalNumber.trim() && form.issuedAt && form.amount.trim()

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Créance reprise de Fatoura</DialogTitle>
          <DialogDescription>
            Une facture émise dans Fatoura et pas encore (entièrement) payée. Elle s'encaisse ensuite ici comme les autres factures.
            Elle ne compte ni dans la TVA ni dans la déclaration (déjà déclarée dans Fatoura), ni dans le bénéfice.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><CompanyPicker value={form.company} onChange={set('company')} /></div>
          <Field id="rep-num" label="N° de la facture Fatoura"><Input id="rep-num" maxLength={60} value={form.originalNumber} onChange={(e) => set('originalNumber')(e.target.value)} /></Field>
          <SelectField id="rep-mode" label="Mode de paiement prévu" value={form.paymentMode} onChange={set('paymentMode')} options={PAYMENT_MODES} />
          <Field id="rep-date" label="Date de la facture"><Input id="rep-date" type="date" max={todayDZ()} value={form.issuedAt} onChange={(e) => set('issuedAt')(e.target.value)} /></Field>
          <Field id="rep-due" label="Échéance" hint="Vide : à la date de la facture"><Input id="rep-due" type="date" min={form.issuedAt || undefined} value={form.dueDate} onChange={(e) => set('dueDate')(e.target.value)} /></Field>
          <Field id="rep-total" label="Montant de la facture (DA, facultatif)"><Input id="rep-total" inputMode="decimal" value={form.originalTotal} onChange={(e) => set('originalTotal')(e.target.value)} /></Field>
          <Field id="rep-amount" label="Reste à payer (DA)"><Input id="rep-amount" inputMode="decimal" value={form.amount} onChange={(e) => set('amount')(e.target.value)} /></Field>
          <div className="sm:col-span-2"><Field id="rep-note" label="Remarque (facultatif)"><Input id="rep-note" maxLength={300} value={form.note} onChange={(e) => set('note')(e.target.value)} /></Field></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>Fermer</Button>
          <Button variant="secondary" onClick={() => submit(true)} disabled={!ready || sending}>Enregistrer et en ajouter une autre</Button>
          <Button onClick={() => submit(false)} disabled={!ready || sending}>{sending ? 'Enregistrement...' : 'Enregistrer'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
