// Fenêtre d'import d'un catalogue de produits.
// Étape 1 : choisir le fournisseur, le fichier CSV/Excel, le dossier d'images et le dossier de fiches techniques
// Étape 2 : "Analyser" → le backend vérifie tout et renvoie un rapport (RIEN n'est créé)
// Étape 3 : "Confirmer l'import" → le backend crée seulement les produits valides
import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { Download, FileSpreadsheet, FileText, FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import './ImportCatalogue.css'

const API = import.meta.env.VITE_API_URL

// Libellé + couleur de chaque statut renvoyé par le backend
const STATUS = {
  ok: { label: 'À créer', className: 'import-status--ok' },
  already_exists: { label: 'Existe déjà', className: 'import-status--skip' },
  duplicate_in_file: { label: 'Doublon', className: 'import-status--error' },
  error: { label: 'Erreur', className: 'import-status--error' },
}

const NO_CATEGORY = 'none'

// Libellé d'une catégorie : "Parent > Catégorie" (le backend renvoie le parent complet via populate)
const categoryLabel = (category) =>
  category.parentCategoryId?.name ? `${category.parentCategoryId.name} > ${category.name}` : category.name

// Poids lisible : 1873000 → "1,8 Mo", 78000 → "76 Ko"
const formatWeight = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
    : `${Math.round(bytes / 1024)} Ko`

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

// Message d'erreur du backend, ou message par défaut
const errorMessage = (error, fallback) => error.response?.data?.message || fallback

export function ImportCatalogueDialog({ open, onOpenChange, onImported }) {
  const [suppliers, setSuppliers] = useState([])
  const [supplierId, setSupplierId] = useState('')
  const [categories, setCategories] = useState([])
  // catégorie par défaut : utilisée seulement pour les lignes sans catégorie dans le fichier
  // ("none" car le composant Select n'accepte pas une valeur vide)
  const [defaultCategoryId, setDefaultCategoryId] = useState(NO_CATEGORY)
  const [catalog, setCatalog] = useState(null)
  const [images, setImages] = useState([])
  const [datasheets, setDatasheets] = useState([])

  const [report, setReport] = useState(null)   // rapport d'analyse
  const [result, setResult] = useState(null)   // résultat après confirmation
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)  // % d'envoi des fichiers

  // Liste des fournisseurs (une seule fois à l'ouverture)
  useEffect(() => {
    if (!open) return
    axios
      .get(`${API}/suppliers`, { params: { limit: 500 }, headers: authHeaders() })
      .then((response) => setSuppliers(response.data.data || []))
      .catch(() => toast.error('Impossible de récupérer les fournisseurs.'))
    axios
      .get(`${API}/categories`)
      .then((response) =>
        setCategories(
          (response.data.data || []).slice().sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), 'fr'))
        )
      )
      .catch(() => toast.error('Impossible de récupérer les catégories.'))
  }, [open])

  const reset = () => {
    setSupplierId('')
    setDefaultCategoryId(NO_CATEGORY)
    setCatalog(null)
    setImages([])
    setDatasheets([])
    setReport(null)
    setResult(null)
    setProgress(0)
  }

  // Une analyse non confirmée : on prévient le backend (suppression des fichiers temporaires)
  const cancelPendingImport = () => {
    if (report?.importId && !result) {
      axios.delete(`${API}/products/import/${report.importId}`, { headers: authHeaders() }).catch(() => {})
    }
    reset()
  }

  const handleOpenChange = (value) => {
    if (loading) return // pas de fermeture pendant un envoi
    if (!value) cancelPendingImport()
    onOpenChange(value)
  }

  // ---------- Étape 2 : analyse ----------
  const handleAnalyse = async () => {
    if (!supplierId) return toast.error('Choisissez le fournisseur.')
    if (!catalog) return toast.error('Choisissez le fichier catalogue (CSV ou Excel).')

    // Ordre important : les champs texte AVANT les fichiers
    const formData = new FormData()
    formData.append('supplierId', supplierId)
    if (defaultCategoryId !== NO_CATEGORY) {
      formData.append('categoryId', defaultCategoryId)
    }
    formData.append('catalog', catalog)
    images.forEach((file) => formData.append('images', file))
    datasheets.forEach((file) => formData.append('datasheets', file))

    setLoading(true)
    setProgress(0)
    try {
      const response = await axios.post(`${API}/products/import/preview`, formData, {
        headers: authHeaders(),
        onUploadProgress: (event) => {
          if (event.total) setProgress(Math.round((event.loaded / event.total) * 100))
        },
      })
      setReport(response.data.data)
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'analyser le catalogue."))
    } finally {
      setLoading(false)
    }
  }

  // ---------- Étape 3 : confirmation ----------
  const handleConfirm = async () => {
    setLoading(true)
    try {
      const response = await axios.post(
        `${API}/products/import/${report.importId}/confirm`,
        {},
        { headers: authHeaders() }
      )
      setResult(response.data.data)
      toast.success(response.data.message)
      onImported?.() // recharge la liste des produits
    } catch (error) {
      toast.error(errorMessage(error, "L'import a échoué."))
    } finally {
      setLoading(false)
    }
  }

  // Modèle CSV (route protégée → téléchargement via axios avec le token)
  const downloadTemplate = async () => {
    try {
      const response = await axios.get(`${API}/products/import/template`, {
        headers: authHeaders(),
        responseType: 'blob',
      })
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = 'modele-import-catalogue.csv'
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Impossible de télécharger le modèle.')
    }
  }

  const rows = result?.rows ?? report?.rows ?? []
  const summary = report?.summary

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className='import-dialog'>
        <DialogHeader>
          <DialogTitle>Importer un catalogue</DialogTitle>
          <DialogDescription>
            Fichier CSV ou Excel + dossier d'images + dossier de fiches techniques. Les images et fiches
            sont associées aux produits par leur nom de fichier, qui doit être la référence (ex : XPSUAK32AP.jpg).
          </DialogDescription>
        </DialogHeader>

        {/* ===== Étape 1 : formulaire ===== */}
        {!report && (
          <div className='import-form'>
            <div className='import-field'>
              <Label>Fournisseur</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger className='w-full'>
                  <SelectValue placeholder='Choisir le fournisseur' />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((supplier) => (
                    <SelectItem key={supplier._id} value={supplier._id}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className='import-field'>
              <Label>Catégorie par défaut (facultatif)</Label>
              <Select value={defaultCategoryId} onValueChange={setDefaultCategoryId}>
                <SelectTrigger className='w-full'>
                  <SelectValue placeholder='Aucune' />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CATEGORY}>Aucune (catégorie indiquée dans le fichier)</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category._id} value={category._id}>
                      {categoryLabel(category)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <small>
                Utilisée pour les produits dont la catégorie n'est pas indiquée dans le fichier.
                Si le fichier indique seulement la catégorie parente, c'est la sous-catégorie choisie ici
                qui est utilisée. Sinon, la catégorie du fichier est gardée.
              </small>
            </div>

            <div className='import-field'>
              <Label htmlFor='import-catalog'>
                <FileSpreadsheet className='import-icon' /> Fichier catalogue (.csv ou .xlsx)
              </Label>
              <input
                id='import-catalog'
                type='file'
                accept='.csv,.xlsx'
                onChange={(e) => setCatalog(e.target.files?.[0] ?? null)}
              />
              <button type='button' className='import-link' onClick={downloadTemplate}>
                <Download className='import-icon' /> Télécharger le modèle CSV
              </button>
            </div>

            <div className='import-field'>
              <Label htmlFor='import-images'>
                <FolderOpen className='import-icon' /> Dossier des images (facultatif)
              </Label>
              {/* webkitdirectory : le navigateur fait choisir un DOSSIER entier */}
              <input
                id='import-images'
                type='file'
                webkitdirectory=''
                multiple
                onChange={(e) => setImages(Array.from(e.target.files ?? []))}
              />
              {images.length > 0 && <small>{images.length} fichier(s) sélectionné(s)</small>}
            </div>

            <div className='import-field'>
              <Label htmlFor='import-datasheets'>
                <FileText className='import-icon' /> Dossier des fiches techniques PDF (facultatif)
              </Label>
              <input
                id='import-datasheets'
                type='file'
                webkitdirectory=''
                multiple
                onChange={(e) => setDatasheets(Array.from(e.target.files ?? []))}
              />
              {datasheets.length > 0 && <small>{datasheets.length} fichier(s) sélectionné(s)</small>}
            </div>

            {/* après l'envoi, le serveur analyse le fichier et convertit les images (quelques secondes) */}
            {loading && (
              <p className='import-progress'>
                {progress < 100 ? `Envoi des fichiers… ${progress}%` : 'Analyse et conversion des images…'}
              </p>
            )}
          </div>
        )}

        {/* ===== Étape 2 / 3 : rapport ===== */}
        {report && (
          <div className='import-report'>
            {result ? (
              <p className='import-result'>✅ {result.created} produit(s) créé(s) pour le fournisseur {result.supplier.name}.</p>
            ) : (
              <div className='import-summary'>
                <span>Fournisseur : <b>{report.supplier.name}</b></span>
                {report.defaultCategory && <span>Catégorie par défaut : <b>{report.defaultCategory}</b></span>}
                <span>Lignes : <b>{summary.totalRows}</b></span>
                <span className='import-status--ok'>À créer : <b>{summary.toCreate}</b></span>
                <span className='import-status--skip'>Existent déjà : <b>{summary.alreadyExisting}</b></span>
                <span className='import-status--error'>Doublons : <b>{summary.duplicatesInFile}</b></span>
                <span className='import-status--error'>Erreurs : <b>{summary.errors}</b></span>
                <span>Sans image : <b>{summary.withoutImage}</b></span>
                <span>Sans fiche : <b>{summary.withoutDatasheet}</b></span>
                {summary.imagesOptimizedWeight > 0 && (
                  <span>
                    Images (WebP 800 × 800) : <b>{formatWeight(summary.imagesOriginalWeight)} → {formatWeight(summary.imagesOptimizedWeight)}</b>
                  </span>
                )}
              </div>
            )}

            <div className='import-table'>
              <table>
                <thead>
                  <tr>
                    <th>Ligne</th>
                    <th>Référence</th>
                    <th>Titre</th>
                    <th>Statut</th>
                    <th>Catégorie</th>
                    <th>Image</th>
                    <th>Fiche</th>
                    <th>Détails</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.line}>
                      <td>{row.line}</td>
                      <td>{row.reference || '—'}</td>
                      <td>{row.titre || '—'}</td>
                      <td>
                        <span className={`import-badge ${STATUS[row.status]?.className}`}>
                          {result && row.status === 'ok' ? 'Créé' : STATUS[row.status]?.label}
                        </span>
                      </td>
                      <td>{row.category || '—'}</td>
                      <td>
                        {row.image || '—'}
                        {/* poids avant → après conversion */}
                        {row.imageOptimization && (
                          <div className='import-weight'>
                            {formatWeight(row.imageOptimization.originalSize)} → {formatWeight(row.imageOptimization.size)}
                          </div>
                        )}
                      </td>
                      <td>{row.datasheet || '—'}</td>
                      <td className='import-details'>
                        {row.errors.map((message) => <div key={message} className='import-status--error'>{message}</div>)}
                        {row.warnings.map((message) => <div key={message} className='import-status--skip'>{message}</div>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!result && report.unusedImages.length > 0 && (
              <p className='import-note'>Images non utilisées : {report.unusedImages.join(', ')}</p>
            )}
            {!result && report.unusedDatasheets.length > 0 && (
              <p className='import-note'>Fiches non utilisées : {report.unusedDatasheets.join(', ')}</p>
            )}
            {!result && report.ignoredFiles.length > 0 && (
              <p className='import-note'>Fichiers ignorés : {report.ignoredFiles.map((f) => f.name).join(', ')}</p>
            )}
          </div>
        )}

        <DialogFooter>
          {!report && (
            <Button onClick={handleAnalyse} disabled={loading}>
              {loading ? 'Analyse…' : 'Analyser'}
            </Button>
          )}
          {report && !result && (
            <>
              <Button variant='outline' onClick={cancelPendingImport} disabled={loading}>
                Recommencer
              </Button>
              <Button onClick={handleConfirm} disabled={loading || !report.importId}>
                {loading ? 'Import…' : `Confirmer l'import (${summary.toCreate})`}
              </Button>
            </>
          )}
          {result && <Button onClick={() => handleOpenChange(false)}>Fermer</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
