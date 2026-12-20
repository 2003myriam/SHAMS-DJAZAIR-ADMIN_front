// Panneau latéral (Sheet) pour ajouter ou modifier un sous-traitant ou une adresse utile.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, } from '@/components/ui/sheet'
import { toast } from "sonner"
import { CONTACT_TEXT } from '../contactTypes'

const EMPTY_FORM = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  activity: '',
  notes: '',
}

// contact venant du backend -> valeurs du formulaire
const toForm = (contact) =>
  contact
    ? {
      name: contact.name || '',
      contactPerson: contact.contactPerson || '',
      email: contact.email || '',
      phone: contact.phone || '',
      address: contact.address || '',
      activity: contact.activity || '',
      notes: contact.notes || '',
    }
    : EMPTY_FORM

// type : "subcontractor" ou "useful_address"
export function ContactSheet({ open, onOpenChange, type, contact, onSave }) {

  const [form, setForm] = useState(EMPTY_FORM)
  const text = CONTACT_TEXT[type]

  // à chaque ouverture : formulaire vide (ajout) ou rempli (modification)
  useEffect(() => {
    if (open) setForm(toForm(contact))
  }, [open, contact])

  // SOUMISSION DU FORMULAIRE
  const handleSubmit = async (e) => {
    e.preventDefault()

    try {
      const token = localStorage.getItem("token")
      const headers = { Authorization: `Bearer ${token}` }

      if (contact) {
        // MODIFICATION
        await axios.put(`${import.meta.env.VITE_API_URL}/contacts/${contact._id}`, form, { headers })
        toast.success("Modifications enregistrées")
      } else {
        // CRÉATION
        await axios.post(`${import.meta.env.VITE_API_URL}/contacts`, { ...form, type }, { headers })
        toast.success("Ajouté avec succès")
      }
      onSave?.()
      onOpenChange(false)

    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer.")
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>

      <SheetContent className="produit-sheet">
        <SheetHeader className="produit-sheet__header">
          <SheetTitle>{contact ? text.edit : text.add}</SheetTitle>
          <SheetDescription>
            Remplissez les informations puis cliquez sur Enregistrer.
          </SheetDescription>
        </SheetHeader>

        <form id="contact-form" onSubmit={handleSubmit} className="produit-sheet__form">

          {/* ================= Informations générales ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Informations générales</h3>

            {/* ======== nom =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="name">Nom</Label>
              <Input
                id="name"
                placeholder="Nom de l'entreprise ou de la personne"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            {/* ======== métier / catégorie =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="activity">{text.activityLabel}</Label>
              <Input
                id="activity"
                placeholder={text.activityPlaceholder}
                value={form.activity}
                onChange={(e) => setForm({ ...form, activity: e.target.value })}
              />
            </div>

            {/* ======== personne à contacter =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="contactPerson">Personne à contacter</Label>
              <Input
                id="contactPerson"
                placeholder="Ex : Karim Benali"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              />
            </div>
          </section>

          <Separator />

          {/* ================= Coordonnées ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Coordonnées</h3>

            {/* ======== téléphone =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="phone">Numéro de téléphone</Label>
              <Input
                id="phone"
                placeholder="Ex : 0555 00 00 00"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>

            {/* ======== email =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="contact@exemple.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            {/* ======== adresse =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="address">Adresse</Label>
              <Input
                id="address"
                placeholder="Adresse"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            {/* ======== notes =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                placeholder="Horaires, conditions, remarques..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </section>
        </form>

        <SheetFooter className="produit-sheet__footer">
          <SheetClose asChild>
            <Button type="button" variant="outline">Annuler</Button>
          </SheetClose>
          <Button type="submit" form="contact-form">Enregistrer</Button>
        </SheetFooter>

      </SheetContent>

    </Sheet>
  )
}
