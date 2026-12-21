// Page des sous-traitants et des adresses utiles (section "Contacts").
// La même page sert pour les deux : type = "subcontractor" ou "useful_address".
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Download, Pencil, Plus, SearchIcon, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import Pagination from '@mui/material/Pagination'
import '../products/Produits.css'
import '@/styles/list-page.css'
import '../clients/Clients.css'
import { DirectorySheet } from './components/DirectorySheet'
import { SpecialtyBadges } from './components/SpecialtyBadges'
import { CONTACT_TEXT, exportDirectory } from './contactTypes'
import { usePermission } from '@/hooks/usePermission'

function Contacts({ type }) {

    // ==========================================
    // Permissions : mêmes droits que les fournisseurs
    // ==========================================
    const canCreate = usePermission("suppliers", "create")
    const canUpdate = usePermission("suppliers", "update")
    const canDelete = usePermission("suppliers", "delete")
    const canExport = usePermission("suppliers", "read")

    const text = CONTACT_TEXT[type]

    const [contacts, setContacts] = useState([])
    const [search, setSearch] = useState('')

    // ajout / modification
    const [sheetOpen, setSheetOpen] = useState(false)
    const [currentContact, setCurrentContact] = useState(null)

    // suppression
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [contactToDelete, setContactToDelete] = useState(null)

    // pagination
    const [pagination, setPagination] = useState({
        currentPage: 1,
        contactsPerPage: 12,
        totalContacts: 0,
        totalPages: 0,
    })

    // ==========================================
    // Récupération des contacts du type
    // ==========================================
    const getContacts = async (page = 1) => {
        try {
            const token = localStorage.getItem("token")
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/contacts`, {
                params: {
                    type,
                    page,
                    limit: pagination.contactsPerPage,
                    ...(search.trim() && { search: search.trim() }),
                },
                headers: { Authorization: `Bearer ${token}` },
            })
            setContacts(response.data.data || [])
            if (response.data.pagination) setPagination(response.data.pagination)
        } catch {
            toast.error(`Impossible de récupérer les ${text.title.toLowerCase()}.`)
        }
    }

    // ==========================================
    // Supprimer
    // ==========================================
    const handleDelete = async () => {
        try {
            const token = localStorage.getItem("token")
            await axios.delete(`${import.meta.env.VITE_API_URL}/contacts/${contactToDelete._id}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            toast.success("Supprimé.")
            setDeleteDialogOpen(false)
            getContacts(pagination.currentPage)
        } catch {
            toast.error("Impossible de supprimer.")
        }
    }

    useEffect(() => {
        getContacts(1)
    }, [type, search])

    return (
        <>
            <Header />
            <Main>
                {/* Titre */}
                <div className="produits__top">
                    <div>
                        <h1 className="produits__title">{text.title}</h1>
                        <p className="produits__subtitle">{text.subtitle}</p>
                    </div>
                    <div className="produits__toolbar">
                        {canExport && (
                            <Button variant="outline" onClick={() => exportDirectory(type, search.trim() ? { search: search.trim() } : {})}>
                                <Download />
                                Exporter
                            </Button>
                        )}
                        {canCreate && (
                            <Button
                                onClick={() => {
                                    setCurrentContact(null)
                                    setSheetOpen(true)
                                }}
                            >
                                <Plus />
                                {text.add}
                            </Button>
                        )}
                    </div>
                </div>

                {/* Recherche : nom, personne à contacter, activité, téléphone, email */}
                <div className="devis__toolbar">
                    <div className="produits__search">
                        <SearchIcon className="produits__search-icon" />
                        <Input
                            type="text"
                            placeholder={text.searchPlaceholder}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="produits__search-input"
                        />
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
                </div>

                {/* Tableau */}
                <div className="produits__table">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nom</TableHead>
                                <TableHead>{text.activityLabel}</TableHead>
                                <TableHead>Personne à contacter</TableHead>
                                <TableHead>Numéro de téléphone</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Adresse</TableHead>
                                <TableHead>Notes</TableHead>
                                <TableHead className="produits__actions">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {contacts.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={8} className="produits__empty">{text.empty}</TableCell>
                                </TableRow>
                            )}
                            {contacts.map((c) => (
                                <TableRow key={c._id}>
                                    <TableCell>
                                        <div className="client__name">
                                            <span className="client__avatar">
                                                {(c.name?.[0] || '').toUpperCase()}
                                            </span>
                                            {c.name}
                                        </div>
                                    </TableCell>
                                    <TableCell><SpecialtyBadges list={c.specialties} /></TableCell>
                                    <TableCell>{c.contactPerson || '-'}</TableCell>
                                    <TableCell>{c.phone || '-'}</TableCell>
                                    <TableCell>{c.email || '-'}</TableCell>
                                    <TableCell>{c.address || '-'}</TableCell>
                                    <TableCell className="max-w-xs whitespace-normal">{c.notes || '-'}</TableCell>
                                    <TableCell className="produits__actions">
                                        {canUpdate && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => {
                                                    setCurrentContact(c)
                                                    setSheetOpen(true)
                                                }}
                                                aria-label="Modifier"
                                            >
                                                <Pencil />
                                            </Button>
                                        )}
                                        {canDelete && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => {
                                                    setContactToDelete(c)
                                                    setDeleteDialogOpen(true)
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

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                    <div className="produitback-pagination">
                        <Pagination
                            count={pagination.totalPages}
                            page={pagination.currentPage}
                            onChange={(event, page) => getContacts(page)}
                            color="primary"
                        />
                    </div>
                )}
            </Main>

            {/* Panneau latéral (ajout / modification) */}
            <DirectorySheet
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                kind={type}
                item={currentContact}
                onSave={() => getContacts(currentContact ? pagination.currentPage : 1)}
            />

            {/* Confirmation de suppression */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent size="sm">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Supprimer {text.one} ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Êtes-vous sûr de vouloir supprimer "{contactToDelete?.name}" ?
                            Cette action est irréversible.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel variant="outline">Annuler</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={handleDelete} className="delete-btn">
                            Supprimer
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}

export default Contacts
