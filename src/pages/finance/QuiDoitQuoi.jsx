// Qui doit quoi (/qui-doit-quoi) : ce que les clients nous doivent (par ancienneté du retard)
// et ce que nous devons aux fournisseurs / sous-traitants (moins les avances versées).
// Un commercial voit seulement la partie clients.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { AGING, PARTY_KINDS } from './financeLabels'
import { Money, errorMessage } from './common'
import { ClientAccountDialog } from './ClientAccount'
import { PartyDialog, SupplierInvoiceDialog } from './SupplierDialogs'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const cell = (v) => (v ? formatDA(v) : '—')

function QuiDoitQuoi() {
  const [data, setData] = useState(null)
  const [client, setClient] = useState(null)
  const [party, setParty] = useState(null)
  const [invoiceId, setInvoiceId] = useState(null)
  const load = useCallback(() => {
    axios.get(`${API}/finance/overview`, { headers: authHeaders() })
      .then((res) => setData(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger le résumé.')))
  }, [])
  useEffect(load, [load])

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Qui doit quoi</h1>
            <p className="produits__subtitle">Ce qu'on nous doit et ce que nous devons, aujourd'hui.</p>
          </div>
        </div>
        {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : (
          <div className="grid gap-8">
            {data.clients && data.suppliers && (
              <div className="invoice-kpis">
                <div className="invoice-kpi"><span>Les clients nous doivent</span><strong>{formatDA(data.clients.totals.total)} DA</strong><span>dont {formatDA(data.clients.totals.total - data.clients.totals.aging.notDue)} DA en retard</span>{data.clients.totals.chequesPending > 0 && <Link to="/tresorerie?onglet=cheques" className="text-xs text-sky-800 underline-offset-2 hover:underline">+ {formatDA(data.clients.totals.chequesPending)} DA en chèques reçus pas encore encaissés</Link>}</div>
                <div className="invoice-kpi"><span>Nous devons aux fournisseurs</span><strong>{formatDA(data.suppliers.totals.owed)} DA</strong><span>dont {formatDA(data.suppliers.totals.late)} DA en retard · {formatDA(data.suppliers.totals.advances)} DA d'avances</span></div>
                <div className="invoice-kpi"><span>Différence</span><strong><Money value={data.clients.totals.total - (data.suppliers.totals.owed - data.suppliers.totals.advances)} /></strong><span>à recevoir − à payer (net des avances)</span></div>
              </div>
            )}

            {data.clients && (
              <section className="grid gap-2">
                <h2 className="text-base font-semibold">Les clients nous doivent</h2>
                {data.clients.list.length === 0 ? <p className="produits__empty">Aucune facture client en attente.</p> : (
                  <div className="overflow-x-auto rounded-lg border bg-card">
                    <table className="demande-lines money-table">
                      <thead>
                        <tr>
                          <th className="ps-3">Client</th><th className="text-end">Total dû (DA)</th>
                          {AGING.map((a) => <th key={a.key} className="text-end">{a.label}</th>)}
                          <th className="pe-3">Plus ancienne échéance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.clients.list.map((c) => (
                          <tr key={c.key} className={c.companyId ? 'invoice-row' : ''} onClick={() => c.companyId && setClient(c)}>
                            <td className="ps-3 font-medium">{c.name}<span className="block text-xs font-normal text-muted-foreground">{c.count} facture(s)</span></td>
                            <td className="text-end whitespace-nowrap font-medium">{formatDA(c.total)}</td>
                            {AGING.map((a) => <td key={a.key} className={`text-end whitespace-nowrap ${a.key !== 'notDue' && c.aging[a.key] ? 'text-amber-700' : ''}`}>{cell(c.aging[a.key])}</td>)}
                            <td className="pe-3 whitespace-nowrap">{formatDate(c.oldestDue)}</td>
                          </tr>
                        ))}
                        <tr className="font-semibold">
                          <td className="ps-3">Total</td><td className="text-end whitespace-nowrap">{formatDA(data.clients.totals.total)}</td>
                          {AGING.map((a) => <td key={a.key} className="text-end whitespace-nowrap">{cell(data.clients.totals.aging[a.key])}</td>)}
                          <td />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {data.suppliers && (
              <section className="grid gap-2">
                <h2 className="text-base font-semibold">Nous devons</h2>
                {data.suppliers.list.length === 0 ? <p className="produits__empty">Rien à payer, aucune avance en cours.</p> : (
                  <div className="overflow-x-auto rounded-lg border bg-card">
                    <table className="demande-lines money-table">
                      <thead>
                        <tr>
                          <th className="ps-3">Fournisseur / sous-traitant</th><th className="text-end">Dû (DA)</th><th className="text-end">Dont en retard</th>
                          <th className="text-end">Avances versées</th><th className="text-end">Net (DA)</th><th className="pe-3">Prochaine échéance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.suppliers.list.map((g) => (
                          <tr key={String(g.party.id)} className="invoice-row" onClick={() => setParty(g.party)}>
                            <td className="ps-3 font-medium">{g.party.name}<span className="block text-xs font-normal text-muted-foreground">{PARTY_KINDS[g.party.kind]} · {g.count} facture(s)</span></td>
                            <td className="text-end whitespace-nowrap font-medium">{cell(g.owed)}</td>
                            <td className={`text-end whitespace-nowrap ${g.late ? 'text-amber-700' : ''}`}>{cell(g.late)}</td>
                            <td className="text-end whitespace-nowrap">{cell(g.advances)}</td>
                            <td className="text-end whitespace-nowrap"><Money value={g.net} /></td>
                            <td className="pe-3 whitespace-nowrap">{formatDate(g.nextDue)}</td>
                          </tr>
                        ))}
                        <tr className="font-semibold">
                          <td className="ps-3">Total</td>
                          <td className="text-end whitespace-nowrap">{formatDA(data.suppliers.totals.owed)}</td>
                          <td className="text-end whitespace-nowrap">{cell(data.suppliers.totals.late)}</td>
                          <td className="text-end whitespace-nowrap">{cell(data.suppliers.totals.advances)}</td>
                          <td className="text-end whitespace-nowrap"><Money value={data.suppliers.totals.owed - data.suppliers.totals.advances} /></td>
                          <td />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </Main>
      <ClientAccountDialog client={client} onOpenChange={(o) => !o && setClient(null)} />
      <PartyDialog party={party} onOpenChange={(o) => !o && setParty(null)} onOpenInvoice={(id) => { setParty(null); setInvoiceId(id) }} onChanged={load} />
      <SupplierInvoiceDialog invoiceId={invoiceId} onOpenChange={(o) => !o && setInvoiceId(null)} onChanged={load} onOpenParty={(p) => { setInvoiceId(null); setParty(p) }} />
    </>
  )
}

export default QuiDoitQuoi
