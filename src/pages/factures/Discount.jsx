// Bloc E : remise d'une facture — sur le HT, avant TVA ; par ligne OU globale (une seule des deux).
// Au-delà de la remise maximale fixée par l'admin, seul l'admin peut émettre (le serveur refuse sinon).
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDA, formatRate } from '@/lib/money'
import { DISCOUNT_LABELS } from './discountRules'

export function DiscountFields({ mode, setMode, globalRate, setGlobalRate, max, canExceed, over }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="disc-mode">Remise (sur le HT, avant TVA)</Label>
      <div className="flex flex-wrap items-center gap-2">
        <select id="disc-mode" className="h-9 rounded-md border bg-transparent px-3 text-sm" value={mode} onChange={(e) => setMode(e.target.value)}>
          {Object.entries(DISCOUNT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {mode === 'globale' && (
          <span className="flex items-center gap-1"><Input id="disc-rate" aria-label="Taux de remise" className="w-20" inputMode="decimal" value={globalRate} onChange={(e) => setGlobalRate(e.target.value)} /> %</span>
        )}
      </div>
      <span className={`text-xs ${over ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>
        Maximum autorisé : {formatRate(max)}{canExceed ? ' (vous pouvez le dépasser : administrateur)' : ''}
      </span>
    </div>
  )
}

// lignes de totaux avec remise (formulaires et détail de facture)
export function DiscountTotals({ t, discount, vatRateBp }) {
  const has = discount && discount.mode !== 'none' && t.discount > 0
  return (
    <>
      {has ? (
        <>
          <dt>Total HT brut</dt><dd>{formatDA(t.grossHt)} DA</dd>
          <dt>{discount.mode === 'globale' ? `Remise ${formatRate(discount.rateBp)}` : 'Remises sur lignes'}</dt><dd>- {formatDA(t.discount)} DA</dd>
          <dt>Total HT net</dt><dd>{formatDA(t.ht)} DA</dd>
        </>
      ) : (
        <><dt>Total HT</dt><dd>{formatDA(t.ht)} DA</dd></>
      )}
      <dt>TVA {formatRate(vatRateBp)}</dt><dd>{formatDA(t.tva)} DA</dd>
      <dt>Total TTC</dt><dd>{formatDA(t.ttc)} DA</dd>
      {t.stamp > 0 && <><dt>Droit de timbre</dt><dd>{formatDA(t.stamp)} DA</dd></>}
    </>
  )
}
