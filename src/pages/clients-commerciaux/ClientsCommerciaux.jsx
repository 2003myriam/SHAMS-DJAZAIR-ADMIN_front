// Page des clients commerciaux et des prospects (ajoutés depuis le dashboard, ils ne viennent pas du site).
// La même page sert pour les deux : status = "client" ou "prospect".
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import Pagination from '@mui/material/Pagination'
import '../products/Produits.css'
import '@/styles/list-page.css'
import '../clients/Clients.css'
import { CommercialClientSheet } from './components/CommercialClientSheet'
import { usePermission } from '@/hooks/usePermission'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CLIENT_SOURCES } from './sources'

// valeur du Select pour « toutes les provenances » (un SelectItem ne peut pas avoir value="")
const ALL_SOURCES = 'all'

// Titre et paragraphe de la page selon le status
const PAGE_TEXT = {
    client: {
        title: 'Clients commerciaux',
        subtitle: 'Voici la liste des clients commerciaux : les entreprises qui ont déjà travaillé avec nous.',
        empty: 'Aucun client commercial.',
    },
    prospect: {
        title: 'Prospects',
        subtitle: "Voici la liste des prospects : les entreprises qui ne sont pas encore clientes.",
        empty: 'Aucun prospect.',
    },
}

function ClientsCommerciaux({ status, tabs = null }) {
    // un clic sur une ligne ouvre la fiche du client
    const navigate = useNavigate()

    // ==========================================
    // Permissions (selon le rôle de l'utilisateur connecté)
    // ==========================================
    const canCreate = usePermission("customers", "create")
    // ==========================================
    // Clients commerciaux / prospects
    // ==========================================
    const [clients, setClients] = useState([])

    // ==========================================
    // Filtrage par provenance
    // ==========================================
    const [source, setSource] = useState(ALL_SOURCES)

    // ==========================================
    // Ajout : panneau latéral ouvert ou fermé
    // ==========================================
    const [sheetOpen, setSheetOpen] = useState(false)

    // ==========================================
    // Pagination
    // ==========================================
    const [pagination, setPagination] = useState({
        currentPage: 1,
        clientsPerPage: 12,
        totalClients: 0,
        totalPages: 0,
    })

    // ==========================================
    // Récupération des clients selon le status
    // ==========================================
    const getClients = async (page = 1) => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.get(
                `${import.meta.env.VITE_API_URL}/commercial-clients`,
                {
                    params: {
                        status,
                        page,
                        limit: pagination.clientsPerPage,
                        ...(source !== ALL_SOURCES && { source }),
                    },
                    headers: {
                        Authorization: `Bearer ${token}`,
                    }
                }
            )
            setClients(response.data.data || [])
            if (response.data.pagination) setPagination(response.data.pagination)
        } catch (error) {
            toast.error(`Impossible de récupérer les ${PAGE_TEXT[status].title.toLowerCase()}.`)
        }
    }

    // ==========================================
    // Chargement initial + quand on passe de clients à prospects ou qu'on change de provenance
    // ==========================================
    useEffect(() => {
        getClients(1)
    }, [status, source])

    const text = PAGE_TEXT[status]

    return (
        <>
            <Header />
            <Main>
                {/* Titre */}
                <div className="produits__top">
                    <div>
                        <h1 className="produits__title">{tabs ? 'Clients et prospects' : text.title}</h1>
                        <p className="produits__subtitle">{text.subtitle}</p>
                    </div>
                    <div className="produits__toolbar">
                        {canCreate && (
                          <Button onClick={() => setSheetOpen(true)}>
                              <Plus />
                              {status === 'prospect' ? 'Ajouter un prospect' : 'Ajouter un client'}
                          </Button>
                        )}
                    </div>
                </div>

                {tabs}

                {/* Filtre par provenance */}
                <div className="devis__toolbar">
                    <div />
                    <Select value={source} onValueChange={setSource}>
                        <SelectTrigger className="devis__status-filter">
                            <SelectValue placeholder="Filtrer par provenance" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                <SelectItem value={ALL_SOURCES}>Toutes les provenances</SelectItem>
                                {Object.entries(CLIENT_SOURCES).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>{label}</SelectItem>
                                ))}
                            </SelectGroup>
                        </SelectContent>
                    </Select>
                </div>

                {/* Tableau */}
                <div className="produits__table">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nom et prénom</TableHead>
                                <TableHead>Poste</TableHead>
                                <TableHead>Entreprise</TableHead>
                                <TableHead>Secteur d'activité</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Numéro de téléphone</TableHead>
                                <TableHead>Adresse</TableHead>
                                <TableHead>Provenance</TableHead>
                                <TableHead className="devis__center">Statut</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {/* Aucun client */}
                            {clients.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={9} className="produits__empty">{text.empty}</TableCell>
                                </TableRow>
                            )}
                            {/* Clients affichage */}
                            {clients.map((c) => (
                                <TableRow key={c._id} className="cursor-pointer" onClick={() => navigate(`/clients-commerciaux/${c._id}`)}>
                                    {/* nom et prénom */}
                                    <TableCell>
                                        <div className="client__name">
                                            <span className="client__avatar">
                                                {(c.fullName?.[0] || '').toUpperCase()}
                                            </span>
                                            {c.fullName}
                                        </div>
                                    </TableCell>
                                    {/* poste */}
                                    <TableCell>{c.position || '-'}</TableCell>
                                    {/* entreprise */}
                                    <TableCell>
                                        {c.companyId?._id ? (
                                            <Link
                                                to={`/entreprises/${c.companyId._id}`}
                                                className="hover:underline"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                {c.companyId.name}
                                            </Link>
                                        ) : '-'}
                                    </TableCell>
                                    {/* secteurs d'activité de l'entreprise (elle peut en avoir plusieurs) */}
                                    <TableCell>
                                        {c.companyId?.activitySectorIds?.length > 0
                                            ? c.companyId.activitySectorIds.map((sector) => (
                                                <Badge key={sector._id} variant="secondary" className="mr-1">{sector.name}</Badge>
                                            ))
                                            : '-'}
                                    </TableCell>
                                    {/* email */}
                                    <TableCell>{c.email || '-'}</TableCell>
                                    {/* phone */}
                                    <TableCell>{c.phone || '-'}</TableCell>
                                    {/* adresse */}
                                    <TableCell>{c.address || '-'}</TableCell>
                                    {/* provenance (+ précision en dessous) */}
                                    <TableCell>
                                        <Badge variant="outline">{CLIENT_SOURCES[c.source] || 'Non renseignée'}</Badge>
                                        {c.sourceDetail && (
                                            <div className="text-xs text-muted-foreground mt-1">{c.sourceDetail}</div>
                                        )}
                                    </TableCell>
                                    {/* statut actif / inactif */}
                                    <TableCell className="devis__center">
                                        <Badge className={c.isActive ? 'client__status--active' : 'client__status--inactive'}>
                                            {c.isActive ? 'Actif' : 'Inactif'}
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                    <div className="produitback-pagination">
                        <Pagination
                            count={pagination.totalPages}
                            page={pagination.currentPage}
                            onChange={(event, page) => getClients(page)}
                            color="primary"
                        />
                    </div>
                )}
            </Main>

            {/* Panneau latéral (ajout) */}
            <CommercialClientSheet
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                status={status}
                onSave={() => getClients(1)}
            />
        </>
    )
}

export default ClientsCommerciaux
