// Recherche rapide (Ctrl+K) :
// - les DONNÉES : clients, entreprises, demandes (DEM-…), interventions (INT-…) par nom, email, téléphone ou numéro
// - les pages du menu (seulement celles autorisées pour le rôle) et le thème
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { ArrowRight, Building2, FileText, Laptop, Moon, Sun, User, Wrench } from 'lucide-react'
import { useSearch } from '@/context/search-provider'
import { useTheme } from '@/context/theme-provider'
import { useAuthStore } from '@/stores/auth-store'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { MENU_ITEMS, MENU_ITEMS2, canSeeItem, sectionVisible } from '@/layouts/data/sidebar-data'
import { ScrollArea } from '@/components/ui/scroll-area'

const EMPTY = { clients: [], companies: [], demandes: [], interventions: [] }
const day = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function CommandMenu() {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { open, setOpen } = useSearch()
  const role = useAuthStore((s) => s.auth.user?.role)

  // ===== recherche dans les données (après 300 ms sans frappe) =====
  const [query, setQuery] = useState('')
  const [results, setResults] = useState({ q: '', data: EMPTY })
  const q = query.trim()
  useEffect(() => {
    if (!open || q.length < 2) return
    const timer = setTimeout(() => {
      axios.get(`${import.meta.env.VITE_API_URL}/search`, {
        params: { q },
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
        .then((res) => setResults({ q, data: res.data.data || EMPTY }))
        .catch(() => setResults({ q, data: EMPTY }))
    }, 300)
    return () => clearTimeout(timer)
  }, [q, open])
  const data = results.q === q ? results.data : EMPTY
  const searching = q.length >= 2 && results.q !== q

  const runCommand = React.useCallback(
    (command) => {
      setOpen(false)
      setQuery('')
      command()
    },
    [setOpen]
  )

  // la recherche se fait côté serveur : on garde le texte tapé dans "value" pour que la liste ne les masque pas
  const item = (key, label, sub, Icon, path) => (
    <CommandItem key={key} value={`${q} ${label} ${sub || ''} ${key}`} onSelect={() => runCommand(() => navigate(path))}>
      <Icon className='text-muted-foreground' />
      <span className='flex min-w-0 flex-col'>
        <span className='truncate'>{label}</span>
        {sub && <span className='truncate text-xs text-muted-foreground'>{sub}</span>}
      </span>
    </CommandItem>
  )

  return (
    <CommandDialog modal open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery('') }}>
      <CommandInput placeholder='Client, entreprise, DEM-…, INT-…, téléphone, ou une page…' value={query} onValueChange={setQuery} />
      <CommandList>
        <ScrollArea type='hover' className='h-80 pe-1'>
          <CommandEmpty>{searching ? 'Recherche…' : 'Aucun résultat.'}</CommandEmpty>

          {data.clients.length > 0 && (
            <CommandGroup heading='Clients'>
              {data.clients.map((c) => item(c._id, c.fullName, [c.companyId?.name, c.phone || c.email].filter(Boolean).join(' · '), User, `/clients-commerciaux/${c._id}`))}
            </CommandGroup>
          )}
          {data.companies.length > 0 && (
            <CommandGroup heading='Entreprises'>
              {data.companies.map((c) => item(c._id, c.name, '', Building2, `/entreprises/${c._id}`))}
            </CommandGroup>
          )}
          {data.demandes.length > 0 && (
            <CommandGroup heading='Demandes'>
              {data.demandes.map((d) => item(d._id, d.number, [d.clientId?.fullName || d.contact?.name || d.contact?.email, day(d.createdAt)].filter(Boolean).join(' · '), FileText, `/demandes/${d._id}`))}
            </CommandGroup>
          )}
          {data.interventions.length > 0 && (
            <CommandGroup heading='Interventions'>
              {data.interventions.map((i) => item(i._id, i.number, [i.clientId?.fullName, day(i.start)].filter(Boolean).join(' · '), Wrench, `/interventions/${i._id}`))}
            </CommandGroup>
          )}

          {MENU_ITEMS.map((group) => {
            const items = sectionVisible(group.key, role) ? MENU_ITEMS2.filter((it) => it.parent === group.key && canSeeItem(it, role)) : []
            if (!items.length) return null
            return (
              <CommandGroup key={group.key} heading={group.label}>
                {items.map((it) => (
                  <CommandItem
                    key={it.key}
                    value={`${group.label}-${it.label}`}
                    onSelect={() => {
                      runCommand(() => navigate(it.path))
                    }}
                  >
                    <div className='flex size-4 items-center justify-center'>
                      <ArrowRight className='size-2 text-muted-foreground/80' />
                    </div>
                    {it.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )
          })}
          <CommandSeparator />
          <CommandGroup heading='Thème'>
            <CommandItem onSelect={() => runCommand(() => setTheme('light'))}>
              <Sun /> <span>Clair</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('dark'))}>
              <Moon className='scale-90' />
              <span>Sombre</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('system'))}>
              <Laptop />
              <span>Système</span>
            </CommandItem>
          </CommandGroup>
        </ScrollArea>
      </CommandList>
    </CommandDialog>
  )
}
