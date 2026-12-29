// Consultation des fournisseurs d'une demande (étape 1b) — prix d'achat : internes, jamais imprimés.
// - plusieurs prix par article (un par fournisseur), saisis à la main ou lus dans le fichier Excel du fournisseur
//   (reconnus par la référence ; le fichier n'est pas gardé) ; une offre en devise passe par le calcul d'import ;
// - le meilleur prix (en DA HT) est retenu automatiquement ; on peut en choisir un autre (motif facultatif) ;
// - le prix retenu remplit le coût d'achat de la ligne dans le chiffrage (la majoration s'applique dessus) ;
// - derniers prix connus du même article dans les autres demandes, à titre indicatif.
// Après le bon de commande : "Achats à faire", la liste groupée par fournisseur.
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Calculator, Check, History, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, lineTotalOf, parseDA, toInputDA } from '@/lib/money'
import { parseAmountCell, referenceKey } from '@/lib/tableImport'
import { API, authHeaders, formatDate } from '../pipeline'
import { todayDZ } from '../../factures/invoiceLabels'
import { PartyPicker } from '../../finance/common'
import { ColumnSelect, TableFileButton, fileSummary } from './TableImport'

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback

const sourceLabel = (o) => {
  if (o.quoteRequestNumber) return `réponse à ${o.quoteRequestNumber}`
  if (o.source === 'import') return `calcul ${o.importNumber || "d'import"}`
  if (o.source === 'excel') return 'fichier du fournisseur'
  if (o.source === 'historique') return "repris de l'historique"
  return 'saisi'
}

// étapes à partir du bon de commande du client (liste des achats)
export const PURCHASE_STAGES = ['bon_commande', 'attente_paiement', 'paiement_partiel', 'paiement_recu', 'cloture']

// ------------------------------------------------------------
// Saisie d'une offre : un fournisseur, un prix par ligne (à la main ou depuis son fichier)
// ------------------------------------------------------------
function OfferDialog({ demande, offers, open, onOpenChange, onSaved }) {
  const [party, setParty] = useState(null)
  const [date, setDate] = useState(todayDZ())
  const [prices, setPrices] = useState({})
  const [fromFile, setFromFile] = useState(false)
  const [table, setTable] = useState(null)
  const [map, setMap] = useState({ reference: null, price: null })
  const [sending, setSending] = useState(false)
  // réponse à une demande de devis (29/12) : celles de la demande pour ce fournisseur
  const [quotes, setQuotes] = useState([])
  const [quoteId, setQuoteId] = useState('')
  useEffect(() => {
    if (!open || !party) return undefined
    let alive = true
    axios.get(`${API}/quote-requests`, { headers: authHeaders(), params: { demandeId: demande._id, partyId: party.id } })
      .then((r) => {
        if (!alive) return
        const list = r.data.data.filter((q) => q.status !== 'annulee')
        setQuotes(list)
        setQuoteId(list.find((q) => q.status !== 'repondue')?._id || '')
      })
      .catch(() => alive && setQuotes([]))
    return () => { alive = false }
  }, [open, party, demande._id])

  const lines = demande.products
  const close = (o) => {
    if (!o) { setParty(null); setPrices({}); setTable(null); setFromFile(false); setDate(todayDZ()); setQuotes([]); setQuoteId('') }
    onOpenChange(o)
  }

  // fournisseur déjà consulté : ses prix actuels sont repris (modifiables)
  const pickParty = (p) => {
    setParty(p)
    if (!p) return
    const mine = offers.filter((o) => o.party.id === p.id && o.source !== 'import')
    setPrices(Object.fromEntries(mine.map((o) => [o.lineId, toInputDA(o.unitCost)])))
  }

  // fichier du fournisseur : chaque ligne est reliée à la ligne de la demande de même référence
  const report = useMemo(() => {
    if (!table || map.reference == null || map.price == null) return null
    const byKey = new Map()
    for (const l of lines) {
      const k = referenceKey(l.productReference)
      if (k) byKey.set(k, [...(byKey.get(k) || []), l])
    }
    const found = {}
    const unknown = []
    const badPrice = []
    for (const row of table.rows) {
      const ref = String(row[map.reference] ?? '').trim()
      const priceText = String(row[map.price] ?? '').trim()
      if (!ref && !priceText) continue
      const k = referenceKey(ref)
      const targets = k ? byKey.get(k) : null
      if (!targets) { if (ref) unknown.push(ref); continue }
      const cents = parseAmountCell(priceText)
      if (cents === null || Number.isNaN(cents) || cents <= 0) { badPrice.push(ref); continue }
      for (const l of targets) found[l._id] = cents
    }
    return { found, unknown, badPrice }
  }, [table, map, lines])

  const applyFile = () => {
    if (!report) return
    setPrices((p) => ({ ...p, ...Object.fromEntries(Object.entries(report.found).map(([id, c]) => [id, toInputDA(c)])) }))
    setFromFile(true)
    toast.success(`${Object.keys(report.found).length} prix repris du fichier`)
  }

  const save = async () => {
    if (!party) return toast.error('Choisissez le fournisseur.')
    const body = []
    for (const l of lines) {
      const text = prices[l._id]
      if (text == null || String(text).trim() === '') continue
      const cents = parseDA(text)
      if (Number.isNaN(cents) || !cents) return toast.error(`Prix invalide : ${l.productTitle}`)
      body.push({ lineId: l._id, unitCost: cents })
    }
    if (!body.length) return toast.error('Saisissez au moins un prix.')
    setSending(true)
    try {
      const res = await axios.post(`${API}/demandes/${demande._id}/offers`,
        { party: { kind: party.kind, id: party.id }, date, source: fromFile ? 'excel' : 'manuel', lines: body, quoteRequestId: (party && quotes.some((q) => q._id === quoteId)) ? quoteId : null }, { headers: authHeaders() })
      toast.success(res.data.message)
      onSaved()
      close(false)
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer l'offre."))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Offre d'un fournisseur</DialogTitle>
          <DialogDescription>
            Prix unitaires HT en DA. Pour une offre en devise, utilisez le calcul d'import (bouton « Offre en devise »).
            Un nouveau prix du même fournisseur remplace l'ancien.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
            <PartyPicker value={party} onChange={pickParty} />
            <div className="grid gap-1.5">
              <Label htmlFor="offer-date">Date de l'offre</Label>
              <Input id="offer-date" type="date" value={date} max={todayDZ()} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          {party && quotes.length > 0 && (
            <div className="grid gap-1.5">
              <Label htmlFor="offer-quote">Réponse à la demande de devis</Label>
              <select id="offer-quote" className="h-9 rounded-md border bg-background px-3 text-sm" value={quoteId} onChange={(e) => setQuoteId(e.target.value)}>
                <option value="">— aucune —</option>
                {quotes.map((q) => <option key={q._id} value={q._id}>{q.number} du {formatDate(q.issuedAt)}{q.status === 'repondue' ? ' (déjà répondue)' : ''}</option>)}
              </select>
            </div>
          )}

          <div className="grid gap-3 rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Remplir depuis le fichier du fournisseur</span>
              <TableFileButton label={table ? 'Autre fichier' : 'Choisir son fichier Excel ou CSV'}
                onTable={(t) => { setTable(t); setMap({ reference: t.mapping.reference ?? null, price: t.mapping.price ?? null }) }} />
            </div>
            {table && (
              <>
                <span className="text-xs text-muted-foreground">{fileSummary(table)} · le fichier n'est pas gardé</span>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ColumnSelect id="offer-col-ref" label="Colonne référence" required headers={table.headers} value={map.reference} onChange={(v) => setMap((m) => ({ ...m, reference: v }))} />
                  <ColumnSelect id="offer-col-price" label="Colonne prix unitaire HT (DA)" required headers={table.headers} value={map.price} onChange={(v) => setMap((m) => ({ ...m, price: v }))} />
                </div>
                {report && (
                  <div className="grid gap-1 text-sm">
                    <span>{Object.keys(report.found).length} ligne(s) de la demande reconnue(s) par la référence.</span>
                    {report.unknown.length > 0 && (
                      <span className="text-muted-foreground">
                        {report.unknown.length} référence(s) du fichier absente(s) de la demande : {report.unknown.slice(0, 8).join(', ')}{report.unknown.length > 8 ? '…' : ''}
                      </span>
                    )}
                    {report.badPrice.length > 0 && (
                      <span className="text-amber-600">Prix illisible pour : {report.badPrice.slice(0, 8).join(', ')}</span>
                    )}
                    <div><Button size="sm" onClick={applyFile} disabled={!Object.keys(report.found).length}>Reprendre ces prix</Button></div>
                  </div>
                )}
              </>
            )}
          </div>

          <table className="demande-lines money-table">
            <thead>
              <tr><th>Article</th><th className="text-end">Qté</th><th className="text-end">Prix unitaire HT (DA)</th></tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l._id}>
                  <td>
                    <span className="font-medium">{l.productTitle}</span>
                    <span className="block text-xs text-muted-foreground">{l.productReference}</span>
                  </td>
                  <td className="text-end">{String(l.quantity).replace('.', ',')}</td>
                  <td className="w-44">
                    <Input className="pricing-input" inputMode="decimal" placeholder="—" value={prices[l._id] ?? ''}
                      onChange={(e) => setPrices((p) => ({ ...p, [l._id]: e.target.value }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-muted-foreground">Laissez vide les articles que ce fournisseur ne propose pas.</p>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => close(false)}>Annuler</Button>
            <Button onClick={save} disabled={sending}>{sending ? 'Enregistrement...' : "Enregistrer l'offre"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ------------------------------------------------------------
// Choix d'une offre qui n'est pas le meilleur prix : motif facultatif
// ------------------------------------------------------------
function ChoiceDialog({ pending, onCancel, onConfirm }) {
  const [reason, setReason] = useState('')
  if (!pending) return null
  const { line, offer, best } = pending
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Choisir {offer.party.name} ?</DialogTitle>
          <DialogDescription>
            {line.productTitle} : {formatDA(offer.unitCost)} DA au lieu du meilleur prix ({best.party.name}, {formatDA(best.unitCost)} DA).
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="choice-reason">Motif (facultatif)</Label>
          <Textarea id="choice-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex : délai plus court, stock disponible, marque demandée" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>Annuler</Button>
          <Button onClick={() => onConfirm(reason)}>Choisir ce fournisseur</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ------------------------------------------------------------
// Carte "Consultation fournisseurs"
// ------------------------------------------------------------
export function SupplierOffersCard({ demande, onChanged }) {
  const canImport = usePermission('importCosts', 'create')
  const [data, setData] = useState(null)
  const [offerOpen, setOfferOpen] = useState(false)
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)

  const version = demande.updatedAt
  useEffect(() => {
    let alive = true
    axios.get(`${API}/demandes/${demande._id}/offers`, { headers: authHeaders() })
      .then((res) => alive && setData(res.data.data))
      .catch(() => alive && setData({ offers: [], history: {} }))
    return () => { alive = false }
  }, [demande._id, version])

  const offers = useMemo(() => data?.offers || [], [data])
  const byLine = useMemo(() => {
    const m = {}
    for (const o of offers) (m[o.lineId] ||= []).push(o)
    return m
  }, [offers])

  const run = async (request, success) => {
    setBusy(true)
    try {
      await request()
      if (success) toast.success(success)
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error, 'Action impossible.'))
    } finally {
      setBusy(false)
    }
  }
  const choose = (line, offer, reason = '') =>
    run(() => axios.put(`${API}/demandes/${demande._id}/lines/${line._id}/choice`, { offerId: offer._id, reason }, { headers: authHeaders() }), 'Fournisseur retenu')
  const remove = (offer) => {
    if (!window.confirm(`Retirer l'offre de ${offer.party.name} (${offer.designation}) ?`)) return
    run(() => axios.delete(`${API}/demandes/${demande._id}/offers/${offer._id}`, { headers: authHeaders() }), 'Offre retirée')
  }
  const reuse = (line, h) =>
    run(() => axios.post(`${API}/demandes/${demande._id}/offers`,
      { party: { kind: h.party.kind, id: h.party.id }, source: 'historique', lines: [{ lineId: line._id, unitCost: h.unitCost }] },
      { headers: authHeaders() }), `Prix de ${h.party.name} repris (à faire confirmer par le fournisseur)`)

  const clickOffer = (line, offer, list) => {
    if (line.supplierChoice?.offerId === offer._id) return
    const min = Math.min(...list.map((o) => o.unitCost))
    if (offer.unitCost === min) return choose(line, offer)
    setPending({ line, offer, best: list.find((o) => o.unitCost === min) })
  }

  if (demande.products.length === 0) return null

  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="demande-card__title">Consultation fournisseurs</h2>
          <p className="text-xs text-muted-foreground">Prix d'achat HT en DA — internes. Le meilleur prix est retenu ; le prix retenu remplit le coût d'achat du chiffrage.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canImport && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/calcul-import/nouveau?demande=${demande._id}`}><Calculator /> Offre en devise</Link>
            </Button>
          )}
          <Button size="sm" onClick={() => setOfferOpen(true)}><Plus /> Saisir une offre</Button>
        </div>
      </div>

      {!data ? (
        <p className="text-sm text-muted-foreground">Chargement...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="demande-lines money-table offers-table">
            <thead>
              <tr><th>Article</th><th>Offres (prix unitaire HT)</th></tr>
            </thead>
            <tbody>
              {demande.products.map((line) => {
                const list = byLine[line._id] || []
                const min = list.length ? Math.min(...list.map((o) => o.unitCost)) : null
                const choice = line.supplierChoice
                const history = (data.history[line._id] || []).filter((h) => !list.some((o) => o.party.id === h.party.id))
                const manualCost = choice && line.unitCost != null && line.unitCost !== choice.unitCost
                return (
                  <tr key={line._id}>
                    <td className="align-top">
                      <span className="font-medium">{line.productTitle}</span>
                      <span className="block text-xs text-muted-foreground">{line.productReference} · {String(line.quantity).replace('.', ',')} {line.unit || 'U'}</span>
                    </td>
                    <td className="align-top">
                      {list.length === 0 && <span className="text-sm text-muted-foreground">Aucune offre</span>}
                      <div className="grid gap-1">
                        {list.map((o) => {
                          const selected = choice?.offerId === o._id
                          return (
                            <div key={o._id} className={`offer-row ${selected ? 'is-selected' : ''}`}>
                              <button type="button" className="offer-row__pick" disabled={busy} onClick={() => clickOffer(line, o, list)}
                                title={selected ? 'Fournisseur retenu' : 'Retenir ce fournisseur'}>
                                <span className="offer-row__radio">{selected && <Check />}</span>
                                <span className="font-medium">{o.party.name}</span>
                                <span className="whitespace-nowrap">{formatDA(o.unitCost)} DA</span>
                                {o.unitCost === min && list.length > 1 && <span className="offer-row__best">meilleur prix</span>}
                                <span className="text-xs text-muted-foreground">
                                  {o.source === 'import' && o.importCostId ? '' : sourceLabel(o)} {formatDate(o.date)}
                                </span>
                              </button>
                              {o.source === 'import' && o.importCostId ? (
                                <Link className="text-xs underline" to={`/calcul-import/${o.importCostId}`}>{sourceLabel(o)}</Link>
                              ) : (
                                <Button variant="ghost" size="icon" className="size-7" disabled={busy} title="Retirer cette offre" onClick={() => remove(o)}><Trash2 /></Button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      {choice?.override && (
                        <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
                          Choix manuel{choice.reason ? ` : ${choice.reason}` : ' (sans motif)'}
                        </span>
                      )}
                      {manualCost && (
                        <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
                          Coût d'achat modifié à la main dans le chiffrage : {formatDA(line.unitCost)} DA
                        </span>
                      )}
                      {history.length > 0 && (
                        <div className="offer-history">
                          <span className="offer-history__title"><History /> Derniers prix connus (autres demandes, indicatif)</span>
                          {history.map((h) => (
                            <span key={h.party.id} className="offer-history__item">
                              {h.party.name} — {formatDA(h.unitCost)} DA · {formatDate(h.date)} · {h.demandeNumber}
                              <Button variant="link" size="sm" className="h-auto p-0 ps-1 text-xs" disabled={busy} onClick={() => reuse(line, h)}>Reprendre</Button>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <OfferDialog demande={demande} offers={offers} open={offerOpen} onOpenChange={setOfferOpen} onSaved={onChanged} />
      <ChoiceDialog
        key={pending ? `${pending.line._id}-${pending.offer._id}` : 'none'}
        pending={pending}
        onCancel={() => setPending(null)}
        onConfirm={(reason) => { const p = pending; setPending(null); choose(p.line, p.offer, reason) }}
      />
    </section>
  )
}

// ------------------------------------------------------------
// Après le bon de commande : quoi acheter où (groupé par fournisseur retenu)
// ------------------------------------------------------------
export function PurchasesCard({ demande }) {
  const groups = useMemo(() => {
    const m = new Map()
    for (const line of demande.products) {
      const c = line.supplierChoice
      const key = c ? c.party.id : 'none'
      if (!m.has(key)) m.set(key, { party: c?.party || null, lines: [], total: 0 })
      const g = m.get(key)
      const total = c ? lineTotalOf(c.unitCost, line.quantity) : null
      g.lines.push({ line, unitCost: c?.unitCost ?? null, total })
      if (total != null) g.total += total
    }
    // fournisseurs par ordre alphabétique, "à choisir" à la fin
    return [...m.values()].sort((a, b) => (!a.party ? 1 : !b.party ? -1 : a.party.name.localeCompare(b.party.name, 'fr')))
  }, [demande.products])
  const grand = groups.reduce((s, g) => s + g.total, 0)

  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="demande-card__title">Achats à faire</h2>
        <span className="text-xs text-muted-foreground">Quoi acheter où, d'après les fournisseurs retenus — prix d'achat HT</span>
      </div>
      <div className="overflow-x-auto">
        <table className="demande-lines money-table">
          <thead>
            <tr><th>Référence</th><th>Désignation</th><th className="text-end">Qté</th><th className="text-end">Prix unitaire HT</th><th className="text-end">Total HT</th></tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.party?.id || 'none'}>
                <tr className="purchase-group">
                  <td colSpan={4} className={g.party ? 'font-semibold' : 'font-semibold text-amber-700 dark:text-amber-400'}>
                    {g.party ? g.party.name : 'Fournisseur à choisir'}
                  </td>
                  <td className="text-end font-semibold whitespace-nowrap">{g.party ? `${formatDA(g.total)} DA` : ''}</td>
                </tr>
                {g.lines.map(({ line, unitCost, total }) => (
                  <tr key={line._id}>
                    <td>{line.productReference}</td>
                    <td>{line.productTitle}</td>
                    <td className="text-end">{String(line.quantity).replace('.', ',')} {line.unit || 'U'}</td>
                    <td className="text-end whitespace-nowrap">{unitCost != null ? `${formatDA(unitCost)} DA` : '—'}</td>
                    <td className="text-end whitespace-nowrap">{total != null ? `${formatDA(total)} DA` : '—'}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={4} className="text-end font-semibold">Total des achats</td><td className="text-end font-semibold whitespace-nowrap">{formatDA(grand)} DA</td></tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}
