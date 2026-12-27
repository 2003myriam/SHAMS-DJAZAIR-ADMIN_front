// Bloc D : ingénieur responsable. Un seul ingénieur : c'est lui (rien à choisir).
// Deux ou plus : il faut en désigner un ; lui seul saisit les dépenses de mission et émet le service fait.
import { Label } from '@/components/ui/label'
import { personName } from '../interventions'

// responsable valide pour la sélection ('' si à choisir)
export const responsibleFor = (selectedIds, current) => (selectedIds.length === 1 ? selectedIds[0] : selectedIds.includes(current) ? current : '')

export function ResponsiblePicker({ engineers, selectedIds, value, onChange }) {
  if (selectedIds.length < 2) return null
  const team = engineers.filter((u) => selectedIds.includes(u._id))
  return (
    <div className="produit-sheet__field">
      <Label htmlFor="int-responsible">Ingénieur responsable</Label>
      <select id="int-responsible" className="h-9 rounded-md border bg-transparent px-3 text-sm" value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">— Choisir le responsable —</option>
        {team.map((u) => <option key={u._id} value={u._id}>{personName(u)}</option>)}
      </select>
      <p className="intervention-hint">Lui seul saisit les dépenses de mission et émet le service fait.</p>
    </div>
  )
}
