// Dépenses (/depenses) : toutes les dépenses payées directement, filtrées par mois, catégorie, compte,
// et celles sans justificatif. Admin + comptable.
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Paperclip, Plus, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { ACCOUNTS, currentMonth } from './financeLabels'
import { SelectField, errorMessage, flattenCategories, useCategories } from './common'
import { CategoriesDialog, ExpenseDialog, NewExpenseDialog } from './ExpenseDialogs'
import { ExportExcelButton } from './ExportExcel'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

function Depenses() {
  const canCreate = usePermission('expenses', 'create')
  const canManage = usePermission('expenses', 'update')
  const [params] = useSearchParams()
  const noReceiptFirst = params.get('noReceipt') === '1'
  const [month, setMonth] = useState(noReceiptFirst ? '' : currentMonth())
  const [categoryId, setCategoryId] = useState('all')
  const [account, setAccount] = useState('all')
  const [noReceipt, setNoReceipt] = useState(noReceiptFirst)
  const [cancelled, setCancelled] = useState(false)
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 300)
  const [data, setData] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [catVersion, setCatVersion] = useState(0)
  const tree = useCategories(catVersion)
  const [balances, setBalances] = useState(null)

  const load = useCallback(() => {
    const q = { limit: 300 }
    if (month) q.month = month
    if (categoryId !== 'all') q.categoryId = categoryId
    if (account !== 'all') q.account = account
    if (noReceipt) q.noReceipt = '1'
    if (cancelled) q.status = 'annule'
    if (debounced.trim()) q.search = debounced.trim()
    axios.get(`${API}/expenses`, { headers: authHeaders(), params: q })
      .then((res) => setData(res.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les dépenses.')))
  }, [month, categoryId, account, noReceipt, cancelled, debounced])
  useEffect(load, [load])
  const canReadTreasury = usePermission('treasury', 'read')
  useEffect(() => {
    if (!canReadTreasury) return
    axios.get(`${API}/treasury/summary`, { headers: authHeaders() }).then((res) => setBalances(res.data.data.balances)).catch(() => {})
  }, [canReadTreasury, data])

  const categories = { all: 'Toutes les catégories', ...Object.fromEntries(flattenCategories(tree || [], { activeOnly: false }).map((c) => [c._id, c.label])) }

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Dépenses</h1>
            <p className="produits__subtitle">Payées directement depuis la caisse ou la banque. Une dépense ne se modifie pas : on l'annule et on la saisit à nouveau.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExportExcelButton kind="purchases" />
            {canManage && <Button variant="outline" onClick={() => setDialog({ categories: true })}><Settings2 /> Catégories</Button>}
            {canCreate && <Button onClick={() => setDialog({ create: true })}><Plus /> Nouvelle dépense</Button>}
          </div>
        </div>

        {data && (
          <div className="invoice-kpis mb-6">
            <div className="invoice-kpi"><span>Total {cancelled ? 'annulé' : 'payé'}</span><strong>{formatDA(data.summary.total)} DA</strong><span>{data.pagination.total} dépense(s)</span></div>
            <div className="invoice-kpi"><span>Dont TVA déductible</span><strong>{formatDA(data.summary.tva)} DA</strong><span>sur les dépenses affichées</span></div>
            <div className="invoice-kpi"><span>Sans justificatif</span><strong>{data.summary.noReceipt}</strong><span>à compléter</span></div>
          </div>
        )}

        <div className="invoice-filters mb-4">
          <Input type="month" className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} title="Vide = tous les mois" />
          {month && <Button size="sm" variant="ghost" onClick={() => setMonth('')}>Tous les mois</Button>}
          <div className="w-64"><SelectField value={categoryId} onChange={setCategoryId} options={categories} /></div>
          <div className="w-36"><SelectField value={account} onChange={setAccount} options={{ all: 'Caisse et banque', ...ACCOUNTS }} /></div>
          <Button size="sm" variant={noReceipt ? 'default' : 'outline'} onClick={() => setNoReceipt((v) => !v)}>Sans justificatif</Button>
          <Button size="sm" variant={cancelled ? 'default' : 'outline'} onClick={() => setCancelled((v) => !v)}>Annulées</Button>
          <Input className="ms-auto max-w-xs" placeholder="N°, libellé, payé à..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : data.data.length === 0 ? (
          <p className="produits__empty">Aucune dépense.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="demande-lines money-table">
              <thead>
                <tr><th className="ps-3">N°</th><th>Date</th><th>Catégorie</th><th>Libellé</th><th>Compte</th><th className="text-end">Total (DA)</th><th className="pe-3">Justificatif</th></tr>
              </thead>
              <tbody>
                {data.data.map((e) => (
                  <tr key={e._id} className={`invoice-row ${e.status === 'annule' ? 'text-muted-foreground' : ''}`} onClick={() => setDialog({ open: e._id })}>
                    <td className="ps-3 font-medium whitespace-nowrap">{e.number}</td>
                    <td className="whitespace-nowrap">{formatDate(e.date)}</td>
                    <td>{e.categoryName}</td>
                    <td>{e.label}{e.payee && <span className="block text-xs text-muted-foreground">{e.payee}</span>}</td>
                    <td>{ACCOUNTS[e.account]}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(e.totals.total)}</td>
                    <td className="pe-3">
                      {e.receipt ? <Paperclip className="size-4 text-muted-foreground" aria-label="justificatif joint" /> : e.status === 'valide' && <span className="invoice-state invoice-state--late">manquant</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Main>
      <NewExpenseDialog open={!!dialog?.create} onOpenChange={(o) => !o && setDialog(null)} onSaved={load} balances={balances} />
      <ExpenseDialog expenseId={dialog?.open} onOpenChange={(o) => !o && setDialog(null)} onChanged={load} />
      <CategoriesDialog open={!!dialog?.categories} onOpenChange={(o) => { if (!o) { setDialog(null); setCatVersion((v) => v + 1) } }} />
    </>
  )
}

export default Depenses
