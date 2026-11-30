
import { useState } from "react";
import type { ReactNode } from "react";

import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import "./DashboardLayout.css";

interface DashboardLayoutProps {
  title: string;
  children: ReactNode;
}

function DashboardLayout({ title, children }: DashboardLayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const handleSidebarToggle = () => {
    setIsCollapsed((prev) => !prev);
  };

  const handleMobileMenuToggle = () => {
    setIsMobileOpen((prev) => !prev);
  };

  const closeMobileSidebar = () => {
    setIsMobileOpen(false);
  };

  return (
    <div
      className={`dashboard-layout ${
        isCollapsed ? "sidebar-collapsed" : ""
      } ${isMobileOpen ? "mobile-sidebar-open" : ""}`}
    >
      {isMobileOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          onClick={closeMobileSidebar}
          aria-label="Close navigation menu"
        />
      )}

      <Sidebar
        isCollapsed={isCollapsed}
        onToggle={handleSidebarToggle}
        onNavigate={closeMobileSidebar}
      />

      <div className="dashboard-main">
        <Navbar
          title={title}
          onMenuClick={handleMobileMenuToggle}
          isMobileMenuOpen={isMobileOpen}
        />

        <main className="dashboard-content">
          {children}
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
