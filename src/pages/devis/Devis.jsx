import { useEffect, useState } from 'react'
import axios from 'axios'
import { useSearchParams } from 'react-router-dom'
import { Pencil, SearchIcon, Trash2, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { FaEye } from "react-icons/fa";
import DevisDetail from './components/DevisDetail'
import '@/styles/list-page.css'
import DeleteConfirmation from '@/pages/audits/components/DeleteConfirmation'
import Pagination from '@mui/material/Pagination'
import { DevisSheet } from './components/DevisSheet'
import { usePermission } from '@/hooks/usePermission'

function Devis() {

    // ==========================================
    // Permissions (selon le rôle de l'utilisateur connecté)
    // ==========================================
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

    const getDevis = async (page = 1) => {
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

    const PaginateDevisPage = (event, page) => {
        getDevis(page)
    }

    // ==========================================
    // Chargement initial
    // ==========================================

    useEffect(() => {

        getDevis(1)

    }, [search, date])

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
    // Modifier une demande
    // ==========================================
    const openEdit = (devis) => {
        setCurrentDevis(devis)
        setSheetOpen(true)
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
            getDevis(pagination.currentPage)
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

                {/* Barre d'outils : recherche à gauche, filtres à droite */}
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
                    {/* pas de bouton « Ajouter » : cette page affiche seulement les demandes reçues du site
                        (les demandes saisies par l'équipe se font dans le pipeline) */}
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
                                <TableHead className="produits__actions">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {/* Aucun produit */}
                            {devis.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={7} className="produits__empty">Aucune demande .</TableCell>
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
                    onSave={() => getDevis(currentDevis ? pagination.currentPage : 1)}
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