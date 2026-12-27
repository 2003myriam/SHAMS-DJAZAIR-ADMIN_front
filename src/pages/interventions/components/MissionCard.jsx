// Bloc D : responsable de l'intervention et argent de mission.
//  - ResponsibleRow : qui est responsable ; le commercial / l'admin le désigne ou le change.
//  - MissionCard : dépenses de mission (saisies par le responsable, justificatif facultatif mais signalé),
//    solde de chaque ingénieur, et pour le comptable / l'admin : avance, remboursement, retour du reste.
//    Solde = avances + remboursements - retours - dépenses : > 0 l'ingénieur doit rendre, < 0 la société lui doit.
import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Ban, FileCheck2, Plus, Upload, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { downloadFile } from '@/lib/download'
import { formatDA, parseDA } from '@/lib/money'
import { todayDZ } from '../../factures/invoiceLabels'
import { Field, ReasonForm, errorMessage } from '../../finance/common'
import { API, authHeaders, formatDate } from '../../demandes/pipeline'
import { personName } from '../interventions'

const MOVE = { avance: 'Avance', remboursement: 'Remboursement', retour: 'Retour du reste' }
const selectCls = 'h-9 w-full rounded-md border bg-transparent px-3 text-sm'

// ---------------------------------------------------------------- responsable
export function ResponsibleRow({ intervention, actions, onDone }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const current = intervention.engineers.find((u) => u._id === actions?.responsibleId)
  const save = async () => {
    setSaving(true)
    try {
      const res = await axios.patch(`${API}/interventions/${intervention._id}/responsible`, { responsible: value }, { headers: authHeaders() })
      toast.success(res.data.message)
      setOpen(false)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, 'Impossible de changer le responsable.'))
    } finally {
      setSaving(false)
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {current
        ? <span>Responsable : <strong>{personName(current)}</strong></span>
        : <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400"><AlertTriangle className="size-4" /> Responsable à désigner</span>}
      {actions?.setResponsible && (
        <Button size="sm" variant="outline" onClick={() => { setValue(actions.responsibleId || ''); setOpen(true) }}>{current ? 'Changer' : 'Désigner'}</Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Responsable de {intervention.number}</DialogTitle>
            <DialogDescription>Lui seul saisit les dépenses de mission et émet le service fait. Les dépenses déjà saisies restent à l'ingénieur qui les a payées.</DialogDescription>
          </DialogHeader>
          <select className={selectCls} value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">— Choisir —</option>
            {intervention.engineers.map((u) => <option key={u._id} value={u._id}>{personName(u)}</option>)}
          </select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button onClick={save} disabled={saving || !value || value === actions?.responsibleId}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  )
}

// ---------------------------------------------------------------- dépenses et argent de mission
const balanceText = (b) => (b.balance === 0 ? 'Soldé' : b.balance > 0 ? `Doit rendre ${formatDA(b.balance)} DA` : `À rembourser : ${formatDA(-b.balance)} DA`)

export function MissionCard({ intervention }) {
  const canRead = usePermission('missionExpenses', 'read')
  const role = JSON.parse(localStorage.getItem('user') || '{}').role
  const [info, setInfo] = useState(null)
  const [adding, setAdding] = useState(false)
  const [moving, setMoving] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const load = useCallback(() => {
    axios.get(`${API}/interventions/${intervention._id}/mission`, { headers: authHeaders() })
      .then((res) => setInfo(res.data)).catch(() => setInfo(null))
  }, [intervention._id])
  useEffect(() => { if (canRead) load() }, [canRead, load, intervention.updatedAt])
  if (!canRead || !info) return null
  const { expenses, moves, balances } = info.data
  const engineerView = role === 'engineer'
  // rien à montrer : pas de dépense, pas d'argent, et personne ne peut en saisir
  if (!expenses.length && !moves.length && !info.canSpend && !info.canMoveMoney) return null
  const canCancel = (e) => e.canCancel
  const canAttach = (e) => e.canAttach

  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="demande-card__title">Dépenses de mission</h2>
        <div className="flex flex-wrap gap-2">
          {info.canMoveMoney && <Button size="sm" variant="outline" onClick={() => setMoving({ type: 'avance' })}><Wallet /> Donner une avance</Button>}
          {info.canSpend && <Button size="sm" onClick={() => setAdding(true)}><Plus /> Ajouter une dépense</Button>}
        </div>
      </div>

      {balances.length > 0 && (
        <div className="grid gap-2">
          {balances.map((b) => (
            <div key={b.engineerId} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border px-3 py-2 text-sm">
              {!engineerView && <strong>{b.engineerName}</strong>}
              <span>Dépenses {formatDA(b.spent)} DA</span>
              {b.advanced > 0 && <span>Avance {formatDA(b.advanced)} DA</span>}
              {b.reimbursed > 0 && <span>Remboursé {formatDA(b.reimbursed)} DA</span>}
              {b.returned > 0 && <span>Rendu {formatDA(b.returned)} DA</span>}
              <span className={`font-semibold ${b.balance === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {engineerView ? (b.balance === 0 ? 'Soldé' : b.balance > 0 ? `Vous devez rendre ${formatDA(b.balance)} DA` : `La société vous doit ${formatDA(-b.balance)} DA`) : balanceText(b)}
              </span>
              {b.missingReceipts > 0 && <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> {b.missingReceipts} sans justificatif</span>}
              {info.canMoveMoney && b.balance < 0 && <Button size="sm" variant="outline" onClick={() => setMoving({ type: 'remboursement', engineerId: b.engineerId, max: -b.balance })}>Rembourser</Button>}
              {info.canMoveMoney && b.balance > 0 && <Button size="sm" variant="outline" onClick={() => setMoving({ type: 'retour', engineerId: b.engineerId, max: b.balance })}>Reste rendu</Button>}
            </div>
          ))}
        </div>
      )}

      {expenses.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune dépense. {info.canSpend ? 'Ajoutez chaque dépense payée pendant la mission (carburant, péage, repas, hôtel...).' : ''}</p>
      ) : (
        <table className="demande-lines money-table">
          <thead><tr><th>Date</th><th>Dépense</th>{!engineerView && <th>Payé par</th>}<th className="text-end">Montant (DA)</th><th>Justificatif</th><th /></tr></thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e._id} className={e.status === 'annule' ? 'text-muted-foreground line-through' : ''}>
                <td className="whitespace-nowrap">{formatDate(e.date)}</td>
                <td>{e.label}<span className="block text-xs text-muted-foreground">{e.number} · {e.categoryName}{e.rebilledIn ? ` · refacturée sur ${e.rebilledIn}` : ''}{e.status === 'annule' ? ` · annulée : ${e.cancelReason}` : ''}</span></td>
                {!engineerView && <td>{e.engineerName}</td>}
                <td className="text-end whitespace-nowrap">{formatDA(e.amount)}</td>
                <td><Receipt expense={e} canAttach={canAttach(e)} onChanged={load} /></td>
                <td>{canCancel(e) && <Button variant="ghost" size="sm" title="Annuler" onClick={() => setCancelling(e)}><Ban /></Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {moves.length > 0 && (
        <div className="grid gap-1 text-sm">
          <p className="text-xs font-medium uppercase text-muted-foreground">Argent de mission</p>
          {moves.map((m) => (
            <p key={m._id} className={m.status === 'annule' ? 'text-muted-foreground line-through' : ''}>
              {formatDate(m.date)} · {MOVE[m.mission.type]}{!engineerView ? ` — ${m.mission.engineerName}` : ''} · <strong>{formatDA(m.amount)} DA</strong> ({m.account === 'caisse' ? 'caisse' : 'banque'}){m.reference ? ` · ${m.reference}` : ''}
            </p>
          ))}
        </div>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>{adding && <ExpenseForm intervention={intervention} categories={info.categories} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load() }} />}</DialogContent>
      </Dialog>
      <Dialog open={!!moving} onOpenChange={(o) => !o && setMoving(null)}>
        <DialogContent>{moving && <MoveForm intervention={intervention} engineers={info.data.engineers} preset={moving} defaultEngineer={info.data.responsibleId} onClose={() => setMoving(null)} onDone={() => { setMoving(null); load() }} />}</DialogContent>
      </Dialog>
      <Dialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}>
        <DialogContent>
          {cancelling && (
            <ReasonForm title={`Annuler la dépense ${cancelling.number} ?`} hint="Elle reste visible avec la mention « annulée » ; le solde est recalculé." action="Annuler la dépense"
              onCancel={() => setCancelling(null)}
              onSubmit={async (reason) => {
                const res = await axios.patch(`${API}/mission-expenses/${cancelling._id}/cancel`, { reason }, { headers: authHeaders() })
                toast.success(res.data.message)
                setCancelling(null)
                load()
              }} />
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function Receipt({ expense, canAttach, onChanged }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const pick = async (ev) => {
    const file = ev.target.files?.[0]
    ev.target.value = ''
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return toast.error('Le fichier dépasse 10 Mo.')
    const form = new FormData()
    form.append('file', file)
    setBusy(true)
    try {
      const res = await axios.put(`${API}/mission-expenses/${expense._id}/receipt`, form, { headers: authHeaders() })
      toast.success(res.data.message)
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer le justificatif."))
    } finally {
      setBusy(false)
    }
  }
  if (expense.status === 'annule') return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {expense.receipt
        ? <Button variant="ghost" size="sm" title={expense.receipt.originalName} onClick={() => downloadFile(`${API}/mission-expenses/${expense._id}/receipt`, expense.receipt.originalName)}><FileCheck2 className="text-emerald-600" /> Voir</Button>
        : <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> sans justificatif</span>}
      {canAttach && (
        <>
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={pick} />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}><Upload /> {expense.receipt ? 'Remplacer' : 'Ajouter'}</Button>
        </>
      )}
    </span>
  )
}

function ExpenseForm({ intervention, categories, onClose, onDone }) {
  const mission = categories.flatMap((c) => [c, ...c.children]).find((c) => /mission/i.test(c.name))
  const [f, setF] = useState({ date: todayDZ(), categoryId: mission?._id || '', label: '', amount: '', note: '' })
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const amount = parseDA(f.amount)
  const submit = async () => {
    setSending(true)
    try {
      const res = await axios.post(`${API}/interventions/${intervention._id}/mission/expenses`, { ...f, amount, label: f.label.trim(), note: f.note.trim() }, { headers: authHeaders() })
      if (file) {
        const form = new FormData()
        form.append('file', file)
        await axios.put(`${API}/mission-expenses/${res.data.data._id}/receipt`, form, { headers: authHeaders() })
          .catch((error) => toast.error(errorMessage(error, "Dépense enregistrée, mais le justificatif n'a pas pu être ajouté.")))
      }
      toast.success(res.data.message)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer la dépense."))
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Dépense de mission — {intervention.number}</DialogTitle>
        <DialogDescription>Montant payé (TTC). Le justificatif est facultatif mais demandé par le comptable.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="me-date" label="Date"><Input id="me-date" type="date" max={todayDZ()} value={f.date} onChange={set('date')} /></Field>
          <Field id="me-amount" label="Montant (DA)"><Input id="me-amount" inputMode="decimal" value={f.amount} onChange={set('amount')} placeholder="Ex : 2500" /></Field>
        </div>
        <Field id="me-cat" label="Catégorie">
          <select id="me-cat" className={selectCls} value={f.categoryId} onChange={set('categoryId')}>
            <option value="">— Choisir —</option>
            {categories.map((c) => c.children.length
              ? <optgroup key={c._id} label={c.name}>{c.children.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</optgroup>
              : <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </Field>
        <Field id="me-label" label="Dépense"><Input id="me-label" maxLength={200} value={f.label} onChange={set('label')} placeholder="Ex : carburant Alger – Oran" /></Field>
        <Field id="me-note" label="Remarque (facultatif)"><Input id="me-note" maxLength={300} value={f.note} onChange={set('note')} /></Field>
        <Field id="me-file" label="Justificatif (facultatif)"><Input id="me-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Annuler</Button>
        <Button onClick={submit} disabled={sending || !f.categoryId || f.label.trim().length < 2 || !(amount > 0)}>{sending ? 'Enregistrement...' : 'Enregistrer'}</Button>
      </DialogFooter>
    </>
  )
}

export function MoveForm({ intervention, engineers, preset, defaultEngineer, onClose, onDone }) {
  const [f, setF] = useState({ engineerId: preset.engineerId || defaultEngineer || '', amount: preset.max ? (preset.max / 100).toFixed(2).replace('.', ',') : '', account: 'caisse', date: todayDZ(), reference: '' })
  const [sending, setSending] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const amount = parseDA(f.amount)
  const submit = async () => {
    setSending(true)
    try {
      const res = await axios.post(`${API}/interventions/${intervention._id}/mission/moves`, { ...f, type: preset.type, amount }, { headers: authHeaders() })
      toast.success(res.data.message)
      if (res.data.warning) toast.warning(res.data.warning)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer."))
    } finally {
      setSending(false)
    }
  }
  const titles = { avance: 'Donner une avance', remboursement: 'Rembourser les frais', retour: "Reste de l'avance rendu" }
  const hints = {
    avance: "L'argent sort de la caisse ou de la banque ; les dépenses de l'ingénieur s'en déduiront.",
    remboursement: "L'ingénieur a payé de sa poche : la société lui rend ce montant.",
    retour: "L'ingénieur rend ce qui reste de son avance : l'argent rentre en caisse ou en banque.",
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{titles[preset.type]} — {intervention.number}</DialogTitle>
        <DialogDescription>{hints[preset.type]}{preset.max ? ` Au plus ${formatDA(preset.max)} DA.` : ''}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        <Field id="mv-eng" label="Ingénieur">
          <select id="mv-eng" className={selectCls} value={f.engineerId} onChange={set('engineerId')} disabled={!!preset.engineerId}>
            <option value="">— Choisir —</option>
            {engineers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="mv-amount" label="Montant (DA)"><Input id="mv-amount" inputMode="decimal" value={f.amount} onChange={set('amount')} /></Field>
          <Field id="mv-account" label="Compte">
            <select id="mv-account" className={selectCls} value={f.account} onChange={set('account')}><option value="caisse">Caisse</option><option value="banque">Banque</option></select>
          </Field>
          <Field id="mv-date" label="Date"><Input id="mv-date" type="date" max={todayDZ()} value={f.date} onChange={set('date')} /></Field>
        </div>
        <Field id="mv-ref" label="Référence (facultatif)"><Input id="mv-ref" maxLength={100} value={f.reference} onChange={set('reference')} placeholder="N° de chèque, de reçu..." /></Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Annuler</Button>
        <Button onClick={submit} disabled={sending || !f.engineerId || !(amount > 0)}>{sending ? 'Enregistrement...' : 'Enregistrer'}</Button>
      </DialogFooter>
    </>
  )
}
