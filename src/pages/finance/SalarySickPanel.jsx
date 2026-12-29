// RH (29/12) : au paiement des salaires, les arrêts maladie du mois s'affichent. Le salaire est maintenu par défaut ;
// on peut choisir de déduire des jours (nombre de jours × prix par jour), retiré du montant saisi.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Stethoscope } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { formatDA, parseDA } from '@/lib/money'
import { API, authHeaders } from '../demandes/pipeline'

const fr = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

export function SalarySickPanel({ month, onApply }) {
  const [data, setData] = useState(null)
  const [rows, setRows] = useState({}) // id -> { on, days, price }
  useEffect(() => {
    if (!month) return
    let cancelled = false
    axios.get(`${API}/hr/sick-leaves/month?month=${month}`, { headers: authHeaders() })
      .then((r) => { if (!cancelled) { setData(r.data.data); setRows({}) } })
      .catch(() => { if (!cancelled) setData(null) })
    return () => { cancelled = true }
  }, [month])
  if (!month || !data) return null
  if (!data.rows.length) return <p className="text-xs text-muted-foreground">Aucun arrêt maladie déclaré pour ce mois.</p>
  const row = (l) => rows[l._id] || { on: false, days: String(l.daysInMonth), price: '' }
  const set = (l, patch) => setRows((r) => ({ ...r, [l._id]: { ...row(l), ...patch } }))
  const picked = data.rows.filter((l) => row(l).on)
  const amountOf = (l) => { const p = parseDA(row(l).price); const d = Number(String(row(l).days).replace(',', '.')); return p && !Number.isNaN(p) && d > 0 ? Math.round(p * d) : 0 }
  const total = picked.reduce((s, l) => s + amountOf(l), 0)
  const apply = () => {
    const text = picked.map((l) => `${l.name} ${row(l).days} j × ${formatDA(parseDA(row(l).price))} DA`).join(' ; ')
    onApply(total, `Déduction arrêts maladie : ${text}`)
    setRows({})
  }
  return (
    <section className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="mb-2 flex items-center gap-2 font-medium"><Stethoscope className="size-4" /> Arrêts maladie ce mois ({data.rows.length}) — salaire maintenu sauf si vous cochez « déduire »</p>
      <div className="grid gap-2">
        {data.rows.map((l) => (
          <div key={l._id} className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-56 items-center gap-2"><Checkbox checked={row(l).on} onCheckedChange={(v) => set(l, { on: !!v })} /> <strong>{l.name}</strong> du {fr(l.startDay)} au {fr(l.endDay)} ({l.daysInMonth} j ce mois)</label>
            {row(l).on && (
              <>
                <Input className="h-8 w-20 bg-white" inputMode="decimal" value={row(l).days} onChange={(e) => set(l, { days: e.target.value })} aria-label="jours à déduire" />
                <span>j ×</span>
                <Input className="h-8 w-32 bg-white" inputMode="decimal" placeholder="prix / jour" value={row(l).price} onChange={(e) => set(l, { price: e.target.value })} aria-label="prix par jour" />
                <span>DA = {formatDA(amountOf(l))} DA</span>
              </>
            )}
          </div>
        ))}
      </div>
      {picked.length > 0 && (
        <div className="mt-2 flex items-center justify-end gap-2">
          <span>Total à déduire : <strong>{formatDA(total)} DA</strong></span>
          <Button size="sm" disabled={total <= 0} onClick={apply}>Retirer du montant</Button>
        </div>
      )}
    </section>
  )
}
