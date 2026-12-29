// Détail d'une facture : montants, état du paiement, encaissements (admin / comptable), avoir.
// Utilisé dans la page Factures et dans la demande.
import { downloadPdf } from '@/lib/pdfMarks'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Ban, Download, FileMinus, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, parseDA, toInputDA } from '@/lib/money'
import { DiscountTotals } from './Discount'
import { ChequeBadge } from '../finance/Cheques'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { ACCOUNTS, PAYMENT_METHODS, PAYMENT_MODES, invoiceState, todayDZ } from './invoiceLabels'
import '../demandes/Demandes.css'
import './Factures.css'

export const StateBadge = ({ invoice }) => {
  const s = invoiceState(invoice)
  return <span className={`invoice-state invoice-state--${s.tone}`}>{s.label}</span>
}

export function InvoiceDialog({ invoiceId, onOpenChange, onChanged }) {
  return (
    <Dialog open={!!invoiceId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {invoiceId && <InvoiceDetail key={invoiceId} invoiceId={invoiceId} onChanged={onChanged} />}
      </DialogContent>
    </Dialog>
  )
}

function InvoiceDetail({ invoiceId, onChanged }) {
  const canPay = usePermission('payments', 'create')
  const canCancelPayment = usePermission('payments', 'update')
  const canCredit = usePermission('creditNotes', 'create')
  const canDeclareRights = usePermission('invoices', 'update')
  const canSeeInterventions = usePermission('interventions', 'read')
  const [inv, setInv] = useState(null)
  const [panel, setPanel] = useState(null) // 'pay' | 'credit' | { cancel: payment }

  const load = useCallback(() => {
    axios.get(`${API}/invoices/${invoiceId}`, { headers: authHeaders() })
      .then((res) => setInv(res.data.data))
      .catch((error) => toast.error(error.response?.data?.message || 'Facture introuvable.'))
  }, [invoiceId])
  useEffect(load, [load])

  const changed = () => { setPanel(null); load(); onChanged?.() }

  if (!inv) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const open = inv.status === 'emise'
  const isReprise = inv.source === 'reprise'
  const canUpdate = canDeclareRights

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-3">
          {isReprise ? 'Créance reprise' : 'Facture'} {inv.number} <StateBadge invoice={inv} />
        </DialogTitle>
        <DialogDescription>
          {inv.buyer?.companyName || inv.buyer?.contactName} · émise le {formatDate(inv.issuedAt)}
          {inv.issuedBy && ` par ${inv.issuedBy.firstName} ${inv.issuedBy.lastName}`}
        </DialogDescription>
      </DialogHeader>

      <div className="invoice-facts">
        {isReprise ? (
          <>
            <div><span>Facture Fatoura</span>{inv.originalNumber}</div>
            {inv.originalTotal ? <div><span>Montant de la facture</span>{formatDA(inv.originalTotal)} DA</div> : null}
            {inv.note && <div><span>Remarque</span>{inv.note}</div>}
          </>
        ) : inv.source === 'intervention' ? (
          <>
            <div><span>Intervention</span>{inv.interventionNumber}</div>
            {inv.clientPO?.number && <div><span>Bon de commande client</span>{inv.clientPO.number}{inv.clientPO.date ? ` du ${formatDate(inv.clientPO.date)}` : ''}</div>}
          </>
        ) : (
          <>
            <div><span>Bon de commande client</span>{inv.clientPO?.number} du {formatDate(inv.clientPO?.date)}</div>
            <div><span>Proforma</span>{inv.proformaNumber}</div>
          </>
        )}
        <div><span>Mode de paiement</span>{PAYMENT_MODES[inv.paymentMode] || inv.paymentMode}</div>
        <div><span>Échéance</span>{inv.dueDays === 0 ? 'à réception' : `${inv.dueDays} j`} — {formatDate(inv.dueDate)}</div>
      </div>

      <dl className="pricing-summary__totals invoice-totals">
        {!isReprise && <DiscountTotals t={inv.totals} discount={inv.discount} vatRateBp={inv.vatRateBp} />}
        <dt className="is-strong">{isReprise ? 'Reste repris de Fatoura' : 'Net à payer'}</dt><dd className="is-strong">{formatDA(inv.totals.totalDue)} DA</dd>
        {open && (
          <>
            <dt>Encaissé</dt><dd>{formatDA(inv.paidTotal)} DA</dd>
            <dt className="is-strong">Reste à payer</dt><dd className="is-strong">{formatDA(inv.balance)} DA</dd>
          </>
        )}
      </dl>

      <div className="flex flex-wrap gap-2">
        {!isReprise && (
          <Button variant="outline" size="sm" onClick={() => downloadPdf(`${API}/invoices/${inv._id}/pdf`, `${inv.number}.pdf`)}>
            <Download /> PDF de la facture
          </Button>
        )}
        {inv.creditNote && (
          <Button variant="outline" size="sm" onClick={() => downloadPdf(`${API}/credit-notes/${inv.creditNote._id}/pdf`, `${inv.creditNote.number}.pdf`)}>
            <Download /> Avoir {inv.creditNote.number}
          </Button>
        )}
        {inv.demandeId && (
          <Button asChild variant="ghost" size="sm"><Link to={`/demandes/${inv.demandeId}`}>Voir la demande</Link></Button>
        )}
        {inv.interventionId && canSeeInterventions && (
          <Button asChild variant="ghost" size="sm"><Link to={`/interventions/${inv.interventionId}`}>Voir l'intervention</Link></Button>
        )}
        {open && canPay && inv.balance > 0 && (
          <Button size="sm" onClick={() => setPanel('pay')}><Plus /> Encaisser</Button>
        )}
        {open && canCredit && !isReprise && (
          <Button variant="outline" size="sm" onClick={() => setPanel('credit')}><FileMinus /> Faire un avoir</Button>
        )}
        {open && isReprise && canUpdate && inv.paidTotal === 0 && (
          <Button variant="outline" size="sm" onClick={() => setPanel('cancelReprise')}><Ban /> Annuler la créance</Button>
        )}
      </div>

      {isReprise && (
        <p className="text-xs text-muted-foreground">Le document reste la facture Fatoura {inv.originalNumber}. Cette créance ne compte ni dans la TVA ni dans la déclaration (déjà déclarée dans Fatoura), ni dans le bénéfice.</p>
      )}
      {panel === 'cancelReprise' && (
        <ReasonForm
          title={`Annuler la créance ${inv.number}`}
          hint="Seulement pour une erreur de saisie (mauvais client, mauvais montant) : ressaisissez-la ensuite."
          action="Annuler la créance"
          onCancel={() => setPanel(null)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/invoices/reprises/${inv._id}/cancel`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            changed()
          }}
        />
      )}

      {inv.creditNote && (
        <p className="text-sm text-muted-foreground">Annulée par l'avoir {inv.creditNote.number} du {formatDate(inv.creditNote.issuedAt)} : {inv.creditNote.reason}</p>
      )}

      {panel === 'pay' && <PaymentForm invoice={inv} onDone={changed} onCancel={() => setPanel(null)} />}
      {panel === 'credit' && (
        <ReasonForm
          title={`Annuler la facture ${inv.number} par un avoir`}
          hint={inv.paidTotal > 0 ? "Cette facture a des encaissements : annulez-les d'abord (ou remboursez le client)." : inv.source === 'intervention' ? "L'avoir reprend toute la facture. L'intervention pourra être facturée à nouveau." : "L'avoir reprend toute la facture. La proforma pourra être facturée à nouveau."}
          action="Émettre l'avoir"
          onCancel={() => setPanel(null)}
          onSubmit={async (reason) => {
            const res = await axios.post(`${API}/invoices/${inv._id}/credit-note`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            downloadPdf(`${API}/credit-notes/${res.data.data._id}/pdf`, `${res.data.data.number}.pdf`)
            changed()
          }}
        />
      )}
      {panel?.cancel && (
        <ReasonForm
          title={`Annuler l'encaissement de ${formatDA(panel.cancel.amount)} DA`}
          hint="L'encaissement reste visible dans l'historique avec la mention « annulé »."
          action="Annuler l'encaissement"
          onCancel={() => setPanel(null)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/payments/${panel.cancel._id}/cancel`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            changed()
          }}
        />
      )}

      {inv.payments && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Encaissements</h3>
          {inv.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun encaissement.</p>
          ) : (
            <table className="demande-lines">
              <thead>
                <tr><th>Date</th><th>Compte</th><th>Moyen</th><th>Référence</th><th className="text-end">Montant (DA)</th><th /></tr>
              </thead>
              <tbody>
                {inv.payments.map((p) => (
                  <tr key={p._id} className={p.status === 'annule' ? 'text-muted-foreground line-through-soft' : ''}>
                    <td>{formatDate(p.date)}</td>
                    <td>{ACCOUNTS[p.account]}</td>
                    <td>
                      {PAYMENT_METHODS[p.method] || p.method}
                      {p.cheque && <ChequeBadge status={p.cheque.status} className="ms-1" />}
                    </td>
                    <td>
                      {p.reference || '—'}
                      {p.status === 'annule' && <span className="block text-xs">annulé : {p.cancelReason}</span>}
                    </td>
                    <td className="text-end whitespace-nowrap">{formatDA(p.amount)}</td>
                    <td className="text-end">
                      {p.status === 'valide' && canCancelPayment && open && (
                        <Button variant="ghost" size="sm" title="Annuler l'encaissement" onClick={() => setPanel({ cancel: p })}><Ban /></Button>
                      )}
                      {p.status === 'annule' && <Badge variant="outline">annulé</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  )
}

function PaymentForm({ invoice, onDone, onCancel }) {
  const [form, setForm] = useState({
    date: todayDZ(),
    amount: toInputDA(invoice.balance),
    account: invoice.paymentMode === 'especes' ? 'caisse' : 'banque',
    method: invoice.paymentMode === 'especes' ? 'especes' : invoice.paymentMode === 'cheque' ? 'cheque' : 'virement',
    reference: '',
    chequeBank: '',
    note: '',
  })
  const [sending, setSending] = useState(false)
  const set = (k) => (v) => setForm((f) => {
    const next = { ...f, [k]: v }
    if (k === 'method' && v === 'especes') next.account = 'caisse'
    // un chèque se remet à la banque ; il n'y compte qu'une fois encaissé (onglet Chèques de la trésorerie)
    if (k === 'method' && v === 'cheque') next.account = 'banque'
    return next
  })
  const isCheque = form.method === 'cheque'

  const submit = async () => {
    const amount = parseDA(form.amount)
    if (!Number.isInteger(amount) || amount <= 0) return toast.error('Montant invalide.')
    if (amount > invoice.balance) return toast.error(`Le montant dépasse le reste à payer (${formatDA(invoice.balance)} DA).`)
    setSending(true)
    try {
      const res = await axios.post(`${API}/invoices/${invoice._id}/payments`, { ...form, amount }, { headers: authHeaders() })
      toast.success(res.data.message)
      onDone()
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer l'encaissement.")
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="invoice-panel">
      <h3 className="text-sm font-semibold">Nouvel encaissement</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="pay-amount">Montant (DA)</Label>
          <Input id="pay-amount" inputMode="decimal" value={form.amount} onChange={(e) => set('amount')(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pay-date">Date</Label>
          <Input id="pay-date" type="date" max={todayDZ()} value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label>Moyen</Label>
          <Select value={form.method} onValueChange={set('method')}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>
              {Object.entries(PAYMENT_METHODS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectGroup></SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Compte</Label>
          <Select value={form.account} onValueChange={set('account')} disabled={form.method === 'especes' || isCheque}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>
              {Object.entries(ACCOUNTS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectGroup></SelectContent>
          </Select>
        </div>
        <div className={`grid gap-1.5 ${isCheque ? '' : 'sm:col-span-2'}`}>
          <Label htmlFor="pay-ref">{isCheque ? 'N° du chèque *' : 'Référence (n° de virement, de reçu)'}</Label>
          <Input id="pay-ref" maxLength={100} value={form.reference} onChange={(e) => set('reference')(e.target.value)} />
        </div>
        {isCheque && (
          <div className="grid gap-1.5">
            <Label htmlFor="pay-bank">Banque émettrice (facultatif)</Label>
            <Input id="pay-bank" maxLength={100} value={form.chequeBank} onChange={(e) => set('chequeBank')(e.target.value)} />
          </div>
        )}
        {isCheque && (
          <p className="text-xs text-muted-foreground sm:col-span-2">
            La facture est comptée payée dès maintenant. Le chèque n'entre dans le solde de la banque qu'une fois encaissé :
            suivez-le dans Trésorerie, onglet Chèques. S'il est rejeté, l'encaissement est annulé et la facture redevient à payer.
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel}>Annuler</Button>
        <Button size="sm" onClick={submit} disabled={sending || (isCheque && !form.reference.trim())}>{sending ? 'Enregistrement...' : "Enregistrer l'encaissement"}</Button>
      </div>
    </section>
  )
}

function ReasonForm({ title, hint, action, onSubmit, onCancel }) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const submit = async () => {
    setSending(true)
    try {
      await onSubmit(reason)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Opération impossible.')
    } finally {
      setSending(false)
    }
  }
  return (
    <section className="invoice-panel">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground">{hint}</p>
      <div className="grid gap-1.5">
        <Label htmlFor="reason">Motif</Label>
        <Textarea id="reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel}>Retour</Button>
        <Button variant="destructive" size="sm" onClick={submit} disabled={sending || reason.trim().length < 3}>{action}</Button>
      </div>
    </section>
  )
}
