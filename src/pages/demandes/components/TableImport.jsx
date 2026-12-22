// Import d'un tableau Excel / CSV envoyé par un client (liste d'articles demandés).
// Le serveur lit le fichier en mémoire (jamais gardé), trouve la ligne d'en-tête et devine les colonnes ;
// ici : aperçu, correction des colonnes et des lignes, puis ajout aux produits de la demande.
// Les articles du catalogue sont reconnus par leur référence ; les autres restent des lignes libres
// (ils ne sont jamais ajoutés au catalogue).
import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { FileSpreadsheet, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { parseQuantityCell, referenceKey, TABLE_ACCEPT } from '@/lib/tableImport'
import { API, authHeaders } from '../pipeline'

const NONE = 'none'

// envoie le fichier au serveur -> { headers, rows, mapping, headerRow, truncated, fileName }
export const readTableFile = async (file) => {
  const form = new FormData()
  form.append('file', file)
  const res = await axios.post(`${API}/demandes/import-table`, form, { headers: authHeaders() })
  return res.data.data
}

// produits du catalogue de même référence : { clé: [{ _id, reference, titre }] }
export const matchCatalog = async (references) => {
  const list = [...new Set(references.filter((r) => referenceKey(r)))].slice(0, 1000)
  if (!list.length) return {}
  const res = await axios.post(`${API}/demandes/match-products`, { references: list }, { headers: authHeaders() })
  return res.data.data || {}
}

// bouton "choisir un fichier" + lecture par le serveur
export function TableFileButton({ onTable, label = 'Choisir un fichier Excel ou CSV', variant = 'outline' }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      onTable(await readTableFile(file))
    } catch (error) {
      toast.error(error.response?.data?.message || 'Impossible de lire ce fichier.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <input ref={input} type="file" accept={TABLE_ACCEPT} className="hidden" onChange={pick} />
      <Button type="button" variant={variant} disabled={busy} onClick={() => input.current?.click()}>
        <Upload />
        {busy ? 'Lecture du fichier...' : label}
      </Button>
    </>
  )
}

// choix de la colonne du fichier pour un champ
export function ColumnSelect({ id, label, headers, value, onChange, required = false }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}{required ? '' : ' (facultatif)'}</Label>
      <Select value={value == null ? NONE : String(value)} onValueChange={(v) => onChange(v === NONE ? null : Number(v))}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value={NONE}>— aucune —</SelectItem>
            {headers.map((h, i) => <SelectItem key={i} value={String(i)}>{h}</SelectItem>)}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

export const fileSummary = (table) =>
  `${table.fileName} : ${table.rows.length} ligne(s)${table.headerRow ? `, en-tête trouvé ligne ${table.headerRow}` : ', pas d\'en-tête reconnu'}`
  + (table.truncated ? ' — fichier trop long, seules les 1000 premières lignes sont lues' : '')

const cell = (row, index) => (index == null ? '' : String(row[index] ?? '').trim())

// lignes du fichier -> lignes modifiables de l'aperçu
const toItems = (table, map) =>
  table.rows.map((row) => {
    const reference = cell(row, map.reference)
    const designation = cell(row, map.designation)
    const quantity = cell(row, map.quantity)
    return { include: !!(reference || designation), reference, designation, quantity, choice: null }
  })

export function TableImportDialog({ open, onOpenChange, onImport }) {
  const [table, setTable] = useState(null)
  const [map, setMap] = useState({})
  const [items, setItems] = useState([])
  const [matches, setMatches] = useState({})

  const reset = () => { setTable(null); setMap({}); setItems([]); setMatches({}) }
  const close = (o) => { if (!o) reset(); onOpenChange(o) }

  const loadTable = (t) => {
    const m = { reference: t.mapping.reference ?? null, designation: t.mapping.designation ?? null, quantity: t.mapping.quantity ?? null }
    setTable(t)
    setMap(m)
    setItems(toItems(t, m))
  }
  const setColumn = (k) => (v) => {
    const m = { ...map, [k]: v }
    setMap(m)
    setItems(toItems(table, m))
  }
  const update = (i, changes) => setItems((list) => list.map((x, j) => (j === i ? { ...x, ...changes } : x)))

  // recherche des références dans le catalogue (après chaque changement des références)
  const refsKey = items.map((x) => referenceKey(x.reference)).join('|')
  useEffect(() => {
    if (!table) return undefined
    let alive = true
    const timer = setTimeout(() => {
      matchCatalog(items.map((x) => x.reference))
        .then((m) => alive && setMatches(m))
        .catch(() => alive && setMatches({}))
    }, 300)
    return () => { alive = false; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refsKey, table])

  // état de chaque ligne : produit du catalogue reconnu, quantité lue
  const rows = useMemo(() => items.map((x) => {
    const candidates = matches[referenceKey(x.reference)] || []
    const product = candidates.length === 1 ? candidates[0] : candidates.find((c) => c._id === x.choice) || null
    const q = parseQuantityCell(x.quantity)
    return { ...x, candidates, product, qty: q === null ? 1 : q, qtyError: Number.isNaN(q), defaultQty: q === null }
  }), [items, matches])

  const chosen = rows.filter((r) => r.include)
  const errors = chosen.filter((r) => r.qtyError || (!r.product && !r.designation && !r.reference)).length
  const inCatalog = chosen.filter((r) => r.product).length

  const confirm = () => {
    if (!chosen.length) return toast.error('Aucune ligne sélectionnée.')
    if (errors) return toast.error('Corrigez les quantités invalides (ou décochez ces lignes).')
    onImport(chosen.map((r) => (r.product
      ? { productId: r.product._id, productReference: r.product.reference, productTitle: r.product.titre, quantity: r.qty }
      : { productReference: r.reference, productTitle: r.designation || r.reference, quantity: r.qty, custom: true })))
    toast.success(`${chosen.length} ligne(s) ajoutée(s) à la demande`)
    close(false)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer un tableau</DialogTitle>
          <DialogDescription>
            Fichier Excel (.xlsx) ou CSV envoyé par le client. Le fichier est seulement lu : il n'est pas gardé.
            Les articles hors catalogue restent des lignes libres (ils ne sont pas ajoutés au catalogue).
          </DialogDescription>
        </DialogHeader>

        {!table ? (
          <div className="grid place-items-center gap-3 rounded-lg border border-dashed p-8 text-center">
            <FileSpreadsheet className="size-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Colonnes reconnues automatiquement : référence, désignation, quantité (vous pourrez corriger).</p>
            <TableFileButton onTable={loadTable} variant="default" />
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{fileSummary(table)}</span>
              <TableFileButton onTable={loadTable} label="Autre fichier" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <ColumnSelect id="col-ref" label="Colonne référence" headers={table.headers} value={map.reference} onChange={setColumn('reference')} />
              <ColumnSelect id="col-des" label="Colonne désignation" headers={table.headers} value={map.designation} onChange={setColumn('designation')} />
              <ColumnSelect id="col-qty" label="Colonne quantité" headers={table.headers} value={map.quantity} onChange={setColumn('quantity')} />
            </div>
            {map.reference == null && map.designation == null && (
              <p className="text-sm text-amber-600">Choisissez au moins la colonne référence ou la colonne désignation.</p>
            )}

            <div className="max-h-[50vh] overflow-auto rounded-md border">
              <table className="demande-lines money-table import-preview">
                <thead>
                  <tr>
                    <th className="w-8"><Checkbox checked={rows.length > 0 && rows.every((r) => r.include)} onCheckedChange={(v) => setItems((l) => l.map((x) => ({ ...x, include: !!v })))} aria-label="Tout sélectionner" /></th>
                    <th>Référence</th>
                    <th>Désignation</th>
                    <th className="text-end">Qté</th>
                    <th>Catalogue</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={r.include ? '' : 'opacity-50'}>
                      <td><Checkbox checked={r.include} onCheckedChange={(v) => update(i, { include: !!v })} aria-label="Importer cette ligne" /></td>
                      <td><Input className="h-8 min-w-28" value={r.reference} maxLength={200} onChange={(e) => update(i, { reference: e.target.value })} /></td>
                      <td><Input className="h-8 min-w-56" value={r.designation} maxLength={300} onChange={(e) => update(i, { designation: e.target.value })} /></td>
                      <td>
                        <Input className={`h-8 w-20 text-end ${r.qtyError ? 'border-destructive' : ''}`} value={r.quantity} placeholder="1"
                          onChange={(e) => update(i, { quantity: e.target.value })} />
                      </td>
                      <td className="text-xs">
                        {r.candidates.length > 1 ? (
                          <select className="h-8 max-w-56 rounded-md border bg-background px-1" value={r.choice || ''} onChange={(e) => update(i, { choice: e.target.value || null })}>
                            <option value="">Plusieurs produits : hors catalogue</option>
                            {r.candidates.map((c) => <option key={c._id} value={c._id}>{c.reference} — {c.titre}</option>)}
                          </select>
                        ) : r.product ? (
                          <span className="text-emerald-700 dark:text-emerald-400">✓ {r.product.titre}</span>
                        ) : (
                          <span className="text-muted-foreground">hors catalogue</span>
                        )}
                        {r.qtyError && <span className="block text-destructive">Quantité invalide</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">
                {chosen.length} ligne(s) sélectionnée(s) · {inCatalog} du catalogue · {chosen.length - inCatalog} hors catalogue
                {chosen.some((r) => r.defaultQty) && ' · quantité vide = 1'}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => close(false)}>Annuler</Button>
                <Button onClick={confirm} disabled={!chosen.length}>Ajouter à la demande</Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
