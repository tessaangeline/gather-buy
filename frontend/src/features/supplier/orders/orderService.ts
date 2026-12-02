import api from "../../../services/api";

export interface BulkOrderProduct {
  product_id: number;
  product_name: string;
  unit: string;
  retail_price: number | string;
  total_quantity: number;
  resident_count: number;
}

export interface BulkOrder {
  community_id: number;
  cycle_start: string;
  cycle_end: string;
  products: BulkOrderProduct[];
  status: string;
}

export interface BulkOrderCycle {
  community_id: number;
  community_name: string;
  cycle_start: string;
  cycle_end: string;
  total_orders: number;
  total_residents: number;
  status: string;
}

export interface BulkOrderCyclePage {
  items: BulkOrderCycle[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

// Fetch one community's bulk orders for a cycle
export const getBulkOrders = async (
  communityId: number,
  cycleStart: string
): Promise<BulkOrder> => {
  const response = await api.get("/orders/bulk", {
    params: {
      community_id: communityId,
      cycle_start: cycleStart,
    },
  });

  return response.data;
};

// Manually settle a closed bulk-order cycle
export const settleBulkOrder = async (
  communityId: number,
  cycleStart: string
) => {
  const response = await api.post("/orders/bulk/settle", null, {
    params: {
      community_id: communityId,
      cycle_start: cycleStart,
    },
  });

  return response.data;
};

// Dispatch a confirmed community bulk order
export const dispatchBulkOrder = async (
  communityId: number,
  cycleStart: string
) => {
  const response = await api.patch("/orders/bulk/dispatch", null, {
    params: {
      community_id: communityId,
      cycle_start: cycleStart,
    },
  });

  return response.data;
};

// Fetch bulk-order cycles, optionally filtered by cycle closing date (IST).
export const getBulkOrderCycles = async (
  page: number = 1,
  pageSize: number = 10,
  sortBy: string = "newest",
  cycleDate?: string
): Promise<BulkOrderCyclePage> => {
  const response = await api.get("/orders/bulk/cycles", {
    params: {
      page,
      page_size: pageSize,
      sort_by: sortBy,
      ...(cycleDate ? { cycle_date: cycleDate } : {}),
    },
  });

  return response.data;
};
