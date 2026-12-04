
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { createPortal } from "react-dom";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  getSuppliers,
  createSupplier,
  updateSupplierStatus,
  resendInvitation,
  updateUser,
  deleteUser,
  type Supplier,
} from "./userService";

import "./SuppliersPage.css";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return (
        detail
          .map((item: { msg?: string }) => item.msg)
          .filter(Boolean)
          .join(", ") || fallback
      );
    }

    if (typeof error.response?.data?.message === "string") {
      return error.response.data.message;
    }

    if (!error.response) {
      return "Unable to connect to the server. Please check your connection.";
    }
  }

  return fallback;
}

function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form
  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit form
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Action states
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [deletingSupplierId, setDeletingSupplierId] = useState<number | null>(null);
  const [resendingInvitationId, setResendingInvitationId] =
    useState<number | null>(null);

  // Action menu
  const [openActionMenu, setOpenActionMenu] = useState<number | null>(null);

  const [actionMenuPosition, setActionMenuPosition] = useState({
    top: 0,
    left: 0,
  });

  const actionMenuRef = useRef<HTMLDivElement>(null);
  const actionTriggerRef = useRef<HTMLButtonElement>(null);

  // Fetch existing Supplier accounts
  const fetchSuppliers = async () => {
    try {
      setLoading(true);

      const data = await getSuppliers();
      setSuppliers(data);
    } catch (error: unknown) {
      console.error("Failed to fetch suppliers:", error);

      toast.error(
        getErrorMessage(error, "Unable to load Supplier accounts."),
        { id: "fetch-suppliers-error" }
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  // Close action menu when clicking outside, pressing Escape,
  // scrolling, or resizing the window.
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

  // Open or close the create form
  const handleAddSupplierClick = () => {
    setShowForm((current) => !current);
    setEditingSupplier(null);

    setFullName("");
    setEmail("");
  };

  // Create a Supplier account and send invitation
  const handleCreateSupplier = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!fullName.trim() || !email.trim()) {
      toast.error("Please fill in all required fields.");
      return;
    }

    try {
      setSubmitting(true);

      const newSupplier = await createSupplier({
        full_name: fullName.trim(),
        email: email.trim(),
        role: "SUPPLIER",
      });

      setSuppliers([newSupplier]);

      setFullName("");
      setEmail("");
      setShowForm(false);

      toast.success("Invitation email sent successfully.");
    } catch (error: unknown) {
      console.error("Failed to create supplier:", error);

      toast.error(
        getErrorMessage(error, "Unable to create Supplier account.")
      );

      // Refresh the list in case another request created
      // the Supplier at the same time.
      await fetchSuppliers();
    } finally {
      setSubmitting(false);
    }
  };

  // Resend invitation to an unverified Supplier
  const handleResendInvitation = async (supplier: Supplier) => {
    if (resendingInvitationId !== null) return;

    try {
      setResendingInvitationId(supplier.id);
      setOpenActionMenu(null);

      await resendInvitation(supplier.id);

      toast.success(`Invitation email sent to ${supplier.email}.`);
    } catch (error: unknown) {
      console.error("Failed to resend Supplier invitation:", error);

      toast.error(
        getErrorMessage(error, "Unable to resend invitation email.")
      );
    } finally {
      setResendingInvitationId(null);
    }
  };

  // Open the edit form with the Supplier's current details
  const handleEditClick = (supplier: Supplier) => {
    setShowForm(false);
    setEditingSupplier(supplier);
    setEditFullName(supplier.full_name);
    setEditEmail(supplier.email);
  };

  // Update Supplier details
  const handleUpdateSupplier = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingSupplier) return;

    if (!editFullName.trim() || !editEmail.trim()) {
      toast.error("Please enter the Supplier name and email.");
      return;
    }

    try {
      setEditSubmitting(true);

      const updatedSupplier = await updateUser(editingSupplier.id, {
        full_name: editFullName.trim(),
        email: editEmail.trim(),
      });

      setSuppliers((currentSuppliers) =>
        currentSuppliers.map((supplier) =>
          supplier.id === editingSupplier.id
            ? { ...supplier, ...updatedSupplier }
            : supplier
        )
      );

      setEditingSupplier(null);

      toast.success("Supplier details updated successfully.");
    } catch (error: unknown) {
      console.error("Failed to update Supplier:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to update Supplier details. Please check the information."
        )
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  // Permanently delete Supplier account
  const handleDeleteSupplier = async (supplier: Supplier) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${supplier.full_name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setDeletingSupplierId(supplier.id);

      await deleteUser(supplier.id);

      setSuppliers((currentSuppliers) =>
        currentSuppliers.filter((item) => item.id !== supplier.id)
      );

      if (editingSupplier?.id === supplier.id) {
        setEditingSupplier(null);
      }

      setShowForm(false);

      toast.success("Supplier account deleted successfully.");
    } catch (error: unknown) {
      console.error("Failed to delete Supplier:", error);

      toast.error(
        getErrorMessage(error, "Unable to delete Supplier account.")
      );
    } finally {
      setDeletingSupplierId(null);
    }
  };

  // Activate or deactivate the Supplier
  const handleStatusChange = async (supplier: Supplier) => {
    if (updatingStatusId !== null) return;

    const newStatus = !supplier.is_active;

    try {
      setUpdatingStatusId(supplier.id);

      await updateSupplierStatus(supplier.id, newStatus);

      setSuppliers((currentSuppliers) =>
        currentSuppliers.map((item) =>
          item.id === supplier.id
            ? { ...item, is_active: newStatus }
            : item
        )
      );

      toast.success(
        `Supplier ${newStatus ? "activated" : "deactivated"} successfully.`
      );
    } catch (error: unknown) {
      console.error("Failed to update Supplier status:", error);

      toast.error(
        getErrorMessage(error, "Unable to update Supplier status.")
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const supplierExists = suppliers.length > 0;

  // Open or close the action menu
  const handleActionMenuToggle = (
    event: React.MouseEvent<HTMLButtonElement>,
    supplierId: number
  ) => {
    if (openActionMenu === supplierId) {
      setOpenActionMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    const menuWidth = 230;
    const menuHeight = 230;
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
    setOpenActionMenu(supplierId);
  };

  return (
    <DashboardLayout title="Supplier Management">
      <div className="suppliers-page">
        {/* Page Header */}
        <div className="suppliers-header">
          <div className="suppliers-header-content">
            <h1>Suppliers</h1>
            <p>Manage the Supplier account for Gather Buy.</p>
          </div>

          <button
            type="button"
            className="add-supplier-btn"
            disabled={supplierExists || loading}
            onClick={handleAddSupplierClick}
            title={
              supplierExists
                ? "A Supplier account already exists"
                : "Create a Supplier account"
            }
          >
            {showForm ? "Cancel" : "+ Add Supplier"}
          </button>
        </div>

        {/* Create Supplier Form */}
        {showForm && !supplierExists && (
          <form
            className="supplier-form"
            onSubmit={handleCreateSupplier}
            autoComplete="off"
          >
            <h2>Create Supplier Account</h2>

            <div className="supplier-form-group">
              <label htmlFor="supplier-full-name">Full Name</label>
              <input
                id="supplier-full-name"
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Enter Supplier name"
                required
              />
            </div>

            <div className="supplier-form-group">
              <label htmlFor="supplier-email">Email</label>
              <input
                id="supplier-email"
                type="email"
                name="new-supplier-email"
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter email address"
                required
              />
            </div>

            <p className="supplier-invitation-note">
              An invitation email will be sent to this address.
              The Supplier can create their password using the invitation link.
            </p>

            <div className="supplier-form-actions">
              <button
                type="button"
                className="cancel-supplier-btn"
                onClick={() => setShowForm(false)}
                disabled={submitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="submit-supplier-btn"
                disabled={submitting}
              >
                {submitting ? "Sending invitation..." : "Create Supplier"}
              </button>
            </div>
          </form>
        )}

        {/* Edit Supplier Form */}
        {editingSupplier && (
          <form
            className="supplier-form"
            onSubmit={handleUpdateSupplier}
            autoComplete="off"
          >
            <h2>Edit Supplier Details</h2>

            <div className="supplier-form-group">
              <label htmlFor="edit-supplier-name">Full Name</label>
              <input
                id="edit-supplier-name"
                type="text"
                value={editFullName}
                onChange={(event) => setEditFullName(event.target.value)}
                required
              />
            </div>

            <div className="supplier-form-group">
              <label htmlFor="edit-supplier-email">Email</label>
              <input
                id="edit-supplier-email"
                type="email"
                value={editEmail}
                onChange={(event) => setEditEmail(event.target.value)}
                required
              />
            </div>

            <div className="supplier-form-actions">
              <button
                type="button"
                className="cancel-supplier-btn"
                onClick={() => setEditingSupplier(null)}
                disabled={editSubmitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="submit-supplier-btn"
                disabled={editSubmitting}
              >
                {editSubmitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}

        {/* Supplier Details */}
        <div className="suppliers-table-container">
          <h2>Supplier Details</h2>

          {loading ? (
            <p className="suppliers-message" role="status">
              Loading Supplier details...
            </p>
          ) : suppliers.length === 0 ? (
            <div className="suppliers-empty">
              <p>No Supplier account has been created yet.</p>
              <p>You can create one using the Add Supplier button.</p>
            </div>
          ) : (
            <div
              className="suppliers-table-wrapper"
              role="region"
              aria-label="Supplier details"
              tabIndex={0}
            >
              <table className="suppliers-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Account Management</th>
                  </tr>
                </thead>

                <tbody>
                  {suppliers.map((supplier) => (
                    <tr key={supplier.id}>
                      <td className="supplier-name-cell">
                        {supplier.full_name}
                      </td>

                      <td className="supplier-email-cell">
                        {supplier.email}
                      </td>

                      <td>
                        <span
                          className={
                            supplier.is_active
                              ? "supplier-status active"
                              : "supplier-status inactive"
                          }
                        >
                          {supplier.is_active ? "Active" : "Inactive"}
                        </span>

                        {!supplier.is_verified && (
                          <span className="supplier-status inactive">
                            {" "}Pending verification
                          </span>
                        )}
                      </td>

                      <td>
                        <div className="account-actions-cell">
                          <button
                            type="button"
                            className="account-action-menu-trigger"
                            onClick={(event) =>
                              handleActionMenuToggle(event, supplier.id)
                            }
                            aria-label={`Actions for ${supplier.full_name}`}
                            aria-expanded={openActionMenu === supplier.id}
                            aria-haspopup="menu"
                            disabled={
                              updatingStatusId !== null ||
                              deletingSupplierId !== null ||
                              resendingInvitationId !== null
                            }
                          >
                            ⋮
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {supplierExists && (
          <p className="supplier-limit-note">
            Only one Supplier account is allowed in Gather Buy.
            Deactivating this account will not allow another Supplier
            to be created.
          </p>
        )}
      </div>

      {/* Action Menu */}
      {openActionMenu !== null &&
        createPortal(
          (() => {
            const supplier = suppliers.find(
              (item) => item.id === openActionMenu
            );

            if (!supplier) return null;

            return (
              <div
                ref={actionMenuRef}
                className="account-action-menu account-action-menu-portal"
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
                    handleEditClick(supplier);
                    setOpenActionMenu(null);
                  }}
                >
                  <span>✎</span>
                  Edit Supplier
                </button>

                {!supplier.is_verified && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={resendingInvitationId !== null}
                    onClick={() => handleResendInvitation(supplier)}
                  >
                    <span>✉</span>
                    {resendingInvitationId === supplier.id
                      ? "Sending invitation..."
                      : "Resend Invitation"}
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  className={
                    supplier.is_active
                      ? "danger-action"
                      : "success-action"
                  }
                  onClick={() => {
                    setOpenActionMenu(null);
                    handleStatusChange(supplier);
                  }}
                >
                  <span>{supplier.is_active ? "⊘" : "✓"}</span>
                  {supplier.is_active
                    ? "Deactivate Supplier"
                    : "Activate Supplier"}
                </button>

                <div className="account-action-menu-divider" />

                <button
                  type="button"
                  role="menuitem"
                  className="danger-action"
                  disabled={deletingSupplierId !== null}
                  onClick={() => {
                    setOpenActionMenu(null);
                    handleDeleteSupplier(supplier);
                  }}
                >
                  <span>⌫</span>
                  {deletingSupplierId === supplier.id
                    ? "Deleting..."
                    : "Delete Supplier"}
                </button>
              </div>
            );
          })(),
          document.body
        )}
    </DashboardLayout>
  );
}

export default SuppliersPage;
