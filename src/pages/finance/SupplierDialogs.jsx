// Fournisseurs à payer : saisie d'une facture fournisseur, paiement / avance, détail d'une facture, compte d'un tiers.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Ban, Download, Paperclip, Plus, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, formatRate, parseDA, toInputDA } from '@/lib/money'
import { downloadFile } from '@/lib/download'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { todayDZ } from '../factures/invoiceLabels'
import { ACCOUNTS, OUT_METHODS, PARTY_KINDS, supplierInvoiceState } from './financeLabels'
import { ChequeBadge } from './Cheques'
import {
  CategorySelect, Field, Money, PartyPicker, ReasonForm, SelectField, VatLinesEditor, emptyVatRows, errorMessage, notify, readVatForm, useCategories,
} from './common'

export const SupplierStateBadge = ({ invoice }) => {
  const s = supplierInvoiceState(invoice)
  return <span className={`invoice-state invoice-state--${s.tone}`}>{s.label}</span>
}

const uploadInvoiceFile = (id, file) => {
  const form = new FormData()
  form.append('file', file)
  return axios.put(`${API}/supplier-invoices/${id}/file`, form, { headers: authHeaders() })
}

// ------------------------------------------------------------
// Nouvelle facture fournisseur
// ------------------------------------------------------------
export function NewSupplierInvoiceDialog({ open, onOpenChange, onSaved }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {open && <SupplierInvoiceForm onDone={(inv) => { onOpenChange(false); onSaved?.(inv) }} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function SupplierInvoiceForm({ onDone, onCancel }) {
  const tree = useCategories()
  const [party, setParty] = useState(null)
  const [form, setForm] = useState({ supplierRef: '', date: todayDZ(), dueDate: '', categoryId: '', description: '' })
  const [rows, setRows] = useState(emptyVatRows('19'))
  const [other, setOther] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [orders, setOrders] = useState([])
  const [poId, setPoId] = useState('')
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const read = readVatForm(rows, other)
  const po = orders.find((o) => o._id === poId) || null

  // catégorie proposée selon le tiers : sous-traitant -> Sous-traitance, fournisseur -> Achats marchandises
  const pickParty = (p) => {
    setParty(p)
    // bons d'achat de ce fournisseur (pour comparer la facture au bon)
    setPoId('')
    setOrders([])
    if (p) {
      axios.get(`${API}/purchase-orders`, { headers: authHeaders(), params: { partyId: p.id } })
        .then((res) => setOrders(res.data.data.filter((o) => o.status !== 'annule')))
        .catch(() => setOrders([]))
    }
    if (p && tree && !form.categoryId) {
      const name = p.kind === 'subcontractor' ? 'Sous-traitance' : 'Achats marchandises'
      const cat = tree.find((c) => c.name === name && c.active)
      if (cat) set('categoryId')(cat._id)
    }
  }

  const submit = async () => {
    if (!party) return toast.error('Choisissez le fournisseur ou le sous-traitant.')
    if (!form.supplierRef.trim()) return toast.error('Indiquez le numéro de la facture du fournisseur.')
    if (!form.categoryId) return toast.error('Choisissez la catégorie.')
    if (read.error) return toast.error(read.error)
    setSending(true)
    try {
      const res = await axios.post(`${API}/supplier-invoices`, {
        party: { kind: party.kind, id: party.id }, ...form, dueDate: form.dueDate || null,
        vatLines: read.lines, other: read.other, expectedTotal: read.totals.total, purchaseOrderId: poId || null,
      }, { headers: authHeaders() })
      toast.success(res.data.message)
      if (file) {
        try { await uploadInvoiceFile(res.data.data._id, file) } catch (error) {
          toast.error(`Facture enregistrée, mais le fichier n'a pas été envoyé : ${errorMessage(error, 'réessayez depuis la facture.')}`)
        }
      }
      if (res.data.availableAdvance > 0) toast.info(`${party.name} a ${formatDA(res.data.availableAdvance)} DA d'avance : vous pouvez la déduire de cette facture.`, { duration: 10000 })
      onDone(res.data.data)
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer la facture."))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Facture fournisseur à payer</DialogTitle>
        <DialogDescription>Ce que nous devons. Le paiement (ou la déduction d'une avance) se fait ensuite depuis la facture.</DialogDescription>
      </DialogHeader>
      <PartyPicker value={party} onChange={pickParty} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="si-ref" label="N° de la facture du fournisseur">
          <Input id="si-ref" maxLength={100} value={form.supplierRef} onChange={(e) => set('supplierRef')(e.target.value)} />
        </Field>
        <CategorySelect value={form.categoryId} onChange={set('categoryId')} tree={tree} />
        <Field id="si-date" label="Date de la facture">
          <Input id="si-date" type="date" max={todayDZ()} value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </Field>
        <Field id="si-due" label="Échéance" hint="Vide = à payer à réception.">
          <Input id="si-due" type="date" min={form.date} value={form.dueDate} onChange={(e) => set('dueDate')(e.target.value)} />
        </Field>
      </div>
      <Field id="si-desc" label="Objet (facultatif)">
        <Input id="si-desc" maxLength={500} value={form.description} onChange={(e) => set('description')(e.target.value)} placeholder="Ex : câbles et disjoncteurs chantier X" />
      </Field>
      {orders.length > 0 && (
        <SelectField id="si-po" label="Bon d'achat correspondant (facultatif)" value={poId || '__none'} onChange={(v) => setPoId(v === '__none' ? '' : v)}
          options={{ __none: 'Aucun', ...Object.fromEntries(orders.map((o) => [o._id, `${o.number} — ${o.demandeNumber} — ${formatDA(o.totals.ttc)} DA TTC`])) }} />
      )}
      <VatLinesEditor rows={rows} onRows={setRows} other={other} onOther={setOther} />
      {po && !read.error && (
        <p className={`text-sm ${read.totals.ht === po.totals.ht ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
          Bon {po.number} : {formatDA(po.totals.ht)} DA HT · facture : {formatDA(read.totals.ht)} DA HT
          {read.totals.ht === po.totals.ht ? ' — identique.' : ` — écart de ${formatDA(read.totals.ht - po.totals.ht)} DA HT : vérifiez les prix et les quantités.`}
        </p>
      )}
      <Field id="si-file" label="Fichier de la facture (facultatif)" hint="PDF ou photo, 10 Mo.">
        <Input id="si-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Annuler</Button>
        <Button onClick={submit} disabled={sending}>{sending ? 'Enregistrement...' : 'Enregistrer la facture'}</Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Paiement fournisseur (règle une ou plusieurs factures ; le reste = avance)
// ------------------------------------------------------------
export function SupplierPaymentDialog({ open, onOpenChange, onSaved, party, invoiceId, balances }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {open && <SupplierPaymentForm initialParty={party} invoiceId={invoiceId} balances={balances} onDone={() => { onOpenChange(false); onSaved?.() }} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function SupplierPaymentForm({ initialParty, invoiceId, balances, onDone, onCancel }) {
  const [party, setParty] = useState(initialParty || null)
  const [invoices, setInvoices] = useState(null)
  const [picked, setPicked] = useState({}) // invoiceId -> montant (texte)
  const [form, setForm] = useState({ date: todayDZ(), amount: '', account: 'banque', method: 'virement', reference: '', note: '' })
  const [sending, setSending] = useState(false)
  const set = (k) => (v) => setForm((f) => {
    const next = { ...f, [k]: v }
    if (k === 'method' && v === 'especes') next.account = 'caisse'
    if (k === 'method' && v === 'cheque') next.account = 'banque' // chèque : tiré sur la banque, suivi jusqu'au débit
    if (k === 'account' && v === 'banque' && f.method === 'especes') next.method = 'virement'
    return next
  })

  useEffect(() => {
    if (!party) return undefined
    let alive = true
    axios.get(`${API}/supplier-invoices`, { headers: authHeaders(), params: { partyId: party.id, status: 'unpaid', limit: 100 } })
      .then((res) => {
        if (!alive) return
        const rows = res.data.data.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        setInvoices(rows)
        const first = rows.find((r) => r._id === invoiceId)
        if (first) {
          setPicked({ [first._id]: toInputDA(first.balance) })
          setForm((f) => ({ ...f, amount: toInputDA(first.balance) }))
        }
      })
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les factures.')))
    return () => { alive = false }
  }, [party, invoiceId])

  const amount = parseDA(form.amount)
  const allocations = Object.entries(picked).map(([id, text]) => ({ invoiceId: id, amount: parseDA(text) }))
  const allocated = allocations.reduce((s, a) => s + (Number.isInteger(a.amount) ? a.amount : 0), 0)
  const advance = Number.isInteger(amount) ? amount - allocated : null
  const balance = balances?.[form.account]
  const after = Number.isInteger(amount) && balance !== undefined ? balance - amount : null

  const toggle = (inv, on) => setPicked((p) => {
    const next = { ...p }
    if (on) next[inv._id] = toInputDA(inv.balance)
    else delete next[inv._id]
    return next
  })

  const submit = async () => {
    if (!party) return toast.error('Choisissez le fournisseur ou le sous-traitant.')
    if (!Number.isInteger(amount) || amount <= 0) return toast.error('Montant invalide.')
    for (const a of allocations) if (!Number.isInteger(a.amount) || a.amount <= 0) return toast.error('Montant affecté invalide.')
    if (allocated > amount) return toast.error('Le total affecté aux factures dépasse le montant payé.')
    setSending(true)
    try {
      const res = await axios.post(`${API}/supplier-payments`, { party: { kind: party.kind, id: party.id }, ...form, amount, allocations }, { headers: authHeaders() })
      notify(res.data)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer le paiement."))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Paiement à un fournisseur</DialogTitle>
        <DialogDescription>Cochez les factures réglées. Ce qui n'est affecté à aucune facture est gardé en avance et pourra être déduit plus tard.</DialogDescription>
      </DialogHeader>
      <PartyPicker value={party} onChange={(p) => { setParty(p); setPicked({}); setInvoices(null) }} disabled={!!initialParty} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="sp-amount" label="Montant payé (DA)">
          <Input id="sp-amount" inputMode="decimal" value={form.amount} onChange={(e) => set('amount')(e.target.value)} />
        </Field>
        <Field id="sp-date" label="Date">
          <Input id="sp-date" type="date" max={todayDZ()} value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </Field>
        <SelectField id="sp-method" label="Moyen" value={form.method} onChange={set('method')} options={OUT_METHODS} />
        <SelectField id="sp-account" label="Sorti de" value={form.account} onChange={set('account')} options={ACCOUNTS} disabled={form.method === 'especes' || form.method === 'cheque'} />
        <Field id="sp-ref" label={form.method === 'cheque' ? 'N° du chèque *' : 'Référence (n° de virement)'}>
          <Input id="sp-ref" maxLength={100} value={form.reference} onChange={(e) => set('reference')(e.target.value)} />
        </Field>
        {form.method === 'cheque' && (
          <p className="text-xs text-muted-foreground sm:col-span-2">Le chèque ne sort du solde de la banque qu'une fois débité : cochez-le dans Trésorerie, onglet Chèques.</p>
        )}
        <Field id="sp-note" label="Note (facultatif)">
          <Input id="sp-note" maxLength={300} value={form.note} onChange={(e) => set('note')(e.target.value)} />
        </Field>
      </div>

      {party && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Factures à régler</h3>
          {!invoices ? <p className="text-sm text-muted-foreground">Chargement...</p> : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune facture à payer chez ce tiers : le paiement sera une avance.</p>
          ) : (
            <table className="demande-lines money-table">
              <thead><tr><th /><th>Facture</th><th>Échéance</th><th className="text-end">Reste (DA)</th><th className="text-end">Payé ici (DA)</th></tr></thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id}>
                    <td><Checkbox checked={inv._id in picked} onCheckedChange={(v) => toggle(inv, !!v)} /></td>
                    <td>{inv.number}<span className="block text-xs text-muted-foreground">n° {inv.supplierRef}</span></td>
                    <td className={inv.late ? 'text-amber-700' : ''}>{formatDate(inv.dueDate)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(inv.balance)}</td>
                    <td className="text-end">
                      {inv._id in picked && (
                        <Input className="ms-auto h-8 w-32 text-end" inputMode="decimal" value={picked[inv._id]} onChange={(e) => setPicked((p) => ({ ...p, [inv._id]: e.target.value }))} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <dl className="pricing-summary__totals invoice-totals">
            <dt>Affecté aux factures</dt><dd>{formatDA(allocated)} DA</dd>
            <dt className="is-strong">Gardé en avance</dt><dd className={`is-strong ${advance < 0 ? 'text-red-600' : ''}`}>{advance === null ? '—' : `${formatDA(advance)} DA`}</dd>
          </dl>
        </section>
      )}
      {after !== null && after < 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {form.account === 'caisse' ? `Attention : la caisse passera à ${formatDA(after)} DA.` : `Attention : la banque passera à découvert (${formatDA(after)} DA).`}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Annuler</Button>
        <Button onClick={submit} disabled={sending || (form.method === 'cheque' && !form.reference.trim())}>{sending ? 'Enregistrement...' : 'Enregistrer le paiement'}</Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Détail d'une facture fournisseur
// ------------------------------------------------------------
export function SupplierInvoiceDialog({ invoiceId, onOpenChange, onChanged, onOpenParty, balances }) {
  return (
    <Dialog open={!!invoiceId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {invoiceId && <SupplierInvoiceDetail key={invoiceId} invoiceId={invoiceId} onChanged={onChanged} onOpenParty={onOpenParty} balances={balances} />}
      </DialogContent>
    </Dialog>
  )
}

function SupplierInvoiceDetail({ invoiceId, onChanged, onOpenParty, balances }) {
  const canPay = usePermission('supplierInvoices', 'create')
  const canCancel = usePermission('supplierInvoices', 'update')
  const [inv, setInv] = useState(null)
  const [panel, setPanel] = useState(null) // 'pay' | 'cancel' | { advance } | { unallocate }
  const fileRef = useRef(null)

  const load = useCallback(() => {
    axios.get(`${API}/supplier-invoices/${invoiceId}`, { headers: authHeaders() })
      .then((res) => setInv(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Facture introuvable.')))
  }, [invoiceId])
  useEffect(load, [load])
  const changed = () => { setPanel(null); load(); onChanged?.() }

  const sendFile = async (file) => {
    if (!file) return
    try {
      const res = await uploadInvoiceFile(invoiceId, file)
      toast.success(res.data.message)
      changed()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'envoyer le fichier."))
    }
  }

  if (!inv) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const open = inv.status === 'valide'
  const advances = inv.advances || []
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-3">Facture {inv.number} <SupplierStateBadge invoice={inv} /></DialogTitle>
        <DialogDescription>
          <button type="button" className="underline-offset-2 hover:underline" onClick={() => onOpenParty?.(inv.party)}>{inv.party.name}</button>
          {' '}· {PARTY_KINDS[inv.party.kind]} · n° {inv.supplierRef}
        </DialogDescription>
      </DialogHeader>
      <div className="invoice-facts">
        <div><span>Date</span>{formatDate(inv.date)}</div>
        <div><span>Échéance</span>{formatDate(inv.dueDate)}</div>
        <div><span>Catégorie</span>{inv.categoryName}{inv.scfAccount ? ` (compte ${inv.scfAccount})` : ''}</div>
        <div><span>Objet</span>{inv.description || '—'}</div>
      </div>
      <dl className="pricing-summary__totals invoice-totals">
        {inv.vatLines.map((l, i) => (
          <Fragment key={i}>
            <dt>HT à {formatRate(l.rateBp)}</dt><dd>{formatDA(l.ht)} DA</dd>
            <dt>TVA {formatRate(l.rateBp)}</dt><dd>{formatDA(l.tva)} DA</dd>
          </Fragment>
        ))}
        {inv.totals.other > 0 && <><dt>Hors TVA</dt><dd>{formatDA(inv.totals.other)} DA</dd></>}
        <dt className="is-strong">Total</dt><dd className="is-strong">{formatDA(inv.totals.total)} DA</dd>
        {open && <><dt>Payé</dt><dd>{formatDA(inv.paidTotal)} DA</dd><dt className="is-strong">Reste à payer</dt><dd className="is-strong">{formatDA(inv.balance)} DA</dd></>}
      </dl>
      <div className="flex flex-wrap gap-2">
        {inv.file && <Button variant="outline" size="sm" onClick={() => downloadFile(`${API}/supplier-invoices/${inv._id}/file`, inv.file.originalName)}><Download /> {inv.file.originalName}</Button>}
        {canPay && (
          <>
            <input ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => sendFile(e.target.files?.[0])} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Paperclip /> {inv.file ? 'Remplacer le fichier' : 'Joindre la facture'}</Button>
          </>
        )}
        {open && canPay && inv.balance > 0 && <Button size="sm" onClick={() => setPanel('pay')}><Plus /> Payer</Button>}
        {open && canPay && inv.balance > 0 && advances.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => setPanel({ advance: advances[0] })}>Déduire une avance ({formatDA(advances.reduce((s, a) => s + a.unallocated, 0))} DA)</Button>
        )}
        {open && canCancel && <Button variant="outline" size="sm" onClick={() => setPanel('cancel')}><Ban /> Annuler la facture</Button>}
      </div>
      {!open && <p className="text-sm text-muted-foreground">Annulée le {formatDate(inv.cancelledAt)} : {inv.cancelReason}</p>}

      {panel === 'pay' && (
        <SupplierPaymentDialog open onOpenChange={(o) => !o && setPanel(null)} onSaved={changed} party={inv.party} invoiceId={inv._id} balances={balances} />
      )}
      {panel?.advance && <AdvanceForm invoice={inv} advances={advances} onDone={changed} onCancel={() => setPanel(null)} />}
      {panel === 'cancel' && (
        <ReasonForm
          title={`Annuler la facture ${inv.number}`}
          hint={inv.paidTotal > 0 ? "Des paiements sont affectés : retirez-les d'abord (ils redeviennent des avances)." : 'Elle reste visible avec la mention « annulée ».'}
          action="Annuler la facture"
          onCancel={() => setPanel(null)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/supplier-invoices/${inv._id}/cancel`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            changed()
          }}
        />
      )}
      {panel?.unallocate && (
        <ReasonForm
          title={`Retirer ${formatDA(panel.unallocate.amount)} DA de cette facture`}
          hint="Le paiement n'est pas annulé : le montant redevient une avance disponible chez ce tiers."
          action="Retirer l'affectation"
          onCancel={() => setPanel(null)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/supplier-allocations/${panel.unallocate._id}/cancel`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            changed()
          }}
        />
      )}

      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Paiements affectés</h3>
        {inv.allocations.length === 0 ? <p className="text-sm text-muted-foreground">Aucun paiement.</p> : (
          <table className="demande-lines money-table">
            <thead><tr><th>Date</th><th>Payé par</th><th>Référence</th><th className="text-end">Montant (DA)</th><th /></tr></thead>
            <tbody>
              {inv.allocations.map((a) => (
                <tr key={a._id} className={a.status === 'annule' ? 'text-muted-foreground line-through-soft' : ''}>
                  <td>{formatDate(a.paymentId?.date)}</td>
                  <td>{OUT_METHODS[a.paymentId?.method]} — {ACCOUNTS[a.paymentId?.account]}</td>
                  <td>{a.paymentId?.reference || '—'}{a.status === 'annule' && <span className="block text-xs">retiré : {a.cancelReason}</span>}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(a.amount)}</td>
                  <td className="text-end">
                    {a.status === 'valide' && canCancel && open && (
                      <Button variant="ghost" size="sm" title="Retirer de cette facture" onClick={() => setPanel({ unallocate: a })}><Undo2 /></Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

function AdvanceForm({ invoice, advances, onDone, onCancel }) {
  const [paymentId, setPaymentId] = useState(advances[0]._id)
  const chosen = advances.find((a) => a._id === paymentId)
  const [amount, setAmount] = useState(toInputDA(Math.min(chosen.unallocated, invoice.balance)))
  const [sending, setSending] = useState(false)
  const choose = (id) => {
    setPaymentId(id)
    const a = advances.find((x) => x._id === id)
    setAmount(toInputDA(Math.min(a.unallocated, invoice.balance)))
  }
  const submit = async () => {
    const value = parseDA(amount)
    if (!Number.isInteger(value) || value <= 0) return toast.error('Montant invalide.')
    setSending(true)
    try {
      const res = await axios.post(`${API}/supplier-payments/${paymentId}/allocate`, { invoiceId: invoice._id, amount: value }, { headers: authHeaders() })
      toast.success(res.data.message)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, 'Déduction impossible.'))
    } finally {
      setSending(false)
    }
  }
  const options = Object.fromEntries(advances.map((a) => [a._id, `${formatDate(a.date)} — ${formatDA(a.unallocated)} DA disponibles${a.reference ? ` (${a.reference})` : ''}`]))
  return (
    <section className="invoice-panel">
      <h3 className="text-sm font-semibold">Déduire une avance de {invoice.number}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField id="adv-pay" label="Avance" value={paymentId} onChange={choose} options={options} />
        <Field id="adv-amount" label="Montant déduit (DA)">
          <Input id="adv-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel}>Retour</Button>
        <Button size="sm" onClick={submit} disabled={sending}>Déduire</Button>
      </div>
    </section>
  )
}

// ------------------------------------------------------------
// Compte d'un fournisseur / sous-traitant
// ------------------------------------------------------------
export function PartyDialog({ party, onOpenChange, onOpenInvoice, onChanged }) {
  return (
    <Dialog open={!!party} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        {party && <PartyAccount key={party.id} party={party} onOpenInvoice={onOpenInvoice} onChanged={onChanged} />}
      </DialogContent>
    </Dialog>
  )
}

function PartyAccount({ party, onOpenInvoice, onChanged }) {
  const canCancel = usePermission('supplierInvoices', 'update')
  const [data, setData] = useState(null)
  const [cancelPay, setCancelPay] = useState(null)
  const load = useCallback(() => {
    axios.get(`${API}/supplier-finance/parties/${party.kind}/${party.id}`, { headers: authHeaders() })
      .then((res) => setData(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Compte introuvable.')))
  }, [party])
  useEffect(load, [load])

  if (!data) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const s = data.summary
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{data.party.name}</DialogTitle>
        <DialogDescription>{PARTY_KINDS[data.party.kind]} — factures reçues et paiements</DialogDescription>
      </DialogHeader>
      <div className="invoice-kpis">
        <div className="invoice-kpi"><span>Nous devons</span><strong>{formatDA(s.owed)} DA</strong><span>{s.late > 0 ? `dont ${formatDA(s.late)} DA en retard` : s.nextDue ? `prochaine échéance ${formatDate(s.nextDue)}` : 'rien à payer'}</span></div>
        <div className="invoice-kpi"><span>Avances disponibles</span><strong>{formatDA(s.advances)} DA</strong><span>à déduire des prochaines factures</span></div>
        <div className="invoice-kpi"><span>Reste net</span><strong><Money value={s.net} /></strong><span>{s.net < 0 ? 'il nous doit (avance non utilisée)' : 'dû − avances'}</span></div>
      </div>
      {cancelPay && (
        <ReasonForm
          title={`Annuler le paiement de ${formatDA(cancelPay.amount)} DA du ${formatDate(cancelPay.date)}`}
          hint="Ses affectations sont retirées : les factures redeviennent à payer. L'argent revient dans le compte."
          action="Annuler le paiement"
          onCancel={() => setCancelPay(null)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/supplier-payments/${cancelPay._id}/cancel`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            setCancelPay(null)
            load()
            onChanged?.()
          }}
        />
      )}
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Factures</h3>
        {data.invoices.length === 0 ? <p className="text-sm text-muted-foreground">Aucune facture.</p> : (
          <table className="demande-lines money-table">
            <thead><tr><th>N°</th><th>Date</th><th>Échéance</th><th className="text-end">Total (DA)</th><th className="text-end">Reste (DA)</th><th>État</th></tr></thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i._id} className="invoice-row" onClick={() => onOpenInvoice?.(i._id)}>
                  <td>{i.number}<span className="block text-xs text-muted-foreground">n° {i.supplierRef}</span></td>
                  <td>{formatDate(i.date)}</td><td>{formatDate(i.dueDate)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(i.totals.total)}</td>
                  <td className="text-end whitespace-nowrap">{i.status === 'valide' ? formatDA(i.balance) : '—'}</td>
                  <td><SupplierStateBadge invoice={i} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Paiements</h3>
        {data.payments.length === 0 ? <p className="text-sm text-muted-foreground">Aucun paiement.</p> : (
          <table className="demande-lines money-table">
            <thead><tr><th>Date</th><th>Payé par</th><th>Référence</th><th className="text-end">Montant (DA)</th><th className="text-end">Avance restante</th><th /></tr></thead>
            <tbody>
              {data.payments.map((p) => (
                <tr key={p._id} className={p.status === 'annule' ? 'text-muted-foreground line-through-soft' : ''}>
                  <td>{formatDate(p.date)}</td>
                  <td>{OUT_METHODS[p.method]} — {ACCOUNTS[p.account]}{p.cheque && <ChequeBadge status={p.cheque.status} className="ms-1" />}</td>
                  <td>{p.reference || '—'}{p.status === 'annule' && <span className="block text-xs">annulé : {p.cancelReason}</span>}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(p.amount)}</td>
                  <td className="text-end whitespace-nowrap">{p.unallocated > 0 ? formatDA(p.unallocated) : '—'}</td>
                  <td className="text-end">
                    {p.status === 'valide' && canCancel && <Button variant="ghost" size="sm" title="Annuler le paiement" onClick={() => setCancelPay(p)}><Ban /></Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
