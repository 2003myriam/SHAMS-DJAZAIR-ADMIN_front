// Compte d'une entreprise cliente : proformas, factures (payées / partielles / en attente), encaissements,
// ce qu'elle doit et depuis combien de temps. Affiché dans « Qui doit quoi » et dans la fiche entreprise.
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { InvoiceDialog, StateBadge } from '../factures/InvoiceDialog'
import { ACCOUNTS } from '../factures/invoiceLabels'
import { AGING } from './financeLabels'
import { errorMessage } from './common'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const PROFORMA_STATES = { emise: 'Émise', acceptee: 'Bon de commande reçu', annulee: 'Annulée' }

export function ClientAccount({ companyId, compact = false }) {
  const [data, setData] = useState(null)
  const [openInvoice, setOpenInvoice] = useState(null)
  const load = useCallback(() => {
    axios.get(`${API}/finance/clients/${companyId}`, { headers: authHeaders() })
      .then((res) => setData(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger le compte du client.')))
  }, [companyId])
  useEffect(load, [load])

  if (!data) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const s = data.summary
  return (
    <div className="grid gap-4">
      <div className="invoice-kpis">
        <div className="invoice-kpi"><span>Facturé</span><strong>{formatDA(s.invoiced)} DA</strong><span>factures non annulées</span></div>
        <div className="invoice-kpi"><span>Encaissé</span><strong>{formatDA(s.paid)} DA</strong><span>{s.chequesPending > 0 ? `dont ${formatDA(s.chequesPending)} DA en chèques pas encore encaissés` : '\u00a0'}</span></div>
        <div className="invoice-kpi"><span>Il nous doit</span><strong>{formatDA(s.owed)} DA</strong><span>{s.owed - s.aging.notDue > 0 ? `dont ${formatDA(s.owed - s.aging.notDue)} DA en retard` : 'aucun retard'}</span></div>
      </div>
      {s.owed > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {AGING.map((a) => s.aging[a.key] > 0 && (
            <span key={a.key} className={`invoice-state invoice-state--${a.key === 'notDue' ? 'pending' : 'late'}`}>{a.label} : {formatDA(s.aging[a.key])} DA</span>
          ))}
        </div>
      )}
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Factures</h3>
        {data.invoices.length === 0 ? <p className="text-sm text-muted-foreground">Aucune facture.</p> : (
          <table className="demande-lines money-table">
            <thead><tr><th>N°</th><th>Date</th><th>Échéance</th><th className="text-end">Net à payer (DA)</th><th className="text-end">Reste (DA)</th><th>État</th></tr></thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i._id} className="invoice-row" onClick={() => setOpenInvoice(i._id)}>
                  <td className="font-medium">{i.number}<span className="block text-xs font-normal text-muted-foreground">{i.interventionNumber ? `Intervention ${i.interventionNumber}` : `BC ${i.clientPO?.number}`}</span></td>
                  <td>{formatDate(i.issuedAt)}</td><td>{formatDate(i.dueDate)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(i.totals.totalDue)}</td>
                  <td className="text-end whitespace-nowrap">{i.status === 'emise' ? formatDA(i.balance) : '—'}</td>
                  <td><StateBadge invoice={i} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {!compact && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Proformas</h3>
          {data.proformas.length === 0 ? <p className="text-sm text-muted-foreground">Aucune proforma.</p> : (
            <table className="demande-lines money-table">
              <thead><tr><th>N°</th><th>Date</th><th>Valable jusqu'au</th><th className="text-end">Total TTC (DA)</th><th>État</th></tr></thead>
              <tbody>
                {data.proformas.map((p) => (
                  <tr key={p._id}>
                    <td className="font-medium">{p.number}</td><td>{formatDate(p.issuedAt)}</td><td>{formatDate(p.validUntil)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(p.totals.ttc)}</td>
                    <td>{PROFORMA_STATES[p.status]}{p.clientPO?.number ? ` (BC ${p.clientPO.number})` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      {data.payments && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Encaissements</h3>
          {data.payments.length === 0 ? <p className="text-sm text-muted-foreground">Aucun encaissement.</p> : (
            <table className="demande-lines money-table">
              <thead><tr><th>Date</th><th>Facture</th><th>Compte</th><th>Référence</th><th className="text-end">Montant (DA)</th></tr></thead>
              <tbody>
                {data.payments.map((p) => (
                  <tr key={p._id} className={p.status === 'annule' ? 'text-muted-foreground line-through-soft' : ''}>
                    <td>{formatDate(p.date)}</td><td>{p.invoiceNumber}</td><td>{ACCOUNTS[p.account]}</td>
                    <td>{p.reference || '—'}{p.status === 'annule' && <span className="block text-xs">annulé</span>}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      <InvoiceDialog invoiceId={openInvoice} onOpenChange={(o) => !o && setOpenInvoice(null)} onChanged={load} />
    </div>
  )
}

export function ClientAccountDialog({ client, onOpenChange }) {
  return (
    <Dialog open={!!client} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        {client && (
          <>
            <DialogHeader>
              <DialogTitle>{client.name}</DialogTitle>
              <DialogDescription>Compte client : factures, encaissements, proformas</DialogDescription>
            </DialogHeader>
            <ClientAccount companyId={client.companyId} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
