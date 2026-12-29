// Bouton « Excel » + choix de la période (29/12) : factures clients, factures fournisseurs et dépenses, ou synthèse.
import { useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { downloadFile } from '@/lib/download'
import { API } from '../demandes/pipeline'

const KINDS = {
  sales: { path: 'sales', file: 'factures-clients', title: 'Factures clients en Excel', text: 'Toutes les factures et avoirs de la période, avec ce qui est encaissé et ce qui reste. Les créances reprises de Fatoura sont sur une feuille à part.' },
  purchases: { path: 'purchases', file: 'factures-fournisseurs-et-depenses', title: 'Factures fournisseurs et dépenses en Excel', text: 'Une feuille pour les factures fournisseurs et sous-traitants (payé, reste à payer), une pour les dépenses. Les pièces annulées sont barrées et hors total.' },
  global: { path: 'global', file: 'synthese-entrees-sorties', title: 'Synthèse entrées / sorties en Excel', text: 'Mois par mois : ventes − achats et dépenses (HT, TVA, TTC), TVA à reverser, argent encaissé − payé. Les différences sont des formules Excel ; le détail de chaque côté est dans les feuilles suivantes.' },
}

const todayDZ = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date())
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) // m : 1 à 12
const presets = () => {
  const t = todayDZ()
  const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7))
  const pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y
  const q = Math.floor((m - 1) / 3)
  return [
    ['Ce mois', `${t.slice(0, 7)}-01`, t],
    ['Mois dernier', `${py}-${String(pm).padStart(2, '0')}-01`, lastDay(py, pm)],
    ['Ce trimestre', `${y}-${String(q * 3 + 1).padStart(2, '0')}-01`, t],
    ['Cette année', `${y}-01-01`, t],
    ['Année dernière', `${y - 1}-01-01`, `${y - 1}-12-31`],
  ]
}

export function ExportExcelButton({ kind, label = 'Excel', variant = 'outline' }) {
  const [open, setOpen] = useState(false)
  const k = KINDS[kind]
  const [range, setRange] = useState(() => { const p = presets()[3]; return { from: p[1], to: p[2] } })
  const [busy, setBusy] = useState(false)
  const bad = !range.from || !range.to || range.from > range.to
  const go = async () => {
    setBusy(true)
    await downloadFile(`${API}/exports/${k.path}?from=${range.from}&to=${range.to}`, `${k.file}-${range.from}-au-${range.to}.xlsx`)
    setBusy(false)
    setOpen(false)
  }
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}><FileSpreadsheet /> {label}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{k.title}</DialogTitle>
            <DialogDescription>{k.text}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {presets().map(([name, from, to]) => (
              <Button key={name} size="sm" variant={range.from === from && range.to === to ? 'default' : 'outline'} onClick={() => setRange({ from, to })}>{name}</Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Du<Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
            <label className="text-sm">Au (inclus)<Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
          </div>
          {bad && <p className="text-sm text-red-600">Choisissez une date de début avant la date de fin.</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Fermer</Button>
            <Button disabled={bad || busy} onClick={go}><FileSpreadsheet /> {busy ? 'Préparation…' : 'Télécharger'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
