
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  getApartmentAdmins,
  updateApartmentAdminStatus,
  createApartmentAdmin,
  resendInvitation,
  updateUser,
  deleteUser,
  type ApartmentAdmin,
} from "./userService";

import {
  getCommunities,
  type Community,
} from "../communities/communityService";

import "./ApartmentAdminsPage.css";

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

function ApartmentAdminsPage() {
  const [admins, setAdmins] = useState<ApartmentAdmin[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form
  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [communityId, setCommunityId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit form
  const [editingAdmin, setEditingAdmin] =
    useState<ApartmentAdmin | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCommunityId, setEditCommunityId] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Action states
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [deletingAdminId, setDeletingAdminId] = useState<number | null>(null);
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

  // Fetch apartment administrators
  const fetchAdmins = async () => {
    try {
      setLoading(true);

      const data = await getApartmentAdmins();
      setAdmins(data);
    } catch (error: unknown) {
      console.error("Failed to fetch apartment admins:", error);

      toast.error(
        getErrorMessage(error, "Unable to load apartment administrators."),
        { id: "fetch-apartment-admins-error" }
      );
    } finally {
      setLoading(false);
    }
  };

  // Fetch communities for the assignment dropdown
  const fetchCommunities = async () => {
    try {
      const data = await getCommunities();
      setCommunities(data);
    } catch (error: unknown) {
      console.error("Failed to fetch communities:", error);

      toast.error(
        getErrorMessage(error, "Unable to load communities."),
        { id: "fetch-admin-communities-error" }
      );
    }
  };

  useEffect(() => {
    fetchAdmins();
    fetchCommunities();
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

  // Reset and open the create form
  const handleAddClick = () => {
    setEditingAdmin(null);
    setFullName("");
    setEmail("");
    setCommunityId("");
    setShowForm((current) => !current);
  };

  // Create an apartment administrator and send invitation
  const handleCreateAdmin = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!fullName.trim() || !email.trim() || !communityId) {
      toast.error("Please fill in all required fields.");
      return;
    }

    try {
      setSubmitting(true);

      await createApartmentAdmin({
        full_name: fullName.trim(),
        email: email.trim(),
        role: "APARTMENT_ADMIN",
        community_id: Number(communityId),
      });

      setFullName("");
      setEmail("");
      setCommunityId("");
      setShowForm(false);

      toast.success("Invitation email sent successfully.");

      await fetchAdmins();
    } catch (error: unknown) {
      console.error("Failed to create apartment admin:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to create apartment administrator. Please check the details."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Resend invitation to an unverified administrator
  const handleResendInvitation = async (admin: ApartmentAdmin) => {
    if (resendingInvitationId !== null) return;

    try {
      setResendingInvitationId(admin.id);
      setOpenActionMenu(null);

      await resendInvitation(admin.id);

      toast.success(`Invitation email sent to ${admin.email}.`);
    } catch (error: unknown) {
      console.error("Failed to resend invitation:", error);

      toast.error(
        getErrorMessage(error, "Unable to resend invitation email.")
      );
    } finally {
      setResendingInvitationId(null);
    }
  };

  // Open the edit form
  const handleEditClick = (admin: ApartmentAdmin) => {
    setShowForm(false);
    setEditingAdmin(admin);

    setEditFullName(admin.full_name);
    setEditEmail(admin.email);
    setEditCommunityId(String(admin.community_id ?? ""));
  };

  // Update apartment administrator details
  const handleUpdateAdmin = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingAdmin) return;

    if (
      !editFullName.trim() ||
      !editEmail.trim() ||
      !editCommunityId
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }

    try {
      setEditSubmitting(true);

      const updatedAdmin = await updateUser(editingAdmin.id, {
        full_name: editFullName.trim(),
        email: editEmail.trim(),
        community_id: Number(editCommunityId),
      });

      setAdmins((currentAdmins) =>
        currentAdmins.map((admin) =>
          admin.id === editingAdmin.id
            ? { ...admin, ...updatedAdmin }
            : admin
        )
      );

      setEditingAdmin(null);

      toast.success("Apartment administrator updated successfully.");
    } catch (error: unknown) {
      console.error("Failed to update apartment admin:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to update apartment administrator. Please check the details."
        )
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  // Permanently delete an apartment administrator
  const handleDeleteAdmin = async (admin: ApartmentAdmin) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${admin.full_name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setDeletingAdminId(admin.id);

      await deleteUser(admin.id);

      setAdmins((currentAdmins) =>
        currentAdmins.filter((item) => item.id !== admin.id)
      );

      if (editingAdmin?.id === admin.id) {
        setEditingAdmin(null);
      }

      toast.success("Apartment administrator deleted successfully.");
    } catch (error: unknown) {
      console.error("Failed to delete apartment admin:", error);

      toast.error(
        getErrorMessage(error, "Unable to delete apartment administrator.")
      );
    } finally {
      setDeletingAdminId(null);
    }
  };

  // Activate or deactivate an apartment administrator
  const handleStatusChange = async (admin: ApartmentAdmin) => {
    if (updatingStatusId !== null) return;

    const newStatus = !admin.is_active;

    try {
      setUpdatingStatusId(admin.id);

      await updateApartmentAdminStatus(admin.id, newStatus);

      setAdmins((currentAdmins) =>
        currentAdmins.map((item) =>
          item.id === admin.id
            ? { ...item, is_active: newStatus }
            : item
        )
      );

      toast.success(
        `Administrator ${newStatus ? "activated" : "deactivated"} successfully.`
      );
    } catch (error: unknown) {
      console.error("Failed to update admin status:", error);

      toast.error(
        getErrorMessage(error, "Unable to update administrator status.")
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Open or close the action menu
  const handleActionMenuToggle = (
    event: React.MouseEvent<HTMLButtonElement>,
    adminId: number
  ) => {
    if (openActionMenu === adminId) {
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
    setOpenActionMenu(adminId);
  };

  return (
    <DashboardLayout title="Apartment Admins">
      <div className="admins-page">
        {/* Page Header */}
        <div className="admins-header">
          <div className="admins-header-content">
            <h2>Apartment Admin Management</h2>
            <p>Manage administrators across your communities.</p>
          </div>

          <button
            type="button"
            className="add-admin-button"
            onClick={handleAddClick}
          >
            {showForm ? "Cancel" : "+ Add Apartment Admin"}
          </button>
        </div>

        {/* Create Admin Form */}
        {showForm && (
          <form
            className="admin-form"
            onSubmit={handleCreateAdmin}
            autoComplete="off"
          >
            <h3>Add New Apartment Admin</h3>

            <label htmlFor="admin-name">Full Name</label>
            <input
              id="admin-name"
              type="text"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Enter full name"
              required
            />

            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              name="new-admin-email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter email"
              required
            />

            <label htmlFor="admin-community">Community</label>
            <select
              id="admin-community"
              value={communityId}
              onChange={(event) => setCommunityId(event.target.value)}
              required
            >
              <option value="">Select a community</option>

              {communities.map((community) => (
                <option key={community.id} value={community.id}>
                  {community.name}
                </option>
              ))}
            </select>

            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-cancel-button"
                onClick={() => setShowForm(false)}
                disabled={submitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="admin-submit-button"
                disabled={submitting || communities.length === 0}
              >
                {submitting ? "Sending invitation..." : "Create Admin"}
              </button>
            </div>
          </form>
        )}

        {/* Edit Admin Form */}
        {editingAdmin && (
          <form
            className="admin-form"
            onSubmit={handleUpdateAdmin}
            autoComplete="off"
          >
            <h3>Edit Apartment Admin</h3>

            <label htmlFor="edit-admin-name">Full Name</label>
            <input
              id="edit-admin-name"
              type="text"
              value={editFullName}
              onChange={(event) => setEditFullName(event.target.value)}
              required
            />

            <label htmlFor="edit-admin-email">Email</label>
            <input
              id="edit-admin-email"
              type="email"
              value={editEmail}
              onChange={(event) => setEditEmail(event.target.value)}
              required
            />

            <label htmlFor="edit-admin-community">Community</label>
            <select
              id="edit-admin-community"
              value={editCommunityId}
              onChange={(event) => setEditCommunityId(event.target.value)}
              required
            >
              <option value="">Select a community</option>

              {communities.map((community) => (
                <option key={community.id} value={community.id}>
                  {community.name}
                </option>
              ))}
            </select>

            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-cancel-button"
                onClick={() => setEditingAdmin(null)}
                disabled={editSubmitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="admin-submit-button"
                disabled={editSubmitting || communities.length === 0}
              >
                {editSubmitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}

        {/* Administrators Table */}
        <div className="admins-table-container">
          <div className="admins-table-heading">
            <h3>Registered Apartment Admins</h3>
            <span>
              {admins.length}{" "}
              {admins.length === 1 ? "administrator" : "administrators"}
            </span>
          </div>

          {loading ? (
            <p className="admins-message" role="status">
              Loading administrators...
            </p>
          ) : admins.length === 0 ? (
            <p className="admins-message">
              No apartment administrators registered yet.
            </p>
          ) : (
            <div
              className="admins-table-wrapper"
              role="region"
              aria-label="Registered apartment administrators"
              tabIndex={0}
            >
              <table className="admins-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Community</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {admins.map((admin) => (
                    <tr key={admin.id}>
                      <td className="admin-name-cell">
                        {admin.full_name}
                      </td>

                      <td>{admin.email}</td>

                      <td>
                        {communities.find(
                          (community) =>
                            community.id === admin.community_id
                        )?.name ?? "Not assigned"}
                      </td>

                      <td>
                        <span
                          className={
                            admin.is_active
                              ? "admin-status active"
                              : "admin-status inactive"
                          }
                        >
                          {admin.is_active ? "Active" : "Inactive"}
                        </span>

                        {!admin.is_verified && (
                          <span className="admin-status inactive">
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
                              handleActionMenuToggle(event, admin.id)
                            }
                            aria-label={`Actions for ${admin.full_name}`}
                            aria-expanded={openActionMenu === admin.id}
                            aria-haspopup="menu"
                            disabled={
                              updatingStatusId !== null ||
                              deletingAdminId !== null ||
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
      </div>

      {/* Action Menu */}
      {openActionMenu !== null &&
        createPortal(
          (() => {
            const admin = admins.find(
              (item) => item.id === openActionMenu
            );

            if (!admin) return null;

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
                    handleEditClick(admin);
                    setOpenActionMenu(null);
                  }}
                >
                  <span>✎</span>
                  Edit Administrator
                </button>

                {!admin.is_verified && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={resendingInvitationId !== null}
                    onClick={() => handleResendInvitation(admin)}
                  >
                    <span>✉</span>
                    {resendingInvitationId === admin.id
                      ? "Sending invitation..."
                      : "Resend Invitation"}
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  className={
                    admin.is_active
                      ? "danger-action"
                      : "success-action"
                  }
                  onClick={() => {
                    setOpenActionMenu(null);
                    handleStatusChange(admin);
                  }}
                >
                  <span>{admin.is_active ? "⊘" : "✓"}</span>
                  {admin.is_active
                    ? "Deactivate Administrator"
                    : "Activate Administrator"}
                </button>

                <div className="account-action-menu-divider" />

                <button
                  type="button"
                  role="menuitem"
                  className="danger-action"
                  disabled={deletingAdminId !== null}
                  onClick={() => {
                    setOpenActionMenu(null);
                    handleDeleteAdmin(admin);
                  }}
                >
                  <span>⌫</span>
                  {deletingAdminId === admin.id
                    ? "Deleting..."
                    : "Delete Administrator"}
                </button>
              </div>
            );
          })(),
          document.body
        )}
    </DashboardLayout>
  );
}

export default ApartmentAdminsPage;
