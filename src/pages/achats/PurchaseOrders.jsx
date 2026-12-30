// Bloc B : bons d'achat aux fournisseurs (BA-AAAA-NNNN).
//  - sur la demande : « Générer les bons d'achat » (aperçu, un bon par fournisseur retenu) et suivi des bons ;
//  - page « Bons d'achat » : tous les bons, filtrés par fournisseur, client et état.
// États : généré -> envoyé (en attente de réponse) -> confirmé -> reçu ; annulé avec motif.
import { downloadPdf } from '@/lib/pdfMarks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Ban, Download, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { computeTotals, formatDA, parsePercent, toInputPercent } from '@/lib/money'
import { downloadFile } from '@/lib/download'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { Field, ReasonForm, SelectField, errorMessage } from '../finance/common'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

export const PO_STATUS = {
  genere: { label: 'Généré', tone: 'neutral' },
  envoye: { label: 'Envoyé — en attente de réponse', tone: 'warn' },
  confirme: { label: 'Confirmé', tone: 'info' },
  recu: { label: 'Reçu', tone: 'ok' },
  annule: { label: 'Annulé', tone: 'muted' },
}
const NEXT = { genere: ['envoye', 'Marquer envoyé'], envoye: ['confirme', 'Confirmé par le fournisseur'], confirme: ['recu', 'Marchandise reçue'] }
const TONE = { neutral: 'bg-muted text-foreground', warn: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100', info: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100', ok: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100', muted: 'bg-muted text-muted-foreground line-through' }
export const PoBadge = ({ status }) => <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${TONE[PO_STATUS[status]?.tone || 'neutral']}`}>{PO_STATUS[status]?.label || status}</span>
const downloadPO = (o) => downloadPdf(`${API}/purchase-orders/${o._id}/pdf`, `${o.number}.pdf`)

// actions sur un bon : PDF, état suivant, annulation
function PoActions({ order, onChanged }) {
  const canUpdate = usePermission('purchaseOrders', 'update')
  const [cancelling, setCancelling] = useState(false)
  const [busy, setBusy] = useState(false)
  const next = NEXT[order.status]
  const advance = async () => {
    setBusy(true)
    try {
      const res = await axios.patch(`${API}/purchase-orders/${order._id}/status`, { status: next[0] }, { headers: authHeaders() })
      toast.success(res.data.message)
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error, 'Opération impossible.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="flex flex-wrap justify-end gap-1">
        <Button variant="ghost" size="sm" title="Télécharger le PDF" onClick={() => downloadPO(order)}><Download /></Button>
        {canUpdate && next && <Button variant="outline" size="sm" disabled={busy} onClick={advance}>{next[1]}</Button>}
        {canUpdate && !['annule', 'recu'].includes(order.status) && <Button variant="ghost" size="sm" title="Annuler" onClick={() => setCancelling(true)}><Ban /></Button>}
      </div>
      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent>
          {cancelling && (
            <ReasonForm title={`Annuler le bon d'achat ${order.number} ?`} hint="Il reste dans l'historique avec la mention « annulé » ; ses articles pourront être commandés à nouveau." action="Annuler le bon"
              onCancel={() => setCancelling(false)}
              onSubmit={async (reason) => {
                const res = await axios.patch(`${API}/purchase-orders/${order._id}/cancel`, { reason }, { headers: authHeaders() })
                toast.success(res.data.message)
                setCancelling(false)
                onChanged()
              }} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

// ---------------------------------------------------------------- sur la demande
export function PurchaseOrdersCard({ demande, onChanged }) {
  const canRead = usePermission('purchaseOrders', 'read')
  const canCreate = usePermission('purchaseOrders', 'create')
  const [rows, setRows] = useState(null)
  const [generating, setGenerating] = useState(false)
  const load = useCallback(() => {
    axios.get(`${API}/demandes/${demande._id}/purchase-orders`, { headers: authHeaders() })
      .then((res) => setRows(res.data.data)).catch(() => setRows([]))
  }, [demande._id])
  useEffect(() => { if (canRead) load() }, [canRead, load, demande.updatedAt])
  if (!canRead || !rows) return null
  const changed = () => { load(); onChanged?.() }
  return (
    <section className="demande-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="demande-card__title">Bons d'achat</h2>
        {canCreate && <Button size="sm" onClick={() => setGenerating(true)}><FileText /> Générer les bons d'achat</Button>}
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Aucun bon d'achat. Ils se génèrent après réception du bon de commande du client, un par fournisseur retenu.</p> : (
        <table className="demande-lines money-table">
          <thead><tr><th>N°</th><th>Fournisseur</th><th>Date</th><th className="text-end">Total TTC (DA)</th><th>État</th><th /></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o._id} className={o.status === 'annule' ? 'text-muted-foreground' : ''}>
                <td className="font-medium whitespace-nowrap">{o.number}{o.cancelReason && <span className="block text-xs font-normal">{o.cancelReason}</span>}</td>
                <td>{o.party.name}</td>
                <td className="whitespace-nowrap">{formatDate(o.issuedAt)}</td>
                <td className="text-end whitespace-nowrap">{formatDA(o.totals.ttc)}</td>
                <td><PoBadge status={o.status} />{o.sentAt && o.status === 'envoye' && <span className="block text-xs text-muted-foreground">depuis le {formatDate(o.sentAt)}</span>}</td>
                <td><PoActions order={o} onChanged={changed} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog open={generating} onOpenChange={setGenerating}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          {generating && <GenerateForm demande={demande} onClose={() => setGenerating(false)} onDone={() => { setGenerating(false); changed() }} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function GenerateForm({ demande, onClose, onDone }) {
  const [plan, setPlan] = useState(null)
  const [opts, setOpts] = useState({})
  const [sending, setSending] = useState(false)
  const closeRef = useRef(onClose)
  useEffect(() => {
    axios.get(`${API}/demandes/${demande._id}/purchase-orders/preview`, { headers: authHeaders() })
      .then((res) => {
        const p = res.data.data
        setPlan(p)
        setOpts(Object.fromEntries(p.groups.map((g) => [String(g.party.id), { vat: toInputPercent(p.defaults.vatRateBp), deliveryAddress: p.defaults.deliveryAddress, conditions: p.defaults.conditions }])))
      })
      .catch((error) => { toast.error(errorMessage(error, 'Aperçu impossible.')); closeRef.current() })
  }, [demande._id])
  if (!plan) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const setOpt = (id, k, v) => setOpts((o) => ({ ...o, [id]: { ...o[id], [k]: v } }))
  const totalsOf = (g) => {
    const bp = parsePercent(opts[String(g.party.id)]?.vat || '0')
    return Number.isNaN(bp) || bp < 0 || bp > 10000 ? null : { bp, ...computeTotals(g.lines.map((l) => l.lineTotal), bp) }
  }
  const blocked = plan.problems.length > 0 || plan.groups.length === 0
  const submit = async () => {
    const groups = []
    for (const g of plan.groups) {
      const t = totalsOf(g)
      if (!t) return toast.error(`TVA invalide pour ${g.party.name}.`)
      const o = opts[String(g.party.id)]
      groups.push({ partyId: String(g.party.id), vatRateBp: t.bp, deliveryAddress: o.deliveryAddress, conditions: o.conditions, expectedTTC: t.ttc })
    }
    setSending(true)
    try {
      const res = await axios.post(`${API}/demandes/${demande._id}/purchase-orders`, { groups }, { headers: authHeaders() })
      toast.success(res.data.message)
      for (const o of res.data.data) await downloadFile(`${API}/purchase-orders/${o._id}/pdf`, `${o.number}.pdf`)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, 'Génération impossible.'))
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Générer les bons d'achat — {demande.number}</DialogTitle>
        <DialogDescription>Un bon par fournisseur retenu, avec les quantités du bon de commande du client et les prix d'achat HT retenus.</DialogDescription>
      </DialogHeader>
      {plan.problems.map((p, i) => <p key={i} className="flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{p}</p>)}
      {plan.missing.length > 0 && (
        <ul className="ms-6 list-disc text-sm">{plan.missing.map((m) => <li key={m.n}>{m.title} <span className="text-muted-foreground">({m.reference})</span> — sans fournisseur</li>)}</ul>
      )}
      {plan.already.length > 0 && <p className="text-sm text-muted-foreground">Déjà commandés : {plan.already.map((a) => `${a.number} (${a.party})`).join(', ')}.</p>}
      {plan.groups.length === 0 && plan.problems.length === 0 && <p className="text-sm">Tous les articles ont déjà leur bon d'achat.</p>}
      {plan.groups.map((g) => {
        const id = String(g.party.id)
        const t = totalsOf(g)
        return (
          <section key={id} className="invoice-panel">
            <h3 className="text-sm font-semibold">{g.party.name}</h3>
            {g.supplier.address && <p className="text-xs text-muted-foreground">{g.supplier.address}</p>}
            <table className="demande-lines money-table">
              <thead><tr><th>Désignation</th><th className="text-end">Qté</th><th className="text-end">Prix unit. HT</th><th className="text-end">Total HT</th></tr></thead>
              <tbody>{g.lines.map((l) => <tr key={l.n}><td>{l.title}<span className="block text-xs text-muted-foreground">{l.reference}</span></td><td className="text-end">{String(l.quantity).replace('.', ',')} {l.unit}</td><td className="text-end">{formatDA(l.unitPrice)}</td><td className="text-end">{formatDA(l.lineTotal)}</td></tr>)}</tbody>
            </table>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id={`vat-${id}`} label="TVA (%)" hint="0 pour un fournisseur étranger."><Input id={`vat-${id}`} inputMode="decimal" value={opts[id]?.vat ?? ''} onChange={(e) => setOpt(id, 'vat', e.target.value)} /></Field>
              <Field id={`addr-${id}`} label="Adresse de livraison"><Input id={`addr-${id}`} maxLength={300} value={opts[id]?.deliveryAddress ?? ''} onChange={(e) => setOpt(id, 'deliveryAddress', e.target.value)} /></Field>
              <div className="text-sm sm:text-end">
                {t ? <>HT {formatDA(t.ht)} · TVA {formatDA(t.tva)}<br /><strong>TTC {formatDA(t.ttc)} DA</strong></> : <span className="text-destructive">TVA invalide</span>}
              </div>
            </div>
            <Field id={`cond-${id}`} label="Conditions (délai, paiement...)"><Textarea id={`cond-${id}`} maxLength={1000} value={opts[id]?.conditions ?? ''} onChange={(e) => setOpt(id, 'conditions', e.target.value)} /></Field>
          </section>
        )
      })}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Fermer</Button>
        <Button onClick={submit} disabled={sending || blocked}>{sending ? 'Génération...' : `Générer ${plan.groups.length} bon(s) d'achat`}</Button>
      </DialogFooter>
    </>
  )
}

// ---------------------------------------------------------------- page « Bons d'achat »
export default function PurchaseOrdersPage() {
  const [filters, setFilters] = useState({ partyId: '', clientId: '', status: '', search: '' })
  const [data, setData] = useState(null)
  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
    axios.get(`${API}/purchase-orders`, { headers: authHeaders(), params })
      .then((res) => setData(res.data)).catch((error) => toast.error(errorMessage(error, 'Chargement impossible.')))
  }, [filters])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v === '__all' ? '' : v }))
  const opt = (list) => ({ __all: 'Tous', ...Object.fromEntries((list || []).map((x) => [String(x._id), x.name || '—'])) })
  const rows = data?.data || []
  const total = rows.filter((o) => o.status !== 'annule').reduce((s, o) => s + o.totals.ttc, 0)
  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Bons d'achat</h1>
            <p className="produits__subtitle">Commandes passées à nos fournisseurs : depuis la demande d'un client (une fois son bon de commande reçu), ou depuis une demande de prix libre.</p>
          </div>
        </div>
        <div className="mb-4 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-4">
          <SelectField id="po-party" label="Fournisseur" value={filters.partyId || '__all'} onChange={set('partyId')} options={opt(data?.filters?.parties)} />
          <SelectField id="po-client" label="Client" value={filters.clientId || '__all'} onChange={set('clientId')} options={opt(data?.filters?.clients)} />
          <SelectField id="po-status" label="État" value={filters.status || '__all'} onChange={set('status')} options={{ __all: 'Tous', ...Object.fromEntries(Object.entries(PO_STATUS).map(([k, v]) => [k, v.label])) }} />
          <Field id="po-search" label="Recherche"><Input id="po-search" value={filters.search} onChange={(e) => set('search')(e.target.value)} placeholder="BA-, DEM-, DDP-, n° BC client..." /></Field>
        </div>
        <section className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">N°</th><th>Date</th><th>Fournisseur</th><th>Client</th><th>Demande</th><th className="text-end">Total TTC (DA)</th><th>État</th><th /></tr></thead>
            <tbody>
              {!data ? <tr><td colSpan={8} className="p-3 text-sm text-muted-foreground">Chargement...</td></tr>
                : rows.length === 0 ? <tr><td colSpan={8} className="p-3 text-sm text-muted-foreground">Aucun bon d'achat.</td></tr>
                : rows.map((o) => (
                  <tr key={o._id} className={o.status === 'annule' ? 'text-muted-foreground' : ''}>
                    <td className="ps-3 font-medium whitespace-nowrap">{o.number}</td>
                    <td className="whitespace-nowrap">{formatDate(o.issuedAt)}</td>
                    <td>{o.party.name}</td>
                    <td>{o.clientName || '—'}</td>
                    <td>{o.demandeId ? <Link className="underline" to={`/demandes/${o.demandeId}`}>{o.demandeNumber}</Link> : <span className="text-muted-foreground">achat libre ({o.quoteRequestNumber})</span>}{o.clientPONumber && <span className="block text-xs text-muted-foreground">BC {o.clientPONumber}</span>}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(o.totals.ttc)}</td>
                    <td><PoBadge status={o.status} /></td>
                    <td className="pe-3"><PoActions order={o} onChanged={load} /></td>
                  </tr>
                ))}
            </tbody>
            {rows.length > 0 && <tfoot><tr><td colSpan={5} className="ps-3 text-end font-medium">Total (hors annulés)</td><td className="text-end font-semibold whitespace-nowrap">{formatDA(total)}</td><td colSpan={2} /></tr></tfoot>}
          </table>
        </section>
      </Main>
    </>
  )
}
