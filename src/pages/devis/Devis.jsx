import { useEffect, useState } from 'react'
import axios from 'axios'
import { useSearchParams } from 'react-router-dom'
import { Pencil, Plus, SearchIcon, Trash2, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "@/components/ui/select";
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { FaEye } from "react-icons/fa";
import DevisDetail from './components/DevisDetail'
import '@/styles/list-page.css'
import DeleteConfirmation from '@/pages/audits/components/DeleteConfirmation'
import Pagination from '@mui/material/Pagination'
import { DevisSheet } from './components/DevisSheet'
import { usePermission } from '@/hooks/usePermission'

// Libellés en français des statuts du modèle Devis
const DEVIS_STATUS = {
    nouveau: "Nouveau",
    contacte: "Contacté",
    en_attente: "En attente",
    devis_envoye: "Devis envoyé",
    accepte: "Accepté",
    refuse: "Refusé",
    annule: "Annulé",
    termine: "Terminé",
}

function Devis() {

    // ==========================================
    // Permissions (selon le rôle de l'utilisateur connecté)
    // ==========================================
    const canCreate = usePermission("devis", "create")
    const canUpdate = usePermission("devis", "update")
    const canDelete = usePermission("devis", "delete")
    // ==========================================
    // Devis
    // ==========================================
    const [devis, setDevis] = useState([])
    // depuis une notification : ?id=<devis à surligner>&search=<email du client>
    const [searchParams] = useSearchParams()
    const highlightId = searchParams.get('id')
    // recherche par email ou téléphone (pré-remplie depuis une notification)
    const [search, setSearch] = useState(searchParams.get('search') || '')

    // filtre par statut : "all" (tous) ou une clé de DEVIS_STATUS
    const [filter, setFilter] = useState("all")
    const [date, setDate] = useState("");
    // ==========================================
    // Panneau latéral (ajout / modification)
    // ==========================================
    // panneau ouvert ou fermé
    const [sheetOpen, setSheetOpen] = useState(false)
    // delete ouvert ou fermé
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    // quel devis selectionnée + le dialog de voir le detail
    const [selectedDevis, setSelectedDevis] = useState(null)
    const [dialogdetailOpen, setDialogdetailOpen] = useState(false)
    const [devisToDelete, setDevisToDelete] = useState(null)
    // devis en cours de modification (null = création)
    const [currentDevis, setCurrentDevis] = useState(null)

    // ==========================================
    // Pagination
    // ==========================================

    const [pagination, setPagination] = useState({
        currentPage: 1,
        devisPerPage: 12,
        totalDevis: 0,
        totalPages: 0,
    })
    // ==========================================
    // Récupération des devis
    // ==========================================

    const getDevis = async (status, page = 1) => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.get(
                `${import.meta.env.VITE_API_URL}/request`,

                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    params: {
                        page,
                        date,
                        limit: pagination.devisPerPage,
                        search,
                        // "all" : pas de filtre de statut
                        ...(status === "all" ? {} : { status }),
                    }
                }
            )

            setDevis(response.data.data || [])

            setPagination(
                response.data.pagination || {
                    currentPage: page,
                    devisPerPage: pagination.devisPerPage,
                    totalDevis: 0,
                    totalPages: 0,
                }
            )
        } catch (error) {

            toast.error("Impossible de récupérer les devis.")
        }
    }

    // ==========================================
    // Changement de page
    // ==========================================

    // on garde le filtre de statut actif
    const PaginateDevisPage = (event, page) => {
        getDevis(filter, page)
    }

    // ==========================================
    // Changement du filtre de statut (retour à la page 1)
    // ==========================================
    const changeFilter = (value) => {
        setFilter(value)
        getDevis(value, 1)
    }

    // ==========================================
    // Chargement initial
    // ==========================================

    useEffect(() => {

        getDevis(filter, 1)

    }, [search, status, date])

    // faire défiler jusqu'au devis venant d'une notification
    useEffect(() => {
        if (highlightId) {
            document.getElementById(`row-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
    }, [devis, highlightId])
    // ==========================================
    // Ouvrir le panneau de detail d'un produit 
    // ==========================================

    const openDetail = (devis) => {
        setSelectedDevis(devis)
        setDialogdetailOpen(true)
    }
    // ==========================================
    // Ajouter une demande
    // ==========================================
    const openCreate = () => {
        setCurrentDevis(null)
        setSheetOpen(true)
    }

    // ==========================================
    // Modifier une demande
    // ==========================================
    const openEdit = (devis) => {
        setCurrentDevis(devis)
        setSheetOpen(true)
    }
    // ==========================================
    // Modifier le statut d'une demande
    // ==========================================
    const updateStatus = async (id, status) => {
        try {
            const token = localStorage.getItem("token");
            await axios.patch(`${import.meta.env.VITE_API_URL}/request/${id}/status`,
                { status },
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    }
                }
            )
            // on met à jour le statut dans la liste
            setDevis((prev) => prev.map((d) => (d._id === id ? { ...d, status } : d)))
            toast.success("Statut modifié.")
        } catch (error) {
            toast.error("Impossible de modifier le statut.")
        }
    }

    // ==========================================
    // supprimer une  demande
    // ==========================================
    const handleDelete = async (id) => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.delete(`${import.meta.env.VITE_API_URL}/request/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    }
                }
            )
            getDevis(filter, pagination.currentPage)
            setDeleteDialogOpen(false)
        } catch (error) {


            toast.error("Impossible de supprimer la demande.")
        }
    }

    return (
        <>
            <Header />
            <Main>
                {/* Titre + bouton */}
                <div className="produits__top">
                    <div>
                        <h1 className="produits__title">Demande de devis</h1>
                        <p className="produits__subtitle">Voici la liste des demande de devis.</p>
                    </div>
                </div>

                {/* Barre d'outils : recherche à gauche, filtre + bouton à droite */}
                <div className="devis__toolbar">
                    {/* Recherche par email ou téléphone */}
                    <div className="produits__search">
                        <SearchIcon className="produits__search-icon" />
                        <Input
                            type="text"
                            placeholder="Email ou téléphone..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="produits__search-input"
                        />
                        {/* Effacer la recherche */}
                        {search && (
                            <button
                                type="button"
                                className="produits__search-clear"
                                onClick={() => setSearch('')}
                                aria-label="Effacer la recherche"
                            >
                                <X />
                            </button>
                        )}
                    </div>
                    {/* Filtre par statut */}
                    <Select value={filter} onValueChange={changeFilter}>
                        <SelectTrigger className="devis__status-filter">
                            <SelectValue placeholder="Statut" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Tous les statuts</SelectItem>
                            {Object.entries(DEVIS_STATUS).map(([value, label]) => (
                                <SelectItem key={value} value={value}>
                                    <span className={`devis-status__dot devis-status--${value}`} />{label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {/* Filtre par date */}
                    <div className="devis__date-filter">
                        <Input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="devis__date-input"
                            aria-label="Filtrer par date"
                        />
                        {date && (
                            <button
                                type="button"
                                className="devis__date-clear"
                                onClick={() => setDate("")}
                                aria-label="Réinitialiser la date"
                                title="Réinitialiser"
                            >
                                <X />
                            </button>
                        )}
                    </div>
                    {canCreate && (
                        <Button onClick={openCreate}><Plus />Ajouter une demande</Button>
                    )}
                </div>

                {/* Tableau */}
                <div className="produits__table">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nom et prénom </TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Numéro de téléphone</TableHead>
                                <TableHead className="devis__center">Date de la demande</TableHead>
                                <TableHead>Entreprise</TableHead>
                                <TableHead className="devis__center">Detail de la demande</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead className="produits__actions">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {/* Aucun produit */}
                            {devis.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={8} className="produits__empty">Aucune demande .</TableCell>
                                </TableRow>
                            )}
                            {/* Devis affichage  */}
                            {devis.map((d) => (
                                <TableRow
                                    key={d._id}
                                    id={`row-${d._id}`}
                                    className={d._id === highlightId ? 'row--highlight' : ''}
                                >
                                    {/* Nom et prenom  */}
                                    <TableCell>{d.firstName} | {d.lastName} </TableCell>
                                    {/* email */}
                                    <TableCell>{d.email}</TableCell>
                                    {/* phone */}
                                    <TableCell>{d.phone}</TableCell>
                                    {/* date */}
                                    <TableCell className="devis__center">
                                        {new Date(d.created_at).toLocaleDateString("fr-FR", {
                                            day: "2-digit",
                                            month: "2-digit",
                                            year: "numeric",
                                        })}
                                    </TableCell>
                                    {/* entreprise */}
                                    <TableCell>{d.company || "Aucune"}</TableCell>
                                    {/* Detail de la demande */}
                                    <TableCell className="devis__center devis__eye" onClick={() => openDetail(d)}><FaEye /></TableCell>
                                    {/* Statut */}
                                    <TableCell>
                                        <Select
                                            value={d.status}
                                            onValueChange={(value) => updateStatus(d._id, value)}
                                            disabled={!canUpdate}
                                        >
                                            <SelectTrigger size="sm" className={`devis-status devis-status--${d.status}`}>
                                                <SelectValue placeholder="Statut" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {Object.entries(DEVIS_STATUS).map(([value, label]) => (
                                                    <SelectItem key={value} value={value}>
                                                        <span className={`devis-status__dot devis-status--${value}`} />{label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </TableCell>

                                    {/* Actions */}
                                    <TableCell className="produits__actions">
                                        {/* ICONE MODIFIER  */}
                                        {canUpdate && (
                                            <Button variant="ghost"
                                                size="icon"
                                                onClick={() => openEdit(d)}
                                                aria-label="Modifier">
                                                <Pencil /></Button>
                                        )}
                                        {/* ICONE SUPPRIMER  */}
                                        {canDelete && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => {
                                                    setDevisToDelete(d._id) // je garde ID de devis
                                                    setDeleteDialogOpen(true) // la boite est en etat ouvert
                                                }}
                                                aria-label="Supprimer"
                                            >
                                                <Trash2 />
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>

                </div>
                <DevisDetail
                    open={dialogdetailOpen}
                    onOpenChange={setDialogdetailOpen}
                    devis={selectedDevis}
                />
                {/* Panneau latéral (ajout / modification) */}
                <DevisSheet
                    open={sheetOpen}
                    onOpenChange={setSheetOpen}
                    devis={currentDevis}
                    onSave={() => getDevis(filter, currentDevis ? pagination.currentPage : 1)}
                />
                <DeleteConfirmation
                    open={deleteDialogOpen}
                    onOpenChange={setDeleteDialogOpen}
                    onConfirm={() => handleDelete(devisToDelete)}
                />
                {pagination.totalPages > 1 && (

                    <div className="produitback-pagination">

                        <Pagination
                            count={pagination.totalPages}
                            page={pagination.currentPage}
                            onChange={PaginateDevisPage}
                            color="primary"
                        />

                    </div>

                )}
            </Main >
        </>
    )
}

export default Devis