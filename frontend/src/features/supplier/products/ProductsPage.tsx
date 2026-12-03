
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../../components/layout/DashboardLayout";

import {
  getProducts,
  createProduct,
  updateProduct,
  adjustProductStock,
  updateProductStatus,
  getProductStats,
} from "./productService";

import type {
  Product,
  CreateProductData,
  ProductStats,
} from "./productService";

import "./ProductsPage.css";

const PAGE_SIZE = 10;

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item: { loc?: (string | number)[]; msg?: string }) => {
          const field = item.loc?.at(-1) ?? "Field";
          return `${field}: ${item.msg ?? "Invalid value"}`;
        })
        .join(", ");
    }

    if (!error.response) {
      return "Unable to connect to the server. Please try again.";
    }
  }

  return fallback;
};

const getProductImageUrl = (imageUrl: string) => {
  return imageUrl.startsWith("http")
    ? imageUrl
    : `http://localhost:8000${imageUrl}`;
};

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stats, setStats] = useState<ProductStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);

  const [formData, setFormData] = useState<CreateProductData>({
    name: "",
    description: "",
    unit: "",
    retail_price: 0,
    stock_on_hand: 0,
  });

  const [selectedImage, setSelectedImage] = useState<File | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [editFormData, setEditFormData] = useState({
    name: "",
    description: "",
    unit: "",
    retail_price: "",
  });

  const [editImage, setEditImage] = useState<File | undefined>();
  const [updating, setUpdating] = useState(false);

  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [stockOperation, setStockOperation] = useState<"ADD" | "REMOVE">("ADD");
  const [stockQuantity, setStockQuantity] = useState("");
  const [adjustingStock, setAdjustingStock] = useState(false);

  const [openActionMenu, setOpenActionMenu] = useState<number | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("");

  const [actionMenuPosition, setActionMenuPosition] = useState({
    top: 0,
    left: 0,
  });

  const actionMenuRef = useRef<HTMLDivElement>(null);
  const actionTriggerRef = useRef<HTMLButtonElement>(null);

  const productFormRef = useRef<HTMLFormElement>(null);
  const stockFormRef = useRef<HTMLFormElement>(null);

  // Fetch products.
  const fetchProducts = async (
    page: number = currentPage,
    search: string = searchTerm,
    availability: string = availabilityFilter
  ) => {
    try {
      setLoading(true);

      const skip = (page - 1) * PAGE_SIZE;

      const data = await getProducts(
        skip,
        PAGE_SIZE,
        search,
        availability
      );

      setProducts(data);
      setHasNextPage(data.length === PAGE_SIZE);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Unable to load products. Please try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  // Fetch product statistics.
  const fetchProductStats = async () => {
    try {
      const data = await getProductStats();
      setStats(data);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Failed to load product statistics.")
      );
    }
  };

  // Handle create form input changes.
  const handleInputChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Create a product.
  const handleCreateProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (Number(formData.retail_price) < 0) {
      toast.error("Retail price cannot be negative.");
      return;
    }

    if (Number(formData.stock_on_hand) < 0) {
      toast.error("Initial stock cannot be negative.");
      return;
    }

    try {
      setSubmitting(true);

      await createProduct({
        ...formData,
        retail_price: Number(formData.retail_price),
        stock_on_hand: Number(formData.stock_on_hand),
        file: selectedImage,
      });

      toast.success("Product created successfully.");

      setFormData({
        name: "",
        description: "",
        unit: "",
        retail_price: 0,
        stock_on_hand: 0,
      });

      setSelectedImage(undefined);
      setShowAddForm(false);
      setCurrentPage(1);

      await Promise.all([
        fetchProducts(1, searchTerm, availabilityFilter),
        fetchProductStats(),
      ]);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Unable to create product. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Open the edit form.
  const handleEditClick = (product: Product) => {
    setEditingProduct(product);

    setEditFormData({
      name: product.name,
      description: product.description || "",
      unit: product.unit,
      retail_price: String(product.retail_price),
    });

    setEditImage(undefined);

    window.setTimeout(() => {
      productFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  // Update product details.
  const handleUpdateProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!editingProduct || updating) return;

    const retailPrice = Number(editFormData.retail_price);

    if (!Number.isFinite(retailPrice) || retailPrice < 0) {
      toast.error("Please enter a valid retail price.");
      return;
    }

    try {
      setUpdating(true);

      await updateProduct(editingProduct.id, {
        ...editFormData,
        retail_price: retailPrice,
        file: editImage,
      });

      toast.success("Product updated successfully.");

      setEditingProduct(null);
      setEditImage(undefined);

      await Promise.all([
        fetchProducts(currentPage, searchTerm, availabilityFilter),
        fetchProductStats(),
      ]);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Unable to update product.")
      );
    } finally {
      setUpdating(false);
    }
  };

  // Adjust product stock.
  const handleStockAdjustment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!stockProduct || adjustingStock) return;

    const quantity = Number(stockQuantity);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      toast.error("Please enter a valid positive whole number.");
      return;
    }

    const availableStock =
      stockProduct.stock_on_hand - stockProduct.stock_reserved;

    if (stockOperation === "REMOVE" && quantity > availableStock) {
      toast.error(
        `You can only remove up to ${availableStock} available units.`
      );
      return;
    }

    try {
      setAdjustingStock(true);

      await adjustProductStock(
        stockProduct.id,
        quantity,
        stockOperation
      );

      toast.success(
        stockOperation === "ADD"
          ? "Stock added successfully."
          : "Stock removed successfully."
      );

      setStockProduct(null);
      setStockQuantity("");

      await Promise.all([
        fetchProducts(currentPage, searchTerm, availabilityFilter),
        fetchProductStats(),
      ]);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Unable to adjust stock. Please try again.")
      );
    } finally {
      setAdjustingStock(false);
    }
  };

  // Activate or deactivate a product.
  const handleProductStatus = async (product: Product) => {
    if (statusUpdatingId !== null) return;

    try {
      setStatusUpdatingId(product.id);

      await updateProductStatus(product.id, !product.is_active);

      toast.success(
        product.is_active
          ? "Product deactivated successfully."
          : "Product activated successfully."
      );

      await Promise.all([
        fetchProducts(currentPage, searchTerm, availabilityFilter),
        fetchProductStats(),
      ]);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Unable to update product status.")
      );
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleActionMenuToggle = (
    event: React.MouseEvent<HTMLButtonElement>,
    productId: number
  ) => {
    if (openActionMenu === productId) {
      setOpenActionMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    const menuWidth = 210;
    const menuHeight = 180;
    const spacing = 8;

    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards =
      spaceBelow < menuHeight + spacing &&
      rect.top > menuHeight + spacing;

    const top = openUpwards
      ? rect.top - menuHeight - spacing
      : rect.bottom + spacing;

    const left = Math.max(
      8,
      Math.min(
        rect.right - menuWidth,
        window.innerWidth - menuWidth - 8
      )
    );

    actionTriggerRef.current = event.currentTarget;
    setActionMenuPosition({ top, left });
    setOpenActionMenu(productId);
  };

  // Search automatically as the user types, with a short debounce.
  // This avoids sending a request for every single keystroke.
  const initialSearchEffect = useRef(true);
  const searchDebounceRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    // The existing page effect handles the initial load.
    if (initialSearchEffect.current) {
      initialSearchEffect.current = false;
      return;
    }

    searchDebounceRef.current = window.setTimeout(() => {
      // Start from page 1 whenever the search query changes.
      if (currentPage !== 1) {
        setCurrentPage(1);
      } else {
        fetchProducts(1, searchTerm.trim(), availabilityFilter);
      }
    }, 350);

    return () => {
      if (searchDebounceRef.current !== undefined) {
        window.clearTimeout(searchDebounceRef.current);
      }
    };
  }, [searchTerm]);

  // Fetch data when the current page changes.
  useEffect(() => {
    fetchProducts(currentPage, searchTerm.trim(), availabilityFilter);
  }, [currentPage]);

  useEffect(() => {
    fetchProductStats();
  }, []);

  // Scroll to the stock form when it opens.
  useEffect(() => {
      if (!stockProduct) return;

      searchDebounceRef.current = window.setTimeout(() => {
        stockFormRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 100);

      return () => {
        if (searchDebounceRef.current !== null) {
          window.clearTimeout(searchDebounceRef.current);
        }
      };
    }, [stockProduct]);

    useEffect(() => {
    if (openActionMenu === null) return;

    const handleOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;

      if (
        actionMenuRef.current?.contains(target) ||
        actionTriggerRef.current?.contains(target)
      ) {
        return;
      }

      setOpenActionMenu(null);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenActionMenu(null);
      }
    };

    const handleScroll = () => {
      setOpenActionMenu(null);
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [openActionMenu]);

  const totalPages = Math.max(
    1,
    Math.ceil((stats?.total_products ?? 0) / PAGE_SIZE)
  );

  return (
    <DashboardLayout title="Products">
      <div className="products-page">
        {/* Page Header */}
        <div className="products-page-header">
          <div>
            <h2>Products</h2>
            <p>Manage your product catalogue and inventory.</p>
          </div>

          <button
            type="button"
            className="add-product-btn"
            onClick={() => {
              setShowAddForm((previous) => !previous);
              setEditingProduct(null);
              setStockProduct(null);
            }}
          >
            {showAddForm ? "Close Form" : "+ Add Product"}
          </button>
        </div>

        {/* Add Product Form */}
        {showAddForm && (
          <form
            className="product-form-container product-form-section"
            onSubmit={handleCreateProduct}
          >
            <h3>Add New Product</h3>

            <label htmlFor="product-name">Product Name</label>
            <input
              id="product-name"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="Enter product name"
              required
            />

            <label htmlFor="product-description">Description</label>
            <textarea
              id="product-description"
              name="description"
              value={formData.description ?? ""}
              onChange={handleInputChange}
              placeholder="Enter product description"
            />

            <label htmlFor="product-unit">Unit</label>
            <input
              id="product-unit"
              name="unit"
              value={formData.unit}
              onChange={handleInputChange}
              placeholder="e.g. kg, litre, packet"
              required
            />

            <label htmlFor="product-price">Retail Price (₹)</label>
            <input
              id="product-price"
              type="number"
              name="retail_price"
              value={formData.retail_price}
              onChange={handleInputChange}
              min="0"
              step="0.01"
              required
            />

            <label htmlFor="product-stock">Initial Stock</label>
            <input
              id="product-stock"
              type="number"
              name="stock_on_hand"
              value={formData.stock_on_hand}
              onChange={handleInputChange}
              min="0"
              step="1"
              required
            />

            <label htmlFor="product-image">Product Image</label>
            <input
              id="product-image"
              type="file"
              accept="image/*"
              onChange={(event) =>
                setSelectedImage(event.target.files?.[0])
              }
            />

            <div className="product-form-actions">
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setSelectedImage(undefined);
                }}
                disabled={submitting}
              >
                Cancel
              </button>

              <button type="submit" disabled={submitting}>
                {submitting ? "Creating..." : "Create Product"}
              </button>
            </div>
          </form>
        )}

        {/* Edit Product Form */}
        {editingProduct && (
          <form
            ref={productFormRef}
            className="product-form-container edit-product-form product-form-section"
            onSubmit={handleUpdateProduct}
          >
            <h3>Edit Product</h3>

            <div className="edit-product-header">
              {editImage ? (
                <img
                  src={URL.createObjectURL(editImage)}
                  alt="Selected product"
                  className="edit-product-image"
                />
              ) : editingProduct.image_url ? (
                <img
                  src={getProductImageUrl(editingProduct.image_url)}
                  alt={editingProduct.name}
                  className="edit-product-image"
                />
              ) : (
                <div className="edit-product-image-placeholder">
                  No image
                </div>
              )}

              <div className="edit-product-heading">
                <h4>{editingProduct.name}</h4>
                <p>Update product information</p>
              </div>
            </div>

            <div className="edit-product-grid">
              <div className="edit-field">
                <label htmlFor="edit-product-name">Product Name</label>
                <input
                  id="edit-product-name"
                  name="name"
                  value={editFormData.name}
                  onChange={(event) =>
                    setEditFormData((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  required
                />
              </div>

              <div className="edit-field">
                <label htmlFor="edit-product-unit">Unit</label>
                <input
                  id="edit-product-unit"
                  name="unit"
                  value={editFormData.unit}
                  onChange={(event) =>
                    setEditFormData((previous) => ({
                      ...previous,
                      unit: event.target.value,
                    }))
                  }
                  required
                />
              </div>

              <div className="edit-field">
                <label htmlFor="edit-product-price">Retail Price (₹)</label>
                <input
                  id="edit-product-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={editFormData.retail_price}
                  onChange={(event) =>
                    setEditFormData((previous) => ({
                      ...previous,
                      retail_price: event.target.value,
                    }))
                  }
                  required
                />
              </div>

              <div className="edit-field full-width">
                <label htmlFor="edit-product-description">Description</label>
                <textarea
                  id="edit-product-description"
                  name="description"
                  value={editFormData.description}
                  onChange={(event) =>
                    setEditFormData((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="edit-field full-width">
                <label htmlFor="edit-product-image">
                  Replace Product Image (optional)
                </label>
                <input
                  id="edit-product-image"
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    setEditImage(event.target.files?.[0])
                  }
                />
              </div>
            </div>

            <div className="product-form-actions">
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setEditImage(undefined);
                }}
                disabled={updating}
              >
                Cancel
              </button>

              <button type="submit" disabled={updating}>
                {updating ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}

        {/* Stock Management Form */}
        
        {stockProduct && (
          <form
            ref={stockFormRef}
            className="product-form-container stock-form product-form-section"
            onSubmit={handleStockAdjustment}
          >
            <h3>Manage Stock</h3>

            <div className="stock-product-info">
              {stockProduct.image_url ? (
                <img
                  src={getProductImageUrl(stockProduct.image_url)}
                  alt={stockProduct.name}
                  className="stock-product-image"
                />
              ) : (
                <div className="stock-product-image-placeholder">
                  No Image
                </div>
              )}

              <div>
                <h4>{stockProduct.name}</h4>
                <p>{stockProduct.unit}</p>
              </div>
            </div>

            <div className="stock-overview">
              <div className="stock-stat-card">
                <span>Current Stock</span>
                <h3>{stockProduct.stock_on_hand}</h3>
              </div>

              <div className="stock-stat-card reserved">
                <span>Reserved Stock</span>
                <h3>{stockProduct.stock_reserved}</h3>
              </div>

              <div className="stock-stat-card available">
                <span>Available Stock</span>
                <h3>
                  {stockProduct.stock_on_hand - stockProduct.stock_reserved}
                </h3>
              </div>
            </div>

            <label className="stock-operation-label">
              Select Operation
            </label>

            <div className="stock-operation-options">
              <button
                type="button"
                className={`stock-operation-btn add-stock ${
                  stockOperation === "ADD" ? "selected" : ""
                }`}
                onClick={() => setStockOperation("ADD")}
              >
                <span>+</span>
                Add Stock
              </button>

              <button
                type="button"
                className={`stock-operation-btn remove-stock ${
                  stockOperation === "REMOVE" ? "selected" : ""
                }`}
                onClick={() => setStockOperation("REMOVE")}
              >
                <span>−</span>
                Remove Stock
              </button>
            </div>

            <label className="stock-quantity-label" htmlFor="stock-quantity">
              Quantity
            </label>

            <input
              id="stock-quantity"
              type="number"
              min="1"
              step="1"
              value={stockQuantity}
              onChange={(event) => setStockQuantity(event.target.value)}
              placeholder="Enter quantity"
              required
            />

            <div className="product-form-actions">
              <button
                type="button"
                onClick={() => {
                  setStockProduct(null);
                  setStockQuantity("");
                }}
                disabled={adjustingStock}
              >
                Cancel
              </button>

              <button type="submit" disabled={adjustingStock}>
                {adjustingStock ? "Updating..." : "Update Stock"}
              </button>
            </div>
          </form>
        )}

        {/* Summary Cards */}
        <div className="products-summary">
          <div className="summary-card">
            <h3>{stats?.total_products ?? "—"}</h3>
            <p>Total Products</p>
          </div>

          <div className="summary-card">
            <h3>{stats?.active_products ?? "—"}</h3>
            <p>Active Products</p>
          </div>

          <div className="summary-card">
            <h3>{stats?.out_of_stock ?? "—"}</h3>
            <p>Out of Stock</p>
          </div>
        </div>

        {/* Product Search and Filters */}
        <div className="product-filters">
          <div className="product-search">
            <span className="product-search-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="19"
                height="19"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
            </span>

            <input
              type="text"
              placeholder="Search products by name..."
              aria-label="Search products"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  if (searchDebounceRef.current !== undefined) {
                    window.clearTimeout(searchDebounceRef.current);
                  }
                  setCurrentPage(1);
                  fetchProducts(1, searchTerm.trim(), availabilityFilter);
                }
              }}
            />

            <button
              type="button"
              className="product-search-button"
              onClick={() => {
                if (searchDebounceRef.current !== undefined) {
                  window.clearTimeout(searchDebounceRef.current);
                }
                setCurrentPage(1);
                fetchProducts(1, searchTerm.trim(), availabilityFilter);
              }}
            >
              Search
            </button>
          </div>

          <div className="product-filter-select">
            <select
              value={availabilityFilter}
              onChange={(event) => {
                const value = event.target.value;

                setAvailabilityFilter(value);
                setCurrentPage(1);
                fetchProducts(1, searchTerm, value);
              }}
              aria-label="Filter products by availability"
            >
              <option value="">All Products</option>
              <option value="available">In Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <button
            type="button"
            className="clear-filters-btn"
            onClick={() => {
              if (searchDebounceRef.current !== undefined) {
                window.clearTimeout(searchDebounceRef.current);
              }
              setSearchTerm("");
              setAvailabilityFilter("");
              setCurrentPage(1);
              fetchProducts(1, "", "");
            }}
            disabled={!searchTerm && !availabilityFilter}
          >
            Clear filters
          </button>
        </div>

        {/* Products Table */}
        <div className="products-table-container">
          <h3>Product Catalogue</h3>

          {loading ? (
            <p className="products-message">Loading products...</p>
          ) : products.length === 0 ? (
            <p className="products-message">
              No products found. Add your first product.
            </p>
          ) : (
            <div className="products-table-wrapper">
              <table className="products-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Unit</th>
                    <th>Retail Price</th>
                    <th>Available Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {products.map((product) => {
                    const availableStock =
                      product.stock_on_hand - product.stock_reserved;

                    const isMenuOpen = openActionMenu === product.id;
                    const isStatusUpdating =
                      statusUpdatingId === product.id;

                    return (
                      <tr key={product.id}>
                        <td>
                          <div className="product-info">
                            {product.image_url ? (
                              <img
                                src={getProductImageUrl(product.image_url)}
                                alt={product.name}
                                className="product-thumbnail"
                              />
                            ) : (
                              <div className="product-image-placeholder">
                                No image
                              </div>
                            )}

                            <span>{product.name}</span>
                          </div>
                        </td>

                        <td>{product.unit}</td>

                        <td>
                          ₹{Number(product.retail_price).toFixed(2)}
                        </td>

                        <td>{availableStock}</td>

                        <td>
                          <span
                            className={`product-status ${
                              product.is_active ? "active" : "inactive"
                            }`}
                          >
                            {product.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td>
                          <div className="product-actions">
                            <div className="action-menu-wrapper">
                              <button
                                type="button"
                                className="action-menu-trigger"
                                onClick={(event) => handleActionMenuToggle(event, product.id)}
                                aria-label={`Actions for ${product.name}`}
                                aria-expanded={isMenuOpen}
                                aria-haspopup="menu"
                                disabled={isStatusUpdating}
                              >
                                ⋮
                              </button>

                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>


            </div>
          )}

          {/* Pagination */}
          <div className="pagination-container">
            <button
              type="button"
              disabled={currentPage === 1 || loading}
              onClick={() => setCurrentPage((previous) => previous - 1)}
            >
              Previous
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              disabled={!hasNextPage || loading}
              onClick={() => setCurrentPage((previous) => previous + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {openActionMenu !== null &&
        createPortal(
          (() => {
            const product = products.find(
              (item) => item.id === openActionMenu
            );

            if (!product) return null;

            return (
              <div
                ref={actionMenuRef}
                className="action-menu action-menu-portal"
                style={{
                  top: `${actionMenuPosition.top}px`,
                  left: `${actionMenuPosition.left}px`,
                }}
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleEditClick(product);
                    setStockProduct(null);
                    setShowAddForm(false);
                    setOpenActionMenu(null);
                  }}
                >
                  <span>✎</span>
                  Edit Product
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setStockProduct(product);
                    setStockOperation("ADD");
                    setStockQuantity("");
                    setEditingProduct(null);
                    setShowAddForm(false);
                    setOpenActionMenu(null);
                  }}
                >
                  <span>▤</span>
                  Manage Stock
                </button>

                <div className="action-menu-divider" />

                <button
                  type="button"
                  role="menuitem"
                  className={
                    product.is_active
                      ? "danger-action"
                      : "success-action"
                  }
                  onClick={() => {
                    setOpenActionMenu(null);
                    handleProductStatus(product);
                  }}
                >
                  <span>{product.is_active ? "⊘" : "✓"}</span>
                  {product.is_active
                    ? "Deactivate Product"
                    : "Activate Product"}
                </button>
              </div>
            );
          })(),
          document.body
        )}
    </DashboardLayout>
  );
}

export default ProductsPage;
