
from datetime import datetime, timedelta, date
from decimal import Decimal, ROUND_HALF_UP
from collections import defaultdict
from math import ceil

from sqlalchemy.orm import Session
from sqlalchemy import update, func

from app.repositories.user import deduct_wallet_balance
from app.repositories.order import (
    create_order,
    create_order_items,
    delete_order_items,
    get_community_bulk_orders,
    get_orders_for_community_cycle,
    get_orders_for_community_cycle_read,
    get_resident_orders,
    get_order_by_id,
    get_order_by_id_for_update,
    get_all_bulk_order_cycles,
)
from app.schemas.bulk_order import (
    BulkOrderResponse,
    BulkOrderProductResponse,
    BulkOrderCycleResponse,
    BulkOrderCyclePageResponse,
)
from app.models.user import User, UserRole
from app.models.order_item import OrderItem
from app.models.product import Product
from app.models.order import Order, OrderStatus
from app.models.community import Community


from app.utils.order_utils import (
    INDIA_TIMEZONE,
    get_cycle_window_for_order,
    is_order_window_open,
    ORDER_CUTOFF,
)

from app.repositories.product import (
    get_products_by_ids,
    reserve_product_stock,
    release_product_stock,
    consume_reserved_stock,
)

from app.schemas.order_item import OrderItemCreate


# --------------------------------------------------
# CYCLE UTILITIES
# --------------------------------------------------

def normalize_cycle_start(cycle_start: datetime) -> datetime:
    """
    Validate and normalize a cycle start timestamp.

    Every cycle starts at 9 PM IST.
    """

    if cycle_start.tzinfo is None:
        raise ValueError(
            "Cycle start must include timezone information"
        )

    cycle_start = cycle_start.astimezone(INDIA_TIMEZONE)

    if (
        cycle_start.hour != ORDER_CUTOFF.hour
        or cycle_start.minute != ORDER_CUTOFF.minute
        or cycle_start.second != 0
        or cycle_start.microsecond != 0
    ):
        raise ValueError(
            f"Invalid cycle start. Cycles must begin at {ORDER_CUTOFF} IST."
        )

    return cycle_start


# --------------------------------------------------
# RESIDENT ORDER FUNCTIONS
# --------------------------------------------------

def list_my_orders(
    db: Session,
    current_user: User
) -> list[Order]:

    if current_user.role != UserRole.RESIDENT:
        raise PermissionError(
            "Only residents can view their own orders"
        )

    return get_resident_orders(
        db,
        current_user.id
    )


def get_order_details(
    db: Session,
    current_user: User,
    order_id: int
) -> Order:

    if current_user.role != UserRole.RESIDENT:
        raise PermissionError(
            "Only residents can view order details"
        )

    order = get_order_by_id(db, order_id)

    if order is None:
        raise LookupError("Order not found")

    if order.resident_id != current_user.id:
        raise PermissionError(
            "You are not allowed to view this order"
        )

    return order


# --------------------------------------------------
# SUPPLIER: VIEW COMMUNITY BULK ORDERS
# --------------------------------------------------

def get_supplier_bulk_orders(
    db: Session,
    current_user: User,
    community_id: int,
    cycle_start: datetime
) -> BulkOrderResponse:

    if current_user.role != UserRole.SUPPLIER:
        raise PermissionError(
            "Only suppliers can view bulk orders"
        )

    cycle_start = normalize_cycle_start(cycle_start)
    cycle_end = cycle_start + timedelta(days=1)

    bulk_orders = get_community_bulk_orders(
        db,
        community_id,
        cycle_start,
        cycle_end
    )

    orders = get_orders_for_community_cycle_read(
        db,
        community_id,
        cycle_start,
        cycle_end
    )

    if not orders:
        raise ValueError("No orders found for this cycle.")

    products = [
        BulkOrderProductResponse(
            product_id=product_id,
            product_name=product_name,
            unit=unit,
            retail_price=retail_price,
            total_quantity=total_quantity,
            resident_count=resident_count
        )
        for (
            product_id,
            product_name,
            unit,
            retail_price,
            total_quantity,
            resident_count
        ) in bulk_orders
    ]

    statuses = {order.status for order in orders}

    status = (
        next(iter(statuses)).value
        if len(statuses) == 1
        else "MIXED"
    )

    return BulkOrderResponse(
        community_id=community_id,
        cycle_start=cycle_start,
        cycle_end=cycle_end,
        products=products,
        status=status
    )


# --------------------------------------------------
# ORDER VALIDATION
# --------------------------------------------------

def validate_resident_for_order(
    current_user: User
) -> int:

    if current_user.role != UserRole.RESIDENT:
        raise PermissionError(
            "Only residents can place orders"
        )

    if current_user.community_id is None:
        raise ValueError(
            "Resident is not assigned to a community"
        )

    return current_user.community_id


def validate_order_products(
    db: Session,
    items: list[OrderItemCreate]
):

    product_ids = list(
        set(item.product_id for item in items)
    )

    products = get_products_by_ids(
        db,
        product_ids
    )

    product_map = {
        product.id: product
        for product in products
    }

    # Check whether all requested products exist
    for product_id in product_ids:

        if product_id not in product_map:
            raise LookupError(
                f"Product {product_id} not found"
            )

    # Combine duplicate product quantities
    requested_quantities = {}

    for item in items:

        requested_quantities[item.product_id] = (
            requested_quantities.get(item.product_id, 0)
            + item.quantity
        )

    # Validate each product
    for product_id, quantity in requested_quantities.items():

        product = product_map[product_id]

        if not product.is_active:
            raise ValueError(
                f"{product.name} is currently unavailable"
            )

        available_stock = (
            product.stock_on_hand - product.stock_reserved
        )

        if quantity > available_stock:
            raise ValueError(
                f"Insufficient stock for {product.name}. "
                f"Available: {available_stock}"
            )

    return products


# --------------------------------------------------
# PRICE CALCULATIONS
# --------------------------------------------------

def calculate_order_total(
    items: list[OrderItemCreate],
    products: list[Product]
) -> Decimal:

    product_map = {
        product.id: product
        for product in products
    }

    total = Decimal("0.00")

    for item in items:

        product = product_map[item.product_id]

        total += product.retail_price * item.quantity

    return total.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


def prepare_order_items(
    items: list[OrderItemCreate],
    products: list[Product]
) -> list[OrderItem]:

    product_map = {
        product.id: product
        for product in products
    }

    order_items = []

    for item in items:

        product = product_map[item.product_id]

        order_item = OrderItem(
            product_id=product.id,
            quantity=item.quantity,
            retail_price=product.retail_price,
            final_unit_price=None
        )

        order_items.append(order_item)

    return order_items


def calculate_discount_rate(total_quantity: int) -> Decimal:
    discount_rate = (
        Decimal("0.001") * (total_quantity - 1)
    )

    return min(
        discount_rate,
        Decimal("0.15")
    )


def calculate_discounted_price(
    retail_price: Decimal,
    discount_rate: Decimal
) -> Decimal:

    return (
        retail_price * (Decimal("1") - discount_rate)
    ).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


def calculate_cashback(
    retail_total: Decimal,
    final_total: Decimal
) -> Decimal:

    return (
        retail_total - final_total
    ).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


# --------------------------------------------------
# RESIDENT: PLACE ORDER
# --------------------------------------------------

def place_order(
    db: Session,
    current_user: User,
    items: list[OrderItemCreate]
) -> Order:

    try:

        # 1. Check whether order placement is open
        if not is_order_window_open():
            raise ValueError(
                "Order placement is closed"
            )

        # 2. Validate resident and get community
        community_id = validate_resident_for_order(
            current_user
        )

        # 3. Validate products and quantities
        products = validate_order_products(
            db,
            items
        )

        # 4. Calculate order total
        total_amount = calculate_order_total(
            items,
            products
        )

        # 5. Deduct wallet balance
        wallet_deducted = deduct_wallet_balance(
            db,
            current_user.id,
            total_amount
        )

        if not wallet_deducted:
            raise ValueError(
                "Insufficient wallet balance"
            )

        # Combine duplicate product quantities
        requested_quantities = {}

        for item in items:

            requested_quantities[item.product_id] = (
                requested_quantities.get(item.product_id, 0)
                + item.quantity
            )

        # 6. Reserve stock
        for product_id, quantity in requested_quantities.items():

            reserved = reserve_product_stock(
                db,
                product_id,
                quantity
            )

            if not reserved:
                raise ValueError(
                    f"Insufficient stock for product {product_id}"
                )

        # 7. Create order
        order = Order(
            resident_id=current_user.id,
            community_id=community_id,
            order_date=datetime.now(INDIA_TIMEZONE),
            total_amount=total_amount
        )

        create_order(db, order)

        # 8. Prepare and save order items
        order_items = prepare_order_items(
            items,
            products
        )

        for order_item in order_items:
            order_item.order_id = order.id

        create_order_items(
            db,
            order_items
        )

        # 9. Commit all changes together
        db.commit()

        return get_order_by_id(
            db,
            order.id
        )

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# RESIDENT: EDIT ORDER
# --------------------------------------------------

def edit_order(
    db: Session,
    current_user: User,
    order_id: int,
    items: list[OrderItemCreate]
) -> Order:

    try:

        # 1. Validate resident
        if current_user.role != UserRole.RESIDENT:
            raise PermissionError(
                "Only residents can edit orders"
            )

        # 2. Retrieve and lock the order
        order = get_order_by_id_for_update(
            db,
            order_id
        )

        if not order:
            raise LookupError("Order not found")

        # 3. Verify ownership
        if order.resident_id != current_user.id:
            raise PermissionError(
                "You cannot edit this order"
            )

        # 4. Check whether the order's cycle has closed
        now = datetime.now(INDIA_TIMEZONE)

        _, order_cycle_end = get_cycle_window_for_order(
            order.order_date
        )

        if now >= order_cycle_end:
            raise ValueError(
                "The ordering cycle has closed. "
                "This order can no longer be edited."
            )

        # 5. Only pending orders can be edited
        if order.status != OrderStatus.PENDING:
            raise ValueError(
                "Only pending orders can be edited"
            )

        if not items:
            raise ValueError(
                "An order must contain at least one product"
            )

        # 6. Aggregate duplicate products
        new_quantities = {}

        for item in items:

            if item.quantity <= 0:
                raise ValueError(
                    "Product quantity must be greater than zero"
                )

            new_quantities[item.product_id] = (
                new_quantities.get(item.product_id, 0)
                + item.quantity
            )

        # 7. Get existing quantities
        old_quantities = {}

        for item in order.items:

            old_quantities[item.product_id] = (
                old_quantities.get(item.product_id, 0)
                + item.quantity
            )

        # 8. Retrieve and validate products
        products = get_products_by_ids(
            db,
            list(new_quantities.keys())
        )

        product_map = {
            product.id: product
            for product in products
        }

        for product_id in new_quantities:

            product = product_map.get(product_id)

            if not product:
                raise LookupError(
                    f"Product {product_id} not found"
                )

            if not product.is_active:
                raise ValueError(
                    f"{product.name} is currently unavailable"
                )

        # 9. Calculate new order total
        new_total = Decimal("0.00")

        for product_id, quantity in new_quantities.items():

            product = product_map[product_id]

            new_total += product.retail_price * quantity

        new_total = new_total.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

        # 10. Calculate wallet difference
        old_total = order.total_amount
        wallet_difference = new_total - old_total

        if wallet_difference > 0:

            deducted = deduct_wallet_balance(
                db,
                current_user.id,
                wallet_difference
            )

            if not deducted:
                raise ValueError(
                    "Insufficient wallet balance"
                )

        elif wallet_difference < 0:

            refund_amount = abs(wallet_difference)

            db.execute(
                update(User)
                .where(User.id == current_user.id)
                .values(
                    wallet_balance=func.coalesce(
                        User.wallet_balance,
                        Decimal("0.00")
                    ) + refund_amount
                )
                .execution_options(
                    synchronize_session=False
                )
            )

        # 11. Adjust stock reservations
        all_product_ids = (
            set(old_quantities.keys())
            | set(new_quantities.keys())
        )

        for product_id in all_product_ids:

            old_quantity = old_quantities.get(
                product_id, 0
            )

            new_quantity = new_quantities.get(
                product_id, 0
            )

            difference = new_quantity - old_quantity

            if difference > 0:

                reserved = reserve_product_stock(
                    db,
                    product_id,
                    difference
                )

                if not reserved:
                    raise ValueError(
                        f"Insufficient stock for product {product_id}"
                    )

            elif difference < 0:

                released = release_product_stock(
                    db,
                    product_id,
                    abs(difference)
                )

                if not released:
                    raise ValueError(
                        f"Unable to release reserved stock "
                        f"for product {product_id}"
                    )

        # 12. Replace existing order items
        delete_order_items(
            db,
            order.id
        )

        db.expire(order, ["items"])

        updated_order_items = []

        for product_id, quantity in new_quantities.items():

            product = product_map[product_id]

            updated_order_items.append(
                OrderItem(
                    order_id=order.id,
                    product_id=product_id,
                    quantity=quantity,
                    retail_price=product.retail_price,
                    final_unit_price=None
                )
            )

        create_order_items(
            db,
            updated_order_items
        )

        # 13. Update order total
        order.total_amount = new_total

        # 14. Commit all changes together
        db.commit()

        return get_order_by_id(
            db,
            order.id
        )

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# SETTLEMENT: MANUAL API + AUTOMATIC SCHEDULER
# --------------------------------------------------

def settle_community_orders(
    db: Session,
    community_id: int,
    cycle_start: datetime
):
    """
    Settle all resident orders belonging to a closed
    community cycle.

    This function is shared by:
    1. Manual supplier settlement API
    2. Automatic 9 PM scheduler

    Successful settlement calculates final prices,
    credits cashback and confirms the orders.
    """

    # 1. Validate and normalize cycle start
    cycle_start = normalize_cycle_start(
        cycle_start
    )

    cycle_end = cycle_start + timedelta(days=1)

    # 2. Only closed cycles can be settled
    if datetime.now(INDIA_TIMEZONE) < cycle_end:
        raise ValueError(
            "This order cycle is still active"
        )

    # 3. Retrieve and lock orders in this cycle
    orders = get_orders_for_community_cycle(
        db,
        community_id,
        cycle_start,
        cycle_end
    )

    if not orders:
        return {
            "community_id": community_id,
            "cycle_start": cycle_start,
            "settled_orders": 0,
            "message": "No orders found for this cycle"
        }

    # 4. Idempotency check
    # Prevent cashback from being credited twice
    if all(
        order.final_amount is not None
        and order.status in (
            OrderStatus.CONFIRMED,
            OrderStatus.DISPATCHED
        )
        for order in orders
    ):
        return {
            "community_id": community_id,
            "cycle_start": cycle_start,
            "settled_orders": 0,
            "message": "This cycle has already been settled"
        }

    # 5. Do not process partially dispatched cycles
    if any(
        order.status == OrderStatus.DISPATCHED
        for order in orders
    ):
        raise ValueError(
            "Cannot settle a partially dispatched cycle"
        )

    try:

        # 6. Aggregate product quantities across the community
        bulk_products = get_community_bulk_orders(
            db,
            community_id,
            cycle_start,
            cycle_end
        )

        # 7. Calculate discount rate for each product
        discount_rates = {}

        for (
            product_id,
            product_name,
            unit,
            retail_price,
            total_quantity,
            resident_count
        ) in bulk_products:

            discount_rates[product_id] = calculate_discount_rate(
                total_quantity
            )

        settled_count = 0

        # 8. Calculate each resident's final amount
        for order in orders:

            # Skip previously settled orders.
            # Their cashback must not be credited again.
            if order.final_amount is not None:
                order.status = OrderStatus.CONFIRMED
                continue

            final_total = Decimal("0.00")

            for item in order.items:

                discount = discount_rates.get(
                    item.product_id,
                    Decimal("0.00")
                )

                final_unit_price = calculate_discounted_price(
                    item.retail_price,
                    discount
                )

                item.final_unit_price = final_unit_price

                final_total += (
                    final_unit_price * item.quantity
                )

            final_total = final_total.quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            # 9. Calculate cashback
            cashback = calculate_cashback(
                order.total_amount,
                final_total
            )

            order.final_amount = final_total
            order.cashback_amount = cashback

            # 10. Credit cashback to resident wallet
            if cashback > 0:

                db.execute(
                    update(User)
                    .where(User.id == order.resident_id)
                    .values(
                        wallet_balance=func.coalesce(
                            User.wallet_balance,
                            Decimal("0.00")
                        ) + cashback
                    )
                    .execution_options(
                        synchronize_session=False
                    )
                )

            # 11. Automatically confirm the order
            order.status = OrderStatus.CONFIRMED

            settled_count += 1

        # 12. Commit settlement, wallet credits and
        # confirmation in one transaction
        db.commit()

        return {
            "community_id": community_id,
            "cycle_start": cycle_start,
            "cycle_end": cycle_end,
            "settled_orders": settled_count,
            "message": (
                "Settlement completed and orders confirmed"
            )
        }

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# SUPPLIER: DISPATCH COMMUNITY BULK ORDER
# --------------------------------------------------

def dispatch_community_bulk_order(
    db: Session,
    current_user: User,
    community_id: int,
    cycle_start: datetime
):

    if current_user.role != UserRole.SUPPLIER:
        raise PermissionError(
            "Only suppliers can dispatch bulk orders"
        )

    # 1. Validate cycle
    cycle_start = normalize_cycle_start(
        cycle_start
    )

    cycle_end = cycle_start + timedelta(days=1)

    if datetime.now(INDIA_TIMEZONE) < cycle_end:
        raise ValueError(
            "This order cycle has not closed yet"
        )

    # 2. Retrieve and lock orders
    orders = get_orders_for_community_cycle(
        db,
        community_id,
        cycle_start,
        cycle_end
    )

    if not orders:
        raise ValueError(
            "No orders found for this cycle"
        )

    # 3. Ensure all orders are confirmed
    if not all(
        order.status == OrderStatus.CONFIRMED
        for order in orders
    ):
        raise ValueError(
            "All orders must be confirmed before dispatch"
        )

    # 4. Aggregate product quantities
    product_quantities = defaultdict(int)

    for order in orders:

        for item in order.items:

            product_quantities[item.product_id] += (
                item.quantity
            )

    try:

        # 5. Consume reserved stock once per product
        for product_id, quantity in product_quantities.items():

            success = consume_reserved_stock(
                db,
                product_id,
                quantity
            )

            if not success:
                raise ValueError(
                    f"Failed to dispatch product {product_id}"
                )

        # 6. Update all resident orders together
        for order in orders:
            order.status = OrderStatus.DISPATCHED

        # 7. Commit stock and status changes together
        db.commit()

        return {
            "community_id": community_id,
            "cycle_start": cycle_start,
            "cycle_end": cycle_end,
            "dispatched_orders": len(orders),
            "message": "Bulk order dispatched successfully"
        }

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# SUPPLIER: LIST BULK ORDER CYCLES
# --------------------------------------------------

def list_supplier_bulk_order_cycles(
    db: Session,
    current_user: User,
    page: int = 1,
    page_size: int = 10,
    sort_by: str = "newest",
    cycle_date: date | None = None
):

    if current_user.role != UserRole.SUPPLIER:
        raise PermissionError(
            "Only suppliers can view bulk orders."
        )

    if page < 1:
        raise ValueError(
            "Page must be greater than zero."
        )

    if page_size < 1 or page_size > 50:
        raise ValueError(
            "Page size must be between 1 and 50."
        )

    cycles, total = get_all_bulk_order_cycles(
        db,
        page,
        page_size,
        sort_by,
        cycle_date
    )

    results = []

    for cycle in cycles:

        if cycle.status_count == 1:
            status = cycle.single_status.value
        else:
            status = "MIXED"

        results.append(
            BulkOrderCycleResponse(
                community_id=cycle.community_id,
                community_name=cycle.community_name,
                cycle_start=cycle.cycle_start,
                cycle_end=(
                    cycle.cycle_start + timedelta(days=1)
                ),
                total_orders=cycle.total_orders,
                total_residents=cycle.total_residents,
                status=status
            )
        )

    return BulkOrderCyclePageResponse(
        items=results,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(
            ceil(total / page_size)
            if total
            else 0
        )
    )

