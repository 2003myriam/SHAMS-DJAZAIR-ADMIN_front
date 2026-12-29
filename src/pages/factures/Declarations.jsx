// Déclaration fiscale (29/12), fenêtre « Déclarer » de la page Factures (admin et comptable).
// On coche les factures et les avoirs mis dans la déclaration du mois (G50) : c'est une simple mention,
// pour ne rien oublier et ne rien déclarer deux fois. Elle peut être retirée (onglet « Déjà déclarées »).
import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDA } from '@/lib/money'
import { useAuthStore } from '@/stores/auth-store'
import { downloadFile } from '@/lib/download'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { errorMessage } from '../finance/common'

const frMonth = (m) => (m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : '')
const prevMonth = (m) => {
  const [y, mo] = m.split('-').map(Number)
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`
}
const keyOf = (r) => `${r.kind}:${r._id}`

export function DeclarationsDialog({ open, onOpenChange, onChanged }) {
  const [tab, setTab] = useState('pending')
  const [viewMonth, setViewMonth] = useState('') // onglet « Déjà déclarées » : mois consulté
  const [month, setMonth] = useState('') // onglet « À déclarer » : mois de la déclaration
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState(() => new Set())
  const [sending, setSending] = useState(false)
  // retrait de la mention : admin seulement, avec un motif (gardé dans l'historique de la pièce)
  const isAdmin = useAuthStore((s) => s.auth.user?.role) === 'admin'
  const [unmarkReason, setUnmarkReason] = useState(null) // null = fermé

  const load = useCallback(() => {
    if (!open) return
    const params = tab === 'declared' ? { state: 'declared', month: viewMonth || undefined } : { state: 'pending' }
    axios.get(`${API}/declarations`, { headers: authHeaders(), params })
      .then((res) => {
        setData(res.data)
        setPicked(new Set())
        if (tab === 'declared' && !viewMonth) setViewMonth(res.data.month)
        // par défaut le mois précédent (G50 du mois écoulé) ; le mois en cours s'il n'y a que des pièces de ce mois
        const prev = prevMonth(res.data.currentMonth)
        const fallback = res.data.data.some((r) => r.month <= prev) ? prev : res.data.currentMonth
        if (tab === 'pending') setMonth((m) => m || fallback)
      })
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les pièces.')))
  }, [open, tab, viewMonth])
  useEffect(load, [load])

  const rows = useMemo(() => data?.data || [], [data])
  const chosen = rows.filter((r) => picked.has(keyOf(r)))
  const total = chosen.reduce((t, r) => ({ ht: t.ht + r.ht, tva: t.tva + r.tva, stamp: t.stamp + r.stamp, ttc: t.ttc + r.ttc }), { ht: 0, tva: 0, stamp: 0, ttc: 0 })
  const toggle = (r) => setPicked((s) => { const n = new Set(s); n.has(keyOf(r)) ? n.delete(keyOf(r)) : n.add(keyOf(r)); return n })
  const toggleMonth = (m) => {
    const keys = rows.filter((r) => r.month === m).map(keyOf)
    setPicked((s) => { const n = new Set(s); const all = keys.every((k) => n.has(k)); keys.forEach((k) => (all ? n.delete(k) : n.add(k))); return n })
  }
  const tooLate = tab === 'pending' && month && chosen.some((r) => r.month > month)
  const switchTab = (t) => { setTab(t); setViewMonth(''); setData(null); setUnmarkReason(null) }

  const submit = async () => {
    setSending(true)
    try {
      const body = {
        invoiceIds: chosen.filter((r) => r.kind === 'invoice').map((r) => r._id),
        creditNoteIds: chosen.filter((r) => r.kind === 'creditNote').map((r) => r._id),
        month: tab === 'pending' ? month : null,
        reason: tab === 'pending' ? '' : (unmarkReason || '').trim(),
      }
      const res = await axios.patch(`${API}/declarations`, body, { headers: authHeaders() })
      toast.success(res.data.message)
      setUnmarkReason(null)
      load()
      onChanged?.()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer."))
    } finally {
      setSending(false)
    }
  }

  const months = data?.months || []
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setTab('pending'); setViewMonth(''); setMonth(''); setData(null) } onOpenChange(o) }}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Déclaration du mois</DialogTitle>
          <DialogDescription>
            Cochez les factures et les avoirs mis dans votre déclaration (G50). C'est une mention pour votre suivi : rien n'est envoyé à l'administration.
          </DialogDescription>
        </DialogHeader>
        <div className="invoice-filters">
          <Button size="sm" variant={tab === 'pending' ? 'default' : 'outline'} onClick={() => switchTab('pending')}>À déclarer</Button>
          <Button size="sm" variant={tab === 'declared' ? 'default' : 'outline'} onClick={() => switchTab('declared')}>Déjà déclarées</Button>
          {tab === 'declared' && (
            <span className="ms-auto flex items-center gap-2 text-sm">Déclarées en <Input type="month" className="w-44" value={viewMonth} onChange={(e) => e.target.value && setViewMonth(e.target.value)} /></span>
          )}
        </div>
        {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tab === 'pending' ? 'Tout est déclaré.' : `Aucune pièce déclarée en ${frMonth(viewMonth)}.`}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="demande-lines money-table">
              <thead>
                <tr><th className="w-8 ps-3" /><th>N°</th><th>Client</th><th className="px-3">Date</th><th className="text-end">HT</th><th className="text-end">TVA</th><th className="text-end pe-3">TTC</th></tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <MonthRows key={m.month} m={m} rows={rows.filter((r) => r.month === m.month)} picked={picked} onToggle={toggle} onToggleMonth={toggleMonth} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {chosen.length > 0 && (
          <p className="text-sm">
            <strong>{chosen.length} pièce(s)</strong> — HT {formatDA(total.ht)} DA · TVA {formatDA(total.tva)} DA{total.stamp ? ` · timbre ${formatDA(total.stamp)} DA` : ''} · TTC {formatDA(total.ttc)} DA
          </p>
        )}
        {tooLate && <p className="text-sm text-destructive">Une pièce choisie est émise après {frMonth(month)} : elle ne peut pas être déclarée ce mois-là.</p>}
        {unmarkReason !== null && (
          <div className="grid gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
            <p>Retirer la mention « déclarée » de {chosen.length} pièce(s) ? Faites-le seulement si elles n'ont pas été mises dans la déclaration envoyée. Le motif est gardé dans l'historique.</p>
            <Input placeholder="Motif (ex : oubliée dans la G50, sera déclarée le mois prochain)" maxLength={300} value={unmarkReason} onChange={(e) => setUnmarkReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setUnmarkReason(null)}>Annuler</Button>
              <Button size="sm" variant="destructive" onClick={submit} disabled={sending || unmarkReason.trim().length < 3}>Confirmer le retrait</Button>
            </div>
          </div>
        )}
        <DialogFooter className="items-center gap-2">
          {tab === 'pending' && (
            <span className="me-auto flex items-center gap-2 text-sm">Déclaration de <Input type="month" className="w-44" value={month} max={data?.currentMonth} onChange={(e) => setMonth(e.target.value)} /></span>
          )}
          <Button
            variant="ghost"
            title={tab === 'pending' ? 'Factures et avoirs émis dans le mois choisi, déclarés ou non' : 'Pièces déclarées dans ce mois'}
            disabled={!(tab === 'pending' ? month : viewMonth)}
            onClick={() => {
              const m = tab === 'pending' ? month : viewMonth
              const by = tab === 'pending' ? 'issue' : 'declared'
              downloadFile(`${API}/declarations/export?month=${m}&by=${by}`, `journal-ventes-${m}${by === 'declared' ? '-declarees' : ''}.xlsx`)
            }}
          >
            <Download /> Journal des ventes (Excel)
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fermer</Button>
          {tab === 'pending' ? (
            <Button onClick={submit} disabled={sending || !chosen.length || !month || tooLate}>Marquer déclarées en {frMonth(month)}</Button>
          ) : (
            isAdmin && <Button variant="outline" onClick={() => setUnmarkReason('')} disabled={sending || !chosen.length}>Retirer la mention</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MonthRows({ m, rows, picked, onToggle, onToggleMonth }) {
  const all = rows.every((r) => picked.has(keyOf(r)))
  return (
    <>
      <tr className="bg-muted/40 font-medium">
        <td className="ps-3"><input type="checkbox" aria-label={`Tout le mois ${frMonth(m.month)}`} checked={all} onChange={() => onToggleMonth(m.month)} /></td>
        <td colSpan={3}>Émises en {frMonth(m.month)} <span className="text-xs font-normal text-muted-foreground">({m.count} pièce{m.count > 1 ? 's' : ''})</span></td>
        <td className="text-end whitespace-nowrap">{formatDA(m.ht)}</td>
        <td className="text-end whitespace-nowrap">{formatDA(m.tva)}</td>
        <td className="pe-3 text-end whitespace-nowrap">{formatDA(m.ttc)}</td>
      </tr>
      {rows.map((r) => (
        <tr key={keyOf(r)} className="cursor-pointer" onClick={() => onToggle(r)}>
          <td className="ps-3"><input type="checkbox" aria-label={`Choisir ${r.number}`} checked={picked.has(keyOf(r))} onChange={() => onToggle(r)} onClick={(e) => e.stopPropagation()} /></td>
          <td className="whitespace-nowrap">
            {r.number}
            <span className="block text-xs text-muted-foreground">{r.kind === 'creditNote' ? 'Avoir' : r.cancelled ? 'Facture (annulée par avoir)' : 'Facture'}</span>
          </td>
          <td>{r.client}</td>
          <td className="px-3 whitespace-nowrap">{formatDate(r.issuedAt)}</td>
          <td className="text-end whitespace-nowrap">{formatDA(r.ht)}</td>
          <td className="text-end whitespace-nowrap">{formatDA(r.tva)}</td>
          <td className="pe-3 text-end whitespace-nowrap">{formatDA(r.ttc)}</td>
        </tr>
      ))}
    </>
  )
}
