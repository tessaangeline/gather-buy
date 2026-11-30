
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useAuth } from "../../features/auth/AuthContext";

interface NavbarProps {
  title: string;
  onMenuClick: () => void;
  isMobileMenuOpen: boolean;
}

function Navbar({
  title,
  onMenuClick,
  isMobileMenuOpen,
}: NavbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    try {
      setLoading(true);
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      toast.error("Unable to log out. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <header className="dashboard-navbar">
      <div className="navbar-heading">
        <button
          type="button"
          className="mobile-menu-button"
          onClick={onMenuClick}
          aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={isMobileMenuOpen}
        >
          {isMobileMenuOpen ? "✕" : "☰"}
        </button>

        <div>
          <h1>{title}</h1>
          <p>Manage your Gather Buy platform</p>
        </div>
      </div>


        <button
          type="button"
          className="navbar-logout-btn"
          onClick={handleLogout}
          disabled={loading}
        >
          <span className="logout-icon">↪</span>
          {loading ? "Logging out..." : "Logout"}
        </button>

    </header>
  );
}

export default Navbar;
