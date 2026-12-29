// Mon espace RH (/mon-espace-rh) : chaque employé voit SES fiches de paie, déclare ses arrêts maladie et demande ses
// documents (attestation de travail…). Personne d'autre que lui et le RH ne voit ces documents.
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, FilePlus2, Stethoscope, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { downloadFile } from '@/lib/download'
import { API, formatDate } from '../demandes/pipeline'
import { Field, SelectField } from '../finance/common'
import { CONTRACTS, REQUEST_KINDS, REQUEST_STATUS, SICK_STATUS, State, api, frDay, monthLabel, run, todayDZ } from './hrCommon'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const TABS = { paie: 'Mes fiches de paie', arrets: 'Mes arrêts maladie', demandes: 'Mes demandes de documents' }

export function SickLeaveDialog({ open, onOpenChange, onSaved, employees }) {
  const [form, setForm] = useState({ startDay: todayDZ(), endDay: todayDZ(), note: '', userId: '' })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const ok = await run(() => api.upload('post', '/hr/sick-leaves', file, { ...form, userId: form.userId || undefined }))
    setBusy(false)
    if (ok) { setFile(null); onOpenChange(false); onSaved() }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Déclarer un arrêt maladie</DialogTitle>
          <DialogDescription>Les dates et le certificat seulement : on ne demande jamais le diagnostic.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {employees && <SelectField label="Employé" value={form.userId} onChange={(v) => setForm((f) => ({ ...f, userId: v }))} options={employees} placeholder="Choisir l'employé" />}
          <div className="grid grid-cols-2 gap-3">
            <Field id="sd" label="Du"><Input id="sd" type="date" value={form.startDay} onChange={(e) => setForm((f) => ({ ...f, startDay: e.target.value }))} /></Field>
            <Field id="ed" label="Au (inclus)"><Input id="ed" type="date" value={form.endDay} onChange={(e) => setForm((f) => ({ ...f, endDay: e.target.value }))} /></Field>
          </div>
          <Field id="cert" label="Certificat (PDF ou photo)" hint="Vous pouvez aussi le déposer plus tard."><Input id="cert" type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
          <Field id="note" label="Remarque (facultatif)"><Textarea id="note" maxLength={300} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></Field>
          <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">Rappel : l'original du certificat doit être envoyé à la CNAS dans les 48 heures.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fermer</Button>
          <Button disabled={busy || !form.startDay || !form.endDay || (employees && !form.userId)} onClick={save}><Stethoscope /> Déclarer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// bouton « choisir un fichier » qui envoie tout de suite
export function UploadButton({ label, accept = '.pdf', onFile, size = 'sm', variant = 'outline' }) {
  return (
    <Button asChild size={size} variant={variant}>
      <label className="cursor-pointer"><Upload /> {label}<input type="file" accept={accept} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} /></label>
    </Button>
  )
}

function MonEspaceRH() {
  const [params, setParams] = useSearchParams()
  const tab = TABS[params.get('onglet')] ? params.get('onglet') : 'paie'
  const [data, setData] = useState(null)
  const [sickOpen, setSickOpen] = useState(false)
  const [request, setRequest] = useState(null)
  const load = useCallback(() => {
    run(() => api.get('/hr/me'), 'Chargement impossible.').then((r) => { if (r) setData(r.data.data) })
  }, [])
  useEffect(() => { load() }, [load])

  const sendRequest = async () => {
    if (await run(() => api.send('post', '/hr/requests', request))) { setRequest(null); load() }
  }

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Mon espace RH</h1>
            <p className="produits__subtitle">Vos fiches de paie, vos arrêts maladie et vos demandes de documents. Vous seul et le RH les voyez.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setSickOpen(true)}><Stethoscope /> Déclarer un arrêt</Button>
            <Button onClick={() => setRequest({ kind: 'attestation_travail', note: '' })}><FilePlus2 /> Demander un document</Button>
          </div>
        </div>

        {data?.file && (
          <div className="invoice-kpis mb-6">
            <div className="invoice-kpi"><span>Poste</span><strong>{data.file.position || '—'}</strong></div>
            <div className="invoice-kpi"><span>Embauché le</span><strong>{frDay(data.file.hireDate)}</strong></div>
            <div className="invoice-kpi"><span>Contrat</span><strong>{CONTRACTS[data.file.contractType] || '—'}</strong>{data.file.contractEnd && <span>jusqu'au {frDay(data.file.contractEnd)}</span>}</div>
          </div>
        )}

        <div className="invoice-filters mb-4">
          {Object.entries(TABS).map(([k, l]) => <Button key={k} size="sm" variant={tab === k ? 'default' : 'outline'} onClick={() => setParams({ onglet: k })}>{l}</Button>)}
        </div>

        {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : tab === 'paie' ? (
          data.payslips.length === 0 ? <p className="produits__empty">Aucune fiche de paie déposée pour l'instant.</p> : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="demande-lines money-table">
                <thead><tr><th className="ps-3">Mois</th><th>Déposée le</th><th className="pe-3 text-end">Fiche</th></tr></thead>
                <tbody>{data.payslips.map((p) => (
                  <tr key={p._id}>
                    <td className="ps-3 font-medium capitalize">{monthLabel(p.month)} {!p.seenAt && <span className="invoice-state invoice-state--partial ms-2">nouvelle</span>}</td>
                    <td>{formatDate(p.createdAt)}</td>
                    <td className="pe-3 text-end"><Button size="sm" variant="outline" onClick={async () => { await downloadFile(`${API}/hr/payslips/${p._id}/file`, `fiche-de-paie-${p.month}.pdf`); load() }}><Download /> Télécharger</Button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        ) : tab === 'arrets' ? (
          data.sickLeaves.length === 0 ? <p className="produits__empty">Aucun arrêt déclaré.</p> : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="demande-lines money-table">
                <thead><tr><th className="ps-3">Du</th><th>Au</th><th>Jours</th><th>État</th><th className="pe-3 text-end">Certificat</th></tr></thead>
                <tbody>{data.sickLeaves.map((l) => (
                  <tr key={l._id}>
                    <td className="ps-3">{frDay(l.startDay)}</td><td>{frDay(l.endDay)}</td><td>{l.days}</td>
                    <td><State map={SICK_STATUS} value={l.status} />{l.cancelReason && <span className="block text-xs text-muted-foreground">{l.cancelReason}</span>}</td>
                    <td className="pe-3 text-end">
                      {l.certificate
                        ? <Button size="sm" variant="ghost" onClick={() => downloadFile(`${API}/hr/sick-leaves/${l._id}/certificate`, l.certificate.originalName)}><Download /> {l.certificate.originalName}</Button>
                        : l.status !== 'annule' && <UploadButton label="Déposer le certificat" accept=".pdf,image/*" onFile={async (f) => { if (await run(() => api.upload('put', `/hr/sick-leaves/${l._id}/certificate`, f))) load() }} />}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        ) : (
          data.requests.length === 0 ? <p className="produits__empty">Aucune demande.</p> : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="demande-lines money-table">
                <thead><tr><th className="ps-3">Document</th><th>Demandé le</th><th>État</th><th className="pe-3 text-end"></th></tr></thead>
                <tbody>{data.requests.map((q) => (
                  <tr key={q._id}>
                    <td className="ps-3 font-medium">{REQUEST_KINDS[q.kind]}{q.note && <span className="block text-xs text-muted-foreground">{q.note}</span>}</td>
                    <td>{formatDate(q.createdAt)}</td>
                    <td><State map={REQUEST_STATUS} value={q.status} />{q.refuseReason && <span className="block text-xs text-muted-foreground">{q.refuseReason}</span>}</td>
                    <td className="pe-3 text-end">
                      {q.status === 'prete' && <Button size="sm" variant="outline" onClick={() => downloadFile(`${API}/hr/requests/${q._id}/file`, `${REQUEST_KINDS[q.kind]}.pdf`)}><Download /> Télécharger</Button>}
                      {q.status === 'en_attente' && <Button size="sm" variant="ghost" onClick={async () => { if (await run(() => api.send('patch', `/hr/requests/${q._id}/cancel`))) load() }}>Annuler</Button>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        )}
      </Main>

      <SickLeaveDialog open={sickOpen} onOpenChange={setSickOpen} onSaved={() => { setParams({ onglet: 'arrets' }); load() }} />
      <Dialog open={!!request} onOpenChange={(o) => !o && setRequest(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Demander un document</DialogTitle>
            <DialogDescription>Le RH est prévenu. Vous serez notifié quand le document sera prêt à télécharger.</DialogDescription>
          </DialogHeader>
          {request && (
            <div className="grid gap-3">
              <SelectField label="Document" value={request.kind} onChange={(v) => setRequest((r) => ({ ...r, kind: v }))} options={REQUEST_KINDS} />
              <Field id="rq" label={request.kind === 'autre' ? 'Quel document ?' : 'Précision (facultatif)'}><Textarea id="rq" maxLength={500} value={request.note} onChange={(e) => setRequest((r) => ({ ...r, note: e.target.value }))} placeholder="Ex. : pour un dossier de prêt bancaire" /></Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRequest(null)}>Fermer</Button>
            <Button onClick={sendRequest} disabled={request?.kind === 'autre' && (request?.note || '').trim().length < 3}>Envoyer la demande</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default MonEspaceRH
