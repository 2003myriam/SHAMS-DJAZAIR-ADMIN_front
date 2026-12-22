// Trésorerie : solde d'ouverture, virement caisse <-> banque, autre entrée / sortie, détail d'un mouvement.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Ban } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, parseDA, toInputDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { todayDZ } from '../factures/invoiceLabels'
import { ACCOUNTS, JOURNAL_SOURCES } from './financeLabels'
import { Field, ReasonForm, SelectField, errorMessage, notify } from './common'

// "-1 234,56" accepté pour un découvert
const parseSignedDA = (text) => {
  const s = String(text ?? '').trim()
  const negative = s.startsWith('-')
  const v = parseDA(negative ? s.slice(1) : s)
  return v === null || Number.isNaN(v) ? v : negative ? -v : v
}

// ------------------------------------------------------------
// Solde d'ouverture
// ------------------------------------------------------------
export function OpeningDialog({ account, onOpenChange, onSaved }) {
  return (
    <Dialog open={!!account} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {account && <OpeningForm account={account} onDone={() => { onOpenChange(false); onSaved?.() }} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function OpeningForm({ account, onDone, onCancel }) {
  const [current, setCurrent] = useState(undefined)
  const [form, setForm] = useState({ date: todayDZ(), amount: '', reason: '' })
  const [sending, setSending] = useState(false)
  useEffect(() => {
    axios.get(`${API}/treasury/openings`, { headers: authHeaders() })
      .then((res) => {
        const o = res.data.data.find((x) => x.account === account) || null
        setCurrent(o)
        if (o) setForm({ date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date(o.date)), amount: (o.amount < 0 ? '-' : '') + toInputDA(Math.abs(o.amount)), reason: '' })
      })
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger le solde.')))
  }, [account])

  const submit = async () => {
    const amount = parseSignedDA(form.amount)
    if (!Number.isInteger(amount)) return toast.error('Montant invalide.')
    setSending(true)
    try {
      const res = await axios.put(`${API}/treasury/openings/${account}`, { ...form, amount }, { headers: authHeaders() })
      toast.success(res.data.message)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer le solde."))
    } finally {
      setSending(false)
    }
  }

  if (current === undefined) return <p className="text-sm text-muted-foreground">Chargement...</p>
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Solde d'ouverture — {ACCOUNTS[account]}</DialogTitle>
        <DialogDescription>
          {account === 'caisse' ? "Le montant réellement compté dans la caisse" : 'Le solde lu sur le relevé bancaire'} à la date de départ.
          Les mouvements datés d'avant sont déjà compris dedans : ils ne comptent plus dans le solde, et on ne peut plus en saisir.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="op-date" label="Date de départ">
          <Input id="op-date" type="date" max={todayDZ()} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        </Field>
        <Field id="op-amount" label="Montant (DA)" hint={account === 'banque' ? 'Négatif si découvert (ex : -15 000).' : undefined}>
          <Input id="op-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
        </Field>
      </div>
      {current && (
        <Field id="op-reason" label="Pourquoi ce changement ?" hint="Obligatoire : le solde d'ouverture était déjà défini. L'ancien est gardé dans l'historique.">
          <Input id="op-reason" maxLength={300} value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
        </Field>
      )}
      {current?.history?.length > 0 && (
        <div className="text-xs text-muted-foreground">
          <p className="font-medium">Historique</p>
          {current.history.slice().reverse().map((h, i) => (
            <p key={i}>{formatDate(h.at)} : {formatDA(h.amount)} DA au {formatDate(h.date)}{h.by ? ` — ${h.by.firstName} ${h.by.lastName}` : ''}{h.reason ? ` (${h.reason})` : ''}</p>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Annuler</Button>
        <Button onClick={submit} disabled={sending || (current && form.reason.trim().length < 3)}>Enregistrer</Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Virement interne / autre entrée / autre sortie
// ------------------------------------------------------------
const ENTRY_TITLES = { virement: 'Virement entre caisse et banque', entree: "Autre entrée d'argent", sortie: "Autre sortie d'argent" }

export function EntryDialog({ kind, onOpenChange, onSaved, balances }) {
  return (
    <Dialog open={!!kind} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {kind && <EntryForm kind={kind} balances={balances} onDone={() => { onOpenChange(false); onSaved?.() }} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function EntryForm({ kind, balances, onDone, onCancel }) {
  const [form, setForm] = useState({ date: todayDZ(), amount: '', fromAccount: 'caisse', toAccount: 'banque', account: 'banque', label: '', reference: '', note: '' })
  const [sending, setSending] = useState(false)
  const set = (k) => (v) => setForm((f) => {
    const next = { ...f, [k]: v }
    if (k === 'fromAccount') next.toAccount = v === 'caisse' ? 'banque' : 'caisse'
    return next
  })
  const amount = parseDA(form.amount)
  const outAccount = kind === 'virement' ? form.fromAccount : kind === 'sortie' ? form.account : null
  const after = outAccount && Number.isInteger(amount) && balances ? balances[outAccount] - amount : null

  const submit = async () => {
    if (!Number.isInteger(amount) || amount <= 0) return toast.error('Montant invalide.')
    if (kind !== 'virement' && form.label.trim().length < 2) return toast.error('Indiquez le libellé.')
    setSending(true)
    const body = kind === 'virement'
      ? { kind, date: form.date, amount, fromAccount: form.fromAccount, toAccount: form.toAccount, label: form.label, reference: form.reference, note: form.note }
      : { kind, date: form.date, amount, account: form.account, label: form.label, reference: form.reference, note: form.note }
    try {
      const res = await axios.post(`${API}/treasury/entries`, body, { headers: authHeaders() })
      notify(res.data)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer le mouvement."))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{ENTRY_TITLES[kind]}</DialogTitle>
        <DialogDescription>
          {kind === 'virement' && 'Versement des espèces à la banque, ou retrait pour alimenter la caisse.'}
          {kind === 'entree' && "Argent reçu qui n'est pas un paiement de client : apport de l'associé, prêt, remboursement..."}
          {kind === 'sortie' && "Argent sorti qui n'est ni une dépense ni un paiement fournisseur : remboursement de prêt, prélèvement de l'associé..."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        {kind === 'virement' ? (
          <>
            <SelectField id="en-from" label="De" value={form.fromAccount} onChange={set('fromAccount')} options={ACCOUNTS} />
            <Field id="en-to" label="Vers"><Input id="en-to" disabled value={ACCOUNTS[form.toAccount]} /></Field>
          </>
        ) : (
          <SelectField id="en-acc" label={kind === 'entree' ? 'Entré dans' : 'Sorti de'} value={form.account} onChange={set('account')} options={ACCOUNTS} />
        )}
        <Field id="en-amount" label="Montant (DA)">
          <Input id="en-amount" inputMode="decimal" value={form.amount} onChange={(e) => set('amount')(e.target.value)} />
        </Field>
        <Field id="en-date" label="Date">
          <Input id="en-date" type="date" max={todayDZ()} value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </Field>
        <Field id="en-ref" label="Référence (bordereau, chèque...)">
          <Input id="en-ref" maxLength={100} value={form.reference} onChange={(e) => set('reference')(e.target.value)} />
        </Field>
      </div>
      <Field id="en-label" label={kind === 'virement' ? 'Libellé (facultatif)' : 'Libellé'}>
        <Input id="en-label" maxLength={200} value={form.label} onChange={(e) => set('label')(e.target.value)} />
      </Field>
      {after !== null && after < 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Attention : {outAccount === 'caisse' ? `la caisse passera à ${formatDA(after)} DA` : `la banque passera à découvert (${formatDA(after)} DA)`}. Le mouvement sera quand même enregistré.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Annuler</Button>
        <Button onClick={submit} disabled={sending}>Enregistrer</Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Détail d'un mouvement (virement, entrée, sortie) et annulation
// ------------------------------------------------------------
export function EntryDetailDialog({ entryId, onOpenChange, onChanged }) {
  return (
    <Dialog open={!!entryId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {entryId && <EntryDetail key={entryId} entryId={entryId} onChanged={() => { onOpenChange(false); onChanged?.() }} />}
      </DialogContent>
    </Dialog>
  )
}

function EntryDetail({ entryId, onChanged }) {
  const canCancel = usePermission('treasury', 'update')
  const [e, setE] = useState(null)
  const [cancel, setCancel] = useState(false)
  useEffect(() => {
    axios.get(`${API}/treasury/entries/${entryId}`, { headers: authHeaders() })
      .then((res) => setE(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Mouvement introuvable.')))
  }, [entryId])
  if (!e) return <p className="text-sm text-muted-foreground">Chargement...</p>
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{JOURNAL_SOURCES[e.kind]} — {formatDA(e.amount)} DA</DialogTitle>
        <DialogDescription>{e.label}</DialogDescription>
      </DialogHeader>
      <div className="invoice-facts">
        <div><span>Date</span>{formatDate(e.date)}</div>
        <div><span>Compte</span>{e.kind === 'virement' ? `${ACCOUNTS[e.fromAccount]} → ${ACCOUNTS[e.toAccount]}` : ACCOUNTS[e.account]}</div>
        <div><span>Référence</span>{e.reference || '—'}</div>
        <div><span>Saisi par</span>{e.createdBy ? `${e.createdBy.firstName} ${e.createdBy.lastName}` : '—'}</div>
      </div>
      {e.status === 'annule' && <p className="text-sm text-muted-foreground">Annulé le {formatDate(e.cancelledAt)} : {e.cancelReason}</p>}
      {e.status === 'valide' && canCancel && !cancel && (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setCancel(true)}><Ban /> Annuler ce mouvement</Button>
      )}
      {cancel && (
        <ReasonForm
          title="Annuler ce mouvement"
          hint="Il reste visible avec la mention « annulé » et ne compte plus dans les soldes."
          action="Annuler le mouvement"
          onCancel={() => setCancel(false)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/treasury/entries/${e._id}/cancel`, { reason }, { headers: authHeaders() })
            notify(res.data)
            onChanged()
          }}
        />
      )}
    </div>
  )
}
