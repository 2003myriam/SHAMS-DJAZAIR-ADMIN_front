// Demande du site pas encore rattachée à un client :
// - coordonnées saisies sur le site
// - clients qui ressemblent (même email, même téléphone, même nom) -> "Rattacher"
// - recherche libre d'un autre client
// - ou création du client (pré-rempli avec les coordonnées du site, provenance "Site web")
import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { Building2, Link2, Mail, Phone, SearchIcon, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { usePermission } from '@/hooks/usePermission'
import { CommercialClientSheet } from '../../clients-commerciaux/components/CommercialClientSheet'
import { API, authHeaders } from '../pipeline'
import { useDebounced } from '../useDebounced'

const searchClients = (q) =>
  axios
    .get(`${API}/commercial-clients/search`, { params: { q }, headers: authHeaders() })
    .then((res) => res.data.data || [])
    .catch(() => [])

// un client proposé, avec le bouton "Rattacher" (affiché seulement à ceux qui peuvent modifier)
function ClientOption({ client, onLink }) {
  return (
    <div className="demande-client demande-client--selected">
      <div className="demande-client__body">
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
      <Button size="sm" variant="outline" onClick={() => onLink(client._id)}>
        <Link2 />
        Rattacher
      </Button>
    </div>
  )
}

export function LinkClientCard({ demande, canUpdate, onLink }) {
  const canCreateClient = usePermission('customers', 'create')
  const contact = demande.contact || {}

  // suggestions automatiques : email, téléphone, nom (sans doublon)
  const [suggestions, setSuggestions] = useState([])
  useEffect(() => {
    const terms = [contact.email, contact.phone, contact.name].filter((t) => t && t.trim().length >= 2)
    Promise.all(terms.map(searchClients)).then((lists) => {
      const unique = new Map()
      lists.flat().forEach((c) => unique.set(c._id, c))
      setSuggestions([...unique.values()].slice(0, 5))
    })
  }, [contact.email, contact.phone, contact.name])

  // recherche libre
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounced(query)
  const [results, setResults] = useState({ q: '', list: [] })
  useEffect(() => {
    const q = debouncedQuery.trim()
    if (q.length < 2) return
    searchClients(q).then((list) => setResults({ q, list }))
  }, [debouncedQuery])
  const shownResults = query.trim().length >= 2 && results.q === debouncedQuery.trim() ? results.list : []

  // entreprise saisie sur le site : pré-sélectionnée si elle existe déjà
  const [companyId, setCompanyId] = useState('')
  useEffect(() => {
    const name = contact.company?.trim()
    if (!name) return
    axios
      .get(`${API}/companies`, { params: { search: name, limit: 20 }, headers: authHeaders() })
      .then((res) => {
        const same = (res.data.data || []).find((c) => c.name?.trim().toLowerCase() === name.toLowerCase())
        if (same) setCompanyId(same._id)
      })
      .catch(() => {})
  }, [contact.company])

  const [sheetOpen, setSheetOpen] = useState(false)
  const initialValues = useMemo(
    () => ({
      fullName: contact.name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      source: 'site_web',
      ...(companyId && { companyId }),
    }),
    [contact.name, contact.email, contact.phone, companyId]
  )

  return (
    <section className="demande-card">
      <h2 className="demande-card__title">Client</h2>
      <span className="demande-unlinked">client à rattacher</span>

      {/* coordonnées saisies sur le site */}
      <div className="grid gap-2 text-sm">
        {contact.name && <div className="font-medium">{contact.name}</div>}
        {contact.company && <div className="demande-contact"><Building2 />{contact.company}</div>}
        {contact.phone && <a className="demande-contact" href={`tel:${contact.phone}`}><Phone />{contact.phone}</a>}
        {contact.email && <a className="demande-contact" href={`mailto:${contact.email}`}><Mail />{contact.email}</a>}
      </div>

      {canUpdate && (
        <div className="grid gap-3 border-t pt-3">
          {suggestions.length > 0 ? (
            <div className="grid gap-1">
              <p className="demande-link__hint">Déjà connu ? Clients qui ressemblent :</p>
              {suggestions.map((c) => <ClientOption key={c._id} client={c} onLink={onLink} />)}
            </div>
          ) : (
            <p className="demande-link__hint">Aucun client connu avec ces coordonnées.</p>
          )}

          <div className="produits__search demande-search">
            <SearchIcon className="produits__search-icon" />
            <Input
              placeholder="Chercher un autre client..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="produits__search-input"
            />
          </div>
          {shownResults.length > 0 && (
            <div className="grid gap-1">
              {shownResults.map((c) => <ClientOption key={c._id} client={c} onLink={onLink} />)}
            </div>
          )}
          {query.trim().length >= 2 && results.q === debouncedQuery.trim() && shownResults.length === 0 && (
            <p className="demande-link__hint">Aucun client trouvé.</p>
          )}

          {canCreateClient && (
            <Button variant="outline" onClick={() => setSheetOpen(true)}>
              <UserPlus />
              Nouveau client (coordonnées pré-remplies)
            </Button>
          )}
        </div>
      )}

      <CommercialClientSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        status="prospect"
        initialValues={initialValues}
        onSave={(created) => created?._id && onLink(created._id)}
        // client déjà connu : on rattache la demande à lui
        onUseExisting={(existing) => existing?._id && onLink(existing._id)}
      />
    </section>
  )
}
