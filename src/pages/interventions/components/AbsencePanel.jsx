// RH (29/12) : ingénieur affecté alors qu'il est en arrêt maladie. L'admin décide : « Maintenir » (après l'avoir
// contacté) ou « Refuser » (celui qui a programmé l'intervention est notifié pour le remplacer).
import { useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Stethoscope } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/stores/auth-store'
import { API, authHeaders } from '../../demandes/pipeline'

const fr = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '')
const DECISIONS = { en_attente: "en attente de l'admin", maintenu: 'maintenu par l\'admin', refuse: 'refusé : à remplacer' }

export function AbsencePanel({ intervention, onDone }) {
  const role = useAuthStore((s) => s.auth.user?.role)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(null)
  const list = intervention.absences || []
  if (!list.length || role === 'engineer') return null
  const decide = async (userId, decision) => {
    setBusy(userId + decision)
    try {
      const r = await axios.patch(`${API}/interventions/${intervention._id}/absences/${userId}`, { decision, note }, { headers: authHeaders() })
      toast.success(r.data.message)
      setNote('')
      onDone()
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Décision impossible.')
    } finally {
      setBusy(null)
    }
  }
  return (
    <section className="demande-card border-amber-300">
      <h2 className="demande-card__title flex items-center gap-2"><Stethoscope className="size-4" /> Employé en arrêt maladie</h2>
      <div className="grid gap-3">
        {list.map((a) => {
          const id = a.userId?._id || a.userId
          return (
            <div key={`${id}-${a.leaveId}`} className="flex flex-wrap items-center gap-2 text-sm">
              <span><strong>{a.userId?.firstName} {a.userId?.lastName}</strong> est en arrêt du {fr(a.startDay)} au {fr(a.endDay)} — <span className={a.decision === 'refuse' ? 'text-red-700' : a.decision === 'maintenu' ? 'text-emerald-700' : 'text-amber-700'}>{DECISIONS[a.decision]}</span>{a.decidedBy && ` (${a.decidedBy.firstName})`}{a.note ? ` · ${a.note}` : ''}</span>
              {role === 'admin' && a.decision === 'en_attente' && (
                <div className="ms-auto flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => decide(id, 'maintenu')}>Maintenir (contacté)</Button>
                  <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => decide(id, 'refuse')}>Refuser</Button>
                </div>
              )}
            </div>
          )
        })}
        {role === 'admin' && list.some((a) => a.decision === 'en_attente') && (
          <Input placeholder="Note pour celui qui a programmé (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        )}
        {role !== 'admin' && list.some((a) => a.decision === 'refuse') && <p className="text-sm text-muted-foreground">Modifiez l'intervention pour choisir un autre ingénieur.</p>}
      </div>
    </section>
  )
}
