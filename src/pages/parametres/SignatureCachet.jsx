// Signature et cachet de la société (Administration > Société et facturation) — admin seulement.
// Images gardées sur le serveur ; posées sur un PDF seulement si la case est cochée au téléchargement.
import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { downloadFile } from '@/lib/download'
import { refreshMarks } from '@/lib/pdfMarks'
import { API } from '../demandes/pipeline'
import { api, run } from '../rh/hrCommon'
import { UploadButton } from '../rh/MonEspaceRH'
import '../factures/Factures.css'

export function SignatureCachetCard() {
  const [marks, setMarks] = useState(null)
  const load = useCallback(() => { run(() => api.get('/hr/marks')).then((r) => { if (r) setMarks(r.data.data) }) }, [])
  useEffect(() => { load() }, [load])
  const row = (which, label, has) => (
    <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <strong className="w-28">{label}</strong>
      {has ? <span className="invoice-state invoice-state--paid">enregistré</span> : <span className="invoice-state">non déposé</span>}
      <div className="ms-auto flex gap-2">
        {has && <Button size="sm" variant="ghost" onClick={() => downloadFile(`${API}/hr/marks/${which}/preview`, `${which}.png`)}><Download /> Voir</Button>}
        <UploadButton label={has ? 'Remplacer' : 'Déposer l\'image'} accept=".png,.jpg,.jpeg" onFile={async (f) => { const r = await run(() => api.upload('put', `/hr/marks/${which}`, f)); if (r) { refreshMarks(); setMarks(r.data.data) } }} />
        {has && <Button size="sm" variant="ghost" onClick={async () => { if (!window.confirm(`Retirer ${label.toLowerCase()} ?`)) return; const r = await run(() => api.send('delete', `/hr/marks/${which}`)); if (r) { refreshMarks(); setMarks(r.data.data) } }}>Retirer</Button>}
      </div>
    </div>
  )
  if (!marks) return null
  return (
    <section id="cachet" className="demande-card">
      <h2 className="demande-card__title">Signature et cachet</h2>
      <p className="text-sm text-muted-foreground">
        Image PNG à fond transparent de préférence (2 Mo au plus). Elle reste sur le serveur : personne ne peut la télécharger à part vous, et elle n'est posée que si
        la case est cochée au moment du téléchargement d'un document (attestation, facture, proforma, bon de livraison, service fait, bon d'achat). Chaque pose est notée dans le journal.
      </p>
      {row('signature', 'Signature', marks.signature)}
      {row('cachet', 'Cachet', marks.stamp)}
    </section>
  )
}
