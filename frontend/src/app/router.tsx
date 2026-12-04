
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";

import LoginPage from "../features/auth/LoginPage";
import SetPasswordPage from "../features/auth/SetPasswordPage";
import ProtectedRoute from "../features/auth/ProtectedRoute";

import SuperAdminDashboard from "../features/dashboard/SuperAdminDashboard";
import CommunitiesPage from "../features/communities/CommunitiesPage";

import ApartmentAdminsPage from "../features/users/ApartmentAdminsPage";
import SuppliersPage from "../features/users/SuppliersPage";

import ProductsPage from "../features/supplier/products/ProductsPage";
import SupplierDashboard from "../features/supplier/dashboard/SupplierDashboard";
import OrdersPage from "../features/supplier/orders/OrdersPage";

import ResidentLayout from "../features/resident/layout/ResidentLayout";
import ShopPage from "../features/resident/shop/ShopPage";
import CartPage from "../features/resident/cart/CartPage";
import ResidentOrdersPage from "../features/resident/orders/OrdersPage";
import OrderDetailsPage from "../features/resident/orders/OrderDetailsPage";
import WalletPage from "../features/resident/wallet/WalletPage";
import ProfilePage from "../features/resident/profile/ProfilePage";

import ApartmentDashboard from
  "../features/apartment-admin/dashboard/ApartmentDashboard";
import ResidentsPage from
  "../features/apartment-admin/residents/ResidentsPage";

import type { User } from "../features/auth/authService";

function getDashboardPath(role: User["role"]): string {
  const paths: Record<User["role"], string> = {
    SUPER_ADMIN: "/super-admin/dashboard",
    APARTMENT_ADMIN: "/apartment-admin/dashboard",
    SUPPLIER: "/supplier/dashboard",
    RESIDENT: "/resident/shop",
  };

  return paths[role];
}

function HomeRedirect() {
  const { user, loading } = useAuth();

  if (loading) return <p>Checking your session...</p>;

  return (
    <Navigate
      to={user ? getDashboardPath(user.role) : "/login"}
      replace
    />
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();

  if (loading) return <p>Checking your session...</p>;

  if (user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  return <LoginPage />;
}

function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginRoute />} />

        {/* Invitation route: must remain public */}
        <Route
          path="/set-password"
          element={<SetPasswordPage />}
        />

        {/* Super Admin Routes */}
        <Route
          path="/super-admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
              <SuperAdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/super-admin/communities"
          element={
            <ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
              <CommunitiesPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/super-admin/admins"
          element={
            <ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
              <ApartmentAdminsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/super-admin/suppliers"
          element={
            <ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
              <SuppliersPage />
            </ProtectedRoute>
          }
        />

        {/* Apartment Admin Routes */}
        <Route
          path="/apartment-admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["APARTMENT_ADMIN"]}>
              <ApartmentDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/apartment-admin/residents"
          element={
            <ProtectedRoute allowedRoles={["APARTMENT_ADMIN"]}>
              <ResidentsPage />
            </ProtectedRoute>
          }
        />

        {/* Supplier Routes */}
        <Route
          path="/supplier/dashboard"
          element={
            <ProtectedRoute allowedRoles={["SUPPLIER"]}>
              <SupplierDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/supplier/products"
          element={
            <ProtectedRoute allowedRoles={["SUPPLIER"]}>
              <ProductsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/supplier/orders"
          element={
            <ProtectedRoute allowedRoles={["SUPPLIER"]}>
              <OrdersPage />
            </ProtectedRoute>
          }
        />

        {/* Resident Routes */}
        <Route
          path="/resident"
          element={
            <ProtectedRoute allowedRoles={["RESIDENT"]}>
              <ResidentLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="shop" replace />} />
          <Route path="shop" element={<ShopPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="orders" element={<ResidentOrdersPage />} />
          <Route path="orders/:orderId" element={<OrderDetailsPage />} />
          <Route path="wallet" element={<WalletPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Unknown routes */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default AppRouter;
