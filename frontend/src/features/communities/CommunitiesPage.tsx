
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../components/layout/DashboardLayout";
import {
  getCommunities,
  createCommunity,
  updateCommunity,
  deleteCommunity,
  type Community,
} from "./communityService";

import "./CommunitiesPage.css";

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item: { msg?: string }) => item.msg)
        .filter(Boolean)
        .join(", ") || fallback;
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

function CommunitiesPage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingCommunity, setEditingCommunity] =
    useState<Community | null>(null);
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const fetchCommunities = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getCommunities();
      setCommunities(data);
    } catch (error: unknown) {
      console.error("Failed to fetch communities:", error);

      toast.error(
        getErrorMessage(error, "Unable to load communities. Please try again."),
        { id: "fetch-communities-error" }
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCommunities();
  }, [fetchCommunities]);

  const handleCreateCommunity = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const trimmedName = name.trim();
    const trimmedAddress = address.trim();

    if (!trimmedName || !trimmedAddress) {
      toast.error("Please enter both the community name and address.");
      return;
    }

    try {
      setSubmitting(true);

      await createCommunity({
        name: trimmedName,
        address: trimmedAddress,
      });

      setName("");
      setAddress("");
      setShowForm(false);

      toast.success("Community created successfully.");

      await fetchCommunities();
    } catch (error: unknown) {
      console.error("Failed to create community:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to create community. Please try again."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditClick = (community: Community) => {
    setShowForm(false);
    setEditingCommunity(community);
    setEditName(community.name);
    setEditAddress(community.address);
  };

  const handleUpdateCommunity = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!editingCommunity) return;

    const trimmedName = editName.trim();
    const trimmedAddress = editAddress.trim();

    if (!trimmedName || !trimmedAddress) {
      toast.error("Please enter both the community name and address.");
      return;
    }

    try {
      setEditSubmitting(true);

      const updatedCommunity = await updateCommunity(
        editingCommunity.id,
        {
          name: trimmedName,
          address: trimmedAddress,
        }
      );

      setCommunities((currentCommunities) =>
        currentCommunities.map((community) =>
          community.id === editingCommunity.id
            ? updatedCommunity
            : community
        )
      );

      setEditingCommunity(null);
      toast.success("Community updated successfully.");
    } catch (error: unknown) {
      console.error("Failed to update community:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to update community. Please try again."
        )
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeleteCommunity = async (community: Community) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${community.name}?`
    );

    if (!confirmed) return;

    try {
      await deleteCommunity(community.id);

      setCommunities((currentCommunities) =>
        currentCommunities.filter(
          (item) => item.id !== community.id
        )
      );

      if (editingCommunity?.id === community.id) {
        setEditingCommunity(null);
      }

      toast.success(`${community.name} deleted successfully.`);
    } catch (error: unknown) {
      console.error("Failed to delete community:", error);

      toast.error(
        getErrorMessage(
          error,
          "Unable to delete community. Please try again."
        )
      );
    }
  };

  return (
    <DashboardLayout title="Communities">
      <div className="communities-page">
        <div className="communities-header">
          <div className="communities-header-content">
            <h2>Community Management</h2>
            <p>Manage all registered communities on the platform.</p>
          </div>

          <button
            type="button"
            className="add-community-button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setEditingCommunity(null);
            }}
          >
            {showForm ? "Cancel" : "+ Add Community"}
          </button>
        </div>

        {showForm && (
          <form
            className="community-form"
            onSubmit={handleCreateCommunity}
          >
            <h3>Add New Community</h3>

            <label htmlFor="community-name">Community Name</label>
            <input
              id="community-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Enter community name"
              required
            />

            <label htmlFor="community-address">Address</label>
            <textarea
              id="community-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Enter community address"
              required
            />

            <div className="community-form-actions">
              <button
                type="button"
                className="cancel-button"
                onClick={() => setShowForm(false)}
                disabled={submitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="submit-button"
                disabled={submitting}
              >
                {submitting ? "Creating..." : "Create Community"}
              </button>
            </div>
          </form>
        )}

        {editingCommunity && (
          <form
            className="community-form"
            onSubmit={handleUpdateCommunity}
          >
            <h3>Edit Community</h3>

            <label htmlFor="edit-community-name">
              Community Name
            </label>
            <input
              id="edit-community-name"
              type="text"
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              placeholder="Enter community name"
              required
            />

            <label htmlFor="edit-community-address">
              Address
            </label>
            <textarea
              id="edit-community-address"
              value={editAddress}
              onChange={(event) => setEditAddress(event.target.value)}
              placeholder="Enter community address"
              required
            />

            <div className="community-form-actions">
              <button
                type="button"
                className="cancel-button"
                onClick={() => setEditingCommunity(null)}
                disabled={editSubmitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="submit-button"
                disabled={editSubmitting}
              >
                {editSubmitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}

        <section className="communities-table-container">
          <div className="communities-table-heading">
            <h3>Registered Communities</h3>
            <span>
              {communities.length}{" "}
              {communities.length === 1 ? "community" : "communities"}
            </span>
          </div>

          {loading ? (
            <p className="communities-message" role="status">
              Loading communities...
            </p>
          ) : communities.length === 0 ? (
            <div className="communities-message">
              <p>No communities registered yet.</p>
              <span>Add your first community to get started.</span>
            </div>
          ) : (
            <div
              className="communities-table-wrapper"
              role="region"
              aria-label="Registered communities"
              tabIndex={0}
            >
              <table className="communities-table">
                <thead>
                  <tr>
                    <th>Community Name</th>
                    <th>Address</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {communities.map((community) => (
                    <tr key={community.id}>
                      <td className="community-name-cell">
                        {community.name}
                      </td>

                      <td className="community-address-cell">
                        {community.address}
                      </td>

                      <td>
                        <div className="community-actions">
                          <button
                            type="button"
                            className="edit-community-btn"
                            onClick={() => handleEditClick(community)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-community-btn"
                            onClick={() => handleDeleteCommunity(community)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

export default CommunitiesPage;
