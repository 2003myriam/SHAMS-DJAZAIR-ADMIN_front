// Fenêtre pour changer l'étape d'une demande (avec une note facultative, et un motif si "Perdu").
// stages : étapes proposées (toutes par défaut, ou seulement celles d'une colonne après un glisser-déposer)
import { useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { API, authHeaders, LOST_REASONS, STAGES, STAGE_LABELS } from '../pipeline'

export function ChangeStageDialog({ open, onOpenChange, demande, stages, initialStage, onChanged }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* le contenu est recréé à chaque ouverture : le formulaire repart de zéro */}
        {demande && (
          <StageForm
            demande={demande}
            stages={stages}
            initialStage={initialStage}
            onCancel={() => onOpenChange(false)}
            onChanged={(updated) => {
              onChanged?.(updated)
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function StageForm({ demande, stages, initialStage, onCancel, onChanged }) {
  const options = (stages || STAGES.map((s) => s.key)).filter((s) => s !== demande.stage)
  const [stage, setStage] = useState(initialStage && initialStage !== demande.stage ? initialStage : options[0] || '')
  const [note, setNote] = useState('')
  const [lostReason, setLostReason] = useState('')
  const [lostDetail, setLostDetail] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!stage) return
    if (stage === 'perdu' && !lostReason) return toast.error('Indiquez le motif de la perte.')
    setSaving(true)
    try {
      const res = await axios.patch(
        `${API}/demandes/${demande._id}/stage`,
        { stage, note, lostReason: stage === 'perdu' ? lostReason : undefined, lostDetail },
        { headers: authHeaders() }
      )
      toast.success(res.data.message)
      onChanged(res.data.data)
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible de changer l'étape.")
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Changer l'étape — {demande.number}</DialogTitle>
        <DialogDescription>Étape actuelle : {STAGE_LABELS[demande.stage]}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label>Nouvelle étape</Label>
        <Select value={stage} onValueChange={setStage}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Choisir une étape" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {options.map((s) => (
                <SelectItem key={s} value={s}>{STAGE_LABELS[s]}</SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {stage === 'perdu' && (
        <>
          <div className="grid gap-2">
            <Label>Motif</Label>
            <Select value={lostReason} onValueChange={setLostReason}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Pourquoi la demande est perdue ?" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {Object.entries(LOST_REASONS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="lostDetail">Précision</Label>
            <Input id="lostDetail" placeholder="Facultatif" value={lostDetail} onChange={(e) => setLostDetail(e.target.value)} />
          </div>
        </>
      )}

      {stage === 'bon_commande' && demande.clientId?.status === 'prospect' && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          Le prospect {demande.clientId.fullName} deviendra client.
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor="stageNote">Note</Label>
        <Textarea id="stageNote" placeholder="Facultatif : ex. devis n°123 envoyé par email" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>
        <Button type="submit" disabled={saving || !stage}>{saving ? 'Enregistrement...' : 'Valider'}</Button>
      </DialogFooter>
    </form>
  )
}
