// Panneau latéral (Sheet) pour ajouter ou modifier un fournisseur, un sous-traitant ou une adresse utile.
// Un seul formulaire pour les trois : mêmes champs, seuls les textes changent (contactTypes.js).
// Les fournisseurs ont en plus la catégorie de produits.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, } from '@/components/ui/sheet'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { CONTACT_TEXT, directoryApi } from '../contactTypes'

// valeur du Select pour « aucune catégorie » (un SelectItem ne peut pas avoir value="")
const NO_CATEGORY = 'none'

const EMPTY_FORM = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  specialties: '', // saisi sous forme de texte : "spé 1, spé 2"
  categoryId: NO_CATEGORY,
  notes: '',
}

// fiche venant du backend -> valeurs du formulaire
const toForm = (item) =>
  item
    ? {
      name: item.name || '',
      contactPerson: item.contactPerson || '',
      email: item.email || '',
      phone: item.phone || '',
      address: item.address || '',
      specialties: (item.specialties || []).join(', '),
      categoryId: item.categoryId?._id || item.categoryId || NO_CATEGORY,
      notes: item.notes || '',
    }
    : EMPTY_FORM

// kind : "supplier", "subcontractor" ou "useful_address"
// item : fiche à modifier (null = création) ; categories : seulement pour les fournisseurs
export function DirectorySheet({ open, onOpenChange, kind, item, categories = [], onSave }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const text = CONTACT_TEXT[kind]
  const isSupplier = kind === 'supplier'
  const set = (changes) => setForm((f) => ({ ...f, ...changes }))

  // à chaque ouverture : formulaire vide (ajout) ou rempli (modification)
  useEffect(() => {
    if (open) setForm(toForm(item))
  }, [open, item])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const { categoryId, ...common } = form
      const data = {
        ...common,
        // "spé 1, spé 2" -> ["spé 1", "spé 2"]
        specialties: form.specialties.split(',').map((sp) => sp.trim()).filter(Boolean),
        ...(isSupplier ? { categoryId: categoryId === NO_CATEGORY ? '' : categoryId } : { type: kind }),
      }
      const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` }
      if (item) {
        await axios.put(`${directoryApi(kind)}/${item._id}`, data, { headers })
        toast.success('Modifications enregistrées')
      } else {
        await axios.post(directoryApi(kind), data, { headers })
        toast.success('Ajouté avec succès')
      }
      onSave?.()
      onOpenChange(false)
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="produit-sheet">
        <SheetHeader className="produit-sheet__header">
          <SheetTitle>{item ? text.edit : text.add}</SheetTitle>
          <SheetDescription>Remplissez les informations puis cliquez sur Enregistrer.</SheetDescription>
        </SheetHeader>

        <form id="directory-form" onSubmit={handleSubmit} className="produit-sheet__form">
          {/* ================= Informations générales ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Informations générales</h3>

            <div className="produit-sheet__field">
              <Label htmlFor="name">Nom</Label>
              <Input id="name" placeholder="Nom de l'entreprise ou de la personne" value={form.name}
                onChange={(e) => set({ name: e.target.value })} required />
            </div>

            <div className="produit-sheet__field">
              <Label htmlFor="specialties">{text.activityLabel}</Label>
              <Input id="specialties" placeholder={text.activityPlaceholder} value={form.specialties}
                onChange={(e) => set({ specialties: e.target.value })} />
            </div>

            {/* catégorie de produits : seulement pour les fournisseurs (sert au filtre de la liste) */}
            {isSupplier && (
              <div className="produit-sheet__field">
                <Label>Catégorie de produits</Label>
                <Select value={form.categoryId} onValueChange={(categoryId) => set({ categoryId })}>
                  <SelectTrigger className="produit-sheet__select">
                    <SelectValue placeholder="Choisir une catégorie" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value={NO_CATEGORY}>Aucune</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="produit-sheet__field">
              <Label htmlFor="contactPerson">Personne à contacter</Label>
              <Input id="contactPerson" placeholder="Ex : Karim Benali" value={form.contactPerson}
                onChange={(e) => set({ contactPerson: e.target.value })} />
            </div>
          </section>

          <Separator />

          {/* ================= Coordonnées ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Coordonnées</h3>

            <div className="produit-sheet__field">
              <Label htmlFor="phone">Numéro de téléphone</Label>
              <Input id="phone" placeholder="Ex : 0555 00 00 00" value={form.phone}
                onChange={(e) => set({ phone: e.target.value })} />
            </div>

            <div className="produit-sheet__field">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="contact@exemple.com" value={form.email}
                onChange={(e) => set({ email: e.target.value })} />
            </div>

            <div className="produit-sheet__field">
              <Label htmlFor="address">Adresse</Label>
              <Input id="address" placeholder="Adresse" value={form.address}
                onChange={(e) => set({ address: e.target.value })} />
            </div>

            <div className="produit-sheet__field">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" placeholder={text.notesPlaceholder} value={form.notes}
                onChange={(e) => set({ notes: e.target.value })} />
            </div>
          </section>
        </form>

        <SheetFooter className="produit-sheet__footer">
          <SheetClose asChild>
            <Button type="button" variant="outline">Annuler</Button>
          </SheetClose>
          <Button type="submit" form="directory-form" disabled={saving}>Enregistrer</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
