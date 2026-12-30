// Dépenses : saisie d'une nouvelle dépense, détail (justificatif, annulation), gestion des catégories.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Ban, Download, Paperclip, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, formatRate, parseDA, toInputDA } from '@/lib/money'
import { downloadFile } from '@/lib/download'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { todayDZ } from '../factures/invoiceLabels'
import { ACCOUNTS, OUT_METHODS, monthLabel } from './financeLabels'
import { ChequeBadge } from './Cheques'
import { SalarySickPanel } from './SalarySickPanel'
import {
  CategorySelect, Field, ReasonForm, SelectField, VatLinesEditor, emptyVatRows, errorMessage, notify, readVatForm, useCategories,
} from './common'

// envoi du justificatif (après l'enregistrement, ou plus tard)
export const uploadReceipt = async (expenseId, file) => {
  const form = new FormData()
  form.append('file', file)
  return axios.put(`${API}/expenses/${expenseId}/receipt`, form, { headers: authHeaders() })
}

// ------------------------------------------------------------
// Nouvelle dépense
// ------------------------------------------------------------
export function NewExpenseDialog({ open, onOpenChange, onSaved, balances }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {open && <ExpenseForm balances={balances} onDone={() => { onOpenChange(false); onSaved?.() }} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function ExpenseForm({ onDone, onCancel, balances }) {
  const tree = useCategories()
  const [form, setForm] = useState({
    date: todayDZ(), categoryId: '', label: '', payee: '', employeeId: '', period: '', account: 'caisse', method: 'especes', reference: '', note: '',
  })
  const [rows, setRows] = useState(emptyVatRows('0'))
  const [other, setOther] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const set = (k) => (v) => setForm((f) => {
    const next = { ...f, [k]: v }
    if (k === 'method' && v === 'especes') next.account = 'caisse'
    if (k === 'method' && v === 'cheque') next.account = 'banque' // chèque : tiré sur la banque, suivi jusqu'au débit
    if (k === 'account' && v === 'banque' && f.method === 'especes') next.method = 'virement'
    return next
  })
  const read = readVatForm(rows, other)
  // catégorie « Salaires » (ou une sous-catégorie, ou compte 631) : même règle que le serveur
  const isSalary = !!form.categoryId && (tree || []).some((c) =>
    (c.name === 'Salaires' || c.scfAccount?.startsWith('631')) && (c._id === form.categoryId || c.children?.some((x) => x._id === form.categoryId)))
  const salaryMonth = form.period || form.date?.slice(0, 7)
  const [salaries, setSalaries] = useState(null) // salariés + ce qui est déjà payé pour le mois
  useEffect(() => {
    if (!isSalary || !salaryMonth) return
    let alive = true
    axios.get(`${API}/expenses/salaries`, { headers: authHeaders(), params: { month: salaryMonth } })
      .then((res) => { if (alive) setSalaries(res.data.data) })
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger la liste des salariés.')))
    return () => { alive = false }
  }, [isSalary, salaryMonth])
  const employee = isSalary ? salaries?.employees.find((e) => e._id === form.employeeId) : null
  const paidList = (list) => list.map((x) => `${x.number} (${formatDA(x.total)} DA)`).join(', ')
  // libellé proposé, tant que l'utilisateur ne l'a pas écrit lui-même
  const autoLabel = isSalary ? (employee ? `Salaire ${employee.name} — ${monthLabel(salaryMonth)}` : `Salaires — ${monthLabel(salaryMonth)}`).slice(0, 200) : ''
  const label = form.label || autoLabel
  const balance = balances?.[form.account]
  const after = read.totals && balance !== undefined ? balance - read.totals.total : null

  const submit = async () => {
    if (!form.categoryId) return toast.error('Choisissez la catégorie.')
    if (label.trim().length < 2) return toast.error('Indiquez le libellé de la dépense.')
    if (read.error) return toast.error(read.error)
    setSending(true)
    try {
      const res = await axios.post(`${API}/expenses`, {
        ...form, label, payee: employee ? employee.name : form.payee, employeeId: employee?._id || null,
        period: form.period || (isSalary ? salaryMonth : null), vatLines: read.lines, other: read.other, expectedTotal: read.totals.total,
      }, { headers: authHeaders() })
      notify(res.data)
      if (file) {
        try {
          await uploadReceipt(res.data.data._id, file)
        } catch (error) {
          toast.error(`Dépense enregistrée, mais le justificatif n'a pas été envoyé : ${errorMessage(error, 'réessayez depuis la dépense.')}`)
        }
      }
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer la dépense."))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Nouvelle dépense</DialogTitle>
        <DialogDescription>Payée directement depuis la caisse ou la banque. Une facture fournisseur à payer plus tard se saisit dans « Fournisseurs à payer ».</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <CategorySelect value={form.categoryId} onChange={set('categoryId')} tree={tree} />
        <Field id="exp-date" label="Date du paiement">
          <Input id="exp-date" type="date" max={todayDZ()} value={form.date} onChange={(e) => set('date')(e.target.value)} />
        </Field>
        <Field id="exp-label" label="Libellé">
          <Input id="exp-label" maxLength={200} value={form.label} onChange={(e) => set('label')(e.target.value)} placeholder={autoLabel || 'Ex : facture Sonelgaz novembre'} />
        </Field>
        {isSalary ? (
          <SelectField id="exp-employee" label="Salarié" value={form.employeeId || 'all'} onChange={(v) => set('employeeId')(v === 'all' ? '' : v)}
            options={{ all: 'Tous les salariés (total du mois)', ...Object.fromEntries((salaries?.employees || []).map((e) => [e._id, `${e.name}${e.position ? ` — ${e.position}` : ''}${e.isActive ? '' : ' (compte désactivé)'}${e.paid.length ? ' · déjà payé' : ''}`])) }} />
        ) : (
          <Field id="exp-payee" label="Payé à (facultatif)">
            <Input id="exp-payee" maxLength={150} value={form.payee} onChange={(e) => set('payee')(e.target.value)} />
          </Field>
        )}
        {(isSalary || form.period) && (
          <Field id="exp-period" label="Mois concerné" hint="Ex : salaires de novembre payés début décembre.">
            <Input id="exp-period" type="month" value={form.period || (isSalary ? salaryMonth : '')} onChange={(e) => set('period')(e.target.value)} />
          </Field>
        )}
      </div>
      <VatLinesEditor rows={rows} onRows={setRows} other={other} onOther={setOther} htLabel="Montant HT (DA) — sans TVA : laissez 0 %" />
      {employee?.paid.length > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">Déjà payé à {employee.name} pour {monthLabel(salaryMonth)} : {paidList(employee.paid)}.</p>
      )}
      {isSalary && salaries?.wholeTeam.length > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">Un total pour toute l'équipe est déjà enregistré pour {monthLabel(salaryMonth)} : {paidList(salaries.wholeTeam)}. Vérifiez que ce salaire n'y est pas déjà compté.</p>
      )}
      {isSalary && !employee && salaries?.employees.some((e) => e.paid.length > 0) && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">Déjà payés séparément pour {monthLabel(salaryMonth)} : {salaries.employees.filter((e) => e.paid.length).map((e) => e.name).join(', ')}. Ne les comptez pas dans le total.</p>
      )}
      {isSalary && (
        <SalarySickPanel key={form.employeeId} employeeId={form.employeeId} month={salaryMonth} onApply={(amount, text) => {
          const current = parseDA(rows[0]?.ht) || 0
          if (amount > current) return toast.error('La déduction dépasse le montant saisi : saisissez d\'abord le total des salaires.')
          setRows((r) => [{ ...r[0], ht: toInputDA(current - amount) }, ...r.slice(1)])
          setForm((f) => ({ ...f, note: [f.note, text].filter(Boolean).join(' — ').slice(0, 300) }))
          toast.success(`${formatDA(amount)} DA retirés du montant (noté dans la remarque)`)
        }} />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField id="exp-method" label="Moyen de paiement" value={form.method} onChange={set('method')} options={OUT_METHODS} />
        <SelectField id="exp-account" label="Sorti de" value={form.account} onChange={set('account')} options={ACCOUNTS} disabled={form.method === 'especes' || form.method === 'cheque'} />
        <Field id="exp-ref" label={form.method === 'cheque' ? 'N° du chèque *' : 'Référence (n° de reçu...)'}>
          <Input id="exp-ref" maxLength={100} value={form.reference} onChange={(e) => set('reference')(e.target.value)} />
        </Field>
        {form.method === 'cheque' && (
          <p className="text-xs text-muted-foreground sm:col-span-2">Le chèque ne sort du solde de la banque qu'une fois débité : cochez-le dans Trésorerie, onglet Chèques.</p>
        )}
        <Field id="exp-file" label="Justificatif (facultatif)" hint="PDF ou photo, 10 Mo. Sans justificatif, la dépense est signalée.">
          <Input id="exp-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </Field>
      </div>
      {after !== null && after < 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {form.account === 'caisse'
            ? `Attention : la caisse passera à ${formatDA(after)} DA (solde actuel ${formatDA(balance)} DA). La dépense sera quand même enregistrée.`
            : `Attention : la banque passera à découvert (${formatDA(after)} DA).`}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Annuler</Button>
        <Button onClick={submit} disabled={sending || (form.method === 'cheque' && !form.reference.trim())}>{sending ? 'Enregistrement...' : 'Enregistrer la dépense'}</Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Détail d'une dépense
// ------------------------------------------------------------
export function ExpenseDialog({ expenseId, onOpenChange, onChanged }) {
  return (
    <Dialog open={!!expenseId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {expenseId && <ExpenseDetail key={expenseId} expenseId={expenseId} onChanged={onChanged} />}
      </DialogContent>
    </Dialog>
  )
}

function ExpenseDetail({ expenseId, onChanged }) {
  const canAddReceipt = usePermission('expenses', 'create')
  const canCancel = usePermission('expenses', 'update')
  const [e, setE] = useState(null)
  const [panel, setPanel] = useState(null)
  const fileRef = useRef(null)

  const load = useCallback(() => {
    axios.get(`${API}/expenses/${expenseId}`, { headers: authHeaders() })
      .then((res) => setE(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Dépense introuvable.')))
  }, [expenseId])
  useEffect(load, [load])
  const changed = () => { setPanel(null); load(); onChanged?.() }

  const sendFile = async (file) => {
    if (!file) return
    try {
      const res = await uploadReceipt(expenseId, file)
      toast.success(res.data.message)
      changed()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'envoyer le justificatif."))
    }
  }

  if (!e) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const cancelled = e.status === 'annule'
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-3">
          Dépense {e.number}
          {cancelled && <span className="invoice-state invoice-state--muted">Annulée</span>}
          {!cancelled && !e.receipt && <span className="invoice-state invoice-state--late">Sans justificatif</span>}
        </DialogTitle>
        <DialogDescription>{e.label}{e.payee ? ` · ${e.payee}` : ''}</DialogDescription>
      </DialogHeader>
      <div className="invoice-facts">
        <div><span>Date</span>{formatDate(e.date)}</div>
        <div><span>Catégorie</span>{e.categoryName}{e.scfAccount ? ` (compte ${e.scfAccount})` : ''}</div>
        <div><span>Payé par</span>{OUT_METHODS[e.method]} — {ACCOUNTS[e.account]}{e.cheque && <ChequeBadge status={e.cheque.status} className="ms-1" />}</div>
        <div><span>Référence</span>{e.reference || '—'}</div>
        {e.period && <div><span>Mois concerné</span>{monthLabel(e.period)}</div>}
        <div><span>Saisie par</span>{e.createdBy ? `${e.createdBy.firstName} ${e.createdBy.lastName}` : '—'}</div>
      </div>
      <dl className="pricing-summary__totals invoice-totals">
        {e.vatLines.map((l, i) => (
          <Fragment key={i}>
            <dt>HT à {formatRate(l.rateBp)}</dt><dd>{formatDA(l.ht)} DA</dd>
            {l.tva > 0 && <><dt>TVA {formatRate(l.rateBp)}</dt><dd>{formatDA(l.tva)} DA</dd></>}
          </Fragment>
        ))}
        {e.totals.other > 0 && <><dt>Hors TVA</dt><dd>{formatDA(e.totals.other)} DA</dd></>}
        <dt className="is-strong">Total payé</dt><dd className="is-strong">{formatDA(e.totals.total)} DA</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        {e.receipt && (
          <Button variant="outline" size="sm" onClick={() => downloadFile(`${API}/expenses/${e._id}/receipt`, e.receipt.originalName)}>
            <Download /> {e.receipt.originalName}
          </Button>
        )}
        {canAddReceipt && (
          <>
            <input ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(ev) => sendFile(ev.target.files?.[0])} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Paperclip /> {e.receipt ? 'Remplacer le justificatif' : 'Ajouter le justificatif'}</Button>
          </>
        )}
        {!cancelled && canCancel && (
          <Button variant="outline" size="sm" onClick={() => setPanel('cancel')}><Ban /> Annuler la dépense</Button>
        )}
      </div>
      {cancelled && <p className="text-sm text-muted-foreground">Annulée le {formatDate(e.cancelledAt)} : {e.cancelReason}</p>}
      {panel === 'cancel' && (
        <ReasonForm
          title={`Annuler la dépense ${e.number}`}
          hint="Elle reste visible avec la mention « annulée » et ne compte plus dans la caisse / la banque."
          action="Annuler la dépense"
          onCancel={() => setPanel(null)}
          onSubmit={async (reason) => {
            const res = await axios.patch(`${API}/expenses/${e._id}/cancel`, { reason }, { headers: authHeaders() })
            toast.success(res.data.message)
            changed()
          }}
        />
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Catégories (comptable / admin)
// ------------------------------------------------------------
export function CategoriesDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {open && <CategoriesEditor />}
      </DialogContent>
    </Dialog>
  )
}

function CategoriesEditor() {
  const [version, setVersion] = useState(0)
  const tree = useCategories(version)
  const [adding, setAdding] = useState(null) // { parentId }
  const reload = () => setVersion((v) => v + 1)

  const save = async (cat, changes) => {
    try {
      const res = await axios.put(`${API}/expense-categories/${cat._id}`, { name: cat.name, scfAccount: cat.scfAccount || '', active: cat.active, ...changes }, { headers: authHeaders() })
      toast.success(res.data.message)
      reload()
    } catch (error) {
      toast.error(errorMessage(error, 'Impossible d’enregistrer la catégorie.'))
    }
  }
  const remove = async (cat) => {
    try {
      const res = await axios.delete(`${API}/expense-categories/${cat._id}`, { headers: authHeaders() })
      toast.success(res.data.message)
      reload()
    } catch (error) {
      toast.error(errorMessage(error, 'Suppression impossible.'))
    }
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Catégories de dépenses</DialogTitle>
        <DialogDescription>Deux niveaux. Le compte SCF est indicatif : à vérifier par le comptable. Une catégorie déjà utilisée se désactive (elle ne se supprime pas).</DialogDescription>
      </DialogHeader>
      {!tree ? <p className="text-sm text-muted-foreground">Chargement...</p> : (
        <div className="grid gap-3">
          {tree.map((p) => (
            <div key={p._id} className="rounded-md border p-3">
              <CategoryRow cat={p} onSave={save} onRemove={remove} />
              <div className="mt-2 grid gap-1 ps-6">
                {p.children.map((c) => <CategoryRow key={c._id} cat={c} onSave={save} onRemove={remove} small />)}
                {adding?.parentId === p._id
                  ? <NewCategory parentId={p._id} onDone={() => { setAdding(null); reload() }} onCancel={() => setAdding(null)} />
                  : <Button variant="ghost" size="sm" className="justify-start" onClick={() => setAdding({ parentId: p._id })}><Plus /> Sous-catégorie</Button>}
              </div>
            </div>
          ))}
          {adding?.parentId === null
            ? <NewCategory parentId={null} onDone={() => { setAdding(null); reload() }} onCancel={() => setAdding(null)} />
            : <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setAdding({ parentId: null })}><Plus /> Catégorie principale</Button>}
        </div>
      )}
    </div>
  )
}

function CategoryRow({ cat, onSave, onRemove, small }) {
  const [name, setName] = useState(cat.name)
  const [scf, setScf] = useState(cat.scfAccount || '')
  const dirty = name !== cat.name || scf !== (cat.scfAccount || '')
  return (
    <div className={`flex flex-wrap items-center gap-2 ${cat.active ? '' : 'opacity-60'}`}>
      <Input className={`flex-1 ${small ? 'h-8' : 'font-medium'}`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <Input className="h-8 w-24" value={scf} maxLength={8} placeholder="SCF" title="Compte SCF" onChange={(e) => setScf(e.target.value.replace(/\D/g, ''))} />
      {dirty && <Button size="sm" onClick={() => onSave(cat, { name, scfAccount: scf })}>Enregistrer</Button>}
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        <Switch checked={cat.active} onCheckedChange={(v) => onSave(cat, { active: v })} /> active
      </label>
      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onRemove(cat)}>Supprimer</Button>
    </div>
  )
}

function NewCategory({ parentId, onDone, onCancel }) {
  const [name, setName] = useState('')
  const [scf, setScf] = useState('')
  const submit = async () => {
    try {
      const res = await axios.post(`${API}/expense-categories`, { name, parentId, scfAccount: scf }, { headers: authHeaders() })
      toast.success(res.data.message)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'ajouter la catégorie."))
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input className="h-8 flex-1" autoFocus value={name} maxLength={80} placeholder="Nom" onChange={(e) => setName(e.target.value)} />
      <Input className="h-8 w-24" value={scf} maxLength={8} placeholder="SCF" onChange={(e) => setScf(e.target.value.replace(/\D/g, ''))} />
      <Button size="sm" onClick={submit} disabled={name.trim().length < 2}>Ajouter</Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>Annuler</Button>
    </div>
  )
}
