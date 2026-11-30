
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { CartProvider } from "../cart/CartContext";
import "./ResidentLayout.css";

function ResidentLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Read the community name from the logged-in user's details.
  const communityName = (
    user as unknown as { community_name?: string } | null
  )?.community_name;

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <CartProvider>
      <div className="resident-layout">
        <header className="resident-header">
          {/* Top Header */}
          <div className="resident-header-top">
            <NavLink to="/resident/shop" className="resident-logo">
              <span className="resident-logo-mark">GB</span>
              <span className="resident-logo-text">gather buy</span>
            </NavLink>

            <button
              className="resident-logout"
              onClick={handleLogout}
              title="Logout"
              type="button"
            >
              <span className="logout-icon">↪</span>
              Logout
            </button>
          </div>

          {/* Delivery Information */}
          <div className="resident-location">
            <div className="location-icon-wrapper">
              <span className="location-icon">⌖</span>
            </div>

            <div className="location-details">
              <small className="location-label">DELIVERING TO</small>

              <strong className="community-name">
                {communityName || "Your community"}
              </strong>

              <span className="flat-number">
                {user?.flat_number
                  ? `Flat ${user.flat_number}`
                  : "Apartment details unavailable"}
              </span>
            </div>
          </div>

          {/* Navigation */}
          <nav className="resident-bottom-nav">
            <NavLink
              to="/resident/shop"
              className={({ isActive }) =>
                `resident-nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="nav-icon">⌂</span>
              <small>Shop</small>
            </NavLink>

            <NavLink
              to="/resident/cart"
              className={({ isActive }) =>
                `resident-nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="nav-icon">🛒</span>
              <small>Cart</small>
            </NavLink>

            <NavLink
              to="/resident/orders"
              className={({ isActive }) =>
                `resident-nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="nav-icon">▤</span>
              <small>Orders</small>
            </NavLink>

            <NavLink
              to="/resident/wallet"
              className={({ isActive }) =>
                `resident-nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="nav-icon">₹</span>
              <small>Wallet</small>
            </NavLink>

            <NavLink
              to="/resident/profile"
              className={({ isActive }) =>
                `resident-nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="nav-icon">♙</span>
              <small>Profile</small>
            </NavLink>
          </nav>
        </header>

        {/* Page Content */}
        <main className="resident-main">
          <Outlet />
        </main>
      </div>
    </CartProvider>
  );
}

export default ResidentLayout;
