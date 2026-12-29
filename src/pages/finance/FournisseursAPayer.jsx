// Fournisseurs à payer (/fournisseurs-a-payer) : factures des fournisseurs et sous-traitants, ce qui reste à payer,
// les retards et les avances déjà versées. Admin + comptable.
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Banknote, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { PARTY_KINDS } from './financeLabels'
import { errorMessage } from './common'
import { ExportExcelButton } from './ExportExcel'
import { NewSupplierInvoiceDialog, PartyDialog, SupplierInvoiceDialog, SupplierPaymentDialog, SupplierStateBadge } from './SupplierDialogs'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const FILTERS = [
  { key: 'unpaid', label: 'À payer' },
  { key: 'late', label: 'En retard' },
  { key: 'paid', label: 'Payées' },
  { key: 'cancelled', label: 'Annulées' },
  { key: 'all', label: 'Toutes' },
]

function FournisseursAPayer() {
  const canCreate = usePermission('supplierInvoices', 'create')
  const canReadTreasury = usePermission('treasury', 'read')
  const [filter, setFilter] = useState('unpaid')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 300)
  const [data, setData] = useState(null)
  const [balances, setBalances] = useState(null)
  const [newInvoice, setNewInvoice] = useState(false)
  const [newPayment, setNewPayment] = useState(false)
  const [invoiceId, setInvoiceId] = useState(null)
  const [party, setParty] = useState(null)

  const load = useCallback(() => {
    const q = { limit: 300 }
    if (filter !== 'all') q.status = filter
    if (debounced.trim()) q.search = debounced.trim()
    axios.get(`${API}/supplier-invoices`, { headers: authHeaders(), params: q })
      .then((res) => setData(res.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les factures fournisseurs.')))
    if (canReadTreasury) axios.get(`${API}/treasury/summary`, { headers: authHeaders() }).then((res) => setBalances(res.data.data.balances)).catch(() => {})
  }, [filter, debounced, canReadTreasury])
  useEffect(load, [load])

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Fournisseurs à payer</h1>
            <p className="produits__subtitle">Factures reçues des fournisseurs et sous-traitants. Une avance payée avant la facture est déduite ensuite.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExportExcelButton kind="purchases" />
            {canCreate && <Button variant="outline" onClick={() => setNewPayment(true)}><Banknote /> Paiement ou avance</Button>}
            {canCreate && <Button onClick={() => setNewInvoice(true)}><Plus /> Facture fournisseur</Button>}
          </div>
        </div>

        {data && (
          <div className="invoice-kpis mb-6">
            <div className="invoice-kpi"><span>Nous devons</span><strong>{formatDA(data.summary.owed)} DA</strong><span>{data.summary.owedCount} facture(s)</span></div>
            <div className="invoice-kpi"><span>Dont en retard</span><strong>{formatDA(data.summary.late)} DA</strong><span>{data.summary.lateCount} facture(s)</span></div>
            <div className="invoice-kpi"><span>Avances versées non déduites</span><strong>{formatDA(data.summary.advances)} DA</strong><span>à déduire des prochaines factures</span></div>
          </div>
        )}

        <div className="invoice-filters mb-4">
          {FILTERS.map((f) => <Button key={f.key} size="sm" variant={filter === f.key ? 'default' : 'outline'} onClick={() => setFilter(f.key)}>{f.label}</Button>)}
          <Input className="ms-auto max-w-xs" placeholder="N°, fournisseur, objet..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : data.data.length === 0 ? (
          <p className="produits__empty">Aucune facture.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="demande-lines money-table">
              <thead>
                <tr><th className="ps-3">N°</th><th>Fournisseur</th><th>Date</th><th>Échéance</th><th className="text-end">Total (DA)</th><th className="text-end">Reste (DA)</th><th className="pe-3">État</th></tr>
              </thead>
              <tbody>
                {data.data.map((i) => (
                  <tr key={i._id} className="invoice-row" onClick={() => setInvoiceId(i._id)}>
                    <td className="ps-3 font-medium whitespace-nowrap">{i.number}<span className="block text-xs font-normal text-muted-foreground">n° {i.supplierRef}</span></td>
                    <td>
                      <button type="button" className="text-start underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setParty(i.party) }}>{i.party.name}</button>
                      <span className="block text-xs text-muted-foreground">{PARTY_KINDS[i.party.kind]} · {i.categoryName}</span>
                    </td>
                    <td className="whitespace-nowrap">{formatDate(i.date)}</td>
                    <td className="whitespace-nowrap">{formatDate(i.dueDate)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(i.totals.total)}</td>
                    <td className="text-end whitespace-nowrap font-medium">{i.status === 'valide' ? formatDA(i.balance) : '—'}</td>
                    <td className="pe-3"><SupplierStateBadge invoice={i} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Main>
      <NewSupplierInvoiceDialog open={newInvoice} onOpenChange={setNewInvoice} onSaved={(inv) => { load(); setInvoiceId(inv._id) }} />
      <SupplierPaymentDialog open={newPayment} onOpenChange={setNewPayment} onSaved={load} balances={balances} />
      <SupplierInvoiceDialog invoiceId={invoiceId} onOpenChange={(o) => !o && setInvoiceId(null)} onChanged={load} onOpenParty={(p) => { setInvoiceId(null); setParty(p) }} balances={balances} />
      <PartyDialog party={party} onOpenChange={(o) => !o && setParty(null)} onOpenInvoice={(id) => { setParty(null); setInvoiceId(id) }} onChanged={load} />
    </>
  )
}

export default FournisseursAPayer
