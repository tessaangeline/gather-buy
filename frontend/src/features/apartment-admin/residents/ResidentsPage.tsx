
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../../components/layout/DashboardLayout";
import {
  getResidents,
  createResident,
  updateResident,
  updateResidentStatus,
  resendResidentInvitation,
  type Resident,
} from "./residentService";

import "./ResidentsPage.css";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type SortOption = "NAME" | "FLAT";

interface ResidentForm {
  full_name: string;
  email: string;
  flat_number: string;
}

const emptyForm: ResidentForm = {
  full_name: "",
  email: "",
  flat_number: "",
};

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

function ResidentsPage() {
  const [residents, setResidents] = useState<Resident[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resendingInvitationId, setResendingInvitationId] =
    useState<number | null>(null);
  const [updatingStatusId, setUpdatingStatusId] =
    useState<number | null>(null);

  // Search, filter and sort states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("NAME");

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingResident, setEditingResident] =
    useState<Resident | null>(null);
  const [form, setForm] = useState<ResidentForm>(emptyForm);

  // Fetch residents from the backend
  const fetchResidents = async () => {
    try {
      setLoading(true);

      const data = await getResidents();
      setResidents(data);
    } catch (error: unknown) {
      console.error("Failed to fetch residents:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to load residents. Please try again."
        ),
        { id: "fetch-residents-error" }
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResidents();
  }, []);

  // Search, filter and sort residents
  const filteredResidents = useMemo(() => {
    return residents
      .filter((resident) => {
        const value = search.toLowerCase().trim();

        const matchesSearch =
          resident.full_name.toLowerCase().includes(value) ||
          resident.email.toLowerCase().includes(value) ||
          (resident.flat_number || "").toLowerCase().includes(value);

        const matchesStatus =
          statusFilter === "ALL" ||
          (statusFilter === "ACTIVE" && resident.is_active) ||
          (statusFilter === "INACTIVE" && !resident.is_active);

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === "NAME") {
          return a.full_name.localeCompare(b.full_name);
        }

        return (a.flat_number || "").localeCompare(
          b.flat_number || "",
          undefined,
          { numeric: true, sensitivity: "base" }
        );
      });
  }, [residents, search, statusFilter, sortBy]);

  const activeCount = residents.filter(
    (resident) => resident.is_active
  ).length;

  const inactiveCount = residents.length - activeCount;

  // Open Add Resident modal
  const openAddModal = () => {
    setEditingResident(null);
    setForm(emptyForm);
    setShowModal(true);
  };

  // Open Edit Resident modal
  const openEditModal = (resident: Resident) => {
    setEditingResident(resident);

    setForm({
      full_name: resident.full_name,
      email: resident.email,
      flat_number: resident.flat_number || "",
    });

    setShowModal(true);
  };

  // Close modal
  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingResident(null);
    setForm(emptyForm);
  };

  // Create or update resident
  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (
      !form.full_name.trim() ||
      !form.email.trim() ||
      !form.flat_number.trim()
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }

    try {
      setSaving(true);

      if (editingResident) {
        await updateResident(editingResident.id, {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          flat_number: form.flat_number.trim(),
        });

        toast.success("Resident details updated successfully.");
      } else {
        await createResident({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          role: "RESIDENT",
          flat_number: form.flat_number.trim(),
        });

        toast.success("Invitation email sent successfully.");
      }

      setShowModal(false);
      setEditingResident(null);
      setForm(emptyForm);

      await fetchResidents();
    } catch (error: unknown) {
      console.error("Resident save failed:", error);

      toast.error(
        getErrorMessage(
          error,
          "Something went wrong. Please try again."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  // Resend invitation to an unverified resident
  const handleResendInvitation = async (resident: Resident) => {
    if (resendingInvitationId !== null) return;

    try {
      setResendingInvitationId(resident.id);

      await resendResidentInvitation(resident.id);

      toast.success(`Invitation email sent to ${resident.email}.`);
    } catch (error: unknown) {
      console.error("Failed to resend resident invitation:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to resend invitation email."
        )
      );
    } finally {
      setResendingInvitationId(null);
    }
  };

  // Activate or deactivate resident
  const handleStatusChange = async (resident: Resident) => {
    if (updatingStatusId !== null) return;

    const action = resident.is_active ? "deactivate" : "activate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${resident.full_name}?`
      )
    ) {
      return;
    }

    try {
      setUpdatingStatusId(resident.id);

      await updateResidentStatus(
        resident.id,
        !resident.is_active
      );

      toast.success(
        `Resident ${
          action === "activate" ? "activated" : "deactivated"
        } successfully.`
      );

      await fetchResidents();
    } catch (error: unknown) {
      console.error("Resident status update failed:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to update resident status."
        )
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <DashboardLayout title="Residents">
      <div className="residents-page">

        {/* Page Header */}
        <div className="residents-header">
          <div className="residents-header-content">
            <h1>Residents Management</h1>
            <p>Manage residents in your community.</p>
          </div>

          <button
            type="button"
            className="add-resident-btn"
            onClick={openAddModal}
          >
            + Add Resident
          </button>
        </div>

        {/* Summary Cards */}
        <div className="resident-stats">
          <div className="resident-stat-card">
            <span>Total Residents</span>
            <strong>{loading ? "..." : residents.length}</strong>
          </div>

          <div className="resident-stat-card">
            <span>Active Residents</span>
            <strong>{loading ? "..." : activeCount}</strong>
          </div>

          <div className="resident-stat-card">
            <span>Inactive Residents</span>
            <strong>{loading ? "..." : inactiveCount}</strong>
          </div>
        </div>

        {/* Search, Filter and Sort */}
        <div className="residents-table-card">
          <div className="residents-toolbar">

            {/* Search */}
            <div className="resident-search-wrapper">
              <svg
                className="resident-search-icon"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="11"
                  cy="11"
                  r="7"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path
                  d="m16 16 4 4"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>

              <input
                type="text"
                placeholder="Search residents by name, email or flat..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Search residents"
              />

              {search && (
                <button
                  type="button"
                  className="resident-search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            {/* Status Filter */}
            <div className="resident-filter-group">
              <label htmlFor="resident-status-filter">
                Status
              </label>

              <div className="resident-select-wrapper">
                <select
                  id="resident-status-filter"
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(
                      event.target.value as StatusFilter
                    )
                  }
                  aria-label="Filter residents by status"
                >
                  <option value="ALL">All Residents</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>

                <span className="resident-select-chevron">
                  ⌄
                </span>
              </div>
            </div>

            {/* Sort */}
            <div className="resident-filter-group">
              <label htmlFor="resident-sort-filter">
                Sort by
              </label>

              <div className="resident-select-wrapper">
                <select
                  id="resident-sort-filter"
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(
                      event.target.value as SortOption
                    )
                  }
                  aria-label="Sort residents"
                >
                  <option value="NAME">Name (A–Z)</option>
                  <option value="FLAT">Flat Number</option>
                </select>

                <span className="resident-select-chevron">
                  ⌄
                </span>
              </div>
            </div>

          </div>

          {/* Residents Table */}
          <div className="residents-table-wrapper">
            <table className="residents-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Flat Number</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="residents-message">
                        Loading residents...
                      </div>
                    </td>
                  </tr>
                ) : filteredResidents.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="residents-message">
                        {search || statusFilter !== "ALL"
                          ? "No residents match your search or filter."
                          : "No residents found. Add your first resident to get started."}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredResidents.map((resident) => (
                    <tr key={resident.id}>
                      <td className="resident-name">
                        {resident.full_name}
                      </td>

                      <td>{resident.email}</td>

                      <td>{resident.flat_number || "N/A"}</td>

                      <td>
                        <span
                          className={`resident-status ${
                            resident.is_active
                              ? "active"
                              : "inactive"
                          }`}
                        >
                          {resident.is_active
                            ? "Active"
                            : "Inactive"}
                        </span>

                        {!resident.is_verified && (
                          <span className="resident-status inactive">
                            {" "}Pending verification
                          </span>
                        )}
                      </td>

                      <td>
                        <div className="resident-actions">
                          <button
                            type="button"
                            className="resident-action-btn"
                            onClick={() =>
                              openEditModal(resident)
                            }
                          >
                            Edit
                          </button>

                          {!resident.is_verified && (
                            <button
                              type="button"
                              className="resident-action-btn"
                              disabled={resendingInvitationId !== null}
                              onClick={() =>
                                handleResendInvitation(resident)
                              }
                            >
                              {resendingInvitationId === resident.id
                                ? "Sending..."
                                : "Resend Invitation"}
                            </button>
                          )}

                          <button
                            type="button"
                            className={`resident-action-btn ${
                              resident.is_active
                                ? "deactivate-btn"
                                : "activate-btn"
                            }`}
                            disabled={updatingStatusId !== null}
                            onClick={() =>
                              handleStatusChange(resident)
                            }
                          >
                            {resident.is_active
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add / Edit Modal */}
        {showModal && (
          <div
            className="resident-modal-overlay"
            onClick={closeModal}
          >
            <div
              className="resident-modal"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="resident-modal-title"
            >
              <div className="resident-modal-header">
                <div>
                  <h2 id="resident-modal-title">
                    {editingResident
                      ? "Edit Resident"
                      : "Add Resident"}
                  </h2>

                  <p>
                    {editingResident
                      ? "Update resident account details."
                      : "Create a new resident account for your community."}
                  </p>
                </div>

                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={closeModal}
                  disabled={saving}
                  aria-label="Close modal"
                >
                  ×
                </button>
              </div>

              <form autoComplete="off" onSubmit={handleSubmit}>
                <label htmlFor="resident-full-name">
                  Full Name *
                </label>

                <input
                  id="resident-full-name"
                  type="text"
                  value={form.full_name}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      full_name: event.target.value,
                    })
                  }
                  placeholder="Enter full name"
                  required
                />

                <label htmlFor="resident-email">
                  Email Address *
                </label>

                <input
                  id="resident-email"
                  type="email"
                  autoComplete="off"
                  value={form.email}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      email: event.target.value,
                    })
                  }
                  placeholder="Enter email address"
                  required
                />

                {!editingResident && (
                  <p className="resident-invitation-note">
                    An invitation email will be sent to this address.
                    The resident can create their password using the
                    invitation link.
                  </p>
                )}

                <label htmlFor="resident-flat-number">
                  Flat Number *
                </label>

                <input
                  id="resident-flat-number"
                  type="text"
                  value={form.flat_number}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      flat_number: event.target.value,
                    })
                  }
                  placeholder="e.g. A-204"
                  required
                />

                <div className="resident-modal-actions">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="modal-submit-btn"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingResident
                        ? "Save Changes"
                        : "Send Invitation"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}

export default ResidentsPage;
