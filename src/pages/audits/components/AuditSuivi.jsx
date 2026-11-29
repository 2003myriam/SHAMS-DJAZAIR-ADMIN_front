import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AUDIT_STATUS } from '../auditLabels'

// valeur du Select quand personne n'est assigné (Radix n'accepte pas "")
const NONE = 'none'

// Valeurs du formulaire à partir d'une demande d'audit
const toForm = (audit) => ({
    status: audit?.status || 'nouveau',
    // assignedTo peut être un objet (populate) ou un simple id
    assignedTo: audit?.assignedTo?._id || audit?.assignedTo || NONE,
    // input date : "YYYY-MM-DD"
    scheduledDate: audit?.scheduledDate ? String(audit.scheduledDate).slice(0, 10) : '',
    internalNotes: audit?.internalNotes || '',
})

const employeeName = (e) => `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.email

/**
 * Bloc "Suivi de la demande" (champs admin) : PATCH /audit-requests/:id
 * N'envoie que les champs modifiés ; un champ vidé est envoyé à null.
 */
function AuditSuivi({ audit, employees, onUpdated }) {
    const [form, setForm] = useState(() => toForm(audit))
    const [saving, setSaving] = useState(false)

    // nouvelle demande ouverte -> on repart de ses valeurs
    useEffect(() => {
        setForm(toForm(audit))
    }, [audit?._id])

    const initial = toForm(audit)
    const changedKeys = Object.keys(form).filter((key) => form[key] !== initial[key])
    const hasChanges = changedKeys.length > 0

    const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }))

    // la personne assignée doit apparaître même si la liste des employés n'est pas accessible
    const options = [...employees]
    if (audit?.assignedTo?._id && !options.some((e) => e._id === audit.assignedTo._id)) {
        options.push(audit.assignedTo)
    }

    const handleSave = async () => {
        // payload : seulement les champs modifiés, champs vides -> null
        const payload = {}
        changedKeys.forEach((key) => {
            const value = form[key]
            if (key === 'assignedTo') payload.assignedTo = value === NONE ? null : value
            else if (key === 'status') payload.status = value
            else payload[key] = value.trim?.() === '' ? null : value
        })

        setSaving(true)
        try {
            const token = localStorage.getItem('token')
            const response = await axios.patch(
                `${import.meta.env.VITE_API_URL}/audit-requests/${audit._id}`,
                payload,
                { headers: { Authorization: `Bearer ${token}` } }
            )
            const updated = response.data.data
            onUpdated?.(updated)
            setForm(toForm(updated))
            toast.success('Suivi de la demande mis à jour.')
        } catch (error) {
            toast.error(error.response?.data?.message || 'Impossible de modifier la demande.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="audit-suivi">
            <div className="audit-suivi__grid">
                {/* Statut */}
                <div className="audit-suivi__field">
                    <label htmlFor="audit-status">Statut</label>
                    <Select value={form.status} onValueChange={(v) => setField('status', v)}>
                        <SelectTrigger id="audit-status" className="audit-suivi__control">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {Object.entries(AUDIT_STATUS).map(([value, label]) => (
                                <SelectItem key={value} value={value}>
                                    <span className={`audit-status__dot audit-status--${value}`} />{label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Assigné à */}
                <div className="audit-suivi__field">
                    <label htmlFor="audit-assigned">Assigné à</label>
                    <Select value={form.assignedTo} onValueChange={(v) => setField('assignedTo', v)}>
                        <SelectTrigger id="audit-assigned" className="audit-suivi__control">
                            <SelectValue placeholder="Personne" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NONE}>
                                <span className="text-muted-foreground">Non assigné</span>
                            </SelectItem>
                            {options.map((e) => (
                                <SelectItem key={e._id} value={e._id}>{employeeName(e)}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Date d'audit */}
                <div className="audit-suivi__field">
                    <label htmlFor="audit-date">Date de l'audit</label>
                    <Input
                        id="audit-date"
                        type="date"
                        value={form.scheduledDate}
                        onChange={(e) => setField('scheduledDate', e.target.value)}
                        className="audit-suivi__control devis__date-input"
                    />
                </div>
            </div>

            {/* Notes internes */}
            <div className="audit-suivi__field">
                <label htmlFor="audit-notes">
                    Notes internes <span className="audit-suivi__hint">— jamais visibles par le client</span>
                </label>
                <Textarea
                    id="audit-notes"
                    rows={3}
                    value={form.internalNotes}
                    onChange={(e) => setField('internalNotes', e.target.value)}
                    placeholder="Ex : client rappelé le 12/11, site accessible le matin uniquement…"
                    className="audit-suivi__notes"
                />
            </div>

            {/* Actions */}
            <div className="audit-suivi__actions">
                {hasChanges && (
                    <Button variant="ghost" size="sm" onClick={() => setForm(initial)} disabled={saving}>
                        Annuler
                    </Button>
                )}
                <Button size="sm" onClick={handleSave} disabled={!hasChanges || saving}>
                    {saving && <Loader2 className="animate-spin" />}
                    Enregistrer
                </Button>
            </div>
        </div>
    )
}

export default AuditSuivi
