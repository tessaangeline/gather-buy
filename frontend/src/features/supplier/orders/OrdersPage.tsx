
import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import axios from "axios";

import DashboardLayout from "../../../components/layout/DashboardLayout";

import {
  getBulkOrders,
  getBulkOrderCycles,
  settleBulkOrder,
  dispatchBulkOrder,
} from "./orderService";

import type {
  BulkOrder,
  BulkOrderCycle,
} from "./orderService";

import "./OrdersPage.css";

const PAGE_SIZE = 10;
const PRODUCTS_PAGE_SIZE = 10;

// Format timestamps using Indian Standard Time.
const formatCycleDate = (date: string) => {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(date));
};


// Display a readable cycle range.
const formatCycleRange = (cycleStart: string, cycleEnd: string) => {
  return `${formatCycleDate(cycleStart)} - ${formatCycleDate(cycleEnd)}`;
};

// Check whether a cycle has closed.
const isCycleClosed = (cycleEnd: string) => {
  return new Date(cycleEnd).getTime() <= Date.now();
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item: { msg?: string }) => item.msg || "Invalid data")
        .join(", ");
    }

    if (!error.response) {
      return "Unable to connect to the server. Please try again.";
    }
  }

  return fallback;
};

function OrdersPage() {
  const [cycles, setCycles] = useState<BulkOrderCycle[]>([]);
  const [bulkOrder, setBulkOrder] = useState<BulkOrder | null>(null);

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [productsPage, setProductsPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  // Sorting
  const [sortBy, setSortBy] = useState("newest");

  const [selectedCommunityName, setSelectedCommunityName] = useState("");

  const orderDetailsRef = useRef<HTMLElement | null>(null);


  // Optional closing-date filter. Empty means show cycles across all dates.
  const [selectedDate, setSelectedDate] = useState("");
  const [totalCycles, setTotalCycles] = useState(0);


  // Fetch bulk order cycles.
  const fetchCycles = async () => {
    try {
      setLoading(true);

      const data = await getBulkOrderCycles(page, PAGE_SIZE, sortBy, selectedDate);

      setCycles(data.items);
      setTotalPages(data.total_pages);
      setTotalCycles(data.total);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Failed to fetch order cycles.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCycles();
  }, [page, sortBy, selectedDate]);


  // Scroll to the selected order details after they finish loading.
  useEffect(() => {
    if (!detailsLoading && bulkOrder && orderDetailsRef.current) {
      orderDetailsRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [bulkOrder, detailsLoading]);


  // View community bulk orders.
  const viewOrders = async (
    communityId: number,
    cycleStart: string,
    communityName: string
  ) => {
    try {
      setDetailsLoading(true);
      setSelectedCommunityName(communityName);
      setProductsPage(1);

      const data = await getBulkOrders(communityId, cycleStart);
      setBulkOrder(data);
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Failed to fetch bulk orders.")
      );
      setBulkOrder(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Settlement and dispatch actions.
  const handleAction = async (action: "settle" | "dispatch") => {
    if (!bulkOrder || actionLoading) return;

    const cycleClosed = isCycleClosed(bulkOrder.cycle_end);

    if (!cycleClosed) {
      toast.error("This order cycle is still active.");
      return;
    }

    if (action === "settle" && bulkOrder.status !== "PENDING") {
      toast.error("Only pending bulk orders can be settled.");
      return;
    }

    if (action === "dispatch" && bulkOrder.status !== "CONFIRMED") {
      toast.error("Only confirmed bulk orders can be dispatched.");
      return;
    }

    try {
      setActionLoading(true);

      const response =
        action === "settle"
          ? await settleBulkOrder(
              bulkOrder.community_id,
              bulkOrder.cycle_start
            )
          : await dispatchBulkOrder(
              bulkOrder.community_id,
              bulkOrder.cycle_start
            );

      toast.success(
        response?.message ||
          (action === "settle"
            ? "Bulk order settled successfully."
            : "Bulk order dispatched successfully.")
      );

      // Refresh the selected bulk order.
      try {
        const updatedOrder = await getBulkOrders(
          bulkOrder.community_id,
          bulkOrder.cycle_start
        );

        setBulkOrder(updatedOrder);
      } catch (refreshError: unknown) {
        toast.error(
          getErrorMessage(
            refreshError,
            "The action succeeded, but the order details could not be refreshed."
          )
        );
      }

      // Refresh the order cycle list.
      await fetchCycles();
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Unable to process bulk order.")
      );
    } finally {
      setActionLoading(false);
    }
  };

  const selectedCycleClosed = bulkOrder
    ? isCycleClosed(bulkOrder.cycle_end)
    : false;


  const products = bulkOrder?.products ?? [];

  const totalProductPages = Math.ceil(
    products.length / PRODUCTS_PAGE_SIZE
  );

  const paginatedProducts = products.slice(
    (productsPage - 1) * PRODUCTS_PAGE_SIZE,
    productsPage * PRODUCTS_PAGE_SIZE
  );

  return (
    <DashboardLayout title="Bulk Orders">
      <div className="orders-page">
        {/* Page Header */}
        <div className="orders-page-header">
          <div>
            <h2>Community Bulk Orders</h2>
            <p>
              View and manage bulk orders across all communities.
            </p>
          </div>
        </div>

        {/* Order Cycles */}
        <section className="bulk-order-card">
          <div className="cycles-section-header cycles-section-header--improved">
            <div className="cycles-heading">
              <h3>Order Cycles</h3>
              <p>Manage bulk orders from your communities.</p>
            </div>

            <div className="cycles-toolbar">
              <div className="cycles-toolbar-filters">
                <label className="cycle-date-filter cycles-date-filter--improved">
                  <span>Closing date</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(event) => {
                      setSelectedDate(event.target.value);
                      setPage(1);
                      setBulkOrder(null);
                    }}
                    aria-label="Filter order cycles by closing date"
                  />
                </label>

                {selectedDate && (
                  <button
                    type="button"
                    className="cycles-clear-filter"
                    onClick={() => {
                      setSelectedDate("");
                      setPage(1);
                      setBulkOrder(null);
                    }}
                  >
                    Clear date
                  </button>
                )}
              </div>

              <div className="cycles-toolbar-summary">
                <span className="cycles-count" aria-live="polite">{totalCycles} <span>{totalCycles === 1 ? "cycle" : "cycles"}</span></span>
                <select
                  value={sortBy}
                  onChange={(event) => {
                    setSortBy(event.target.value);
                    setPage(1);
                  }}
                  aria-label="Sort order cycles"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="community_asc">Community A-Z</option>
                  <option value="community_desc">Community Z-A</option>
                  <option value="most_orders">Most Orders</option>
                  <option value="fewest_orders">Fewest Orders</option>
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <p className="orders-loading">Loading order cycles...</p>
          ) : cycles.length === 0 ? (
            <p className="orders-empty">No bulk orders found.</p>
          ) : (
            <div className="order-cycle-list">
              {cycles.map((cycle) => {
                const isSelected =
                  bulkOrder?.community_id === cycle.community_id &&
                  bulkOrder?.cycle_start === cycle.cycle_start;

                const cycleClosed = isCycleClosed(cycle.cycle_end);

                return (
                  <div
                    className={`order-cycle-item ${
                      isSelected ? "selected" : ""
                    }`}
                    key={`${cycle.community_id}-${cycle.cycle_start}`}
                  >
                    <div className="order-cycle-info">
                      <div className="cycle-community">
                        <div className="community-icon">⌂</div>

                        <div>
                          <strong>{cycle.community_name}</strong>

                          <span className="cycle-date">
                            {formatCycleRange(
                              cycle.cycle_start,
                              cycle.cycle_end
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="cycle-meta">
                        <span>
                          <strong>{cycle.total_orders}</strong> Orders
                        </span>

                        <span>
                          <strong>{cycle.total_residents}</strong> Residents
                        </span>
                      </div>
                    </div>

                    <div className="order-cycle-actions">
                      <span
                        className={`order-status ${cycle.status.toLowerCase()}`}
                      >
                        {cycle.status}
                      </span>

                      {!cycleClosed && (
                        <span className="cycle-date">Active</span>
                      )}

                      <button
                        type="button"
                        className="orders-search-button"
                        onClick={() =>
                          viewOrders(
                            cycle.community_id,
                            cycle.cycle_start,
                            cycle.community_name
                          )
                        }
                        disabled={detailsLoading}
                      >
                        {detailsLoading && isSelected ? "Loading..." : "View"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!loading && totalPages > 1 && (
            <div className="cycle-pagination">
              <button
                type="button"
                onClick={() =>
                  setPage((previous) => Math.max(1, previous - 1))
                }
                disabled={page === 1}
              >
                Previous
              </button>

              <span>
                Page {page} of {totalPages}
              </span>

              <button
                type="button"
                onClick={() =>
                  setPage((previous) =>
                    Math.min(totalPages, previous + 1)
                  )
                }
                disabled={page === totalPages}
              >
                Next
              </button>
            </div>
          )}
        </section>

        {/* Selected Bulk Order Details */}
        {detailsLoading && (
          <p className="orders-loading">Loading selected order...</p>
        )}

        {bulkOrder && !detailsLoading && (
          <section 
            ref={orderDetailsRef}
            className="bulk-order-card">
            <div className="bulk-order-header">
              <div>
                <h3>{selectedCommunityName}</h3>

                <p>
                  {formatCycleRange(
                    bulkOrder.cycle_start,
                    bulkOrder.cycle_end
                  )}
                </p>

                <span
                  className={`order-status ${bulkOrder.status.toLowerCase()}`}
                >
                  {bulkOrder.status}
                </span>
              </div>

              <span className="bulk-order-count">
                {bulkOrder.products.length} Products
              </span>
            </div>

            {/* Product Table */}
            <div className="bulk-order-table-wrapper">
              <table className="bulk-order-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Unit</th>
                    <th>Retail Price</th>
                    <th>Total Quantity</th>
                    <th>Residents</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedProducts.map((product) => (
                    <tr key={product.product_id}>
                      <td>{product.product_name}</td>
                      <td>{product.unit}</td>
                      <td>
                        ₹{Number(product.retail_price).toFixed(2)}
                      </td>
                      <td>{product.total_quantity}</td>
                      <td>{product.resident_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Product Pagination */}
            {totalProductPages > 1 && (
              <div className="cycle-pagination">
                <button
                  type="button"
                  onClick={() =>
                    setProductsPage((previous) =>
                      Math.max(1, previous - 1)
                    )
                  }
                  disabled={productsPage === 1}
                >
                  Previous
                </button>

                <span>
                  Page {productsPage} of {totalProductPages}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setProductsPage((previous) =>
                      Math.min(totalProductPages, previous + 1)
                    )
                  }
                  disabled={productsPage === totalProductPages}
                >
                  Next
                </button>
              </div>
            )}

            {bulkOrder.products.length === 0 && (
              <p className="orders-empty">No products found.</p>
            )}

            {/* Settlement and Dispatch Actions */}
            <div className="bulk-order-actions">
              {bulkOrder.status === "PENDING" && (
                selectedCycleClosed ? (
                  <button
                    type="button"
                    className="confirm-button"
                    onClick={() => handleAction("settle")}
                    disabled={
                      actionLoading || bulkOrder.products.length === 0
                    }
                  >
                    {actionLoading ? "Settling..." : "Settle Bulk Order"}
                  </button>
                ) : (
                  <p className="orders-warning">
                    This cycle is still active. Settlement will be available
                    after 9 PM.
                  </p>
                )
              )}

              {bulkOrder.status === "CONFIRMED" && (
                <button
                  type="button"
                  className="dispatch-button"
                  onClick={() => handleAction("dispatch")}
                  disabled={
                    actionLoading ||
                    bulkOrder.products.length === 0 ||
                    !selectedCycleClosed
                  }
                >
                  {actionLoading ? "Processing..." : "Dispatch Bulk Order"}
                </button>
              )}

              {bulkOrder.status === "DISPATCHED" && (
                <p className="orders-completed">
                  This bulk order has been dispatched.
                </p>
              )}

              {bulkOrder.status === "MIXED" && (
                <p className="orders-warning">
                  Orders have different statuses. Please review them.
                </p>
              )}
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}

export default OrdersPage;
