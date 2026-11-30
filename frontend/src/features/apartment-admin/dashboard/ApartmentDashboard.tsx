
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../../components/layout/DashboardLayout";
import api from "../../../services/api";
import "./ApartmentDashboard.css";

interface Resident {
  id: number;
  full_name: string;
  email: string;
  flat_number: string | null;
  is_active: boolean;
}

interface ResidentStats {
  total: number;
  active: number;
  inactive: number;
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }
  }

  return "Unable to load community information. Please try again.";
}

function ApartmentDashboard() {
  const [residents, setResidents] = useState<Resident[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        const response = await api.get("/users/residents");
        setResidents(response.data);
      } catch (error: unknown) {
        console.error("Apartment dashboard loading failed:", error);

        toast.error(getErrorMessage(error), {
          id: "apartment-dashboard-load-error",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const stats: ResidentStats = {
    total: residents.length,
    active: residents.filter((resident) => resident.is_active).length,
    inactive: residents.filter((resident) => !resident.is_active).length,
  };

  const statCards = [
    {
      title: "Total Residents",
      value: stats.total,
      description: "Residents in your community",
      icon: "♙",
      className: "apartment-total",
    },
    {
      title: "Active Residents",
      value: stats.active,
      description: "Currently active accounts",
      icon: "✓",
      className: "apartment-active",
    },
    {
      title: "Inactive Residents",
      value: stats.inactive,
      description: "Deactivated accounts",
      icon: "○",
      className: "apartment-inactive",
    },
  ];

  const recentResidents = residents.slice(0, 5);

  return (
    <DashboardLayout title="Dashboard">
      <div className="apartment-dashboard">
        <div className="apartment-dashboard-header">
          <div className="apartment-dashboard-heading">
            <h2>Community Overview</h2>
            <p>
              Manage residents and monitor your community on Gather Buy.
            </p>
          </div>

          <Link
            to="/apartment-admin/residents"
            className="apartment-primary-button"
          >
            + Manage Residents
          </Link>
        </div>

        <section className="apartment-stats-grid">
          {statCards.map((card) => (
            <div className="apartment-stat-card" key={card.title}>
              <div className="apartment-stat-top">
                <span>{card.title}</span>
                <span className={`apartment-stat-icon ${card.className}`}>
                  {card.icon}
                </span>
              </div>

              <h3>{loading ? "..." : card.value}</h3>
              <p>{card.description}</p>
            </div>
          ))}
        </section>

        <section className="apartment-dashboard-section">
          <div className="apartment-section-heading">
            <div>
              <h3>Residents</h3>
              <p>Overview of residents in your assigned community</p>
            </div>

            <Link to="/apartment-admin/residents">
              View All →
            </Link>
          </div>

          {loading ? (
            <div className="apartment-dashboard-empty" role="status">
              Loading residents...
            </div>
          ) : recentResidents.length === 0 ? (
            <div className="apartment-dashboard-empty">
              <h3>No residents yet</h3>
              <p>Start by adding residents to your community.</p>
              <Link to="/apartment-admin/residents">
                Add Residents →
              </Link>
            </div>
          ) : (
            <div
              className="apartment-table-wrapper"
              role="region"
              aria-label="Recent residents"
              tabIndex={0}
            >
              <table className="apartment-residents-table">
                <thead>
                  <tr>
                    <th>Resident</th>
                    <th>Email</th>
                    <th>Flat Number</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {recentResidents.map((resident) => (
                    <tr key={resident.id}>
                      <td>{resident.full_name}</td>
                      <td>{resident.email}</td>
                      <td>{resident.flat_number || "—"}</td>
                      <td>
                        <span
                          className={`apartment-resident-status ${
                            resident.is_active ? "active" : "inactive"
                          }`}
                        >
                          {resident.is_active ? "Active" : "Inactive"}
                        </span>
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

export default ApartmentDashboard;
