
import os
from dotenv import load_dotenv
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

INDIA_TIMEZONE = ZoneInfo("Asia/Kolkata")
load_dotenv()

# Configurable order cutoff
ORDER_CUTOFF_HOUR = int(os.getenv("ORDER_CUTOFF_HOUR", "11"))
ORDER_CUTOFF_MINUTE = int(os.getenv("ORDER_CUTOFF_MINUTE", "45"))

ORDER_CUTOFF = time(
    ORDER_CUTOFF_HOUR,
    ORDER_CUTOFF_MINUTE
)


def get_cycle_window(now: datetime | None = None):
    """
    Returns the current cycle's start and end timestamps.

    Each cycle runs from the configured cutoff time
    until the same time on the following day.
    """

    now = now or datetime.now(INDIA_TIMEZONE)

    if now.tzinfo is None:
        now = now.replace(tzinfo=INDIA_TIMEZONE)
    else:
        now = now.astimezone(INDIA_TIMEZONE)

    today_cutoff = datetime.combine(
        now.date(),
        ORDER_CUTOFF,
        tzinfo=INDIA_TIMEZONE
    )

    if now < today_cutoff:
        cycle_start = today_cutoff - timedelta(days=1)
    else:
        cycle_start = today_cutoff

    cycle_end = cycle_start + timedelta(days=1)

    return cycle_start, cycle_end


def get_cycle_window_for_order(order_datetime: datetime):
    """
    Returns the cycle to which an order belongs.
    """
    return get_cycle_window(order_datetime)


def is_order_window_open() -> bool:
    """
    Ordering remains continuously open across cycles.
    """
    return True


def is_order_window_closed() -> bool:
    return not is_order_window_open()
