// Panneau latéral (Sheet) qui s'ouvre pour ajouter ou modifier un produit.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { FileText, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, } from '@/components/ui/select'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, } from '@/components/ui/sheet'
import { toast } from 'sonner'

// Le Select n'accepte pas une valeur vide : "none" = aucun fournisseur (null)
const NO_SUPPLIER = 'none'

// La liste des produits renvoie marque / catégorie / fournisseur en OBJETS (populate) :
// on garde seulement leur _id pour les Select
const toId = (value) => (value && typeof value === 'object' ? value._id : value) || ''

// Remplir le formulaire avec le produit à modifier (ou vide pour la création)
const toForm = (produit) => ({
  titre: produit?.titre ?? '',
  description: produit?.description ?? '',
  reference: produit?.reference ?? '',
  image: produit?.image ?? '',         // image actuelle (gardée si on n'en choisit pas une nouvelle)
  datasheet: produit?.datasheet ?? '', // fiche actuelle
  categoryId: toId(produit?.categoryId),
  brandId: toId(produit?.brandId),
  supplierId: toId(produit?.supplierId) || NO_SUPPLIER,
})

// { Tension: "230 V" } → [{ name: "Tension", value: "230 V" }] pour les lignes du formulaire
const toSpecRows = (specs) =>
  Object.entries(specs ?? {}).map(([name, value]) => ({ name, value: String(value ?? '') }))

// Nom du fichier à partir de son chemin : "/uploads/image/REF-123.png" → "REF-123.png"
const fileName = (path) => (path ? path.split('/').pop() : '')

export function ProduitSheet({ open, onOpenChange, produit, onSave }) {

  const [form, setForm] = useState(toForm(null))
  const [technicalSpecifications, setTechnicalSpecifications] = useState([])

  // Fichiers choisis (pour afficher leur nom)
  const [imageFile, setImageFile] = useState(null)

  /* Partie de specification datasheet  */
  const [datasheetFile, setDatasheetFile] = useState(null)
  //AJOUTER
  const addTechnicalSpecification = () => {
    setTechnicalSpecifications([
      ...technicalSpecifications,
      {
        name: '',
        value: ''
      }
    ])
  }
  //MODIFIER
  const updateTechnicalSpecification = (index, field, value) => {
    const newSpecifications = [...technicalSpecifications]

    newSpecifications[index][field] = value

    setTechnicalSpecifications(newSpecifications)
  }
  // SUPPRIMER
  const removeTechnicalSpecification = (index) => {
    const newSpecifications = technicalSpecifications.filter(
      (_, i) => i !== index
    )

    setTechnicalSpecifications(newSpecifications)
  }

  /* ¨Partie de la marque dans le formulaire  */
  const [marques, setMarques] = useState([])
  const getBrands = async () => {
    try {
      // limit=200 : sans limite, l'API ne renvoie que les 12 premières marques
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/brand?limit=200`)
      setMarques(response.data.data)
    }
    catch {

    }
  }
  /* ¨Partie des categories dans le formulaire  */
  const [categories, setCategories] = useState([])
  const getCategories = async () => {
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/categories`)
      setCategories(response.data.data)
    }
    catch {

    }

  }
  /* ¨Partie des fournisseurs dans le formulaire  */
  const [fournisseurs, setFournisseurs] = useState([])
  const getSuppliers = async () => {
    try {
      const token = localStorage.getItem("token")
      // limit=500 : sans limite, l'API ne renvoie que les 12 premiers fournisseurs
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/suppliers`, {
        params: { limit: 500 },
        headers: { Authorization: `Bearer ${token}` },
      })
      setFournisseurs(response.data.data || [])
    }
    catch {

    }
  }

  // SOUMISSION DU FORMULAIRE (création ou modification)
  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!form.brandId || !form.categoryId) {
      toast.error("Choisissez une marque et une catégorie.")
      return
    }

    const specifications = {}

    technicalSpecifications.forEach((spec) => {
      if (spec.name.trim() !== '') {
        specifications[spec.name.trim()] = spec.value
      }
    })

    // FormData : obligatoire pour envoyer des fichiers (multipart/form-data)
    // ⚠️ les champs texte AVANT les fichiers : le backend utilise la référence pour nommer les fichiers
    const formData = new FormData()

    // Textes envoyés même vides : en modification, cela permet d'effacer une description
    formData.append('titre', form.titre ?? '')
    formData.append('reference', form.reference ?? '')
    formData.append('description', form.description ?? '')
    formData.append('categoryId', form.categoryId)
    formData.append('brandId', form.brandId)

    // Fournisseur : "none" → "" (le backend le transforme en null = aucun fournisseur).
    // En création, on ne l'envoie que s'il a été choisi.
    if (form.supplierId !== NO_SUPPLIER) {
      formData.append('supplierId', form.supplierId)
    } else if (produit) {
      formData.append('supplierId', '')
    }

    // En multipart tout est du texte : on envoie l'objet en JSON (le backend fera JSON.parse)
    formData.append('technicalSpecifications', JSON.stringify(specifications))

    // Fichiers : les noms "image" et "datasheet" doivent correspondre au middleware multer du backend.
    // En modification, sans nouveau fichier, le backend garde l'image / la fiche actuelle.
    if (imageFile) {
      formData.append('image', imageFile)
    }
    if (datasheetFile) {
      formData.append('datasheet', datasheetFile)
    }

    try {
      const token = localStorage.getItem("token")

      // Pas de Content-Type à la main : axios ajoute multipart/form-data + boundary tout seul
      await axios({
        method: produit ? 'put' : 'post',
        url: produit
          ? `${import.meta.env.VITE_API_URL}/products/${produit._id}`
          : `${import.meta.env.VITE_API_URL}/products`,
        data: formData,
        headers: { Authorization: `Bearer ${token}` },
      })

      toast.success(produit ? "Produit modifié avec succès" : "Produit créé avec succès")
      onSave?.() // recharger la liste sans rafraîchir
      onOpenChange(false) // fermer le panneau après enregistrement
    }
    catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer le produit.")
    }
  }

  // Listes des Select : chargées une seule fois
  useEffect(() => {
    getBrands();
    getCategories();
    getSuppliers();
  }, []);

  // À chaque ouverture : formulaire vide (création) ou rempli avec le produit (modification)
  useEffect(() => {
    if (!open) return
    setForm(toForm(produit))
    setTechnicalSpecifications(toSpecRows(produit?.technicalSpecifications))
    setImageFile(null)     // on oublie les fichiers choisis avant
    setDatasheetFile(null)
  }, [open, produit]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>

      <SheetContent className="produit-sheet">
        {/* header du formulaire  */}
        <SheetHeader className="produit-sheet__header">
          <SheetTitle>
            {produit ? 'Modifier le produit' : 'Ajouter un produit'}
          </SheetTitle>

          <SheetDescription>
            Remplissez les informations puis cliquez sur Enregistrer.
          </SheetDescription>
        </SheetHeader>

        {/* formulaire ici */}
        <form id="produit-form" onSubmit={handleSubmit} className="produit-sheet__form">

          {/* ================= Informations générales ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Informations générales</h3>

            {/* ======== Titre produit =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="titre">Titre</Label>
              <Input
                id="titre"
                placeholder="Ex : Disjoncteur 16A"
                value={form.titre}
                onChange={(e) =>
                  setForm({
                    ...form,
                    titre: e.target.value
                  })
                }
                required
              />
            </div>

            {/* ======== Refernce produit =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="reference">Référence</Label>
              <Input
                id="reference"
                placeholder="Ex : REF-00123"
                value={form.reference}
                onChange={(e) =>
                  setForm({
                    ...form,
                    reference: e.target.value
                  })
                }
              />
            </div>

            {/* ======== Description produit =========== */}
            <div className="produit-sheet__field">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Décrivez le produit…"
                rows={4}
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value
                  })
                }
              />
            </div>
          </section>

          <Separator />

          {/* ================= Classement ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Classement</h3>

            <div className="produit-sheet__row">
              {/* ========  Marques  =========== */}
              <div className="produit-sheet__field">
                <Label>Marque</Label>
                <Select value={form.brandId}
                  onValueChange={(brandId) =>
                    setForm({
                      ...form,
                      brandId: brandId
                    })
                  }>
                  <SelectTrigger className="produit-sheet__select">
                    <SelectValue placeholder="Choisir une marque" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {marques.map((b) => (
                        <SelectItem key={b._id} value={b._id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* ========  Categories  =========== */}
              <div className="produit-sheet__field">
                <Label>Catégorie</Label>
                <Select value={form.categoryId}
                  onValueChange={(categoryId) =>
                    setForm({
                      ...form,
                      categoryId: categoryId
                    })
                  }>
                  <SelectTrigger className="produit-sheet__select">
                    <SelectValue placeholder="Choisir une catégorie" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {categories.map((cat) => (
                        <SelectItem key={cat._id} value={cat._id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* ========  Fournisseur (facultatif)  =========== */}
            <div className="produit-sheet__field">
              <Label>Fournisseur</Label>
              <Select value={form.supplierId}
                onValueChange={(supplierId) =>
                  setForm({
                    ...form,
                    supplierId: supplierId
                  })
                }>
                <SelectTrigger className="produit-sheet__select">
                  <SelectValue placeholder="Choisir un fournisseur" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NO_SUPPLIER}>Aucun fournisseur</SelectItem>
                    {fournisseurs.map((s) => (
                      <SelectItem key={s._id} value={s._id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </section>

          <Separator />

          {/* ================= Fichiers ================= */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Fichiers</h3>

            <div className="produit-sheet__row">
              {/* ======== Image produit =========== */}
              <label className="produit-sheet__upload">
                <ImagePlus className="produit-sheet__upload-icon" />
                <span className="produit-sheet__upload-label">Image</span>
                <span className="produit-sheet__upload-hint">
                  {/* nouveau fichier choisi > fichier actuel du produit > formats acceptés */}
                  {imageFile ? imageFile.name : form.image ? `Actuelle : ${fileName(form.image)}` : 'PNG, JPG…'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => setImageFile(e.target.files[0] ?? null)}
                />
              </label>

              {/* ======== Fiche technique produit =========== */}
              <label className="produit-sheet__upload">
                <FileText className="produit-sheet__upload-icon" />
                <span className="produit-sheet__upload-label">Fiche technique</span>
                <span className="produit-sheet__upload-hint">
                  {datasheetFile ? datasheetFile.name : form.datasheet ? `Actuelle : ${fileName(form.datasheet)}` : 'PDF'}
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="sr-only"
                  onChange={(e) => setDatasheetFile(e.target.files[0] ?? null)}
                />
              </label>
            </div>
          </section>

          <Separator />

          {/* ======== Caractéristiques techniques ======== */}
          <section className="produit-sheet__section">
            <h3 className="produit-sheet__section-title">Caractéristiques techniques</h3>

            {technicalSpecifications.length === 0 && (
              <p className="produit-sheet__empty">
                Aucune caractéristique pour le moment.
              </p>
            )}

            {technicalSpecifications.map((spec, index) => (
              <div key={index} className="produit-sheet__spec">

                <Input
                  placeholder="Nom (ex : Tension)"
                  value={spec.name}
                  onChange={(e) =>
                    updateTechnicalSpecification(
                      index,
                      'name',
                      e.target.value
                    )
                  }
                />

                <Input
                  placeholder="Valeur (ex : 230 V)"
                  value={spec.value}
                  onChange={(e) =>
                    updateTechnicalSpecification(
                      index,
                      'value',
                      e.target.value
                    )
                  }
                />

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeTechnicalSpecification(index)}
                  aria-label="Supprimer la caractéristique"
                >
                  <Trash2 />
                </Button>

              </div>
            ))}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="produit-sheet__add"
              onClick={addTechnicalSpecification}
            >
              <Plus />
              Ajouter une caractéristique
            </Button>
          </section>

        </form>

        {/* footer du formulaire  */}
        <SheetFooter className="produit-sheet__footer">
          <SheetClose asChild>
            <Button type="button" variant="outline" >Annuler</Button>
          </SheetClose>
          <Button type="submit" form="produit-form" >Enregistrer</Button>
        </SheetFooter>

      </SheetContent>

    </Sheet>
  )
}
