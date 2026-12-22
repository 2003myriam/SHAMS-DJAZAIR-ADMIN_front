// Saisie des produits d'une demande : recherche dans le catalogue + produits hors catalogue, avec quantités.
// value : [{ productId?, productReference, productTitle, quantity, custom? }]
// "Importer un tableau" : lignes lues dans un fichier Excel / CSV du client (voir TableImport.jsx)
import { useEffect, useState } from 'react'
import axios from 'axios'
import { FileSpreadsheet, Package, Plus, SearchIcon, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { API } from '../pipeline'
import { useDebounced } from '../useDebounced'
import { TableImportDialog } from './TableImport'

export function ProductsEditor({ value, onChange }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [importOpen, setImportOpen] = useState(false)
  const debounced = useDebounced(query)

  // résultats affichés seulement quand la saisie fait au moins 2 caractères
  const shownResults = query.trim().length >= 2 ? results : []

  useEffect(() => {
    const q = debounced.trim()
    if (q.length < 2) return
    let cancelled = false
    axios
      .get(`${API}/products`, { params: { search: q, limit: 8 } })
      .then((res) => !cancelled && setResults(res.data.data || []))
      // le backend renvoie une erreur quand aucun produit ne correspond
      .catch(() => !cancelled && setResults([]))
    return () => {
      cancelled = true
    }
  }, [debounced])

  const addCatalogProduct = (p) => {
    const existing = value.find((x) => x.productId === p._id)
    // déjà dans la liste : on augmente la quantité
    if (existing) {
      onChange(value.map((x) => (x === existing ? { ...x, quantity: Number(x.quantity) + 1 } : x)))
    } else {
      onChange([...value, { productId: p._id, productReference: p.reference, productTitle: p.titre, quantity: 1 }])
    }
    setQuery('')
    setResults([])
  }

  const addCustomProduct = () =>
    onChange([...value, { productReference: '', productTitle: query.trim(), quantity: 1, custom: true }])

  // lignes importées : un produit du catalogue déjà présent voit sa quantité augmenter
  const addImported = (lines) => {
    const next = [...value]
    for (const line of lines) {
      const existing = line.productId ? next.find((x) => x.productId === line.productId) : null
      if (existing) {
        const q = Number(String(existing.quantity).replace(',', '.')) || 0
        next[next.indexOf(existing)] = { ...existing, quantity: Math.round((q + line.quantity) * 1000) / 1000 }
      } else {
        next.push(line)
      }
    }
    onChange(next)
  }

  const update = (index, changes) => onChange(value.map((p, i) => (i === index ? { ...p, ...changes } : p)))
  const remove = (index) => onChange(value.filter((_, i) => i !== index))

  return (
    <div className="grid gap-2">
      <div className="produits__search demande-search">
        <SearchIcon className="produits__search-icon" />
        <Input
          placeholder="Chercher un produit du catalogue (référence ou nom)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="produits__search-input"
        />
      </div>

      {shownResults.length > 0 && (
        <div className="demande-results">
          {shownResults.map((p) => (
            <button type="button" key={p._id} className="demande-product-option" onClick={() => addCatalogProduct(p)}>
              <Package className="size-4 shrink-0 text-muted-foreground" />
              <span className="font-medium">{p.reference}</span>
              <span className="truncate text-muted-foreground">{p.titre}</span>
              <Plus className="ms-auto size-4 shrink-0" />
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        <Button type="button" variant="ghost" size="sm" className="produit-sheet__add" onClick={addCustomProduct}>
          <Plus />
          Produit hors catalogue
        </Button>
        <Button type="button" variant="ghost" size="sm" className="produit-sheet__add" onClick={() => setImportOpen(true)}>
          <FileSpreadsheet />
          Importer un tableau (Excel, CSV)
        </Button>
      </div>
      <TableImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={addImported} />

      {value.length > 0 && (
        <div className="demande-products">
          {value.map((p, i) => (
            <div key={i} className="demande-products__row">
              {p.custom ? (
                <>
                  <Input placeholder="Référence" value={p.productReference} onChange={(e) => update(i, { productReference: e.target.value })} />
                  <Input placeholder="Désignation" value={p.productTitle} onChange={(e) => update(i, { productTitle: e.target.value })} />
                </>
              ) : (
                <>
                  <span className="truncate font-medium">{p.productReference}</span>
                  <span className="truncate text-muted-foreground">{p.productTitle}</span>
                </>
              )}
              <Input
                type="number"
                min={1}
                aria-label="Quantité"
                className="demande-products__qty"
                value={p.quantity}
                onChange={(e) => update(i, { quantity: e.target.value })}
              />
              <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} aria-label="Retirer">
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
