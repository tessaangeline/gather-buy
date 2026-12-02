
from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import func, distinct, literal_column

from datetime import datetime, date 


from app.utils.order_utils import get_cycle_window_for_order
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.product import Product
from app.models.community import Community
from app.models.user import User

def create_order(db: Session, order: Order) -> Order:
    db.add(order)
    db.flush()
    return order

def create_order_items(
    db: Session,
    order_items: list[OrderItem]
) -> list[OrderItem]:

    db.add_all(order_items)
    db.flush()

    return order_items


def get_order_by_id(
    db: Session,
    order_id: int
) -> Order | None:

    return (
        db.query(Order)
        .options(
            joinedload(Order.items).joinedload(OrderItem.product)
        )
        .filter(Order.id == order_id)
        .first()
    )

def get_order_by_id_for_update(
    db: Session,
    order_id: int
) -> Order | None:

    return (
        db.query(Order)
        .options(
            selectinload(Order.items).selectinload(OrderItem.product)
        )
        .filter(Order.id == order_id)
        .with_for_update(of=Order)
        .first()
    )


def get_resident_orders(
    db: Session,
    resident_id: int
) -> list[Order]:

    return (
        db.query(Order)
        .options(
            joinedload(Order.items).joinedload(OrderItem.product)
        )
        .filter(Order.resident_id == resident_id)
        .order_by(Order.order_date.desc())
        .all()
    )


def get_community_bulk_orders(
    db: Session,
    community_id: int,
    cycle_start: datetime,
    cycle_end: datetime
):
    return (
        db.query(
            Product.id,
            Product.name,
            Product.unit,
            Product.retail_price,
            func.sum(OrderItem.quantity).label("total_quantity"),
            func.count(
                func.distinct(Order.resident_id)
            ).label("resident_count")
        )
        .join(Order, Order.id == OrderItem.order_id)
        .join(Product, Product.id == OrderItem.product_id)
        .filter(
            Order.community_id == community_id,
            Order.order_date >= cycle_start,
            Order.order_date < cycle_end
        )
        .group_by(
            Product.id,
            Product.name,
            Product.unit,
            Product.retail_price
        )
        .all()
    )


def delete_order_items(
    db: Session,
    order_id: int
) -> None:

    db.query(OrderItem).filter(
        OrderItem.order_id == order_id
    ).delete(synchronize_session=False)


def get_orders_for_community_cycle_read(
    db: Session,
    community_id: int,
    cycle_start: datetime,
    cycle_end: datetime
):
    return (
        db.query(Order)
        .options(joinedload(Order.items))
        .filter(
            Order.community_id == community_id,
            Order.order_date >= cycle_start,
            Order.order_date < cycle_end
        )
        .order_by(Order.id)
        .all()
    )



def get_all_bulk_order_cycles(
    db: Session,
    page: int = 1,
    page_size: int = 10,
    sort_by: str = "newest",
    cycle_date: date | None = None
):
    # Convert the stored timestamp into IST local time.
    local_order_time = func.timezone(
        "Asia/Kolkata",
        Order.order_date
    )

    # Calculate the 9 PM IST cycle start.
    cycle_start_local = (
        func.date_trunc(
            "day",
            local_order_time
            - literal_column("INTERVAL '21 hours'")
        )
        + literal_column("INTERVAL '21 hours'")
    )

    # Convert local cycle start back into a timestamp.
    cycle_start = func.timezone(
        "Asia/Kolkata",
        cycle_start_local
    ).label("cycle_start")

    grouped_query = (
        db.query(
            Order.community_id,
            Community.name.label("community_name"),
            cycle_start,
            func.count(
                distinct(Order.id)
            ).label("total_orders"),
            func.count(
                distinct(Order.resident_id)
            ).label("total_residents"),
            func.count(
                distinct(Order.status)
            ).label("status_count"),
            func.min(Order.status).label("single_status")
        )
        .join(
            Community,
            Community.id == Order.community_id
        )
        .group_by(
            Order.community_id,
            Community.name,
            cycle_start
        )
    )

    # Filter by the cycle's closing date in IST.
    if cycle_date is not None:
        grouped_query = grouped_query.filter(
            func.date(
                cycle_start_local
                + literal_column("INTERVAL '1 day'")
            ) == cycle_date
        )

    # Count filtered community-cycle groups.
    total = (
        db.query(func.count())
        .select_from(grouped_query.subquery())
        .scalar()
    ) or 0

    # Whitelist sorting options.
    sort_options = {
        "newest": cycle_start.desc(),
        "oldest": cycle_start.asc(),
        "community_asc": Community.name.asc(),
        "community_desc": Community.name.desc(),
        "most_orders": func.count(
            distinct(Order.id)
        ).desc(),
        "fewest_orders": func.count(
            distinct(Order.id)
        ).asc()
    }

    sort_expression = sort_options.get(sort_by)

    if sort_expression is None:
        raise ValueError("Invalid sorting option")

    # Apply sorting and pagination.
    results = (
        grouped_query
        .order_by(
            sort_expression,
            Order.community_id.asc()
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return results, total


def get_orders_for_community_cycle(
    db: Session,
    community_id: int,
    cycle_start: datetime,
    cycle_end: datetime
):
    return (
        db.query(Order)
        .options(joinedload(Order.items))
        .filter(
            Order.community_id == community_id,
            Order.order_date >= cycle_start,
            Order.order_date < cycle_end
        )
        .order_by(Order.id)
        .with_for_update(of=Order)
        .all()
    )

