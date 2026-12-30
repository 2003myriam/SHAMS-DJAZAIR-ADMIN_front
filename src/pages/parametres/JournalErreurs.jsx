// Journal des erreurs (/parametres/erreurs) — admin : qui, quelle page, quel document, quand.
// Une ligne ouverte montre le détail technique à transmettre au développeur. Effacé après 90 jours.
import { Fragment, useCallback, useEffect, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { ROLE_LABELS, api, fullName, run } from '../rh/hrCommon'
import { useDebounced } from '../demandes/useDebounced'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const STATES = { open: 'À traiter', resolved: 'Corrigées', all: 'Toutes' }
const when = (d) => new Date(d).toLocaleString('fr-FR', { timeZone: 'Africa/Algiers', dateStyle: 'short', timeStyle: 'short' })
const who = (e) => fullName(e.userId) || (e.role ? 'Compte supprimé' : 'Visiteur / système')
const documentLabel = (e) => (e.document ? `${e.document.kind} ${e.document.number || '(introuvable)'}` : '—')
const asText = (e) => [
  `${e.reference} — ${e.label}`, `Quand : ${when(e.at)}`, `Qui : ${who(e)}${e.role ? ` (${ROLE_LABELS[e.role] || e.role})` : ''}`,
  `Page : ${e.page || '—'}`, `Document : ${documentLabel(e)}`, `Appel : ${[e.method, e.path, e.status].filter(Boolean).join(' ') || '—'}`,
  '', e.stack || e.message,
].join('\n')

export default function JournalErreurs() {
  const [state, setState] = useState('open')
  const [text, setText] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [opened, setOpened] = useState(null)
  const search = useDebounced(text)
  const load = useCallback(() => {
    run(() => api.get(`/error-logs?state=${state}&page=${page}&search=${encodeURIComponent(search)}`)).then((r) => { if (r) setResult(r.data) })
  }, [state, page, search])
  useEffect(() => { load() }, [load])
  const resolve = async (e, resolved) => { if (await run(() => api.send('patch', `/error-logs/${e._id}`, { resolved }))) load() }
  const copy = (e) => navigator.clipboard.writeText(asText(e)).then(() => toast.success('Détail copié'), () => toast.error('Copie impossible.'))
  const list = result?.data
  const pages = result?.pagination.totalPages || 1

  return (
    <>
      <Header />
      <Main>
        <div className="produits__header">
          <div>
            <h1 className="produits__title">Journal des erreurs</h1>
            <p className="produits__subtitle">Erreurs imprévues du serveur et pages bloquées. Un utilisateur vous donne une référence ERR-… : cherchez-la ici.</p>
          </div>
        </div>
        <div className="invoice-filters mb-4">
          {Object.entries(STATES).map(([k, l]) => (
            <Button key={k} size="sm" variant={state === k ? 'default' : 'outline'} onClick={() => { setState(k); setPage(1) }}>
              {l}{k === 'open' && result ? ` (${result.open})` : ''}
            </Button>
          ))}
          <Input className="ms-auto w-72" placeholder="ERR-…, n° de document, page..." aria-label="Rechercher une erreur" value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} />
        </div>
        {!list ? <p className="text-sm text-muted-foreground">Chargement...</p> : list.length === 0 ? <p className="produits__empty">Aucune erreur.</p> : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="demande-lines money-table">
              <thead><tr><th className="ps-3">Référence</th><th>Quand</th><th>Qui</th><th>Page</th><th>Document</th><th>Problème</th><th className="pe-3 text-end"></th></tr></thead>
              <tbody>{list.map((e) => {
                const isOpen = opened === e._id
                return (
                  <Fragment key={e._id}>
                    <tr>
                      <td className="ps-3 whitespace-nowrap font-medium">
                        <button type="button" className="flex items-center gap-1" aria-expanded={isOpen} onClick={() => setOpened(isOpen ? null : e._id)}>
                          {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}{e.reference}
                        </button>
                      </td>
                      <td className="whitespace-nowrap">{when(e.at)}</td>
                      <td>{who(e)}{e.role && <span className="block text-xs text-muted-foreground">{ROLE_LABELS[e.role] || e.role}</span>}</td>
                      <td>{e.page || '—'}</td>
                      <td>{documentLabel(e)}</td>
                      <td>{e.label}<span className="block text-xs text-muted-foreground">{e.blocking ? 'Action échouée' : "Action réussie, une suite a échoué"}</span></td>
                      <td className="pe-3 text-end">
                        {e.resolvedAt
                          ? <Button size="sm" variant="ghost" onClick={() => resolve(e, false)}><RotateCcw /> Rouvrir</Button>
                          : <Button size="sm" variant="outline" onClick={() => resolve(e, true)}><Check /> Corrigée</Button>}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={7} className="px-3 pb-3">
                          <div className="mb-2 flex justify-end"><Button size="sm" variant="outline" onClick={() => copy(e)}><Copy /> Copier pour le développeur</Button></div>
                          <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap break-words">{asText(e)}</pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}</tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</Button>
            Page {page} / {pages}
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant</Button>
          </div>
        )}
      </Main>
    </>
  )
}
