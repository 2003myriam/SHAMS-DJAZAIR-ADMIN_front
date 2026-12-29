// Trésorerie (/tresorerie) : soldes de la caisse et de la banque, le mois en cours, la TVA estimée et le journal ;
// onglet Chèques (29/12) : chèques reçus et émis pas encore passés en banque.
// Les soldes sont recalculés par le serveur depuis les pièces (ouverture + encaissements - dépenses - paiements ± virements).
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { ArrowLeftRight, Minus, Plus, Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { InvoiceDialog } from '../factures/InvoiceDialog'
import { ACCOUNTS, JOURNAL_SOURCES, currentMonth, monthBounds, monthLabel } from './financeLabels'
import { Money, errorMessage } from './common'
import { NewExpenseDialog, ExpenseDialog } from './ExpenseDialogs'
import { EntryDialog, EntryDetailDialog, OpeningDialog } from './TreasuryDialogs'
import { PartyDialog, SupplierInvoiceDialog } from './SupplierDialogs'
import { ChequesPanel } from './Cheques'
import { ExportExcelButton } from './ExportExcel'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

function Tresorerie() {
  const canCreate = usePermission('treasury', 'create')
  const canOpen = usePermission('treasury', 'update')
  const canExpense = usePermission('expenses', 'create')
  const [month, setMonth] = useState(currentMonth())
  const [summary, setSummary] = useState(null)
  const [account, setAccount] = useState('all')
  const [range, setRange] = useState(() => monthBounds(currentMonth()))
  const [journal, setJournal] = useState(null)
  const [dialog, setDialog] = useState(null) // { expense } | { entry } | { opening } | { newExpense } | { invoice } | ...
  // onglets : caisse et banque | chèques (29/12) ; ?onglet=cheques depuis « Ma journée »
  const [params, setParams] = useSearchParams()
  const tab = params.get('onglet') === 'cheques' ? 'cheques' : 'comptes'
  const setTab = (t) => setParams(t === 'cheques' ? { onglet: 'cheques' } : {}, { replace: true })

  const loadSummary = useCallback(() => {
    axios.get(`${API}/treasury/summary`, { headers: authHeaders(), params: { month } })
      .then((res) => setSummary(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger la trésorerie.')))
  }, [month])
  const loadJournal = useCallback(() => {
    axios.get(`${API}/treasury/journal`, { headers: authHeaders(), params: { account, from: range[0], to: range[1] } })
      .then((res) => setJournal(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger le journal.')))
  }, [account, range])
  useEffect(loadSummary, [loadSummary])
  useEffect(loadJournal, [loadJournal])
  const reload = () => { loadSummary(); loadJournal() }

  const changeMonth = (m) => {
    if (!m) return
    setMonth(m)
    setRange(monthBounds(m))
  }
  const balances = summary?.balances
  const close = (o) => !o && setDialog(null)
  const closeAll = useCallback(() => setDialog(null), [])

  const openRow = (r) => {
    if (r.source === 'depense') setDialog({ expense: r.sourceId })
    else if (r.source === 'encaissement' || r.source === 'cheque_rejete') setDialog({ invoice: r.sourceId })
    else if (['virement', 'entree', 'sortie'].includes(r.source)) setDialog({ entry: r.sourceId })
    else if (r.source === 'paiement_fournisseur') setDialog({ paymentRow: r })
  }

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Trésorerie</h1>
            <p className="produits__subtitle">La caisse et la banque, recalculées à chaque affichage à partir des pièces enregistrées.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExportExcelButton kind="global" label="Synthèse Excel" />
            {canExpense && <Button onClick={() => setDialog({ newExpense: true })}><Receipt /> Dépense</Button>}
            {canCreate && <Button variant="outline" onClick={() => setDialog({ newEntry: 'virement' })}><ArrowLeftRight /> Virement</Button>}
            {canCreate && <Button variant="outline" onClick={() => setDialog({ newEntry: 'entree' })}><Plus /> Autre entrée</Button>}
            {canCreate && <Button variant="outline" onClick={() => setDialog({ newEntry: 'sortie' })}><Minus /> Autre sortie</Button>}
          </div>
        </div>

        <div className="invoice-filters mb-4">
          <Button size="sm" variant={tab === 'comptes' ? 'default' : 'outline'} onClick={() => setTab('comptes')}>Caisse et banque</Button>
          <Button size="sm" variant={tab === 'cheques' ? 'default' : 'outline'} onClick={() => setTab('cheques')}>
            Chèques{summary?.cheques && summary.cheques.incoming.count + summary.cheques.outgoing.count > 0 ? ` (${summary.cheques.incoming.count + summary.cheques.outgoing.count} en attente)` : ''}
          </Button>
        </div>

        {tab === 'cheques' && <ChequesPanel onChanged={loadSummary} onOpenInvoice={(id) => setDialog({ invoice: id })} />}

        {tab === 'comptes' && summary && (
          <>
            <div className="invoice-kpis mb-4">
              {['caisse', 'banque'].map((a) => {
                const o = summary.openings[a]
                return (
                  <div key={a} className="invoice-kpi">
                    <span>{ACCOUNTS[a]} — solde aujourd'hui</span>
                    <strong><Money value={summary.balances[a]} /></strong>
                    <span>
                      {o ? `ouverture ${formatDA(o.amount)} DA au ${formatDate(o.date)}` : "solde d'ouverture non défini (départ à 0)"}
                      {canOpen && <button type="button" className="ms-2 underline underline-offset-2" onClick={() => setDialog({ opening: a })}>{o ? 'modifier' : 'définir'}</button>}
                    </span>
                    {a === 'banque' && summary.cheques && (summary.cheques.incoming.count > 0 || summary.cheques.outgoing.count > 0) && (
                      <button type="button" className="mt-1 text-start text-xs text-sky-800 underline-offset-2 hover:underline" onClick={() => setTab('cheques')}>
                        {summary.cheques.incoming.count > 0 && `+ ${formatDA(summary.cheques.incoming.amount)} DA de chèques reçus en attente`}
                        {summary.cheques.incoming.count > 0 && summary.cheques.outgoing.count > 0 && ' · '}
                        {summary.cheques.outgoing.count > 0 && `− ${formatDA(summary.cheques.outgoing.amount)} DA de chèques émis non débités`}
                        <span className="block font-semibold">Banque prévue : {formatDA(summary.bankForecast)} DA</span>
                      </button>
                    )}
                  </div>
                )
              })}
              <div className="invoice-kpi">
                <span>Total disponible</span>
                <strong><Money value={summary.balances.total} /></strong>
                <span>caisse + banque</span>
              </div>
            </div>

            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Mois de {monthLabel(month)}</h2>
              <Input type="month" className="w-44" value={month} onChange={(e) => changeMonth(e.target.value)} />
            </div>
            <div className="mb-6 grid gap-3 lg:grid-cols-3">
              <div className="rounded-lg border bg-card p-4">
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-muted-foreground"><th className="text-start font-normal" /><th className="text-end font-normal">Caisse</th><th className="text-end font-normal">Banque</th></tr></thead>
                  <tbody>
                    {[
                      ['Encaissements clients', 'clients', 1], ['Autres entrées', 'entries', 1], ['Virements reçus', 'transfersIn', 1],
                      ['Dépenses', 'expenses', -1], ['Paiements fournisseurs', 'suppliers', -1], ['Chèques clients rejetés', 'bounced', -1], ['Autres sorties', 'exits', -1], ['Virements envoyés', 'transfersOut', -1],
                    ].map(([label, key, sign]) => (
                      <tr key={key}>
                        <td className="py-0.5">{label}</td>
                        {['caisse', 'banque'].map((a) => (
                          <td key={a} className={`text-end whitespace-nowrap ${summary.monthFlows[a][key] ? '' : 'text-muted-foreground'}`}>
                            {summary.monthFlows[a][key] ? `${sign < 0 ? '−' : '+'} ${formatDA(summary.monthFlows[a][key])}` : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="border-t font-semibold">
                      <td className="pt-1">Résultat du mois</td>
                      {['caisse', 'banque'].map((a) => {
                        const v = summary.monthFlows[a].in - summary.monthFlows[a].out
                        return <td key={a} className={`ps-3 pt-1 text-end whitespace-nowrap ${v < 0 ? 'text-red-600' : ''}`}>{formatDA(v)}</td>
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="rounded-lg border bg-card p-4 text-sm">
                <p className="mb-2 font-semibold">Dépenses par catégorie</p>
                {summary.expensesByCategory.length === 0 ? <p className="text-muted-foreground">Aucune dépense ce mois-ci.</p> : (
                  <ul className="grid gap-1">
                    {summary.expensesByCategory.map((c) => (
                      <li key={c.category} className="flex justify-between gap-2"><span>{c.category} <span className="text-xs text-muted-foreground">({c.count})</span></span><span className="whitespace-nowrap">{formatDA(c.total)} DA</span></li>
                    ))}
                  </ul>
                )}
                {summary.missingReceipts > 0 && (
                  <p className="mt-3 text-amber-700"><Link to="/depenses?noReceipt=1" className="underline underline-offset-2">{summary.missingReceipts} dépense(s) sans justificatif</Link></p>
                )}
              </div>
              <div className="rounded-lg border bg-card p-4 text-sm">
                <p className="mb-2 font-semibold">TVA du mois (estimation)</p>
                <dl className="grid grid-cols-[1fr_auto] gap-1">
                  <dt>TVA collectée (factures − avoirs)</dt><dd className="text-end">{formatDA(summary.vat.collected)} DA</dd>
                  <dt>TVA déductible (achats + dépenses)</dt><dd className="text-end">− {formatDA(summary.vat.deductible)} DA</dd>
                  <dt className="font-semibold">{summary.vat.due >= 0 ? 'TVA à reverser' : 'Crédit de TVA'}</dt><dd className="text-end font-semibold">{formatDA(Math.abs(summary.vat.due))} DA</dd>
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">Indication pour préparer la G50, selon la date des factures. À vérifier par le comptable.</p>
              </div>
            </div>
          </>
        )}

        {tab === 'comptes' && (<>
        <div className="invoice-filters mb-3">
          <h2 className="me-2 text-base font-semibold">Journal</h2>
          {[['all', 'Tout'], ['caisse', 'Caisse'], ['banque', 'Banque']].map(([k, l]) => (
            <Button key={k} size="sm" variant={account === k ? 'default' : 'outline'} onClick={() => setAccount(k)}>{l}</Button>
          ))}
          <div className="ms-auto flex items-center gap-2 text-sm">
            du <Input type="date" className="w-40" value={range[0]} onChange={(e) => e.target.value && setRange([e.target.value, range[1]])} />
            au <Input type="date" className="w-40" value={range[1]} onChange={(e) => e.target.value && setRange([range[0], e.target.value])} />
          </div>
        </div>
        {!journal ? <p className="text-sm text-muted-foreground">Chargement...</p> : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="demande-lines money-table">
              <thead>
                <tr><th className="ps-3">Date</th><th>Compte</th><th>Mouvement</th><th>Référence</th><th className="text-end">Entrée (DA)</th><th className="text-end">Sortie (DA)</th><th className="text-end pe-3">Solde (DA)</th></tr>
              </thead>
              <tbody>
                <tr className="text-muted-foreground"><td className="ps-3" colSpan={6}>Solde au {formatDate(`${range[0]}T12:00:00+01:00`)}</td><td className="pe-3 text-end whitespace-nowrap">{formatDA(journal.startBalance)}</td></tr>
                {journal.rows.length === 0 && <tr><td className="ps-3 text-muted-foreground" colSpan={7}>Aucun mouvement sur cette période.</td></tr>}
                {journal.rows.map((r) => (
                  <tr key={r.key} className={r.sourceId ? 'invoice-row' : ''} onClick={() => r.sourceId && openRow(r)}>
                    <td className="ps-3 whitespace-nowrap">{formatDate(r.date)}</td>
                    <td>{ACCOUNTS[r.account]}</td>
                    <td>
                      {r.label}
                      <span className="block text-xs text-muted-foreground">{JOURNAL_SOURCES[r.source]}{r.detail ? ` · ${r.detail}` : ''}</span>
                    </td>
                    <td>{r.reference || ''}</td>
                    <td className="text-end whitespace-nowrap">{r.amount > 0 ? formatDA(r.amount) : ''}</td>
                    <td className="text-end whitespace-nowrap">{r.amount < 0 ? formatDA(-r.amount) : ''}</td>
                    <td className={`pe-3 text-end whitespace-nowrap ${r.balance < 0 ? 'text-red-600' : ''}`}>{formatDA(r.balance)}</td>
                  </tr>
                ))}
                <tr className="font-semibold"><td className="ps-3" colSpan={6}>Solde au {formatDate(`${range[1]}T12:00:00+01:00`)}</td><td className={`pe-3 text-end whitespace-nowrap ${journal.endBalance < 0 ? 'text-red-600' : ''}`}>{formatDA(journal.endBalance)}</td></tr>
              </tbody>
            </table>
          </div>
        )}
        </>)}
      </Main>

      <NewExpenseDialog open={!!dialog?.newExpense} onOpenChange={close} onSaved={reload} balances={balances} />
      <EntryDialog kind={dialog?.newEntry} onOpenChange={close} onSaved={reload} balances={balances} />
      <OpeningDialog account={dialog?.opening} onOpenChange={close} onSaved={reload} />
      <ExpenseDialog expenseId={dialog?.expense} onOpenChange={close} onChanged={reload} />
      <EntryDetailDialog entryId={dialog?.entry} onOpenChange={close} onChanged={reload} />
      <InvoiceDialog invoiceId={dialog?.invoice} onOpenChange={close} onChanged={reload} />
      <PaymentRowDialog row={dialog?.paymentRow} onClose={closeAll} onChanged={reload} />
    </>
  )
}

// ligne « paiement fournisseur » du journal : on ouvre le compte du tiers
function PaymentRowDialog({ row, onClose, onChanged }) {
  const [party, setParty] = useState(null)
  const [invoiceId, setInvoiceId] = useState(null)
  useEffect(() => {
    if (!row) return undefined
    let alive = true
    axios.get(`${API}/supplier-payments/${row.sourceId}`, { headers: authHeaders() })
      .then((res) => alive && setParty({ kind: res.data.data.party.kind, id: res.data.data.party.id, name: res.data.data.party.name }))
      .catch((error) => { toast.error(errorMessage(error, 'Paiement introuvable.')); onClose() })
    return () => { alive = false }
  }, [row, onClose])
  return (
    <>
      <PartyDialog party={row ? party : null} onOpenChange={(o) => { if (!o) { setParty(null); onClose() } }} onOpenInvoice={setInvoiceId} onChanged={onChanged} />
      <SupplierInvoiceDialog invoiceId={invoiceId} onOpenChange={(o) => !o && setInvoiceId(null)} onChanged={onChanged} />
    </>
  )
}

export default Tresorerie
