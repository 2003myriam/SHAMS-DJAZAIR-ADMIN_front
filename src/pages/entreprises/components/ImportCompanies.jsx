// Import Excel des entreprises clientes (29/12), pour reprendre les clients de Fatoura.
// 1. on choisit le fichier -> aperçu (rien n'est enregistré) ; 2. « Importer » crée les nouvelles entreprises
// et complète seulement les champs vides de celles qui existent déjà.
import { useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const API = import.meta.env.VITE_API_URL
const STATUS = {
  nouveau: ['Nouvelle', 'text-emerald-700'],
  complete: ['À compléter', 'text-sky-800'],
  existe: ['Existe déjà', 'text-muted-foreground'],
  ignore: ['Doublon', 'text-muted-foreground'],
  erreur: ['Erreur', 'text-red-700'],
}

export function ImportCompanies({ open, onOpenChange, onDone }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [sending, setSending] = useState(false)
  const [filter, setFilter] = useState('all')

  const close = (o) => { if (!o) { setFile(null); setPreview(null); setFilter('all') } onOpenChange(o) }
  const send = async (dryRun) => {
    if (!file) return
    setSending(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await axios.post(`${API}/companies/import${dryRun ? '?dryRun=1' : ''}`, body, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      if (dryRun) setPreview(res.data.data)
      else { toast.success(res.data.message); onDone?.(); close(false) }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Import impossible.')
    } finally {
      setSending(false)
    }
  }
  const s = preview?.summary
  const rows = (preview?.rows || []).filter((r) => filter === 'all' || r.status === filter || (filter === 'warn' && r.warnings.length))

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer des entreprises (Excel)</DialogTitle>
          <DialogDescription>
            Colonnes reconnues : Nom (ou Raison sociale), E-mail, Téléphone, Adresse, NIF, NIS, RC, AI. L'e-mail et l'adresse sont obligatoires pour une nouvelle entreprise.
            Une entreprise déjà enregistrée (même NIF, e-mail ou nom) n'est pas recréée : seuls ses champs vides sont complétés.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="file" accept=".xlsx,.csv" className="max-w-sm" onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null) }} />
          <Button variant="outline" onClick={() => send(true)} disabled={!file || sending}>{sending && !preview ? 'Lecture...' : 'Voir l\'aperçu'}</Button>
        </div>
        {s && (
          <>
            <div className="invoice-filters">
              {[['all', `Tout (${preview.rows.length})`], ['nouveau', `Nouvelles (${s.nouveau})`], ['complete', `À compléter (${s.complete})`], ['existe', `Existent (${s.existe})`], ['erreur', `Erreurs (${s.erreur})`], ['warn', `Format à vérifier (${s.avertissements})`]].map(([k, l]) => (
                <Button key={k} size="sm" variant={filter === k ? 'default' : 'outline'} onClick={() => setFilter(k)}>{l}</Button>
              ))}
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="demande-lines">
                <thead><tr><th className="ps-3">Ligne</th><th>Entreprise</th><th>E-mail / adresse</th><th>NIF · NIS · RC · AI</th><th className="pe-3">Résultat</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line}>
                      <td className="ps-3">{r.line}</td>
                      <td>{r.name || '—'}<span className="block text-xs text-muted-foreground">{r.phone}</span></td>
                      <td className="text-xs">{r.email || '—'}<span className="block text-muted-foreground">{r.address}</span></td>
                      <td className="text-xs">
                        {[r.NIF, r.NIS, r.RC, r.AI].map((x) => x || '—').join(' · ')}
                        {r.warnings.map((w) => <span key={w} className="block text-amber-700">{w}</span>)}
                      </td>
                      <td className={`pe-3 text-xs ${STATUS[r.status][1]}`}><strong>{STATUS[r.status][0]}</strong><span className="block">{r.message}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>Fermer</Button>
          <Button onClick={() => send(false)} disabled={!s || sending || s.nouveau + s.complete === 0}>
            <Upload /> {s ? `Importer ${s.nouveau} nouvelle(s), compléter ${s.complete}` : 'Importer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
