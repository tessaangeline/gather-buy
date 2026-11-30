
import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  getApartmentAdmins,
  updateApartmentAdminStatus,
  createApartmentAdmin,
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

  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [communityId, setCommunityId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingAdmin, setEditingAdmin] =
    useState<ApartmentAdmin | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCommunityId, setEditCommunityId] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [deletingAdminId, setDeletingAdminId] = useState<number | null>(null);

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

  // Reset and open the create form
  const handleAddClick = () => {
    setEditingAdmin(null);
    setFullName("");
    setEmail("");
    setPassword("");
    setCommunityId("");
    setShowForm((current) => !current);
  };

  // Create an apartment administrator
  const handleCreateAdmin = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (
      !fullName.trim() ||
      !email.trim() ||
      !password ||
      !communityId
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }

    if (password.length < 8) {
      toast.error("Password must contain at least 8 characters.");
      return;
    }

    try {
      setSubmitting(true);

      await createApartmentAdmin({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role: "APARTMENT_ADMIN",
        community_id: Number(communityId),
      });

      setFullName("");
      setEmail("");
      setPassword("");
      setCommunityId("");
      setShowForm(false);

      toast.success("Apartment administrator created successfully.");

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

            <label htmlFor="admin-password">Initial Password</label>
            <input
              id="admin-password"
              type="password"
              name="new-admin-password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter initial password"
              minLength={8}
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
                {submitting ? "Creating..." : "Create Admin"}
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
                      </td>

                      <td>
                        <div className="admin-actions">
                          <label className="status-toggle">
                            <input
                              type="checkbox"
                              checked={admin.is_active}
                              disabled={updatingStatusId !== null}
                              onChange={() => handleStatusChange(admin)}
                              aria-label={`Change status for ${admin.full_name}`}
                            />
                            <span className="toggle-slider" />
                          </label>

                          <button
                            type="button"
                            className="edit-admin-btn"
                            onClick={() => handleEditClick(admin)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-admin-btn"
                            onClick={() => handleDeleteAdmin(admin)}
                            disabled={deletingAdminId !== null}
                          >
                            {deletingAdminId === admin.id
                              ? "Deleting..."
                              : "Delete"}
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
    </DashboardLayout>
  );
}

export default ApartmentAdminsPage;
