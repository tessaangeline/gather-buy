
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.order import (
    OrderResponse,
    OrderCreate,
    OrderUpdate,
)
from app.schemas.bulk_order import (
    BulkOrderResponse,
    BulkOrderCyclePageResponse,
)
from app.api.dependencies import (
    get_current_user,
    require_roles,
)
from app.services.order import (
    list_my_orders,
    get_order_details,
    place_order,
    get_supplier_bulk_orders,
    edit_order,
    settle_community_orders,
    dispatch_community_bulk_order,
    list_supplier_bulk_order_cycles,
)

router = APIRouter(
    prefix="/orders",
    tags=["Orders"]
)


# --------------------------------------------------
# SUPPLIER: VIEW COMMUNITY BULK ORDERS
# --------------------------------------------------

@router.get(
    "/bulk",
    response_model=BulkOrderResponse
)
def get_bulk_orders(
    community_id: int,
    cycle_start: datetime,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.SUPPLIER)
    )
):
    try:
        return get_supplier_bulk_orders(
            db,
            current_user,
            community_id,
            cycle_start
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )


# --------------------------------------------------
# RESIDENT: LIST MY ORDERS
# --------------------------------------------------

@router.get(
    "/",
    response_model=list[OrderResponse]
)
def get_my_orders_api(
    current_user: User = Depends(
        require_roles(UserRole.RESIDENT)
    ),
    db: Session = Depends(get_db)
):
    return list_my_orders(
        db=db,
        current_user=current_user
    )


# --------------------------------------------------
# RESIDENT: PLACE ORDER
# --------------------------------------------------

@router.post(
    "/",
    response_model=OrderResponse,
    status_code=201
)
def place_order_api(
    order_data: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.RESIDENT)
    )
):
    try:
        return place_order(
            db=db,
            current_user=current_user,
            items=order_data.items
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )

    except LookupError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )


# --------------------------------------------------
# RESIDENT: VIEW ORDER DETAILS
# --------------------------------------------------

@router.get(
    "/{order_id}",
    response_model=OrderResponse
)
def get_order_details_api(
    order_id: int,
    current_user: User = Depends(
        require_roles(UserRole.RESIDENT)
    ),
    db: Session = Depends(get_db)
):
    try:
        return get_order_details(
            db=db,
            current_user=current_user,
            order_id=order_id
        )

    except LookupError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )


# --------------------------------------------------
# RESIDENT: EDIT ORDER
# --------------------------------------------------

@router.put(
    "/{order_id}",
    response_model=OrderResponse
)
def update_order(
    order_id: int,
    order_data: OrderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.RESIDENT)
    )
):
    try:
        return edit_order(
            db=db,
            current_user=current_user,
            order_id=order_id,
            items=order_data.items
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )

    except LookupError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )


# --------------------------------------------------
# SUPPLIER: MANUAL SETTLEMENT
# --------------------------------------------------

@router.post(
    "/bulk/settle"
)
def settle_orders(
    community_id: int,
    cycle_start: datetime,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.SUPPLIER)
    )
):
    try:
        return settle_community_orders(
            db,
            community_id,
            cycle_start
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )


# --------------------------------------------------
# SUPPLIER: DISPATCH COMMUNITY BULK ORDER
# --------------------------------------------------

@router.patch(
    "/bulk/dispatch"
)
def dispatch_bulk_order(
    community_id: int,
    cycle_start: datetime,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.SUPPLIER)
    )
):
    try:
        return dispatch_community_bulk_order(
            db,
            current_user,
            community_id,
            cycle_start
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )


# --------------------------------------------------
# SUPPLIER: LIST BULK ORDER CYCLES
# --------------------------------------------------

@router.get(
    "/bulk/cycles",
    response_model=BulkOrderCyclePageResponse
)
def get_bulk_order_cycles(
    page: int = 1,
    page_size: int = 10,
    sort_by: str = "newest",
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.SUPPLIER)
    )
):
    try:
        return list_supplier_bulk_order_cycles(
            db,
            current_user,
            page,
            page_size,
            sort_by
        )

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc)
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
