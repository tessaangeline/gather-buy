
import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";

import DashboardLayout from "../../components/layout/DashboardLayout";
import api from "../../services/api";
import "./SuperAdminDashboard.css";

interface DashboardStats {
  communities: number;
  apartmentAdmins: number;
  suppliers: number;
}

function getErrorMessage(error: unknown): string {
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
          .join(", ") || "Unable to load dashboard data."
      );
    }

    if (typeof error.response?.data?.message === "string") {
      return error.response.data.message;
    }

    if (!error.response) {
      return "Unable to connect to the server. Please check your connection.";
    }
  }

  return "Unable to load dashboard data. Please try again.";
}

function SuperAdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    communities: 0,
    apartmentAdmins: 0,
    suppliers: 0,
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        const [communities, admins, suppliers] = await Promise.all([
          api.get("/communities/"),
          api.get("/users/apartment-admins"),
          api.get("/users/suppliers"),
        ]);

        setStats({
          communities: communities.data.length,
          apartmentAdmins: admins.data.length,
          suppliers: suppliers.data.length,
        });
      } catch (error: unknown) {
        console.error("Dashboard data loading failed:", error);

        toast.error(getErrorMessage(error), {
          id: "super-admin-dashboard-error",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const statCards = [
    {
      title: "Communities",
      value: stats.communities,
      description: "Registered communities",
      icon: "⌂",
    },
    {
      title: "Apartment Admins",
      value: stats.apartmentAdmins,
      description: "Registered administrators",
      icon: "♙",
    },
    {
      title: "Suppliers",
      value: stats.suppliers,
      description: "Registered suppliers",
      icon: "▤",
    },
  ];

  return (
    <DashboardLayout title="Dashboard">
      <div className="super-dashboard-page">
        <div className="dashboard-welcome">
          <div>
            <h2>Welcome to Gather Buy!</h2>
            <p>Here's an overview of your platform.</p>
          </div>
        </div>

        <div className="dashboard-stats">
          {statCards.map((card) => (
            <div className="stat-card" key={card.title}>
              <div className="stat-card-top">
                <span>{card.title}</span>
                <span className="stat-icon" aria-hidden="true">
                  {card.icon}
                </span>
              </div>

              <h3 aria-live="polite">
                {loading ? "..." : card.value}
              </h3>

              <p>{card.description}</p>
            </div>
          ))}
        </div>

        <div className="dashboard-info">
          <h3>Platform Overview</h3>
          <p>
            Manage communities, apartment administrators and suppliers
            from one place.
          </p>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default SuperAdminDashboard;
