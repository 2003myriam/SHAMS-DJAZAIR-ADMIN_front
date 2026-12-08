// Panneau latéral (Sheet) qui s'ouvre pour ajouter ou modifier une catégorie.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { ImagePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, } from '@/components/ui/sheet'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "sonner"

// Le Select n'accepte pas une valeur vide : "none" = aucune catégorie parent (null)
const NO_PARENT = 'none'

// Remplir le formulaire avec la catégorie à modifier (ou vide pour la création)
const toForm = (category) => ({
  name: category?.name ?? '',
  description: category?.description ?? '',
  image: category?.image ?? '',
  isActive: category?.isActive ?? true,
  parentCategoryId: category?.parentCategoryId || NO_PARENT,
})

export function CategorySheet({ open, onOpenChange, category, onSave }) {

  const [form, setForm] = useState(toForm(null))
  // liste des catégories parents pour le select
  const [parents, setParents] = useState([])
  // image choisie (fichier envoyé au backend + nom affiché)
  const [imageFile, setImageFile] = useState(null)

  // à chaque ouverture : formulaire (vide ou rempli) + liste des parents à jour
  useEffect(() => {
    if (!open) return
    setForm(toForm(category))
    setImageFile(null) // on oublie le fichier choisi avant
    axios.get(`${import.meta.env.VITE_API_URL}/categories/parents`)
      .then((response) => setParents(response.data.data || []))
      .catch(() => toast.error("Impossible de récupérer les catégories parents."))
  }, [open, category])

  // SOUMISSION DU FORMULAIRE (création ou modification)
  const handleSubmit = async (e) => {
    e.preventDefault()

    const isParent = form.parentCategoryId === NO_PARENT
    // une catégorie PARENTE doit avoir une image (nouvelle, ou déjà enregistrée)
    if (isParent && !imageFile && !form.image) {
      toast.error("Choisissez une image : elle est obligatoire pour une catégorie parente.")
      return
    }

    // FormData : obligatoire pour envoyer un fichier (multipart/form-data)
    // ⚠️ les champs texte AVANT le fichier : le backend utilise le nom pour nommer l'image
    const formData = new FormData()
    formData.append('name', form.name ?? '')
    formData.append('description', form.description ?? '')
    formData.append('isActive', String(Boolean(form.isActive)))
    // "none" => "" (le backend le transforme en null = catégorie parent)
    formData.append('parentCategoryId', isParent ? '' : form.parentCategoryId)
    if (imageFile) {
      formData.append('image', imageFile) // le nom "image" doit correspondre au backend
    }

    try {
      const token = localStorage.getItem("token")
      await axios({
        method: category ? 'put' : 'post',
        url: category
          ? `${import.meta.env.VITE_API_URL}/categories/${category._id}`
          : `${import.meta.env.VITE_API_URL}/categories`,
        data: formData,
        headers: { Authorization: `Bearer ${token}` },
      })

      toast.success(category ? "Catégorie modifiée avec succès" : "Catégorie créée avec succès")
      onSave?.() // recharger la liste sans rafraîchir
      onOpenChange(false) // fermer le panneau après enregistrement

    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer la catégorie.")
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>

      <SheetContent className="produit-sheet">
        {/* header du formulaire  */}
        <SheetHeader className="produit-sheet__header">
          <SheetTitle>
            {category ? 'Modifier la catégorie' : 'Ajouter une catégorie'}
          </SheetTitle>

          <SheetDescription>
            Remplissez les informations puis cliquez sur Enregistrer.
          </SheetDescription>
        </SheetHeader>

        {/* formulaire ici */}
        <form id="category-form" onSubmit={handleSubmit} className="produit-sheet__form">

          {/* ================= Informations générales ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Informations générales</h3>

            {/* ======== nom de la catégorie =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="name">Nom</Label>
              <Input
                id="name"
                placeholder="Ex : Automatisation industrielle"
                value={form.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    name: e.target.value
                  })
                }
                required
              />
            </div>

            {/* ======== description de la catégorie =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Décrivez la catégorie"
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value
                  })
                }
              />
            </div>

            {/* ======== catégorie parent =========== */}
            <div className="produit-sheet__field">
              <Label>Catégorie parent</Label>
              <Select value={form.parentCategoryId}
                onValueChange={(parentCategoryId) =>
                  setForm({
                    ...form,
                    parentCategoryId: parentCategoryId
                  })
                }>
                <SelectTrigger className="produit-sheet__select">
                  <SelectValue placeholder="Choisir une catégorie parent" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NO_PARENT}>Aucune (catégorie parent)</SelectItem>
                    {parents
                      // une catégorie ne peut pas être son propre parent
                      .filter((p) => p._id !== category?._id)
                      .map((p) => (
                      <SelectItem key={p._id} value={p._id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* ======== Checkbox de la catégorie  =========== */}
            <div className="marque-sheet__checkbox-field">
              <Label htmlFor="isActive">Catégorie active</Label>
              <Checkbox
                id="isActive"
                className="marque-sheet__checkbox"
                checked={form.isActive}
                onCheckedChange={(checked) =>
                  setForm({
                    ...form,
                    isActive: checked
                  })
                }
              />
            </div>
          </section>

          <Separator />

          {/* ================= Image ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Image</h3>

            {/* ======== image de la catégorie (fichier) =========== */}
            <div className="produit-sheet__row">
              <label className="produit-sheet__upload">
                <ImagePlus className="produit-sheet__upload-icon" />
                <span className="produit-sheet__upload-label">
                  Image {form.parentCategoryId === NO_PARENT ? '(obligatoire)' : '(facultative)'}
                </span>
                <span className="produit-sheet__upload-hint">
                  {imageFile
                    ? imageFile.name
                    : form.image
                      ? 'Image actuelle conservée (choisir pour remplacer)'
                      : 'Carrée, PNG, JPG ou WEBP (2 Mo max)'}
                </span>
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  className="sr-only"
                  onChange={(e) => setImageFile(e.target.files[0] ?? null)}
                />
              </label>
            </div>
          </section>

          <Separator />
        </form>

        {/* footer du formulaire  */}
        <SheetFooter className="produit-sheet__footer">
          <SheetClose asChild>
            <Button type="button" variant="outline" >Annuler</Button>
          </SheetClose>
          <Button type="submit" form="category-form" >Enregistrer</Button>
        </SheetFooter>

      </SheetContent>

    </Sheet>
  )
}
