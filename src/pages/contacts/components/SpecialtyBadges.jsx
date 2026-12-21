// Activité / spécialités d'un fournisseur, sous-traitant ou adresse utile : une étiquette par valeur.
import { Badge } from '@/components/ui/badge'

export function SpecialtyBadges({ list }) {
  if (!list?.length) return '-'
  return (
    <div className="flex flex-wrap gap-1">
      {list.map((sp) => (
        <Badge key={sp} variant="secondary">{sp}</Badge>
      ))}
    </div>
  )
}
