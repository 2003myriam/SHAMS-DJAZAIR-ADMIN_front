// Éléments communs des pages Finance (trésorerie, dépenses, fournisseurs, calcul d'import).
import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDA, parseDA, parsePercent } from '@/lib/money'
import { computeVatLines } from '@/lib/purchaseMath'
import { API, authHeaders } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { PARTY_KINDS } from './financeLabels'
import './Finance.css'

export const errorMessage = (error, fallback) => error?.response?.data?.message || fallback

// liste déroulante simple { valeur: libellé }
export function SelectField({ id, label, value, onChange, options, disabled, placeholder }) {
  return (
    <div className="grid gap-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent><SelectGroup>
          {Object.entries(options).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
        </SelectGroup></SelectContent>
      </Select>
    </div>
  )
}

export function Field({ id, label, hint, children }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

// motif obligatoire (annulation)
export function ReasonForm({ title, hint, action, onSubmit, onCancel }) {
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const submit = async () => {
    setSending(true)
    try {
      await onSubmit(reason)
    } catch (error) {
      toast.error(errorMessage(error, 'Opération impossible.'))
    } finally {
      setSending(false)
    }
  }
  return (
    <section className="invoice-panel">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <Field id="reason" label="Motif">
        <Textarea id="reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel}>Retour</Button>
        <Button variant="destructive" size="sm" onClick={submit} disabled={sending || reason.trim().length < 3}>{action}</Button>
      </div>
    </section>
  )
}

// message du serveur + avertissement éventuel (caisse négative, découvert)
export const notify = (data) => {
  toast.success(data.message)
  if (data.warning) toast.warning(data.warning, { duration: 10000 })
}

// ------------------------------------------------------------
// Montants HT par taux de TVA (+ montant hors TVA : timbre...)
// ------------------------------------------------------------
export const emptyVatRows = (rate = '19') => [{ rate, ht: '' }]

// lecture du formulaire -> { error } ou { lines, other, totals }
export const readVatForm = (rows, otherText) => {
  const lines = []
  for (const [i, r] of rows.entries()) {
    const ht = parseDA(r.ht)
    const rateBp = parsePercent(r.rate)
    if (ht === null) return { error: rows.length > 1 ? `Montant HT manquant (ligne ${i + 1}).` : 'Indiquez le montant.' }
    if (Number.isNaN(ht)) return { error: `Montant HT invalide (ligne ${i + 1}).` }
    if (rateBp === null || Number.isNaN(rateBp) || rateBp < 0 || rateBp > 10000) return { error: `Taux de TVA invalide (ligne ${i + 1}).` }
    lines.push({ rateBp, ht })
  }
  const other = parseDA(otherText) ?? 0
  if (Number.isNaN(other)) return { error: 'Montant hors TVA invalide.' }
  const totals = computeVatLines(lines, other)
  if (totals.total <= 0) return { error: 'Le montant total est nul.' }
  return { lines, other, totals }
}

export function VatLinesEditor({ rows, onRows, other, onOther, otherLabel = 'Hors TVA (timbre...)', htLabel = 'Montant HT (DA)' }) {
  const set = (i, k) => (e) => onRows(rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)))
  const read = readVatForm(rows, other)
  return (
    <div className="grid gap-2">
      {rows.map((r, i) => (
        <div key={i} className="flex items-end gap-2">
          <div className="grid flex-1 gap-1.5">
            {i === 0 && <Label htmlFor={`ht-${i}`}>{htLabel}</Label>}
            <Input id={`ht-${i}`} inputMode="decimal" value={r.ht} onChange={set(i, 'ht')} placeholder="0,00" />
          </div>
          <div className="grid w-24 gap-1.5">
            {i === 0 && <Label htmlFor={`rate-${i}`}>TVA %</Label>}
            <Input id={`rate-${i}`} inputMode="decimal" value={r.rate} onChange={set(i, 'rate')} />
          </div>
          {rows.length > 1 && (
            <Button variant="ghost" size="icon" title="Retirer ce taux" onClick={() => onRows(rows.filter((_, j) => j !== i))}><Trash2 /></Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        {rows.length < 5 && (
          <Button variant="outline" size="sm" onClick={() => onRows([...rows, { rate: '9', ht: '' }])}><Plus /> Autre taux de TVA</Button>
        )}
        {onOther && (
          <div className="ms-auto grid w-44 gap-1.5">
            <Label htmlFor="vat-other">{otherLabel}</Label>
            <Input id="vat-other" inputMode="decimal" value={other} onChange={(e) => onOther(e.target.value)} placeholder="0,00" />
          </div>
        )}
      </div>
      <dl className="pricing-summary__totals invoice-totals">
        {read.totals ? (
          <>
            <dt>Total HT</dt><dd>{formatDA(read.totals.ht)} DA</dd>
            <dt>TVA</dt><dd>{formatDA(read.totals.tva)} DA</dd>
            {read.totals.other > 0 && <><dt>Hors TVA</dt><dd>{formatDA(read.totals.other)} DA</dd></>}
            <dt className="is-strong">Total</dt><dd className="is-strong">{formatDA(read.totals.total)} DA</dd>
          </>
        ) : (
          <><dt>Total</dt><dd className="text-muted-foreground">{rows.some((r) => r.ht) ? read.error : '—'}</dd></>
        )}
      </dl>
    </div>
  )
}

// ------------------------------------------------------------
// Catégories de dépenses (liste à plat « Parent › Sous-catégorie »)
// ------------------------------------------------------------
export const flattenCategories = (tree, { activeOnly = true } = {}) => {
  const out = []
  for (const p of tree) {
    if (activeOnly && !p.active) continue
    out.push({ _id: p._id, label: p.name, scf: p.scfAccount })
    for (const c of p.children || []) {
      if (activeOnly && !c.active) continue
      out.push({ _id: c._id, label: `${p.name} › ${c.name}`, scf: c.scfAccount || p.scfAccount })
    }
  }
  return out
}

export function useCategories(version = 0) {
  const [tree, setTree] = useState(null)
  useEffect(() => {
    axios.get(`${API}/expense-categories`, { headers: authHeaders() })
      .then((res) => setTree(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les catégories.')))
  }, [version])
  return tree
}

export function CategorySelect({ id = 'category', value, onChange, tree, label = 'Catégorie' }) {
  const options = Object.fromEntries(flattenCategories(tree || []).map((c) => [c._id, c.label]))
  return <SelectField id={id} label={label} value={value} onChange={onChange} options={options} placeholder={tree ? 'Choisir...' : 'Chargement...'} />
}

// ------------------------------------------------------------
// Choix d'un fournisseur ou d'un sous-traitant (recherche dans l'annuaire)
// ------------------------------------------------------------
export function PartyPicker({ value, onChange, label = 'Fournisseur ou sous-traitant', disabled }) {
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 250)
  const [results, setResults] = useState([])

  useEffect(() => {
    if (!debounced.trim()) return undefined
    let alive = true
    const params = { search: debounced.trim(), limit: 8 }
    Promise.all([
      axios.get(`${API}/suppliers`, { headers: authHeaders(), params }),
      axios.get(`${API}/contacts`, { headers: authHeaders(), params: { ...params, type: 'subcontractor' } }),
    ])
      .then(([s, c]) => {
        if (!alive) return
        setResults([
          ...s.data.data.map((x) => ({ kind: 'supplier', id: x._id, name: x.name })),
          ...c.data.data.map((x) => ({ kind: 'subcontractor', id: x._id, name: x.name })),
        ])
      })
      .catch(() => alive && setResults([]))
    return () => { alive = false }
  }, [debounced])

  if (value) {
    return (
      <div className="grid gap-1.5">
        <Label>{label}</Label>
        <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span className="font-medium">{value.name}</span>
          <span className="text-xs text-muted-foreground">{PARTY_KINDS[value.kind]}</span>
          {!disabled && (
            <Button variant="ghost" size="icon" className="ms-auto size-6" title="Changer" onClick={() => { onChange(null); setSearch('') }}><X /></Button>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="relative grid gap-1.5">
      <Label htmlFor="party-search">{label}</Label>
      <Input id="party-search" placeholder="Nom, téléphone, activité..." value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
      {search.trim() && debounced.trim() && (
        <div className="absolute top-full z-50 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
          {results.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">Aucun résultat (ajoutez-le dans Contacts).</p>
          ) : results.map((r) => (
            <button key={`${r.kind}-${r.id}`} type="button" className="flex w-full items-center justify-between rounded px-2 py-1.5 text-start text-sm hover:bg-muted" onClick={() => { onChange(r); setSearch('') }}>
              <span>{r.name}</span><span className="text-xs text-muted-foreground">{PARTY_KINDS[r.kind]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// montant en couleur (négatif en rouge)
export const Money = ({ value, strong = false }) => (
  <span className={`whitespace-nowrap ${value < 0 ? 'text-red-600' : ''} ${strong ? 'font-semibold' : ''}`}>{formatDA(value)} DA</span>
)
