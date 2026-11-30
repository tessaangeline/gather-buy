
import { useEffect, useState } from "react";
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


// Format timestamps using Indian Standard Time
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


// Display a readable cycle range
const formatCycleRange = (
  cycleStart: string,
  cycleEnd: string
) => {
  return `${formatCycleDate(cycleStart)} - ${formatCycleDate(cycleEnd)}`;
};


// Check whether a cycle has closed
const isCycleClosed = (cycleEnd: string) => {
  return new Date(cycleEnd).getTime() <= Date.now();
};


function OrdersPage() {
  const [cycles, setCycles] = useState<BulkOrderCycle[]>([]);
  const [bulkOrder, setBulkOrder] = useState<BulkOrder | null>(null);

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  // Sorting
  const [sortBy, setSortBy] = useState("newest");


  // -----------------------------------------
  // FETCH BULK ORDER CYCLES
  // -----------------------------------------

  const fetchCycles = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getBulkOrderCycles(
        page,
        PAGE_SIZE,
        sortBy
      );

      setCycles(data.items);
      setTotalPages(data.total_pages);

    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
        "Failed to fetch order cycles."
      );
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    fetchCycles();
  }, [page, sortBy]);


  // -----------------------------------------
  // VIEW COMMUNITY BULK ORDERS
  // -----------------------------------------

  const viewOrders = async (
    communityId: number,
    cycleStart: string
  ) => {
    try {
      setDetailsLoading(true);
      setError("");
      setMessage("");

      const data = await getBulkOrders(
        communityId,
        cycleStart
      );

      setBulkOrder(data);

    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
        "Failed to fetch bulk orders."
      );

      setBulkOrder(null);

    } finally {
      setDetailsLoading(false);
    }
  };


  // -----------------------------------------
  // SETTLEMENT / DISPATCH ACTIONS
  // -----------------------------------------

  const handleAction = async (
    action: "settle" | "dispatch"
  ) => {
    if (!bulkOrder) return;

    const cycleClosed = isCycleClosed(
      bulkOrder.cycle_end
    );

    if (!cycleClosed) {
      setError(
        "This order cycle is still active."
      );
      return;
    }

    if (
      action === "settle" &&
      bulkOrder.status !== "PENDING"
    ) {
      setError(
        "Only pending bulk orders can be settled."
      );
      return;
    }

    if (
      action === "dispatch" &&
      bulkOrder.status !== "CONFIRMED"
    ) {
      setError(
        "Only confirmed bulk orders can be dispatched."
      );
      return;
    }

    try {
      setActionLoading(true);
      setError("");
      setMessage("");

      let response;

      if (action === "settle") {
        response = await settleBulkOrder(
          bulkOrder.community_id,
          bulkOrder.cycle_start
        );
      } else {
        response = await dispatchBulkOrder(
          bulkOrder.community_id,
          bulkOrder.cycle_start
        );
      }

      setMessage(
        response.message ||
        "Action completed successfully."
      );

      // Refresh the selected bulk order
      const updatedOrder = await getBulkOrders(
        bulkOrder.community_id,
        bulkOrder.cycle_start
      );

      setBulkOrder(updatedOrder);

      // Refresh the cycle list
      await fetchCycles();

    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
        "Unable to process bulk order."
      );
    } finally {
      setActionLoading(false);
    }
  };


  // -----------------------------------------
  // SELECTED CYCLE DETAILS
  // -----------------------------------------

  const selectedCycleClosed = bulkOrder
    ? isCycleClosed(bulkOrder.cycle_end)
    : false;


  return (
    <DashboardLayout title="Bulk Orders">

      <div className="orders-page">

        {/* PAGE HEADER */}

        <div className="orders-page-header">
          <div>
            <h2>Community Bulk Orders</h2>
            <p>
              View and manage bulk orders across all communities.
            </p>
          </div>
        </div>


        {/* FEEDBACK MESSAGES */}

        {error && (
          <div className="orders-error">
            {error}
          </div>
        )}

        {message && (
          <div className="orders-success">
            {message}
          </div>
        )}


        {/* ORDER CYCLES */}

        <div className="bulk-order-card">

          <div className="cycles-section-header">

            <div>
              <h3>Order Cycles</h3>
              <p>
                Manage bulk orders from your communities.
              </p>
            </div>

            <div className="cycles-header-actions">

              <span className="cycles-count">
                {cycles.length} Cycles
              </span>

              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
                aria-label="Sort order cycles"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="community_asc">
                  Community A-Z
                </option>
                <option value="community_desc">
                  Community Z-A
                </option>
                <option value="most_orders">
                  Most Orders
                </option>
                <option value="fewest_orders">
                  Fewest Orders
                </option>
              </select>

            </div>
          </div>


          {loading ? (

            <p>Loading order cycles...</p>

          ) : cycles.length === 0 ? (

            <p className="orders-empty">
              No bulk orders found.
            </p>

          ) : (

            <div className="order-cycle-list">

              {cycles.map((cycle) => {

                const isSelected =
                  bulkOrder?.community_id === cycle.community_id &&
                  bulkOrder?.cycle_start === cycle.cycle_start;

                const cycleClosed = isCycleClosed(
                  cycle.cycle_end
                );

                return (
                  <div
                    className={`order-cycle-item ${
                      isSelected ? "selected" : ""
                    }`}
                    key={`${cycle.community_id}-${cycle.cycle_start}`}
                  >

                    <div className="order-cycle-info">

                      <div className="cycle-community">

                        <div className="community-icon">
                          ⌂
                        </div>

                        <div>
                          <strong>
                            {cycle.community_name}
                          </strong>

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
                          <strong>
                            {cycle.total_orders}
                          </strong>{" "}
                          Orders
                        </span>

                        <span>
                          <strong>
                            {cycle.total_residents}
                          </strong>{" "}
                          Residents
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
                        <span className="cycle-date">
                          Active
                        </span>
                      )}

                      <button
                        className="orders-search-button"
                        onClick={() =>
                          viewOrders(
                            cycle.community_id,
                            cycle.cycle_start
                          )
                        }
                        disabled={detailsLoading}
                      >
                        View
                      </button>

                    </div>

                  </div>
                );
              })}

            </div>
          )}


          {/* PAGINATION */}

          {!loading && totalPages > 1 && (

            <div className="cycle-pagination">

              <button
                onClick={() =>
                  setPage((previous) =>
                    Math.max(1, previous - 1)
                  )
                }
                disabled={page === 1}
              >
                Previous
              </button>

              <span>
                Page {page} of {totalPages}
              </span>

              <button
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

        </div>


        {/* SELECTED BULK ORDER DETAILS */}

        {detailsLoading && (
          <p>Loading selected order...</p>
        )}


        {bulkOrder && !detailsLoading && (

          <div className="bulk-order-card">

            <div className="bulk-order-header">

              <div>

                <h3>
                  Community #{bulkOrder.community_id}
                </h3>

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


            {/* PRODUCT TABLE */}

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

                  {bulkOrder.products.map((product) => (

                    <tr key={product.product_id}>

                      <td>
                        {product.product_name}
                      </td>

                      <td>
                        {product.unit}
                      </td>

                      <td>
                        ₹{Number(
                          product.retail_price
                        ).toFixed(2)}
                      </td>

                      <td>
                        {product.total_quantity}
                      </td>

                      <td>
                        {product.resident_count}
                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>


            {bulkOrder.products.length === 0 && (
              <p className="orders-empty">
                No products found.
              </p>
            )}


            {/* SETTLEMENT AND DISPATCH ACTIONS */}

            <div className="bulk-order-actions">

              {bulkOrder.status === "PENDING" && (

                selectedCycleClosed ? (

                  <button
                    className="confirm-button"
                    onClick={() => handleAction("settle")}
                    disabled={
                      actionLoading ||
                      bulkOrder.products.length === 0
                    }
                  >
                    {actionLoading
                      ? "Settling..."
                      : "Settle Bulk Order"}
                  </button>

                ) : (

                  <p className="orders-warning">
                    This cycle is still active. Settlement
                    will be available after 9 PM.
                  </p>

                )

              )}


              {bulkOrder.status === "CONFIRMED" && (

                <button
                  className="dispatch-button"
                  onClick={() => handleAction("dispatch")}
                  disabled={
                    actionLoading ||
                    bulkOrder.products.length === 0 ||
                    !selectedCycleClosed
                  }
                >
                  {actionLoading
                    ? "Processing..."
                    : "Dispatch Bulk Order"}
                </button>

              )}


              {bulkOrder.status === "DISPATCHED" && (

                <p className="orders-completed">
                  This bulk order has been dispatched.
                </p>

              )}


              {bulkOrder.status === "MIXED" && (

                <p className="orders-warning">
                  Orders have different statuses.
                  Please review them.
                </p>

              )}

            </div>

          </div>
        )}

      </div>

    </DashboardLayout>
  );
}

export default OrdersPage;
