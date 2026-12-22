// Chiffrage d'une demande : coût d'achat, majoration (%) ou prix saisi, par ligne -> totaux HT / TVA / TTC.
// Le calcul est fait ici en direct (src/lib/money.js) puis REFAIT par le serveur : s'il trouve un autre total,
// rien n'est enregistré (double vérification). Coût et marge sont internes : jamais imprimés.
// Le parent lui donne key={demande.updatedAt} : après chaque enregistrement, la carte repart des valeurs enregistrées.
import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { ChevronDown, ChevronRight, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { computeLine, formatDA, formatRate, parseDA, parsePercent, summarize, toInputDA, toInputPercent } from '@/lib/money'
import { API, authHeaders } from '../pipeline'

const toRow = (l) => ({
  _id: l._id,
  reference: l.productReference,
  title: l.productTitle,
  quantity: l.quantity,
  cost: toInputDA(l.unitCost),
  markup: toInputPercent(l.markupBp),
  price: l.markupBp == null ? toInputDA(l.unitPrice) : '',
  // "markup" : prix = coût + majoration ; "price" : prix saisi à la main
  mode: l.markupBp != null || l.unitPrice == null ? 'markup' : 'price',
  details: l.details || '',
  unit: l.unit || 'U',
  priority: l.priority || '',
})

// valeurs saisies -> ligne calculée (ou erreur de saisie)
const evaluate = (row) => {
  const unitCost = parseDA(row.cost)
  const markupBp = row.mode === 'markup' ? parsePercent(row.markup) : null
  const unitPrice = row.mode === 'price' ? parseDA(row.price) : null
  if (Number.isNaN(unitCost)) return { error: "Coût d'achat invalide" }
  if (Number.isNaN(markupBp) || (markupBp !== null && markupBp <= -10000)) return { error: 'Majoration invalide' }
  if (Number.isNaN(unitPrice)) return { error: 'Prix invalide' }
  if (markupBp !== null && unitCost === null) return { error: "Saisissez le coût d'achat (ou un prix)" }
  return { line: { quantity: row.quantity, ...computeLine({ quantity: row.quantity, unitCost, markupBp, unitPrice }) } }
}

export function PricingCard({ demande, onSaved }) {
  const [settings, setSettings] = useState(null)
  const [rows, setRows] = useState(() => demande.products.map(toRow))
  const [open, setOpen] = useState({})
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    axios.get(`${API}/settings/company`, { headers: authHeaders() })
      .then((res) => setSettings(res.data.data))
      .catch(() => toast.error('Impossible de lire le taux de TVA.'))
  }, [])

  const vat = settings?.vatRateBp ?? demande.pricing?.vatRateBp ?? 1900
  const evaluated = useMemo(() => rows.map(evaluate), [rows])
  const hasError = evaluated.some((e) => e.error)
  const summary = useMemo(
    () => (hasError ? null : summarize(evaluated.map((e) => e.line), vat)),
    [evaluated, hasError, vat]
  )

  const update = (i, changes) => {
    setRows((r) => r.map((row, j) => (j === i ? { ...row, ...changes } : row)))
    setDirty(true)
  }

  const save = async () => {
    if (hasError || !summary) return toast.error('Corrigez les lignes en erreur.')
    const lines = rows.map((row, i) => {
      const l = evaluated[i].line
      return {
        _id: row._id,
        unitCost: l.unitCost,
        markupBp: l.markupBp,
        unitPrice: row.mode === 'price' ? l.unitPrice : null,
        details: row.details,
        unit: row.unit,
        priority: row.priority,
      }
    })
    setSaving(true)
    try {
      const res = await axios.put(
        `${API}/demandes/${demande._id}/pricing`,
        { lines, expectedTotals: { ht: summary.ht, tva: summary.tva, ttc: summary.ttc } },
        { headers: authHeaders() }
      )
      toast.success('Chiffrage enregistré')
      for (const w of res.data.warnings || []) toast.warning(w)
      onSaved(res.data.data)
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer le chiffrage.")
    } finally {
      setSaving(false)
    }
  }

  const minMarkup = settings?.minMarkupBp || 0

  if (rows.length === 0) {
    return (
      <section className="demande-card">
        <h2 className="demande-card__title">Chiffrage</h2>
        <p className="text-sm text-muted-foreground">Ajoutez des produits à la demande pour la chiffrer.</p>
      </section>
    )
  }

  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="demande-card__title">Chiffrage</h2>
        <span className="text-xs text-muted-foreground">
          Coût et marge : internes, jamais imprimés
          {demande.pricing?.pricedBy && ` · dernier chiffrage par ${demande.pricing.pricedBy.firstName} ${demande.pricing.pricedBy.lastName}`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="demande-lines pricing-table">
          <thead>
            <tr>
              <th>Désignation</th>
              <th className="text-end">Qté</th>
              <th className="text-end">Coût unitaire (DA)</th>
              <th className="text-end">Majoration (%)</th>
              <th className="text-end">Prix unitaire HT (DA)</th>
              <th className="text-end">Total HT (DA)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const ev = evaluated[i]
              const line = ev.line
              const effectiveMarkup = line && line.unitCost && line.unitPrice != null
                ? Math.round(((line.unitPrice - line.unitCost) * 10000) / line.unitCost)
                : null
              const low = minMarkup > 0 && effectiveMarkup !== null && effectiveMarkup < minMarkup
              return [
                <tr key={row._id}>
                  <td>
                    <button type="button" className="pricing-toggle" onClick={() => setOpen((o) => ({ ...o, [row._id]: !o[row._id] }))}>
                      {open[row._id] ? <ChevronDown /> : <ChevronRight />}
                      <span>
                        <span className="font-medium">{row.title}</span>
                        <span className="block text-xs text-muted-foreground">{row.reference} · {row.unit}</span>
                      </span>
                    </button>
                    {ev.error && <span className="block text-xs text-destructive">{ev.error}</span>}
                    {low && <span className="block text-xs text-amber-600">Sous la majoration minimale ({formatRate(minMarkup)})</span>}
                  </td>
                  <td className="text-end">{String(row.quantity).replace('.', ',')}</td>
                  <td>
                    <Input className="pricing-input" inputMode="decimal" value={row.cost} placeholder="—"
                      onChange={(e) => update(i, { cost: e.target.value })} />
                  </td>
                  <td>
                    <Input className="pricing-input" inputMode="decimal"
                      value={row.mode === 'markup' ? row.markup : ''}
                      placeholder={row.mode === 'price' && effectiveMarkup !== null ? `${String(effectiveMarkup / 100).replace('.', ',')} (calculée)` : '—'}
                      onChange={(e) => update(i, { markup: e.target.value, mode: 'markup' })} />
                  </td>
                  <td>
                    <Input className="pricing-input" inputMode="decimal"
                      value={row.mode === 'price' ? row.price : (line?.unitPrice != null ? toInputDA(line.unitPrice) : '')}
                      placeholder="—"
                      onChange={(e) => update(i, { price: e.target.value, mode: 'price', markup: '' })} />
                  </td>
                  <td className="text-end font-medium whitespace-nowrap">{line?.lineTotal != null ? formatDA(line.lineTotal) : '—'}</td>
                </tr>,
                open[row._id] && (
                  <tr key={`${row._id}-more`} className="pricing-more">
                    <td colSpan={6}>
                      <div className="grid gap-2 sm:grid-cols-[1fr_6rem_8rem]">
                        <Input placeholder="Description imprimée sous la désignation" value={row.details} maxLength={1000}
                          onChange={(e) => update(i, { details: e.target.value })} />
                        <Input placeholder="Unité" value={row.unit} maxLength={15} onChange={(e) => update(i, { unit: e.target.value })} />
                        <Input placeholder="Priorité" value={row.priority} maxLength={30} onChange={(e) => update(i, { priority: e.target.value })} />
                      </div>
                    </td>
                  </tr>
                ),
              ]
            })}
          </tbody>
        </table>
      </div>

      <div className="pricing-summary">
        <div className="pricing-summary__internal">
          {summary && summary.margin !== null && (
            <>
              <div>Coût d'achat : <strong>{formatDA(summary.totalCost)} DA</strong></div>
              <div>
                Marge : <strong>{formatDA(summary.margin)} DA</strong>
                {summary.marginBp !== null && ` (${formatRate(summary.marginBp)} du coût)`}
              </div>
            </>
          )}
          {summary && summary.pricedLines < rows.length && (
            <div className="text-amber-600">{rows.length - summary.pricedLines} ligne(s) sans prix</div>
          )}
        </div>
        <dl className="pricing-summary__totals">
          <dt>Total HT</dt><dd>{summary ? formatDA(summary.ht) : '—'} DA</dd>
          <dt>TVA {formatRate(vat)}</dt><dd>{summary ? formatDA(summary.tva) : '—'} DA</dd>
          <dt className="is-strong">Total TTC</dt><dd className="is-strong">{summary ? formatDA(summary.ttc) : '—'} DA</dd>
        </dl>
      </div>

      <div className="flex justify-end gap-2">
        {dirty && (
          <Button variant="outline" onClick={() => { setRows(demande.products.map(toRow)); setDirty(false) }}>Annuler</Button>
        )}
        <Button onClick={save} disabled={!dirty || saving || hasError || !settings}>
          <Save />
          {saving ? 'Enregistrement...' : 'Enregistrer le chiffrage'}
        </Button>
      </div>
    </section>
  )
}
