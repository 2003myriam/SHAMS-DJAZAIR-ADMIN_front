import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { saveAs } from 'file-saver'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { Download } from 'lucide-react'
import '@/styles/list-page.css'
import './Clients.css'
import { usePermission } from '@/hooks/usePermission'

// Libellés en français des rôles du modèle User
const ROLES = {
    admin: 'Admin',
    customer: 'Client',
    employee: 'Employé',
}

// Date de création : createdAt si elle existe, sinon on la lit dans l'_id MongoDB
// (les 8 premiers caractères de l'_id = date de création en secondes)
const getCreationDate = (user) =>
    user.createdAt ? new Date(user.createdAt) : new Date(parseInt(user._id.substring(0, 8), 16) * 1000)

function Clients() {
    // ==========================================
    // Clients
    // ==========================================
    const [users, setUsers] = useState([])
    const canExport = usePermission("customers", "read")
    // ==========================================
    // Récupération des clients
    // ==========================================
    const getUsers = async () => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/auth/customers`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    }
                }
            )
            setUsers(response.data.data || [])
        } catch (error) {
            toast.error("Impossible de récupérer les clients.")
        }
    }
    // ==========================================
    // Exporter les clients
    // ==========================================
    const handleExport = async () => {
        try {
            const token = localStorage.getItem("token");

            const response = await axios.get(
                `${import.meta.env.VITE_API_URL}/auth/export`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    responseType: "blob",
                }
            );

            const fileName = "Client_DATA";

            const blob = new Blob([response.data], {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            });

            saveAs(blob, `${fileName}.xlsx`);

            toast.success("Exportation réussie !");
        } catch (error) {
            // avec responseType "blob", le message d'erreur du serveur arrive sous forme de Blob
            let message = "Impossible d'exporter les clients.";
            if (error.response?.data instanceof Blob) {
                try {
                    const json = JSON.parse(await error.response.data.text());
                    if (json.message) message = json.message;
                } catch { /* réponse non JSON */ }
            }
            console.error("Export clients :", message);
            toast.error(message);
        }
    };


    // ==========================================
    // Chargement initial
    // ==========================================
    useEffect(() => {
        getUsers()
    }, [])

    return (
        <>
            <Header />
            <Main>
                {/* Titre */}
                <div className="produits__top">
                    <div>
                        <h1 className="produits__title">Clients</h1>
                        <p className="produits__subtitle">Voici la liste des clients inscrits sur le site, avec le détail de leurs informations.</p>
                    </div>
                    {canExport && (
                        <Button variant="outline" onClick={handleExport}>
                            <Download />
                            Exporter
                        </Button>
                    )}
                </div>

                {/* Tableau */}
                <div className="produits__table">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nom et prénom</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Numéro de téléphone</TableHead>
                                <TableHead>Provenance</TableHead>
                                <TableHead className="devis__center">Date de création</TableHead>
                                <TableHead className="devis__center">Rôle</TableHead>
                                <TableHead className="devis__center">Statut</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {/* Aucun client */}
                            {users.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={7} className="produits__empty">Aucun client.</TableCell>
                                </TableRow>
                            )}
                            {/* Clients affichage */}
                            {users.map((u) => (
                                <TableRow key={u._id}>
                                    {/* nom et prénom */}
                                    <TableCell>
                                        <div className="client__name">
                                            <span className="client__avatar">
                                                {`${u.firstName?.[0] || ''}${u.lastName?.[0] || ''}`.toUpperCase()}
                                            </span>
                                            {u.firstName} {u.lastName}
                                        </div>
                                    </TableCell>
                                    {/* email */}
                                    <TableCell>{u.email}</TableCell>
                                    {/* phone */}
                                    <TableCell>{u.phone}</TableCell>
                                    {/* provenance : ils se sont inscrits eux-mêmes sur le site */}
                                    <TableCell>
                                        <Badge variant="outline">Site web (inscription)</Badge>
                                    </TableCell>
                                    {/* date de création */}
                                    <TableCell className="devis__center">
                                        {getCreationDate(u).toLocaleDateString("fr-FR", {
                                            day: "2-digit",
                                            month: "2-digit",
                                            year: "numeric",
                                        })}
                                    </TableCell>
                                    {/* rôle */}
                                    <TableCell className="devis__center">
                                        <Badge variant="secondary">{ROLES[u.role] || u.role}</Badge>
                                    </TableCell>
                                    {/* statut du compte */}
                                    <TableCell className="devis__center">
                                        <Badge className={u.isActive ? 'client__status--active' : 'client__status--inactive'}>
                                            {u.isActive ? 'Actif' : 'Inactif'}
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </Main>
        </>
    )
}

export default Clients
