
from datetime import datetime
from zoneinfo import ZoneInfo

from app.utils.order_utils import get_cycle_window

IST = ZoneInfo("Asia/Kolkata")

test_times = [
    datetime(2026, 11, 26, 8, 30, tzinfo=IST),
    datetime(2026, 11, 26, 20, 59, tzinfo=IST),
    datetime(2026, 11, 26, 21, 0, tzinfo=IST),
    datetime(2026, 11, 26, 21, 30, tzinfo=IST),
]

for current_time in test_times:
    start, end = get_cycle_window(current_time)

    print(f"\nCurrent time: {current_time}")
    print(f"Cycle starts: {start}")
    print(f"Cycle ends:   {end}")
