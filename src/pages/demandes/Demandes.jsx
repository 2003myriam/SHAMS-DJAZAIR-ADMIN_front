// Pipeline des demandes : vue calme par défaut
// - "Mes demandes" d'abord (l'admin / le responsable commercial peut voir toute l'équipe)
// - les demandes terminées (Livré / Clôturé, Perdu) sont dans l'onglet Archives
// - 4 colonnes (grandes phases) au lieu de 10 étapes
// - "À faire aujourd'hui" : seulement les prochaines actions prévues pour aujourd'hui (ou passées)
// - "Demandes du site à prendre en charge" : demandes du formulaire du site sans responsable (bouton "Je m'en occupe")
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { ArrowRightLeft, CalendarClock, Columns3, Globe, List, Archive, Plus, SearchIcon, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import Pagination from '@mui/material/Pagination'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { useAuthStore } from '@/stores/auth-store'
import {
  API, authHeaders, CLOSED_STAGES, LOST_REASONS, PHASES, STAGES, STAGE_LABELS,
  canAssignDemandes, clientName, companyName, formatDate, isDueToday, timeAgo,
} from './pipeline'
import { useDebounced } from './useDebounced'
import { LateBadge, OriginBadge, StageBadge, StaleDot } from './components/StageBadge'
import { ChangeStageDialog } from './components/ChangeStageDialog'
import '../products/Produits.css'
import '@/styles/list-page.css'
import '../clients/Clients.css'
import './Demandes.css'

const ALL = 'all'
// rôles qui peuvent voir les demandes de toute l'équipe
const TEAM_VIEW_ROLES = ['admin', 'sales_manager']
const VIEW_KEY = 'demandes:view'

function Demandes() {
  const navigate = useNavigate()
  const canCreate = usePermission('devis', 'create')
  const canUpdate = usePermission('devis', 'update')
  const role = useAuthStore((s) => s.auth.user?.role)
  const canSeeTeam = TEAM_VIEW_ROLES.includes(role)
  // « Je m'en occupe » / attribuer : admin et responsable commercial seulement
  const canAssign = canAssignDemandes(role)

  // ==========================================
  // Affichage : colonnes / liste / archives, mes demandes / équipe, recherche
  // ==========================================
  const [view, setView] = useState(() => localStorage.getItem(VIEW_KEY) || 'colonnes')
  const [scope, setScope] = useState('me')
  // ?search=... : arrivée depuis une notification ou un ancien lien /devis
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(() => searchParams.get('search') || '')
  const [stageFilter, setStageFilter] = useState(ALL)
  const debouncedSearch = useDebounced(search)

  const changeView = (v) => {
    setView(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  // ==========================================
  // Demandes en cours (colonnes + liste + "à faire aujourd'hui")
  // ==========================================
  const [active, setActive] = useState([])
  const [loaded, setLoaded] = useState(false)

  const getActive = async () => {
    try {
      const res = await axios.get(`${API}/demandes`, {
        params: {
          view: 'active',
          limit: 500,
          ...(scope === 'me' && { assignedTo: 'me' }),
          ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        },
        headers: authHeaders(),
      })
      setActive(res.data.data || [])
    } catch {
      toast.error('Impossible de récupérer les demandes.')
    } finally {
      setLoaded(true)
    }
  }

  // ==========================================
  // Archives (paginées)
  // ==========================================
  const [archives, setArchives] = useState([])
  const [archivePagination, setArchivePagination] = useState({ currentPage: 1, totalPages: 0 })

  const getArchives = async (page = 1) => {
    try {
      const res = await axios.get(`${API}/demandes`, {
        params: {
          view: 'archived',
          page,
          limit: 20,
          ...(scope === 'me' && { assignedTo: 'me' }),
          ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
        },
        headers: authHeaders(),
      })
      setArchives(res.data.data || [])
      setArchivePagination(res.data.pagination)
    } catch {
      toast.error('Impossible de récupérer les archives.')
    }
  }

  // ==========================================
  // Demandes du site sans responsable (tout le monde les voit, pour que personne ne les oublie)
  // ==========================================
  const [inbox, setInbox] = useState([])

  const getInbox = async () => {
    try {
      const res = await axios.get(`${API}/demandes`, {
        params: { view: 'active', assignedTo: 'unassigned', channel: 'site_web', limit: 50 },
        headers: authHeaders(),
      })
      // les plus anciennes d'abord : ce sont celles qui attendent depuis le plus longtemps
      setInbox((res.data.data || []).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)))
    } catch {
      setInbox([])
    }
  }

  // "Je m'en occupe" : la demande passe dans "Mes demandes"
  const takeCharge = async (demande) => {
    try {
      await axios.put(`${API}/demandes/${demande._id}`, { assignedTo: 'me' }, { headers: authHeaders() })
      toast.success(`${demande.number} est maintenant dans vos demandes`)
      getInbox()
      getActive()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Impossible de prendre la demande.')
    }
  }

  // chargement depuis le serveur (les setState ont lieu après la réponse, pas pendant l'effet)
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    if (view === 'archives') getArchives(1)
    else getActive()
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [view, scope, debouncedSearch]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    getInbox() // eslint-disable-line react-hooks/set-state-in-effect -- setState après la réponse du serveur
  }, [])

  // ==========================================
  // À faire aujourd'hui (mes demandes uniquement)
  // ==========================================
  const today = useMemo(
    () =>
      active
        .filter(isDueToday)
        .sort((a, b) => new Date(a.nextAction.date) - new Date(b.nextAction.date)),
    [active]
  )

  // ==========================================
  // Changement d'étape (glisser-déposer ou bouton)
  // ==========================================
  const [stageDialog, setStageDialog] = useState({ open: false, demande: null, stages: null, initialStage: null })
  const openStageDialog = (demande, stages = null) =>
    setStageDialog({ open: true, demande, stages, initialStage: stages?.[0] || null })

  // la demande modifiée remplace l'ancienne (ou disparaît si elle est terminée)
  const handleStageChanged = (updated) => {
    setActive((list) =>
      CLOSED_STAGES.includes(updated.stage)
        ? list.filter((d) => d._id !== updated._id)
        : list.map((d) => (d._id === updated._id ? { ...d, ...updated } : d))
    )
  }

  const listRows = stageFilter === ALL ? active : active.filter((d) => d.stage === stageFilter)

  // le pipeline est le suivi commercial : un ingénieur (lecture seule) travaille depuis ses interventions
  if (!canUpdate) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Le pipeline sert au suivi commercial des demandes. Vos missions sont dans les interventions.</p>
          <Button asChild variant="outline"><Link to="/interventions">Voir mes interventions</Link></Button>
        </Main>
      </>
    )
  }

  return (
    <>
      <Header />
      <Main>
        {/* Titre */}
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Pipeline des demandes</h1>
            <p className="produits__subtitle">
              {scope === 'me' ? 'Vos demandes en cours' : "Les demandes de l'équipe"} : devis et commandes du site, et demandes saisies par l'équipe.
            </p>
          </div>
          {canCreate && (
            <div className="produits__toolbar">
              <Button asChild>
                <Link to="/demandes/nouvelle">
                  <Plus />
                  Ajouter une demande
                </Link>
              </Button>
            </div>
          )}
        </div>

        {/* Barre : vue + périmètre + recherche */}
        <div className="pipeline-toolbar">
          <div className="pipeline-segment" role="tablist" aria-label="Affichage">
            <SegmentButton active={view === 'colonnes'} onClick={() => changeView('colonnes')} icon={Columns3}>Colonnes</SegmentButton>
            <SegmentButton active={view === 'liste'} onClick={() => changeView('liste')} icon={List}>Liste</SegmentButton>
            <SegmentButton active={view === 'archives'} onClick={() => changeView('archives')} icon={Archive}>Archives</SegmentButton>
          </div>

          {canSeeTeam && (
            <div className="pipeline-segment" role="tablist" aria-label="Périmètre">
              <SegmentButton active={scope === 'me'} onClick={() => setScope('me')}>Mes demandes</SegmentButton>
              <SegmentButton active={scope === 'team'} onClick={() => setScope('team')}>Toute l'équipe</SegmentButton>
            </div>
          )}

          <div className="produits__search pipeline-toolbar__search">
            <SearchIcon className="produits__search-icon" />
            <Input
              placeholder="N° de demande, client, téléphone, entreprise..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="produits__search-input"
            />
            {search && (
              <button type="button" className="produits__search-clear" onClick={() => setSearch('')} aria-label="Effacer">
                <X />
              </button>
            )}
          </div>
        </div>

        {/* À faire aujourd'hui : discret, seulement s'il y a quelque chose */}
        {view !== 'archives' && today.length > 0 && (
          <section className="pipeline-today">
            <h2 className="pipeline-today__title">
              <CalendarClock />
              À faire aujourd'hui
            </h2>
            <ul className="pipeline-today__list">
              {today.slice(0, 5).map((d) => (
                <li key={d._id}>
                  <Link to={`/demandes/${d._id}`} className="pipeline-today__item">
                    <span className="pipeline-today__action">{d.nextAction.label || 'Action prévue'}</span>
                    <span className="pipeline-today__meta">
                      {clientName(d)} · {d.number}
                      {new Date(d.nextAction.date) < new Date(new Date().toDateString()) && ` · prévu le ${formatDate(d.nextAction.date)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {today.length > 5 && <p className="pipeline-today__more">et {today.length - 5} autre(s) dans la liste</p>}
          </section>
        )}

        {/* Demandes du site à prendre en charge (admin / responsable commercial) : discret, seulement s'il y en a */}
        {canAssign && view !== 'archives' && inbox.length > 0 && (
          <section className="pipeline-today">
            <h2 className="pipeline-today__title">
              <Globe />
              Demandes du site à prendre en charge
            </h2>
            <ul className="pipeline-today__list">
              {inbox.slice(0, 5).map((d) => (
                <li key={d._id} className="pipeline-inbox__row">
                  <Link to={`/demandes/${d._id}`} className="pipeline-today__item">
                    <span className="pipeline-today__action">
                      {clientName(d)} <OriginBadge origin={d.origin} />
                      {companyName(d) && <span className="font-normal text-muted-foreground"> — {companyName(d)}</span>}
                    </span>
                    <span className="pipeline-today__meta">
                      {d.number} · reçue {timeAgo(d.createdAt)}
                      {!d.clientId && ' · client à rattacher'}
                    </span>
                  </Link>
                  {canAssign && (
                    <Button variant="outline" size="sm" onClick={() => takeCharge(d)}>
                      Je m'en occupe
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {inbox.length > 5 && <p className="pipeline-today__more">et {inbox.length - 5} autre(s)</p>}
          </section>
        )}

        {/* ================= COLONNES ================= */}
        {view === 'colonnes' && (
          <div className="pipeline-board">
            {PHASES.map((phase) => (
              <BoardColumn
                key={phase.key}
                phase={phase}
                demandes={active.filter((d) => phase.stages.includes(d.stage))}
                showOwner={scope === 'team'}
                canUpdate={canUpdate}
                onOpen={(d) => navigate(`/demandes/${d._id}`)}
                onMove={(d) => openStageDialog(d)}
                onDrop={(d) => {
                  if (phase.stages.includes(d.stage)) return
                  openStageDialog(d, phase.stages)
                }}
              />
            ))}
          </div>
        )}

        {/* ================= LISTE ================= */}
        {view === 'liste' && (
          <>
            <div className="devis__toolbar">
              <div />
              <Select value={stageFilter} onValueChange={setStageFilter}>
                <SelectTrigger className="devis__status-filter">
                  <SelectValue placeholder="Étape" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={ALL}>Toutes les étapes en cours</SelectItem>
                    {STAGES.filter((s) => !CLOSED_STAGES.includes(s.key)).map((s) => (
                      <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="produits__table">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N°</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Étape</TableHead>
                    <TableHead>Prochaine action</TableHead>
                    {scope === 'team' && <TableHead>Responsable</TableHead>}
                    <TableHead>Mise à jour</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loaded && listRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="produits__empty">Aucune demande en cours.</TableCell>
                    </TableRow>
                  )}
                  {listRows.map((d) => (
                    <TableRow key={d._id} className="cursor-pointer" onClick={() => navigate(`/demandes/${d._id}`)}>
                      <TableCell className="font-medium">
                        <span className="inline-flex items-center gap-2">{d.number}<OriginBadge origin={d.origin} /></span>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{clientName(d)}</div>
                        <div className="text-xs text-muted-foreground">{companyName(d)}</div>
                      </TableCell>
                      <TableCell><StageBadge stage={d.stage} /></TableCell>
                      <TableCell>
                        {d.nextAction?.label || d.nextAction?.date ? (
                          <>
                            <div>{d.nextAction.label || '-'}</div>
                            <div className="text-xs text-muted-foreground">{d.nextAction.date ? formatDate(d.nextAction.date) : ''}</div>
                          </>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      {scope === 'team' && (
                        <TableCell>{d.assignedTo ? `${d.assignedTo.firstName} ${d.assignedTo.lastName}` : '-'}</TableCell>
                      )}
                      <TableCell>
                        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                          {timeAgo(d.lastActivityAt)}
                          <StaleDot demande={d} /><LateBadge demande={d} />
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {/* ================= ARCHIVES ================= */}
        {view === 'archives' && (
          <>
            <div className="produits__table">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N°</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Issue</TableHead>
                    <TableHead>Motif</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {archives.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="produits__empty">Aucune demande archivée.</TableCell>
                    </TableRow>
                  )}
                  {archives.map((d) => (
                    <TableRow key={d._id} className="cursor-pointer" onClick={() => navigate(`/demandes/${d._id}`)}>
                      <TableCell className="font-medium">
                        <span className="inline-flex items-center gap-2">{d.number}<OriginBadge origin={d.origin} /></span>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{clientName(d)}</div>
                        <div className="text-xs text-muted-foreground">{companyName(d)}</div>
                      </TableCell>
                      <TableCell><StageBadge stage={d.stage} /></TableCell>
                      <TableCell>
                        {d.stage === 'perdu' ? (
                          <>
                            <div>{LOST_REASONS[d.lostReason] || '-'}</div>
                            {d.lostDetail && <div className="text-xs text-muted-foreground">{d.lostDetail}</div>}
                          </>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>{formatDate(d.lastActivityAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {archivePagination.totalPages > 1 && (
              <div className="produitback-pagination">
                <Pagination
                  count={archivePagination.totalPages}
                  page={archivePagination.currentPage}
                  onChange={(e, page) => getArchives(page)}
                  color="primary"
                />
              </div>
            )}
          </>
        )}
      </Main>

      <ChangeStageDialog
        open={stageDialog.open}
        onOpenChange={(open) => setStageDialog((s) => ({ ...s, open }))}
        demande={stageDialog.demande}
        stages={stageDialog.stages}
        initialStage={stageDialog.initialStage}
        onChanged={handleStageChanged}
      />
    </>
  )
}

function SegmentButton({ active, onClick, icon: Icon, children }) {
  return (
    <button type="button" role="tab" aria-selected={active} className={`pipeline-segment__btn ${active ? 'is-active' : ''}`} onClick={onClick}>
      {Icon && <Icon />}
      {children}
    </button>
  )
}

// une colonne = une grande phase ; on peut y déposer une carte venant d'une autre colonne
function BoardColumn({ phase, demandes, showOwner, canUpdate, onOpen, onMove, onDrop }) {
  const [over, setOver] = useState(false)
  const sorted = [...demandes].sort((a, b) => new Date(b.lastActivityAt) - new Date(a.lastActivityAt))

  return (
    <section
      className={`pipeline-column ${over ? 'is-over' : ''}`}
      onDragOver={(e) => {
        if (!canUpdate) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const data = e.dataTransfer.getData('application/json')
        if (data) onDrop(JSON.parse(data))
      }}
    >
      <header className="pipeline-column__header">
        <span>{phase.label}</span>
        <span className="pipeline-column__count">{demandes.length}</span>
      </header>
      <div className="pipeline-column__body">
        {sorted.length === 0 && <p className="pipeline-column__empty">Rien ici</p>}
        {sorted.map((d) => (
          <article
            key={d._id}
            className="pipeline-card"
            draggable={canUpdate}
            onDragStart={(e) => e.dataTransfer.setData('application/json', JSON.stringify(d))}
            onClick={() => onOpen(d)}
          >
            <div className="pipeline-card__top">
              <span className="pipeline-card__number">{d.number}</span>
              <OriginBadge origin={d.origin} />
              <StaleDot demande={d} /><LateBadge demande={d} />
              {canUpdate && (
                <button
                  type="button"
                  className="pipeline-card__move"
                  aria-label="Changer l'étape"
                  title="Changer l'étape"
                  onClick={(e) => {
                    e.stopPropagation()
                    onMove(d)
                  }}
                >
                  <ArrowRightLeft />
                </button>
              )}
            </div>
            <div className="pipeline-card__client">{clientName(d)}</div>
            {companyName(d) && <div className="pipeline-card__company">{companyName(d)}</div>}
            {!d.clientId && <span className="demande-unlinked">client à rattacher</span>}
            {phase.stages.length > 1 && <div className="pipeline-card__stage">{STAGE_LABELS[d.stage]}</div>}
            {d.nextAction?.label && (
              <div className="pipeline-card__next">
                <CalendarClock />
                <span className="truncate">{d.nextAction.label}</span>
                {d.nextAction.date && <span className="shrink-0">· {formatDate(d.nextAction.date).slice(0, 5)}</span>}
              </div>
            )}
            <div className="pipeline-card__footer">
              <span>{timeAgo(d.lastActivityAt)}</span>
              {showOwner && d.assignedTo && (
                <span className="pipeline-card__owner" title={`${d.assignedTo.firstName} ${d.assignedTo.lastName}`}>
                  {`${d.assignedTo.firstName?.[0] || ''}${d.assignedTo.lastName?.[0] || ''}`.toUpperCase()}
                </span>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

export default Demandes
