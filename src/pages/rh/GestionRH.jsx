// Gestion RH (/rh) — admin et RH : demandes de documents, arrêts maladie, fiches de paie, dossiers employés.
// La signature et le cachet se déposent dans Administration > Société et facturation (admin).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, FileCheck2, Plus, Search, Stethoscope } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { downloadFile } from '@/lib/download'
import { API, formatDate } from '../demandes/pipeline'
import { Field, ReasonForm, SelectField } from '../finance/common'
import { CONTRACTS, REQUEST_KINDS, REQUEST_STATUS, ROLE_LABELS, SICK_STATUS, State, api, frDay, fullName, monthLabel, run, todayDZ } from './hrCommon'
import { SickLeaveDialog, UploadButton } from './MonEspaceRH'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const prevMonth = () => { const t = todayDZ(); const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }

// ---------- demandes ----------
function RequestsTab({ onChanged }) {
  const [status, setStatus] = useState('en_attente')
  const [list, setList] = useState(null)
  const [marks, setMarks] = useState({ signature: false, stamp: false })
  const [gen, setGen] = useState(null) // { request, signature, stamp }
  const [refuse, setRefuse] = useState(null)
  const [code, setCode] = useState('')
  const [verified, setVerified] = useState(null)
  const load = useCallback(() => {
    run(() => api.get(`/hr/requests?status=${status}`)).then((r) => { if (r) setList(r.data.data) })
    run(() => api.get('/hr/marks')).then((m) => { if (m) setMarks(m.data.data) })
  }, [status])
  useEffect(() => { load() }, [load])
  const done = () => { load(); onChanged() }
  const verify = async () => {
    setVerified(null)
    const r = await run(() => api.get(`/hr/verify/${encodeURIComponent(code.trim())}`))
    if (r) setVerified(r.data.data)
  }
  return (
    <>
      <div className="invoice-filters mb-4">
        {Object.entries({ en_attente: 'En attente', prete: 'Remises', refusee: 'Refusées', all: 'Toutes' }).map(([k, l]) => <Button key={k} size="sm" variant={status === k ? 'default' : 'outline'} onClick={() => setStatus(k)}>{l}</Button>)}
        <div className="ms-auto flex gap-2">
          <Input className="w-48" placeholder="Code de vérification" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button size="sm" variant="outline" disabled={code.trim().length < 6} onClick={verify}><Search /> Vérifier</Button>
        </div>
      </div>
      {verified && (
        <p className="mb-4 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          Authentique : {verified.number} délivrée le {formatDate(verified.issuedAt)} à {verified.fullName} ({verified.position}), par {verified.issuedBy}{verified.withStamp ? ', avec cachet' : ''}{verified.withSignature ? ', avec signature' : ''}.
        </p>
      )}
      {!list ? <p className="text-sm text-muted-foreground">Chargement...</p> : list.length === 0 ? <p className="produits__empty">Aucune demande.</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">Employé</th><th>Document</th><th>Demandé le</th><th>État</th><th className="pe-3 text-end"></th></tr></thead>
            <tbody>{list.map((q) => (
              <tr key={q._id}>
                <td className="ps-3 font-medium">{fullName(q.userId)}<span className="block text-xs text-muted-foreground">{ROLE_LABELS[q.userId?.role]}</span></td>
                <td>{REQUEST_KINDS[q.kind]}{q.note && <span className="block text-xs text-muted-foreground">{q.note}</span>}</td>
                <td>{formatDate(q.createdAt)}</td>
                <td><State map={REQUEST_STATUS} value={q.status} />{q.handledBy && <span className="block text-xs text-muted-foreground">par {fullName(q.handledBy)}</span>}</td>
                <td className="pe-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    {q.status === 'en_attente' && q.kind === 'attestation_travail' && <Button size="sm" onClick={() => setGen({ request: q, signature: false, stamp: false })}><FileCheck2 /> Générer</Button>}
                    {q.status === 'en_attente' && q.kind !== 'attestation_travail' && <UploadButton label="Déposer le PDF" onFile={async (f) => { if (await run(() => api.upload('put', `/hr/requests/${q._id}/file`, f))) done() }} />}
                    {q.status === 'en_attente' && <Button size="sm" variant="ghost" onClick={() => setRefuse(q)}>Refuser</Button>}
                    {q.status === 'prete' && <Button size="sm" variant="outline" onClick={() => downloadFile(`${API}/hr/requests/${q._id}/file`, `${REQUEST_KINDS[q.kind]} - ${fullName(q.userId)}.pdf`)}><Download /> PDF</Button>}
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Dialog open={!!gen} onOpenChange={(o) => !o && setGen(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Attestation de travail — {fullName(gen?.request?.userId)}</DialogTitle>
            <DialogDescription>Générée depuis le dossier de l'employé (poste, date d'embauche, contrat). Elle reçoit un numéro et un code de vérification ; l'employé est prévenu.</DialogDescription>
          </DialogHeader>
          {gen && (
            <div className="grid gap-3">
              {marks.signature ? <label className="flex items-center gap-2 text-sm"><Checkbox checked={gen.signature} onCheckedChange={(v) => setGen((g) => ({ ...g, signature: !!v }))} /> Ajouter la signature</label> : <p className="text-sm text-muted-foreground">Aucune signature enregistrée (l'admin la dépose dans Administration, page « Société et facturation »).</p>}
              {marks.stamp ? <label className="flex items-center gap-2 text-sm"><Checkbox checked={gen.stamp} onCheckedChange={(v) => setGen((g) => ({ ...g, stamp: !!v }))} /> Ajouter le cachet</label> : <p className="text-sm text-muted-foreground">Aucun cachet enregistré.</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setGen(null)}>Fermer</Button>
            <Button onClick={async () => { if (await run(() => api.send('post', `/hr/requests/${gen.request._id}/attestation`, { signature: gen.signature, stamp: gen.stamp }))) { setGen(null); done() } }}><FileCheck2 /> Valider et générer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!refuse} onOpenChange={(o) => !o && setRefuse(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Refuser la demande</DialogTitle><DialogDescription>L'employé voit le motif.</DialogDescription></DialogHeader>
          {refuse && <ReasonForm title={`${REQUEST_KINDS[refuse.kind]} — ${fullName(refuse.userId)}`} action="Refuser" onCancel={() => setRefuse(null)}
            onSubmit={async (reason) => { if (await run(() => api.send('patch', `/hr/requests/${refuse._id}/refuse`, { reason }))) { setRefuse(null); done() } }} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

// ---------- arrêts maladie ----------
function SickTab({ employees, onChanged }) {
  const [status, setStatus] = useState('active')
  const [list, setList] = useState(null)
  const [declare, setDeclare] = useState(false)
  const [cancel, setCancel] = useState(null)
  const load = useCallback(() => {
    run(() => api.get(`/hr/sick-leaves?status=${status === 'active' ? '' : status}`)).then((r) => { if (r) setList(r.data.data) })
  }, [status])
  useEffect(() => { load() }, [load])
  const done = () => { load(); onChanged() }
  const today = todayDZ()
  return (
    <>
      <div className="invoice-filters mb-4">
        {Object.entries({ active: 'Non annulés', declare: 'Certificat à recevoir', recu: 'Certificat reçu', all: 'Tous' }).map(([k, l]) => <Button key={k} size="sm" variant={status === k ? 'default' : 'outline'} onClick={() => setStatus(k)}>{l}</Button>)}
        <Button size="sm" className="ms-auto" onClick={() => setDeclare(true)}><Stethoscope /> Déclarer pour un employé</Button>
      </div>
      {!list ? <p className="text-sm text-muted-foreground">Chargement...</p> : list.length === 0 ? <p className="produits__empty">Aucun arrêt.</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">Employé</th><th>Du</th><th>Au</th><th>Jours</th><th>Certificat</th><th>État</th><th className="pe-3 text-end"></th></tr></thead>
            <tbody>{list.map((l) => (
              <tr key={l._id} className={l.status === 'annule' ? 'text-muted-foreground' : ''}>
                <td className="ps-3 font-medium">{fullName(l.userId)}{l.startDay <= today && l.endDay >= today && l.status !== 'annule' && <span className="invoice-state invoice-state--late ms-2">en arrêt</span>}</td>
                <td>{frDay(l.startDay)}</td><td>{frDay(l.endDay)}</td><td>{l.days}</td>
                <td>{l.certificate ? <Button size="sm" variant="ghost" onClick={() => downloadFile(`${API}/hr/sick-leaves/${l._id}/certificate`, l.certificate.originalName)}><Download /> Voir</Button>
                  : l.status !== 'annule' ? <UploadButton label="Déposer" accept=".pdf,image/*" onFile={async (f) => { if (await run(() => api.upload('put', `/hr/sick-leaves/${l._id}/certificate`, f))) done() }} /> : '—'}</td>
                <td><State map={SICK_STATUS} value={l.status} />{l.cancelReason && <span className="block text-xs">{l.cancelReason}</span>}</td>
                <td className="pe-3">
                  <div className="flex justify-end gap-2">
                    {l.status === 'declare' && l.certificate && <Button size="sm" onClick={async () => { if (await run(() => api.send('patch', `/hr/sick-leaves/${l._id}`, { action: 'recu' }))) done() }}>Certificat reçu</Button>}
                    {l.status !== 'annule' && <Button size="sm" variant="ghost" onClick={() => setCancel(l)}>Annuler</Button>}
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <SickLeaveDialog open={declare} onOpenChange={setDeclare} onSaved={done} employees={employees} />
      <Dialog open={!!cancel} onOpenChange={(o) => !o && setCancel(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Annuler l'arrêt</DialogTitle><DialogDescription>Les interventions ne sont plus signalées pour cet arrêt. L'employé est prévenu.</DialogDescription></DialogHeader>
          {cancel && <ReasonForm title={`${fullName(cancel.userId)} — du ${frDay(cancel.startDay)} au ${frDay(cancel.endDay)}`} action="Annuler l'arrêt" onCancel={() => setCancel(null)}
            onSubmit={async (reason) => { if (await run(() => api.send('patch', `/hr/sick-leaves/${cancel._id}`, { action: 'annule', reason }))) { setCancel(null); done() } }} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

// ---------- congés : dates notées par le RH, affichées au paiement du salaire (rien d'autre) ----------
function LeavesTab({ employees }) {
  const empty = { userId: '', startDay: '', endDay: '' }
  const [list, setList] = useState(null)
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { run(() => api.get('/hr/leaves')).then((r) => { if (r) setList(r.data.data) }) }, [])
  useEffect(() => { load() }, [load])
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const add = async () => {
    setBusy(true)
    if (await run(() => api.send('post', '/hr/leaves', form))) { setForm(empty); load() }
    setBusy(false)
  }
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">Notez ici qui a pris un congé : l'information s'affiche dans Dépenses au moment de payer son salaire. Rien n'est déduit.</p>
      <div className="mb-4 grid items-end gap-3 rounded-lg border bg-card p-4 md:grid-cols-[1fr_11rem_11rem_auto]">
        <SelectField id="leave-user" label="Employé" value={form.userId} onChange={set('userId')} options={employees} placeholder="Choisir" />
        <Field id="leave-start" label="Du"><Input id="leave-start" type="date" value={form.startDay} onChange={(e) => set('startDay')(e.target.value)} /></Field>
        <Field id="leave-end" label="Au (inclus)"><Input id="leave-end" type="date" min={form.startDay} value={form.endDay} onChange={(e) => set('endDay')(e.target.value)} /></Field>
        <Button disabled={busy || !form.userId || !form.startDay || !form.endDay} onClick={add}><Plus /> Noter le congé</Button>
      </div>
      {!list ? <p className="text-sm text-muted-foreground">Chargement...</p> : list.length === 0 ? <p className="produits__empty">Aucun congé noté.</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">Employé</th><th>Du</th><th>Au</th><th>Jours</th><th>Noté par</th><th className="pe-3 text-end"></th></tr></thead>
            <tbody>{list.map((l) => (
              <tr key={l._id}>
                <td className="ps-3 font-medium">{fullName(l.userId)}</td>
                <td>{frDay(l.startDay)}</td><td>{frDay(l.endDay)}</td><td>{l.days}</td><td>{fullName(l.createdBy)}</td>
                <td className="pe-3 text-end"><Button size="sm" variant="ghost" onClick={async () => { if (window.confirm(`Retirer ce congé de ${fullName(l.userId)} ?`) && await run(() => api.send('patch', `/hr/leaves/${l._id}/cancel`))) load() }}>Retirer</Button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  )
}

// ---------- fiches de paie ----------
function PayslipsTab({ onChanged }) {
  const [month, setMonth] = useState(prevMonth())
  const [data, setData] = useState(null)
  const [remove, setRemove] = useState(null)
  const load = useCallback(() => {
    if (!month) return
    run(() => api.get(`/hr/payslips?month=${month}`)).then((r) => { if (r) setData(r.data.data) })
  }, [month])
  useEffect(() => { load() }, [load])
  const upload = async (userId, file, replace) => {
    if (replace && !window.confirm('Une fiche est déjà déposée pour ce mois : la remplacer ?')) return
    if (await run(() => api.upload('post', '/hr/payslips', file, { userId, month, replace: replace ? '1' : undefined }))) { load(); onChanged() }
  }
  const done = data?.rows.filter((r) => r.payslip).length ?? 0
  return (
    <>
      <div className="invoice-filters mb-4">
        <Input type="month" className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />
        {data && <span className="text-sm text-muted-foreground">{done} / {data.rows.length} fiche(s) déposée(s) pour {monthLabel(month)}</span>}
      </div>
      {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">Employé</th><th>Fiche de {monthLabel(month)}</th><th>Vue par l'employé</th><th className="pe-3 text-end"></th></tr></thead>
            <tbody>{data.rows.map(({ user, payslip, sickThisMonth }) => (
              <tr key={user._id}>
                <td className="ps-3 font-medium">{fullName(user)}<span className="block text-xs text-muted-foreground">{ROLE_LABELS[user.role]}{sickThisMonth ? ' · arrêt maladie ce mois' : ''}</span></td>
                <td>{payslip ? <span className="invoice-state invoice-state--paid">déposée le {formatDate(payslip.createdAt)}</span> : <span className="invoice-state invoice-state--late">manquante</span>}</td>
                <td>{payslip ? (payslip.seenAt ? formatDate(payslip.seenAt) : 'pas encore') : '—'}</td>
                <td className="pe-3">
                  <div className="flex justify-end gap-2">
                    {payslip && <Button size="sm" variant="ghost" onClick={() => downloadFile(`${API}/hr/payslips/${payslip._id}/file`, `fiche-${user.lastName}-${month}.pdf`)}><Download /></Button>}
                    <UploadButton label={payslip ? 'Remplacer' : 'Déposer le PDF'} variant={payslip ? 'ghost' : 'outline'} onFile={(f) => upload(user._id, f, !!payslip)} />
                    {payslip && <Button size="sm" variant="ghost" onClick={() => setRemove({ ...payslip, user })}>Retirer</Button>}
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Dialog open={!!remove} onOpenChange={(o) => !o && setRemove(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Retirer la fiche</DialogTitle><DialogDescription>Elle n'est plus visible par l'employé mais reste dans l'historique.</DialogDescription></DialogHeader>
          {remove && <ReasonForm title={`${fullName(remove.user)} — ${monthLabel(month)}`} action="Retirer" onCancel={() => setRemove(null)}
            onSubmit={async (reason) => { if (await run(() => api.send('patch', `/hr/payslips/${remove._id}/remove`, { reason }))) { setRemove(null); load() } }} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

// ---------- dossiers ----------
const EMPTY = { civility: '', position: '', hireDate: '', contractType: '', contractEnd: '', birthDate: '', birthPlace: '', address: '', ssn: '', leftAt: '', note: '' }
function FilesTab({ list, reload }) {
  const [edit, setEdit] = useState(null)
  const save = async () => {
    if (await run(() => api.send('put', `/hr/employees/${edit.user._id}`, edit.form))) { setEdit(null); reload() }
  }
  const set = (k) => (e) => setEdit((x) => ({ ...x, form: { ...x.form, [k]: e?.target ? e.target.value : e } }))
  return (
    <>
      {!list ? <p className="text-sm text-muted-foreground">Chargement...</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">Employé</th><th>Poste</th><th>Embauche</th><th>Contrat</th><th>À savoir</th><th className="pe-3 text-end"></th></tr></thead>
            <tbody>{list.map((u) => (
              <tr key={u._id} className={`invoice-row ${u.isActive ? '' : 'text-muted-foreground'}`} onClick={() => setEdit({ user: u, form: { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, u.file?.[k] || ''])) } })}>
                <td className="ps-3 font-medium">{fullName(u)}<span className="block text-xs text-muted-foreground">{ROLE_LABELS[u.role]}{u.isActive ? '' : ' · compte désactivé'}</span></td>
                <td>{u.file?.position || '—'}</td>
                <td>{frDay(u.file?.hireDate)}</td>
                <td>{CONTRACTS[u.file?.contractType] || '—'}{u.file?.contractEnd && <span className="block text-xs text-muted-foreground">jusqu'au {frDay(u.file.contractEnd)}</span>}</td>
                <td className="space-x-1">
                  {u.missing.length > 0 && <span className="invoice-state invoice-state--partial">à compléter : {u.missing.join(', ')}</span>}
                  {u.contractDaysLeft != null && <span className="invoice-state invoice-state--late">{u.contractDaysLeft < 0 ? 'CDD terminé' : `CDD : fin dans ${u.contractDaysLeft} j`}</span>}
                  {u.sickToday && <span className="invoice-state invoice-state--late">en arrêt</span>}
                </td>
                <td className="pe-3 text-end"><Button size="sm" variant="ghost">Ouvrir</Button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Dossier — {fullName(edit?.user)}</DialogTitle>
            <DialogDescription>Visible par l'admin et le RH seulement. Le poste, la date d'embauche et le contrat servent à l'attestation de travail.</DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="Civilité" value={edit.form.civility} onChange={set('civility')} options={{ M: 'Monsieur', F: 'Madame' }} placeholder="Choisir" />
              <Field id="pos" label="Poste"><Input id="pos" value={edit.form.position} maxLength={120} onChange={set('position')} /></Field>
              <Field id="hd" label="Date d'embauche"><Input id="hd" type="date" value={edit.form.hireDate} onChange={set('hireDate')} /></Field>
              <SelectField label="Contrat" value={edit.form.contractType} onChange={set('contractType')} options={CONTRACTS} placeholder="Choisir" />
              {edit.form.contractType === 'cdd' && <Field id="ce" label="Fin du CDD" hint="Alerte 30 jours avant."><Input id="ce" type="date" value={edit.form.contractEnd} onChange={set('contractEnd')} /></Field>}
              <Field id="la" label="Date de sortie (s'il a quitté)"><Input id="la" type="date" value={edit.form.leftAt} onChange={set('leftAt')} /></Field>
              <Field id="bd" label="Date de naissance"><Input id="bd" type="date" value={edit.form.birthDate} onChange={set('birthDate')} /></Field>
              <Field id="bp" label="Lieu de naissance"><Input id="bp" value={edit.form.birthPlace} maxLength={120} onChange={set('birthPlace')} /></Field>
              <Field id="ss" label="N° de sécurité sociale"><Input id="ss" inputMode="numeric" value={edit.form.ssn} maxLength={30} onChange={set('ssn')} /></Field>
              <Field id="ad" label="Adresse"><Input id="ad" value={edit.form.address} maxLength={300} onChange={set('address')} /></Field>
              <div className="sm:col-span-2"><Field id="nt" label="Remarque"><Textarea id="nt" value={edit.form.note} maxLength={1000} onChange={set('note')} /></Field></div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <span className="text-sm">Contrat scanné :</span>
                {edit.user.file?.contract && <Button size="sm" variant="ghost" onClick={() => downloadFile(`${API}/hr/employees/${edit.user._id}/contract`, edit.user.file.contract.originalName)}><Download /> {edit.user.file.contract.originalName}</Button>}
                <UploadButton label={edit.user.file?.contract ? 'Remplacer' : 'Déposer'} accept=".pdf,image/*" onFile={async (f) => { if (await run(() => api.upload('put', `/hr/employees/${edit.user._id}/contract`, f))) reload() }} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Fermer</Button>
            <Button onClick={save}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function GestionRH() {
  const TABS = { demandes: 'Demandes de documents', arrets: 'Arrêts maladie', conges: 'Congés', paie: 'Fiches de paie', dossiers: 'Dossiers employés' }
  const [params, setParams] = useSearchParams()
  const tab = TABS[params.get('onglet')] ? params.get('onglet') : 'demandes'
  const [overview, setOverview] = useState(null)
  const [employees, setEmployees] = useState(null)
  const loadOverview = useCallback(() => { run(() => api.get('/hr/overview')).then((r) => { if (r) setOverview(r.data.data) }) }, [])
  const loadEmployees = useCallback(() => { run(() => api.get('/hr/employees')).then((r) => { if (r) setEmployees(r.data.data) }) }, [])
  useEffect(() => { loadOverview(); loadEmployees() }, [loadOverview, loadEmployees])
  const options = useMemo(() => Object.fromEntries((employees || []).filter((u) => u.isActive).map((u) => [u._id, fullName(u)])), [employees])
  const changed = () => { loadOverview(); loadEmployees() }
  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Gestion RH</h1>
            <p className="produits__subtitle">Demandes de documents, arrêts maladie, fiches de paie et dossiers des employés.</p>
          </div>
        </div>
        {overview && (
          <div className="invoice-kpis mb-6">
            <button type="button" className="invoice-kpi text-start" onClick={() => setParams({ onglet: 'demandes' })}><span>Demandes en attente</span><strong>{overview.requests}</strong></button>
            <button type="button" className="invoice-kpi text-start" onClick={() => setParams({ onglet: 'arrets' })}><span>Arrêts : certificat à recevoir</span><strong>{overview.toConfirm}</strong><span>{overview.noCertificate} sans certificat déposé</span></button>
            <button type="button" className="invoice-kpi text-start" onClick={() => setParams({ onglet: 'paie' })}><span>Fiches de {monthLabel(overview.payslips.month)}</span><strong>{overview.payslips.done} / {overview.payslips.staff}</strong></button>
            <button type="button" className="invoice-kpi text-start" onClick={() => setParams({ onglet: 'dossiers' })}><span>CDD qui finissent (30 j)</span><strong>{overview.cddEnding.length}</strong>{overview.cddEnding[0] && <span>{overview.cddEnding[0].name} le {frDay(overview.cddEnding[0].contractEnd)}</span>}</button>
          </div>
        )}
        <div className="invoice-filters mb-4">
          {Object.entries(TABS).map(([k, l]) => <Button key={k} size="sm" variant={tab === k ? 'default' : 'outline'} onClick={() => setParams({ onglet: k })}>{l}</Button>)}
        </div>
        {tab === 'demandes' && <RequestsTab onChanged={changed} />}
        {tab === 'arrets' && <SickTab employees={options} onChanged={changed} />}
        {tab === 'conges' && <LeavesTab employees={options} />}
        {tab === 'paie' && <PayslipsTab onChanged={changed} />}
        {tab === 'dossiers' && <FilesTab list={employees} reload={changed} />}
      </Main>
    </>
  )
}

export default GestionRH
