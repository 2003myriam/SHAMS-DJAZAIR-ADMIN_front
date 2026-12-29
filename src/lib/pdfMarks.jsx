// Téléchargement d'un PDF de la société (facture, avoir, proforma, bon de livraison, service fait, bon d'achat) avec
// une case à cocher « signature » et une case « cachet » (29/12). Si ni l'une ni l'autre n'est enregistrée, le PDF
// se télécharge directement, comme avant. Les images ne quittent jamais le serveur : il les pose lui-même.
import { useState } from 'react'
import axios from 'axios'
import { create } from 'zustand'
import { FileDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { downloadFile } from '@/lib/download'
import { API, authHeaders } from '@/pages/demandes/pipeline'

let cached = null // { signature, stamp } : lu une fois par session
export const refreshMarks = () => { cached = null }
const loadMarks = async () => {
  if (cached) return cached
  try { cached = (await axios.get(`${API}/hr/marks`, { headers: authHeaders() })).data.data } catch { cached = { signature: false, stamp: false } }
  return cached
}

const usePdfMarks = create((set) => ({ pending: null, open: (p) => set({ pending: p }), close: () => set({ pending: null }) }))

export const downloadPdf = async (url, filename) => {
  const m = await loadMarks()
  if (!m.signature && !m.stamp) return downloadFile(url, filename)
  usePdfMarks.getState().open({ url, filename, marks: m })
}

export function PdfMarksDialog() {
  const { pending, close } = usePdfMarks()
  const [sign, setSign] = useState(false)
  const [stamp, setStamp] = useState(false)
  if (!pending) return null
  const go = async () => {
    const q = [sign && 'signature=1', stamp && 'cachet=1'].filter(Boolean).join('&')
    await downloadFile(q ? `${pending.url}${pending.url.includes('?') ? '&' : '?'}${q}` : pending.url, pending.filename)
    setSign(false); setStamp(false); close()
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) { setSign(false); setStamp(false); close() } }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Télécharger {pending.filename}</DialogTitle>
          <DialogDescription>Ajouter la signature et / ou le cachet de la société sur le document ? Chaque pose est notée dans le journal.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {pending.marks.signature && <label className="flex items-center gap-2 text-sm"><Checkbox checked={sign} onCheckedChange={(v) => setSign(!!v)} /> Ajouter la signature</label>}
          {pending.marks.stamp && <label className="flex items-center gap-2 text-sm"><Checkbox checked={stamp} onCheckedChange={(v) => setStamp(!!v)} /> Ajouter le cachet</label>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setSign(false); setStamp(false); close() }}>Annuler</Button>
          <Button onClick={go}><FileDown /> Télécharger</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
