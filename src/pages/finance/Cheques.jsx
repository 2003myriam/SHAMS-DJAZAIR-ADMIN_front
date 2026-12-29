// Chèques (29/12) : onglet « Chèques » de la page Trésorerie.
//  - Reçus : reçu -> remis en banque -> encaissé, ou rejeté (l'encaissement est annulé, la facture redevient à payer).
//  - Émis (paiements fournisseurs, dépenses) : émis -> débité.
// « Défaire » corrige une erreur de saisie (dernière étape). Un chèque ne compte dans le solde réel de la banque
// qu'une fois encaissé / débité.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { todayDZ } from '../factures/invoiceLabels'
import { Field, errorMessage } from './common'
import { CHEQUE_IN_LABELS, CHEQUE_OUT_LABELS, CHEQUE_TONE } from './chequeLabels'

const TONES = {
  warning: 'border-amber-300 bg-amber-50 text-amber-800',
  info: 'border-sky-300 bg-sky-50 text-sky-800',
  success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  danger: 'border-red-300 bg-red-50 text-red-700',
}
export function ChequeBadge({ status, className = '' }) {
  const label = CHEQUE_IN_LABELS[status] || CHEQUE_OUT_LABELS[status] || status
  return <span className={`inline-block rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[CHEQUE_TONE[status]] || ''} ${className}`}>{label}</span>
}

const ACTION_TITLES = {
  remis: 'Remettre le chèque en banque', encaisse: 'Chèque encaissé', rejete: 'Chèque rejeté', retour: 'Défaire la dernière étape', debite: 'Chèque débité',
}

export function ChequesPanel({ onChanged, onOpenInvoice }) {
  const canIn = usePermission('payments', 'update')
  const canSupplier = usePermission('supplierInvoices', 'update')
  const canExpense = usePermission('expenses', 'update')
  const [direction, setDirection] = useState('in')
  const [state, setState] = useState('open')
  const [data, setData] = useState(null)
  const [action, setAction] = useState(null) // { row, action }

  const load = useCallback(() => {
    axios.get(`${API}/treasury/cheques`, { headers: authHeaders(), params: { direction, state } })
      .then((res) => setData(res.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les chèques.')))
  }, [direction, state])
  useEffect(load, [load])
  const changed = () => { load(); onChanged?.() }

  const p = data?.pending
  const rows = data?.data || []
  const can = (r) => (direction === 'in' ? canIn : r.kind === 'expense' ? canExpense : canSupplier)
  const actionsOf = (r) => {
    if (r.cancelled || !can(r)) return []
    if (direction === 'out') return r.status === 'emis' ? ['debite'] : ['retour']
    if (r.status === 'recu') return ['remis', 'encaisse', 'rejete']
    if (r.status === 'remis') return ['encaisse', 'rejete', 'retour']
    if (r.status === 'encaisse') return ['rejete', 'retour']
    return []
  }
  const LABELS = { remis: 'Remis en banque', encaisse: 'Encaissé', rejete: 'Rejeté', debite: 'Débité' }

  return (
    <section className="grid gap-3">
      {p && (
        <div className="invoice-kpis">
          <div className="invoice-kpi">
            <span>Chèques reçus à remettre</span>
            <strong>{formatDA(p.incoming.toDeposit.amount)} DA</strong>
            <span>{p.incoming.toDeposit.count} chèque(s)</span>
          </div>
          <div className="invoice-kpi">
            <span>Remis, pas encore encaissés</span>
            <strong>{formatDA(p.incoming.deposited.amount)} DA</strong>
            <span>{p.incoming.deposited.count} chèque(s)</span>
          </div>
          <div className="invoice-kpi">
            <span>Chèques émis, pas encore débités</span>
            <strong>{formatDA(p.outgoing.amount)} DA</strong>
            <span>{p.outgoing.count} chèque(s)</span>
          </div>
        </div>
      )}
      <div className="invoice-filters">
        {[['in', 'Reçus des clients'], ['out', 'Émis (fournisseurs, dépenses)']].map(([k, l]) => (
          <Button key={k} size="sm" variant={direction === k ? 'default' : 'outline'} onClick={() => setDirection(k)}>{l}</Button>
        ))}
        <span className="mx-1 h-5 border-s" />
        {[['open', 'En cours'], ['all', 'Tous']].map(([k, l]) => (
          <Button key={k} size="sm" variant={state === k ? 'secondary' : 'ghost'} onClick={() => setState(k)}>{l}</Button>
        ))}
      </div>
      {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{state === 'open' ? 'Aucun chèque en attente.' : 'Aucun chèque enregistré.'}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead>
              <tr>
                <th className="ps-3">N° du chèque</th>
                <th>{direction === 'in' ? 'Client / facture' : 'Paiement'}</th>
                <th className="px-3">{direction === 'in' ? 'Reçu le' : 'Émis le'}</th>
                <th>Étape</th>
                <th className="text-end">Montant (DA)</th>
                <th className="pe-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r._id} className={r.cancelled ? 'text-muted-foreground' : ''}>
                  <td className="ps-3 font-medium whitespace-nowrap">{r.number}{r.bank && <span className="block text-xs font-normal text-muted-foreground">{r.bank}</span>}</td>
                  <td>
                    {direction === 'in' ? (
                      <>
                        {r.client || '—'}
                        <button type="button" className="block text-xs text-muted-foreground underline underline-offset-2" onClick={() => onOpenInvoice?.(r.invoiceId)}>{r.invoiceNumber}</button>
                      </>
                    ) : (
                      <Link to={r.link} className="underline-offset-2 hover:underline">{r.label}</Link>
                    )}
                  </td>
                  <td className="px-3 whitespace-nowrap">{formatDate(r.date)}</td>
                  <td>
                    <ChequeBadge status={r.status} />
                    <span className="block text-xs text-muted-foreground">
                      {r.status === 'remis' && `remis le ${formatDate(r.depositedAt)}`}
                      {r.status === 'encaisse' && `encaissé le ${formatDate(r.clearedAt)}`}
                      {r.status === 'debite' && `débité le ${formatDate(r.debitedAt)}`}
                      {r.status === 'rejete' && `le ${formatDate(r.rejectedAt)} : ${r.rejectReason}`}
                      {r.cancelled && r.status !== 'rejete' && 'paiement annulé'}
                      {!r.cancelled && ['recu', 'remis', 'emis'].includes(r.status) && r.days > 0 && ` · depuis ${r.days} j`}
                    </span>
                  </td>
                  <td className="text-end whitespace-nowrap">{formatDA(r.amount)}</td>
                  <td className="pe-3">
                    <div className="flex flex-wrap justify-end gap-1">
                      {actionsOf(r).map((a) => a === 'retour' ? (
                        <Button key={a} size="sm" variant="ghost" title="Défaire la dernière étape (erreur de saisie)" onClick={() => setAction({ row: r, action: a })}><Undo2 /></Button>
                      ) : (
                        <Button key={a} size="sm" variant={a === 'rejete' ? 'outline' : 'secondary'} onClick={() => setAction({ row: r, action: a })}>{LABELS[a]}</Button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={!!action} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent className="sm:max-w-md">
          {action && <StepForm direction={direction} {...action} onClose={() => setAction(null)} onDone={() => { setAction(null); changed() }} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function StepForm({ direction, row, action, onClose, onDone }) {
  const [date, setDate] = useState(todayDZ())
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const url = direction === 'in'
    ? `${API}/payments/${row._id}/cheque`
    : `${API}/${row.kind === 'expense' ? 'expenses' : 'supplier-payments'}/${row._id}/cheque`
  const submit = async () => {
    setSending(true)
    try {
      const body = action === 'retour' ? { action } : { action, date, reason: reason.trim() }
      const res = await axios.patch(url, body, { headers: authHeaders() })
      toast.success(res.data.message)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer."))
    } finally {
      setSending(false)
    }
  }
  const hint = {
    remis: 'Le chèque reste « en attente » : il entrera dans le solde de la banque une fois encaissé.',
    encaisse: `${formatDA(row.amount)} DA entrent dans le solde de la banque à cette date.`,
    rejete: "L'encaissement est annulé et la facture redevient à payer. Enregistrez ensuite le nouveau paiement du client.",
    retour: 'Corrige une erreur de saisie : le chèque revient à l\'étape précédente.',
    debite: `${formatDA(row.amount)} DA sortent du solde de la banque à cette date.`,
  }[action]
  return (
    <>
      <DialogHeader>
        <DialogTitle>{ACTION_TITLES[action]} — n° {row.number}</DialogTitle>
        <DialogDescription>{hint}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        {action !== 'retour' && (
          <Field id="cheque-date" label="Date"><Input id="cheque-date" type="date" max={todayDZ()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        )}
        {action === 'rejete' && (
          <Field id="cheque-reason" label="Motif du rejet"><Textarea id="cheque-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ex : provision insuffisante" /></Field>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Fermer</Button>
        <Button variant={action === 'rejete' ? 'destructive' : 'default'} onClick={submit} disabled={sending || (action !== 'retour' && !date) || (action === 'rejete' && reason.trim().length < 3)}>
          {sending ? 'Enregistrement...' : 'Confirmer'}
        </Button>
      </DialogFooter>
    </>
  )
}
