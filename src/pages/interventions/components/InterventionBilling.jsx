// Bloc E : facturation d'une intervention (commerciaux, admin, comptable).
//  - BillingCard : factures de l'intervention, « non facturable » (motif), bouton « Créer la facture »
//  - InvoiceForm : facture directe sans proforma — lignes mélangées (forfait, jours × ingénieurs, heures),
//    dépenses de mission refacturées avec une majoration, remise (par ligne OU globale), TVA 19 %.
//    Le net à payer est calculé ici puis recalculé par le serveur, qui refuse s'il diffère.
import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Ban, FilePlus2, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { downloadFile } from '@/lib/download'
import { computeInvoiceMath, computeStamp, formatDA, parseDA, parsePercent, priceFromMarkup } from '@/lib/money'
import { PAYMENT_MODES, todayDZ } from '../../factures/invoiceLabels'
import { InvoiceDialog, StateBadge } from '../../factures/InvoiceDialog'
import { DiscountFields, DiscountTotals } from '../../factures/Discount'
import { discountIssues, rateOf } from '../../factures/discountRules'
import { Field, ReasonForm, errorMessage } from '../../finance/common'
import { API, authHeaders, formatDate } from '../../demandes/pipeline'

const KINDS = { forfait: 'Forfait', jour: 'Jours × ingénieurs', heure: 'Heures' }
const selectCls = 'h-9 rounded-md border bg-transparent px-2 text-sm'
const num = (text) => Number(String(text ?? '').replace(/\s/g, '').replace(',', '.'))
const round3 = (q) => Math.round(q * 1000) / 1000

// ---------------------------------------------------------------- carte
export function BillingCard({ intervention, onChanged }) {
  const canRead = usePermission('invoices', 'read')
  const [info, setInfo] = useState(null)
  const [creating, setCreating] = useState(false)
  const [marking, setMarking] = useState(false)
  const [openInvoice, setOpenInvoice] = useState(null)
  const load = useCallback(() => {
    axios.get(`${API}/interventions/${intervention._id}/billing`, { headers: authHeaders() })
      .then((res) => setInfo(res.data.data)).catch(() => setInfo(null))
  }, [intervention._id])
  useEffect(() => { if (canRead) load() }, [canRead, load, intervention.updatedAt, intervention.status])
  if (!canRead || !info) return null
  const changed = () => { load(); onChanged?.() }
  const unmark = async () => {
    try {
      const res = await axios.patch(`${API}/interventions/${intervention._id}/billing`, { nonBillable: false }, { headers: authHeaders() })
      toast.success(res.data.message)
      changed()
    } catch (error) {
      toast.error(errorMessage(error, 'Opération impossible.'))
    }
  }

  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="demande-card__title">Facturation</h2>
        <div className="flex flex-wrap gap-2">
          {info.canSetNonBillable && !info.nonBillable && <Button size="sm" variant="outline" onClick={() => setMarking(true)}><Ban /> Non facturable</Button>}
          {info.canSetNonBillable && info.nonBillable && <Button size="sm" variant="outline" onClick={unmark}><RotateCcw /> Remettre à facturer</Button>}
          {info.canInvoice && <Button size="sm" onClick={() => setCreating(true)}><FilePlus2 /> Créer la facture</Button>}
        </div>
      </div>
      {info.nonBillable && (
        <p className="text-sm">
          <strong>Non facturable</strong> : {info.nonBillable.reason}
          <span className="text-muted-foreground"> — {info.nonBillable.by ? `${info.nonBillable.by.firstName} ${info.nonBillable.by.lastName}, ` : ''}le {formatDate(info.nonBillable.at)}</span>
        </p>
      )}
      {info.invoices.length === 0 ? (
        !info.nonBillable && (
          <p className="text-sm text-muted-foreground">
            {info.billableStatus ? 'Pas encore facturée. Facture directe, sans proforma : forfait, jours, heures et frais de mission refacturés.' : "La facture se crée quand l'intervention est en cours ou accomplie."}
          </p>
        )
      ) : (
        <table className="demande-lines">
          <thead><tr><th>Facture</th><th>Date</th><th className="text-end">Net à payer (DA)</th><th className="text-end">Reste (DA)</th><th>État</th></tr></thead>
          <tbody>
            {info.invoices.map((inv) => (
              <tr key={inv._id} className="cursor-pointer hover:bg-muted/50" onClick={() => setOpenInvoice(inv._id)}>
                <td className="font-medium">{inv.number}</td>
                <td>{formatDate(inv.issuedAt)}</td>
                <td className="text-end whitespace-nowrap">{formatDA(inv.totals.totalDue)}</td>
                <td className="text-end whitespace-nowrap">{inv.status === 'emise' ? formatDA(inv.balance) : '—'}</td>
                <td><StateBadge invoice={inv} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-4xl">
          {creating && <InvoiceForm intervention={intervention} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); changed() }} />}
        </DialogContent>
      </Dialog>
      <Dialog open={marking} onOpenChange={setMarking}>
        <DialogContent>
          {marking && (
            <ReasonForm title={`${intervention.number} : non facturable`} hint="Garantie, geste commercial, intervention interne... L'intervention ne sera plus proposée « à facturer »." action="Marquer non facturable"
              onCancel={() => setMarking(false)}
              onSubmit={async (reason) => {
                const res = await axios.patch(`${API}/interventions/${intervention._id}/billing`, { nonBillable: true, reason }, { headers: authHeaders() })
                toast.success(res.data.message)
                setMarking(false)
                changed()
              }} />
          )}
        </DialogContent>
      </Dialog>
      <InvoiceDialog invoiceId={openInvoice} onOpenChange={(o) => !o && setOpenInvoice(null)} onChanged={changed} />
    </section>
  )
}

// ---------------------------------------------------------------- formulaire de facture
const newLine = (kind, preset = {}) => ({ key: Math.random().toString(36).slice(2), kind, title: '', details: '', qty: '1', days: '1', engineers: '1', price: '', disc: '', ...preset })

function InvoiceForm({ intervention, onClose, onCreated }) {
  const [p, setP] = useState(null)
  const [lines, setLines] = useState([])
  const [picked, setPicked] = useState({})
  const [markup, setMarkup] = useState('0')
  const [discMode, setDiscMode] = useState('none')
  const [globalRate, setGlobalRate] = useState('')
  const [paymentMode, setPaymentMode] = useState('virement')
  const [dueDays, setDueDays] = useState('0')
  const [po, setPo] = useState({ number: '', date: '' })
  const [sending, setSending] = useState(false)

  useEffect(() => {
    axios.get(`${API}/interventions/${intervention._id}/invoice-preview`, { headers: authHeaders() })
      .then((res) => {
        const d = res.data.data
        setP(d)
        setLines([newLine('jour', { title: d.suggested.title, days: String(d.suggested.days), engineers: String(d.suggested.engineers) })])
        setPicked(Object.fromEntries(d.expenses.filter((e) => !e.rebilledIn).map((e) => [e._id, { on: true, disc: '' }])))
        setPaymentMode(d.defaults.paymentMode)
        setDueDays(String(d.defaults.dueDays))
      })
      .catch((error) => toast.error(errorMessage(error, 'Impossible de préparer la facture.')))
  }, [intervention._id])

  const markupBp = parsePercent(markup) ?? 0
  const computed = useMemo(() => {
    if (!p) return null
    const errors = []
    const rows = []
    lines.forEach((l, i) => {
      const label = l.title.trim() || `ligne ${i + 1}`
      if (l.title.trim().length < 2) errors.push(`Ligne ${i + 1} : désignation obligatoire`)
      const unitPrice = parseDA(l.price)
      if (!Number.isInteger(unitPrice) || unitPrice <= 0) errors.push(`${label} : prix unitaire invalide`)
      let quantity
      if (l.kind === 'jour') {
        const days = num(l.days), eng = num(l.engineers)
        if (!(days > 0) || !Number.isInteger(eng) || eng < 1) errors.push(`${label} : jours et ingénieurs invalides`)
        quantity = round3(days * eng)
      } else {
        quantity = round3(num(l.qty))
        if (!(quantity > 0)) errors.push(`${label} : quantité invalide`)
      }
      rows.push({ unitPrice: Number.isInteger(unitPrice) && unitPrice > 0 ? unitPrice : 0, quantity: quantity > 0 ? quantity : 0, disc: l.disc })
    })
    if (!Number.isInteger(markupBp) || markupBp < 0) errors.push('Majoration des frais invalide')
    const expenses = p.expenses.filter((e) => !e.rebilledIn && picked[e._id]?.on)
    for (const e of expenses) rows.push({ unitPrice: priceFromMarkup(e.amount, Math.max(0, markupBp || 0)), quantity: 1, disc: picked[e._id].disc, expense: e })
    if (!rows.length) errors.push('Ajoutez au moins une ligne ou une dépense à refacturer')
    const d = discountIssues({ mode: discMode, globalRate, lineRates: rows.map((r) => r.disc) }, p.maxDiscountBp ?? 0, p.canExceedDiscount)
    errors.push(...d.errors)
    const discount = { mode: discMode, rateBp: discMode === 'globale' ? rateOf(globalRate) || 0 : 0 }
    const math = rows.map((r) => ({ unitPrice: r.unitPrice, quantity: r.quantity, discountBp: discMode === 'ligne' ? rateOf(r.disc) || 0 : 0 }))
    const t = computeInvoiceMath(math, discount, p.vatRateBp)
    const stamp = paymentMode === 'especes' ? computeStamp(t.ttc, p.stampRule) : 0
    // t.discount = montant de la remise, t.lines = lignes calculées ; discountObj = { mode, rateBp } envoyé au serveur
    return { ...t, errors, over: d.over, rows, expenses, discountObj: discount, stamp, totalDue: t.ttc + stamp }
  }, [p, lines, picked, markupBp, discMode, globalRate, paymentMode])

  const update = (key, changes) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...changes } : l)))

  const submit = async () => {
    const days = Number(dueDays)
    if (!Number.isInteger(days) || days < 0 || days > 365) return toast.error('Échéance : entre 0 et 365 jours.')
    if (po.number.trim() && po.date && po.date > todayDZ()) return toast.error('La date du bon de commande est dans le futur.')
    setSending(true)
    try {
      const withDisc = (o, disc) => (discMode === 'ligne' ? { ...o, discountBp: rateOf(disc) || 0 } : o)
      const res = await axios.post(`${API}/interventions/${intervention._id}/invoices`, {
        lines: lines.map((l) => withDisc({
          kind: l.kind, title: l.title.trim(), details: l.details.trim(), unitPrice: parseDA(l.price),
          ...(l.kind === 'jour' ? { days: num(l.days), engineers: num(l.engineers) } : { quantity: round3(num(l.qty)) }),
        }, l.disc)),
        expenses: computed.expenses.map((e) => withDisc({ missionExpenseId: e._id }, picked[e._id].disc)),
        expensesMarkupBp: markupBp || 0,
        discount: computed.discountObj,
        ...(po.number.trim() ? { clientPO: { number: po.number.trim(), ...(po.date ? { date: po.date } : {}) } } : {}),
        dueDays: days,
        paymentMode,
        expectedTotalDue: computed.totalDue,
      }, { headers: authHeaders() })
      toast.success(res.data.message)
      downloadFile(`${API}/invoices/${res.data.data._id}/pdf`, `${res.data.data.number}.pdf`)
      onCreated(res.data.data)
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'émettre la facture."))
    } finally {
      setSending(false)
    }
  }

  const lineTotal = (i) => computed?.lines[i] ? formatDA(computed.lines[i].netTotal) : '—'
  const lineDisc = discMode === 'ligne'

  return (
    <>
      <DialogHeader>
        <DialogTitle>Facturer l'intervention {intervention.number}</DialogTitle>
        <DialogDescription>Facture directe, sans proforma. Une fois émise, elle est numérotée et figée : pour la corriger, faites un avoir.</DialogDescription>
      </DialogHeader>
      {!p || !computed ? (
        <p className="text-sm text-muted-foreground">Préparation...</p>
      ) : (
        <div className="grid max-h-[70vh] gap-4 overflow-y-auto pe-1">
          {p.problems.length > 0 && <div className="pricing-alert pricing-alert--error">{p.problems.map((x) => <div key={x}>{x}</div>)}</div>}
          {p.warnings.length > 0 && <div className="pricing-alert"><AlertTriangle /><div>{p.warnings.map((w) => <div key={w}>{w}</div>)}</div></div>}

          <section className="grid gap-2">
            <h3 className="text-sm font-semibold">Prestation</h3>
            <div className="overflow-x-auto">
              <table className="demande-lines">
                <thead><tr><th>Type</th><th>Désignation</th><th>Quantité</th><th className="text-end">PU HT (DA)</th>{lineDisc && <th className="text-end">Remise %</th>}<th className="text-end">Total HT (DA)</th><th /></tr></thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={l.key}>
                      <td>
                        <select className={selectCls} aria-label={`Type de la ligne ${i + 1}`} value={l.kind} onChange={(e) => update(l.key, { kind: e.target.value })}>
                          {Object.entries(KINDS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                      </td>
                      <td className="min-w-56">
                        <Input aria-label={`Désignation de la ligne ${i + 1}`} maxLength={200} value={l.title} onChange={(e) => update(l.key, { title: e.target.value })} placeholder="Ex : main-d'œuvre, déplacement" />
                        <Input className="mt-1 h-8 text-xs" aria-label={`Détails de la ligne ${i + 1}`} maxLength={500} value={l.details} onChange={(e) => update(l.key, { details: e.target.value })} placeholder="Détails (facultatif)" />
                      </td>
                      <td className="whitespace-nowrap">
                        {l.kind === 'jour' ? (
                          <span className="flex items-center gap-1 text-sm">
                            <Input className="w-16" inputMode="decimal" aria-label="Jours" value={l.days} onChange={(e) => update(l.key, { days: e.target.value })} /> j ×
                            <Input className="w-14" inputMode="numeric" aria-label="Ingénieurs" value={l.engineers} onChange={(e) => update(l.key, { engineers: e.target.value })} /> ing.
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-sm">
                            <Input className="w-20" inputMode="decimal" aria-label="Quantité" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} /> {l.kind === 'heure' ? 'h' : ''}
                          </span>
                        )}
                      </td>
                      <td className="text-end"><Input className="ms-auto w-28" inputMode="decimal" aria-label={`Prix unitaire de la ligne ${i + 1}`} value={l.price} onChange={(e) => update(l.key, { price: e.target.value })} placeholder={l.kind === 'jour' ? 'par jour' : l.kind === 'heure' ? 'par heure' : ''} /></td>
                      {lineDisc && <td className="text-end"><Input className="ms-auto w-16" inputMode="decimal" aria-label={`Remise de la ligne ${i + 1}`} value={l.disc} onChange={(e) => update(l.key, { disc: e.target.value })} /></td>}
                      <td className="text-end whitespace-nowrap">{lineTotal(i)}</td>
                      <td><Button variant="ghost" size="sm" title="Retirer la ligne" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 /></Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, newLine('forfait')])}><Plus /> Forfait</Button>
              <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, newLine('jour', { days: String(p.suggested.days), engineers: String(p.suggested.engineers) })])}><Plus /> Jours × ingénieurs</Button>
              <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, newLine('heure', { qty: String(p.intervention.hours) })])}><Plus /> Heures</Button>
            </div>
          </section>

          {p.expenses.length > 0 && (
            <section className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Frais de mission refacturés</h3>
                <label className="flex items-center gap-2 text-sm">Majoration <Input className="w-16" inputMode="decimal" aria-label="Majoration des frais" value={markup} onChange={(e) => setMarkup(e.target.value)} /> %</label>
              </div>
              <table className="demande-lines">
                <thead><tr><th /><th>Dépense</th><th className="text-end">Payé (DA)</th><th className="text-end">Refacturé HT (DA)</th>{lineDisc && <th className="text-end">Remise %</th>}</tr></thead>
                <tbody>
                  {p.expenses.map((e) => {
                    const sel = picked[e._id]
                    return (
                      <tr key={e._id} className={e.rebilledIn || !sel?.on ? 'text-muted-foreground' : ''}>
                        <td>{!e.rebilledIn && <Checkbox checked={!!sel?.on} onCheckedChange={(v) => setPicked((x) => ({ ...x, [e._id]: { ...x[e._id], on: !!v } }))} aria-label={`Refacturer ${e.number}`} />}</td>
                        <td>
                          {e.label}
                          <span className="block text-xs text-muted-foreground">
                            {e.number} · {formatDate(e.date)} · {e.engineerName}
                            {e.rebilledIn ? ` · déjà sur ${e.rebilledIn}` : !e.hasReceipt ? ' · sans justificatif' : ''}
                          </span>
                        </td>
                        <td className="text-end whitespace-nowrap">{formatDA(e.amount)}</td>
                        <td className="text-end whitespace-nowrap">{e.rebilledIn ? '—' : formatDA(priceFromMarkup(e.amount, Math.max(0, markupBp || 0)))}</td>
                        {lineDisc && <td className="text-end">{!e.rebilledIn && sel?.on && <Input className="ms-auto w-16" inputMode="decimal" aria-label={`Remise ${e.number}`} value={sel.disc} onChange={(ev) => setPicked((x) => ({ ...x, [e._id]: { ...x[e._id], disc: ev.target.value } }))} />}</td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p className="text-xs text-muted-foreground">Montant payé par l'ingénieur × (1 + majoration), puis TVA {String(p.vatRateBp / 100).replace('.', ',')} % comme le reste de la facture.</p>
            </section>
          )}
          {computed.errors.length > 0 && <div className="text-sm text-destructive">{computed.errors.join(' · ')}</div>}

          <div className="pricing-summary">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="ii-mode" label="Mode de paiement prévu">
                <select id="ii-mode" className={`${selectCls} w-full`} value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                  {Object.entries(PAYMENT_MODES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </Field>
              <Field id="ii-due" label="Échéance (jours, 0 = à réception)"><Input id="ii-due" inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value)} /></Field>
              <Field id="ii-po" label="N° du bon de commande du client (facultatif)"><Input id="ii-po" maxLength={100} value={po.number} onChange={(e) => setPo((x) => ({ ...x, number: e.target.value }))} /></Field>
              <Field id="ii-po-date" label="Date du bon de commande"><Input id="ii-po-date" type="date" max={todayDZ()} disabled={!po.number.trim()} value={po.date} onChange={(e) => setPo((x) => ({ ...x, date: e.target.value }))} /></Field>
              <div className="sm:col-span-2">
                <DiscountFields mode={discMode} setMode={setDiscMode} globalRate={globalRate} setGlobalRate={setGlobalRate} max={p.maxDiscountBp ?? 0} canExceed={p.canExceedDiscount} over={computed.over} />
              </div>
            </div>
            <dl className="pricing-summary__totals">
              <DiscountTotals t={computed} discount={computed.discountObj} vatRateBp={p.vatRateBp} />
              <dt className="is-strong">Net à payer</dt><dd className="is-strong">{formatDA(computed.totalDue)} DA</dd>
            </dl>
          </div>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Annuler</Button>
        <Button onClick={submit} disabled={!computed || computed.errors.length > 0 || p.problems.length > 0 || sending}>{sending ? 'Émission...' : 'Émettre la facture et télécharger'}</Button>
      </DialogFooter>
    </>
  )
}
