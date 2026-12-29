// Page avec un formulaire pour modifier un employé (réservée à l'admin).
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import '../products/Produits.css'
import './AjouterEmploye.css'

// Rôles autorisés par le backend pour un employé
const ROLES = {
    sales_manager: 'Responsable commercial',
    sales: 'Commercial',
    engineer: 'Ingénieur',
    comptable: 'Comptable',
    rh: 'RH',
}

function ModifierEmploye() {
    const { id } = useParams()
    const navigate = useNavigate()
    const [form, setForm] = useState(null)

    // ==========================================
    // Chargement de l'employé (on le cherche dans la liste des employés)
    // ==========================================
    useEffect(() => {
        const getEmployee = async () => {
            try {
                const token = localStorage.getItem("token")
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/auth/employees`, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    }
                })
                const employee = (response.data.data || []).find((e) => e._id === id)
                if (!employee) {
                    toast.error("Employé introuvable.")
                    navigate('/employes')
                    return
                }
                setForm({
                    firstName: employee.firstName || '',
                    lastName: employee.lastName || '',
                    email: employee.email || '',
                    phone: employee.phone || '',
                    role: employee.role || '',
                })
            } catch {
                toast.error("Impossible de récupérer l'employé.")
            }
        }
        getEmployee()
    }, [id, navigate])

    // ==========================================
    // Enregistrement des modifications
    // ==========================================
    const handleSubmit = async (e) => {
        e.preventDefault()

        try {
            const token = localStorage.getItem("token")
            const response = await axios.patch(`${import.meta.env.VITE_API_URL}/auth/employee/${id}`, form, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
            toast.success(response.data.message || "Employé modifié avec succès.")
            navigate('/employes')
        } catch (error) {
            toast.error(error.response?.data?.message || "Impossible de modifier l'employé.")
        }
    }

    return (
        <>
            <Header />
            <Main>
                {/* Titre */}
                <div className="produits__top">
                    <div>
                        <h1 className="produits__title">Modifier un employé</h1>
                        <p className="produits__subtitle">
                            Un changement de rôle prend effet à la prochaine connexion de l'employé.
                        </p>
                    </div>
                </div>

                {/* Chargement */}
                {!form && <p>Chargement...</p>}

                {/* Formulaire */}
                {form && (
                    <form onSubmit={handleSubmit} className="employe-form">
                        <div className="employe-form__row">
                            <div className="employe-form__field">
                                <Label htmlFor="firstName">Prénom</Label>
                                <Input
                                    id="firstName"
                                    value={form.firstName}
                                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="employe-form__field">
                                <Label htmlFor="lastName">Nom</Label>
                                <Input
                                    id="lastName"
                                    value={form.lastName}
                                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                                    required
                                />
                            </div>
                        </div>

                        <div className="employe-form__field">
                            <Label htmlFor="email">Email</Label>
                            <Input
                                id="email"
                                type="email"
                                value={form.email}
                                onChange={(e) => setForm({ ...form, email: e.target.value })}
                                required
                            />
                        </div>

                        <div className="employe-form__field">
                            <Label htmlFor="phone">Numéro de téléphone</Label>
                            <Input
                                id="phone"
                                value={form.phone}
                                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                required
                            />
                        </div>

                        <div className="employe-form__field">
                            <Label>Rôle</Label>
                            <Select value={form.role} onValueChange={(role) => setForm({ ...form, role })}>
                                <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Choisir un rôle" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        {Object.entries(ROLES).map(([value, label]) => (
                                            <SelectItem key={value} value={value}>{label}</SelectItem>
                                        ))}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="employe-form__footer">
                            <Button type="button" variant="outline" onClick={() => navigate('/employes')}>
                                Annuler
                            </Button>
                            <Button type="submit">Enregistrer</Button>
                        </div>
                    </form>
                )}
            </Main>
        </>
    )
}

export default ModifierEmploye
