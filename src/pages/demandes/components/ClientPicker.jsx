// Choix du client (partagé par « Nouvelle demande » et « Planifier une intervention ») :
// - recherche par téléphone, nom, email ou entreprise
// - client choisi : résumé + « Changer »
// - depuis une entreprise : ses contacts proposés en premier
// - « Créer le client » : formulaire pré-rempli avec ce qui a été tapé
import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Building2, Mail, Phone, SearchIcon, UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { CommercialClientSheet } from '../../clients-commerciaux/components/CommercialClientSheet'
import { API, authHeaders } from '../pipeline'
import { useDebounced } from '../useDebounced'

// carte résumé d'un client (résultat de recherche ou client choisi)
export function ClientSummary({ client }) {
  return (
    <div className="demande-client__body">
      <span className="client__avatar">{(client.fullName?.[0] || '').toUpperCase()}</span>
      <div className="min-w-0">
        <div className="demande-client__name">
          {client.fullName}
          <Badge variant={client.status === 'client' ? 'secondary' : 'outline'}>
            {client.status === 'client' ? 'Client' : 'Prospect'}
          </Badge>
        </div>
        <div className="demande-client__meta">
          {client.companyId?.name && <span><Building2 />{client.companyId.name}</span>}
          {client.phone && <span><Phone />{client.phone}</span>}
          {client.email && <span><Mail />{client.email}</span>}
        </div>
      </div>
    </div>
  )
}

// client           : client choisi (ou null)
// onChange(client) : choix / changement (null = « Changer »)
// company, companyContacts : ouverture depuis la fiche d'une entreprise (facultatif)
// companyQuestion  : texte au-dessus des contacts de l'entreprise
// sheetOpen / onSheetOpenChange : le parent peut ouvrir la création (ex : entreprise sans contact)
// prefill : valeurs de départ du formulaire de création (ex : le contact d'une demande d'audit)
export function ClientPicker({
  client,
  onChange,
  company = null,
  companyContacts = [],
  companyQuestion,
  sheetOpen,
  onSheetOpenChange,
  prefill = null,
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  // dernière recherche terminée : tant qu'elle diffère de la saisie, on affiche "Recherche..."
  const [lastSearched, setLastSearched] = useState('')
  const debouncedQuery = useDebounced(query)

  // création : contrôlée par le parent s'il le souhaite, sinon ici
  const [ownSheetOpen, setOwnSheetOpen] = useState(false)
  const isSheetOpen = sheetOpen ?? ownSheetOpen
  const setSheetOpen = onSheetOpenChange ?? setOwnSheetOpen

  useEffect(() => {
    const q = debouncedQuery.trim()
    if (q.length < 2) return // les résultats ne sont pas affichés sous 2 caractères
    let cancelled = false
    axios
      .get(`${API}/commercial-clients/search`, { params: { q }, headers: authHeaders() })
      .then((res) => !cancelled && setResults(res.data.data || []))
      .catch(() => {
        if (cancelled) return
        setResults([])
        toast.error('Impossible de chercher les clients.')
      })
      .finally(() => !cancelled && setLastSearched(q))
    return () => {
      cancelled = true
    }
  }, [debouncedQuery])
  const searching = query.trim() !== lastSearched

  // pré-remplir le formulaire de création avec ce qui a été tapé (+ l'entreprise si on vient de sa fiche)
  const newClientValues = useMemo(() => {
    const q = query.trim()
    const values = { ...(prefill || {}), ...(company ? { companyId: company._id } : {}) }
    if (!q) return values
    if (q.includes('@')) return { ...values, email: q }
    if (q.replace(/\D/g, '').length >= 6) return { ...values, phone: q }
    return { ...values, fullName: q }
  }, [isSheetOpen]) // eslint-disable-line react-hooks/exhaustive-deps -- figé à l'ouverture

  // client créé : on recharge sa fiche (avec l'entreprise) et on le sélectionne
  const handleCreated = async (created) => {
    try {
      const res = await axios.get(`${API}/commercial-clients/${created._id}`, { headers: authHeaders() })
      onChange(res.data.data)
    } catch {
      onChange(created)
    }
  }

  return (
    <>
      {client ? (
        <div className="demande-client demande-client--selected">
          <ClientSummary client={client} />
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            Changer
          </Button>
        </div>
      ) : (
        <>
          {company && companyContacts.length > 1 && (
            <div className="grid gap-1">
              <p className="demande-results__hint">{companyQuestion || `Quel contact chez ${company.name} ?`}</p>
              <div className="demande-results">
                {companyContacts.map((c) => (
                  <button type="button" key={c._id} className="demande-client demande-client--option" onClick={() => onChange(c)}>
                    <ClientSummary client={c} />
                  </button>
                ))}
              </div>
              <p className="demande-results__hint">ou cherchez une autre personne :</p>
            </div>
          )}
          <div className="produits__search demande-search">
            <SearchIcon className="produits__search-icon" />
            <Input
              autoFocus
              placeholder="Téléphone, nom, email ou entreprise du client..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="produits__search-input"
            />
            {query && (
              <button type="button" className="produits__search-clear" onClick={() => setQuery('')} aria-label="Effacer">
                <X />
              </button>
            )}
          </div>

          {query.trim().length >= 2 && (
            <div className="demande-results">
              {searching && <p className="demande-results__hint">Recherche...</p>}
              {!searching && results.length === 0 && (
                <p className="demande-results__hint">Aucun client trouvé pour « {query.trim()} ».</p>
              )}
              {!searching && results.map((c) => (
                <button type="button" key={c._id} className="demande-client demande-client--option" onClick={() => onChange(c)}>
                  <ClientSummary client={c} />
                </button>
              ))}
            </div>
          )}

          <div className="demande-newclient">
            <span>{query.trim().length >= 2 ? "Ce n'est aucun de ces clients ?" : 'Nouveau client ?'}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setSheetOpen(true)}>
              <UserPlus />
              Créer le client
            </Button>
          </div>
        </>
      )}

      {/* un nouveau contact est un prospect par défaut */}
      <CommercialClientSheet
        open={isSheetOpen}
        onOpenChange={setSheetOpen}
        status="prospect"
        initialValues={newClientValues}
        onSave={handleCreated}
        // client déjà connu : on le choisit au lieu d'en créer un deuxième
        onUseExisting={handleCreated}
      />
    </>
  )
}
