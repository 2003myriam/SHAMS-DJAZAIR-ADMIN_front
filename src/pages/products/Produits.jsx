import { useEffect, useState } from 'react'
import axios from 'axios'
import { Download, Eye, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SearchIcon, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { saveAs } from "file-saver";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'

import Pagination from '@mui/material/Pagination'

import { ProduitSheet } from './components/ProduitSheet'
import { ImportCatalogueDialog } from './components/ImportCatalogueDialog'

import './Produits.css'
import DeleteConfirmation from './components/DeleteConfirmation'
import ProduitDetail from './components/ProduitDetail'
import { usePermission } from '@/hooks/usePermission'
import { fileUrl } from '@/lib/fileUrl'



export function Produits() {

  // ==========================================
  // Permissions (selon le rôle de l'utilisateur connecté)
  // ==========================================

  const canCreate = usePermission("products", "create")
  const canUpdate = usePermission("products", "update")
  const canDelete = usePermission("products", "delete")
  const canExport = usePermission("products", "read")

  // ==========================================
  // Produits
  // ==========================================

  const [produits, setProduits] = useState([])
  const [search, setSearch] = useState('')

  // ==========================================
  // Panneau latéral (ajout / modification)
  // ==========================================

  // panneau ouvert ou fermé
  const [sheetOpen, setSheetOpen] = useState(false)
  // delete ouvert ou fermé
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  // Stocker le nom et le id  quand on clique sur supprimer
  const [productToDelete, setProductToDelete] = useState(null)
  const [productNameToDelete, setProductNameToDelete] = useState("")
  // produit en cours de modification (null = création)
  const [currentProduct, setCurrentProduct] = useState(null)
  // détail d'un produit : id du produit + dialog ouvert ou fermé
  const [detailProductId, setDetailProductId] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  // fenêtre d'import de catalogue (CSV/Excel + dossiers d'images et de fiches)
  const [importOpen, setImportOpen] = useState(false)

  // ==========================================
  // Pagination
  // ==========================================

  const [pagination, setPagination] = useState({
    currentPage: 1,
    productsPerPage: 12,
    totalProducts: 0,
    totalPages: 0,
  })

  // ==========================================
  // Récupération des produits
  // ==========================================

  const getProducts = async (page = 1) => {
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/products?page=${page}&limit=${pagination.productsPerPage}&search=${encodeURIComponent(search)}`
      )

      setProduits(response.data.data || [])

      setPagination(
        response.data.pagination || {
          currentPage: page,
          productsPerPage: pagination.productsPerPage,
          totalProducts: 0,
          totalPages: 0,
        }
      )
    } catch (error) {

      toast.error("Impossible de récupérer les produits.")
    }
  }

  // ==========================================
  // Changement de page
  // ==========================================

  const PaginateProductPage = (event, page) => {

    getProducts(page)

  }

  // ==========================================
  // Chargement initial
  // ==========================================

  useEffect(() => {

    getProducts(1)

  }, [search])

  // ==========================================
  // Ajouter un produit
  // ==========================================

  const openCreate = () => {

    setCurrentProduct(null)
    setSheetOpen(true)

  }

  // ==========================================
  // Modifier un produit
  // ==========================================

  const openEdit = (product) => {

    setCurrentProduct(product)
    setSheetOpen(true)

  }

  // ==========================================
  // Enregistrer (appelé par le panneau quand on clique sur "Enregistrer")
  // ==========================================

  const handleSave = (data) => {

    if (currentProduct) {
      setProduits(
        produits.map((p) =>
          p._id === currentProduct._id ? { ...p, titre: data.title } : p
        )
      )
      toast.success('Produit modifié.')
    } else {
      setProduits([...produits, { _id: Date.now(), titre: data.title }])
      toast.success('Produit ajouté.')
    }

    setSheetOpen(false)

  }

  // ==========================================
  // Supprimer un produit
  // ==========================================
  const handleDelete = async (id) => {
    try {
      const token = localStorage.getItem("token");
      const response = await axios.delete(`${import.meta.env.VITE_API_URL}/products/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          }
        }
      )
      getProducts(),
        setDeleteDialogOpen(false)
    } catch (error) {


      toast.error("Impossible de supprimer le produit.")
    }
  }

  // ==========================================
  // Exporter les produits
  // ==========================================
  const handleExport = async () => {
    try {
      const token = localStorage.getItem("token");

      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/products/export`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          responseType: "blob",
        }
      );

      const fileName = "Produit_DATA";

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      saveAs(blob, `${fileName}.xlsx`);

      toast.success("Exportation réussie !");
    } catch (error) {
      // avec responseType "blob", le message d'erreur du serveur arrive sous forme de Blob
      let message = "Impossible d'exporter les produits.";
      if (error.response?.data instanceof Blob) {
        try {
          const json = JSON.parse(await error.response.data.text());
          if (json.message) message = json.message;
        } catch { /* réponse non JSON */ }
      }

      toast.error(message);
    }
  };

  return (

    <>

      <Header />

      <Main>

        {/* ==========================================
            Titre + bouton
        ========================================== */}

        <div className="produits__top">

          <div>

            <h1 className="produits__title">
              Produits
            </h1>

            <p className="produits__subtitle">
              Voici la liste de vos produits.
            </p>

          </div>
          {/* Recherche + bouton */}
          <div className="produits__toolbar">
            <div className="produits__search">
              <SearchIcon className="produits__search-icon" />
              <Input
                type="text"
                placeholder="Nom ou référence du produit..."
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

            {canExport && (
              <Button variant="outline" onClick={handleExport}>
                <Download />
                Exporter
              </Button>
            )}

            {canCreate && (
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload />
                Importer un catalogue
              </Button>
            )}

            {canCreate && (
              <Button onClick={openCreate}>
                <Plus />
                Ajouter un produit
              </Button>
            )}
          </div>

        </div>


        {/* ==========================================
            Tableau
        ========================================== */}

        <div className="produits__table">

          <Table>

            <TableHeader>

              <TableRow>

                <TableHead>
                  Image
                </TableHead>

                <TableHead>
                  Titre
                </TableHead>

                <TableHead>
                  Fournisseurs
                </TableHead>

                <TableHead>
                  Référence
                </TableHead>

                <TableHead>
                  Marque
                </TableHead>

                <TableHead>
                  Catégorie
                </TableHead>

                <TableHead className="produits__actions">
                  Actions
                </TableHead>

              </TableRow>

            </TableHeader>


            <TableBody>

              {/* Aucun produit */}

              {produits.length === 0 && (

                <TableRow>

                  <TableCell
                    colSpan={6}
                    className="produits__empty"
                  >
                    Aucun produit.
                  </TableCell>

                </TableRow>

              )}


              {/* Produits */}

              {produits.map((p) => (

                <TableRow key={p._id}>

                  {/* Image */}

                  <TableCell>

                    {p.image ? (

                      <img
                        src={fileUrl(p.image)}
                        alt={p.titre}
                        className="produit__image"
                      />

                    ) : (

                      <span>
                        Pas d'image
                      </span>

                    )}

                  </TableCell>


                  {/* Titre */}

                  <TableCell>
                    {p.titre}
                  </TableCell>
                  {/* Fournisseurs */}
                  <TableCell>
                    {p.supplierId?.name || '-'}
                  </TableCell>


                  {/* Référence */}

                  <TableCell>
                    {p.reference}
                  </TableCell>


                  {/* Marque */}

                  <TableCell>
                    {p.brandId?.name || '-'}
                  </TableCell>


                  {/* Catégorie */}

                  <TableCell>
                    {p.categoryId?.name || '-'}
                  </TableCell>


                  {/* Actions */}

                  <TableCell className="produits__actions">
                    {/* ICONE VOIR LE DÉTAIL */}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setDetailProductId(p._id)
                        setDetailOpen(true)
                      }}
                      aria-label="Voir le détail"
                    >
                      <Eye />
                    </Button>

                    {/* ICONE MODIFIER (masquée si pas la permission) */}
                    {canUpdate && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(p)}
                        aria-label="Modifier"
                      >
                        <Pencil />
                      </Button>
                    )}
                    {/* ICONE SUPPRIMER (masquée si pas la permission) */}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setProductToDelete(p._id) // je garde ID de la marque
                          setProductNameToDelete(p.titre)// je garde nom de la marque 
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


        {/* ==========================================
            Pagination
        ========================================== */}

        {pagination.totalPages > 1 && (

          <div className="produitback-pagination">

            <Pagination
              count={pagination.totalPages}
              page={pagination.currentPage}
              onChange={PaginateProductPage}
              color="primary"
            />

          </div>

        )}

      </Main>


      {/* ==========================================
          Détail d'un produit
      ========================================== */}

      <ProduitDetail
        open={detailOpen}
        onOpenChange={setDetailOpen}
        productId={detailProductId}
      />

      {/* Import de catalogue : la liste est rechargée après un import réussi */}
      <ImportCatalogueDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={() => getProducts(1)}
      />

      {/* ==========================================
          Panneau latéral (ajout / modification)
      ========================================== */}

      <ProduitSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        produits={
          currentProduct && {
            ...currentProduct,
            id: currentProduct._id,
            title: currentProduct.titre,
          }
        }
        onSave={handleSave}
      />

      {/* Panneau DE SUPPRESION */}
      < DeleteConfirmation
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => handleDelete(productToDelete)}
        productName={productNameToDelete} // envoyer le nom de la marque comme prop
      />

    </>

  )
}