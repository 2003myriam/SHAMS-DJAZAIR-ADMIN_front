// Factures (/factures) : toutes les factures clients, ce qui reste à encaisser et les retards.
// Clic sur une facture : détail, PDF, encaissements (admin / comptable), avoir.
// Admin / comptable : « Déclarer » (29/12) marque les pièces mises dans la déclaration du mois.
import { downloadPdf } from '@/lib/pdfMarks'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Download, FileCheck2, History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { formatDA } from '@/lib/money'
import { ExportExcelButton } from '../finance/ExportExcel'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { InvoiceDialog, StateBadge } from './InvoiceDialog'
import { DeclarationsDialog } from './Declarations'
import { RepriseDialog } from './RepriseDialog'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import './Factures.css'

const FILTERS = [
  { key: 'unpaid', label: 'Non payées' },
  { key: 'late', label: 'En retard' },
  { key: 'paid', label: 'Payées' },
  { key: 'cancelled', label: 'Annulées' },
  { key: 'all', label: 'Toutes' },
]

function Factures() {
  const [filter, setFilter] = useState('unpaid')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 300)
  const [rows, setRows] = useState(null)
  const [summary, setSummary] = useState(null)
  const [openId, setOpenId] = useState(null)
  // déclaration fiscale : admin et comptable ; ?declarer=1 depuis « Ma journée »
  const canDeclare = usePermission('invoices', 'update')
  const [params, setParams] = useSearchParams()
  const declaring = canDeclare && params.get('declarer') === '1'
  const setDeclaring = (o) => setParams(o ? { declarer: '1' } : {}, { replace: true })
  const [pending, setPending] = useState(null)
  const [reprise, setReprise] = useState(false)
  const loadPending = useCallback(() => {
    if (!canDeclare) return
    axios.get(`${API}/declarations`, { headers: authHeaders(), params: { state: 'pending' } })
      .then((res) => setPending(res.data.totals)).catch(() => setPending(null))
  }, [canDeclare])
  useEffect(loadPending, [loadPending])

  const load = useCallback(() => {
    const params = { limit: 200 }
    if (filter !== 'all') params.status = filter
    if (debounced.trim()) params.search = debounced.trim()
    axios.get(`${API}/invoices`, { headers: authHeaders(), params })
      .then((res) => { setRows(res.data.data); setSummary(res.data.summary) })
      .catch((error) => toast.error(error.response?.data?.message || 'Impossible de charger les factures.'))
  }, [filter, debounced])
  useEffect(load, [load])

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Factures</h1>
            <p className="produits__subtitle">Les factures se créent depuis la demande, à partir de la proforma acceptée.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExportExcelButton kind="sales" />
            {canDeclare && <Button variant="outline" onClick={() => setReprise(true)} title="Facture émise dans Fatoura, pas encore payée"><History /> Créance Fatoura</Button>}
            {canDeclare && <Button variant="outline" onClick={() => setDeclaring(true)}><FileCheck2 /> Déclarer</Button>}
          </div>
        </div>

        {summary && (
          <div className="invoice-kpis mb-6">
            <div className="invoice-kpi"><span>Reste à encaisser</span><strong>{formatDA(summary.outstanding)} DA</strong><span>{summary.outstandingCount} facture(s)</span></div>
            <div className="invoice-kpi"><span>Dont en retard</span><strong>{formatDA(summary.late)} DA</strong><span>{summary.lateCount} facture(s)</span></div>
            {pending && (
              <button type="button" className="invoice-kpi text-start" onClick={() => setDeclaring(true)}>
                <span>Émises non déclarées</span>
                <strong>{formatDA(pending.ht)} DA HT</strong>
                <span>{pending.count} pièce(s) · TVA {formatDA(pending.tva)} DA</span>
              </button>
            )}
          </div>
        )}

        <div className="invoice-filters mb-4">
          {FILTERS.map((f) => (
            <Button key={f.key} size="sm" variant={filter === f.key ? 'default' : 'outline'} onClick={() => setFilter(f.key)}>{f.label}</Button>
          ))}
          <Input className="ms-auto max-w-xs" placeholder="N°, client, bon de commande..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {!rows ? (
          <p className="text-sm text-muted-foreground">Chargement...</p>
        ) : rows.length === 0 ? (
          <p className="produits__empty">Aucune facture.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="demande-lines">
              <thead>
                <tr>
                  <th className="ps-3">N°</th><th>Client</th><th>Date</th><th>Échéance</th>
                  <th className="text-end">Net à payer (DA)</th><th className="text-end">Reste (DA)</th><th>État</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((inv) => (
                  <tr key={inv._id} className="invoice-row" onClick={() => setOpenId(inv._id)}>
                    <td className="ps-3 font-medium whitespace-nowrap">{inv.number}</td>
                    <td>{inv.buyer?.companyName || inv.buyer?.contactName}<span className="block text-xs text-muted-foreground">{inv.source === 'reprise' ? `Reprise Fatoura ${inv.originalNumber}` : inv.source === 'intervention' ? `Intervention ${inv.interventionNumber}` : `BC ${inv.clientPO?.number}`}</span></td>
                    <td>{formatDate(inv.issuedAt)}</td>
                    <td>{formatDate(inv.dueDate)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(inv.totals.totalDue)}</td>
                    <td className="text-end whitespace-nowrap font-medium">{inv.status === 'emise' ? formatDA(inv.balance) : '—'}</td>
                    <td>
                      <StateBadge invoice={inv} />
                      {inv.declaration && <span className="block text-xs text-muted-foreground">déclarée {inv.declaration.month.slice(5, 7)}/{inv.declaration.month.slice(0, 4)}</span>}
                    </td>
                    <td className="text-end">
                      {inv.source !== 'reprise' && <Button variant="ghost" size="sm" title="PDF" onClick={(e) => { e.stopPropagation(); downloadPdf(`${API}/invoices/${inv._id}/pdf`, `${inv.number}.pdf`) }}>
                        <Download />
                      </Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Main>
      <InvoiceDialog invoiceId={openId} onOpenChange={(o) => !o && setOpenId(null)} onChanged={load} />
      {canDeclare && <RepriseDialog open={reprise} onOpenChange={setReprise} onSaved={load} />}
      {canDeclare && <DeclarationsDialog open={declaring} onOpenChange={setDeclaring} onChanged={() => { load(); loadPending() }} />}
    </>
  )
}

export default Factures
