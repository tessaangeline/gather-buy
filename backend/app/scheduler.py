
from datetime import datetime, timedelta
from apscheduler.schedulers.background import BackgroundScheduler

from app.db.session import SessionLocal
from app.models.order import Order
from app.services.order import settle_community_orders
from app.utils.order_utils import ORDER_CUTOFF, INDIA_TIMEZONE


scheduler = BackgroundScheduler(timezone=INDIA_TIMEZONE)


def get_last_closed_cycle(now: datetime):
    """
    Return the most recent completed settlement cycle.

    If the current time is before today's cutoff,
    use yesterday's cutoff.

    If the current time is after today's cutoff,
    use today's cutoff.
    """
    today_cutoff = datetime.combine(
        now.date(),
        ORDER_CUTOFF,
        tzinfo=INDIA_TIMEZONE,
    )

    if now < today_cutoff:
        cycle_end = today_cutoff - timedelta(days=1)
    else:
        cycle_end = today_cutoff

    cycle_start = cycle_end - timedelta(days=1)

    return cycle_start, cycle_end


def settle_cycle(cycle_start: datetime, cycle_end: datetime):
    """Settle all communities for a specific closed cycle."""
    db = SessionLocal()

    try:
        print(
            f"Settlement started for cycle "
            f"{cycle_start} to {cycle_end}"
        )

        communities = (
            db.query(Order.community_id)
            .filter(Order.order_date >= cycle_start)
            .filter(Order.order_date < cycle_end)
            .distinct()
            .all()
        )

        if not communities:
            print("No orders found for this settlement cycle.")
            return

        for (community_id,) in communities:
            try:
                result = settle_community_orders(
                    db,
                    community_id,
                    cycle_start,
                )

                print(
                    f"Community {community_id} settlement result: "
                    f"{result}"
                )

            except Exception as error:
                db.rollback()
                print(
                    f"Settlement failed for community "
                    f"{community_id}: {error}"
                )

        print("Settlement job completed.")

    except Exception as error:
        db.rollback()
        print(f"Settlement scheduler failed: {error}")

    finally:
        db.close()


def run_daily_settlement():
    print("AUTOMATIC SETTLEMENT JOB TRIGGERED")

    now = datetime.now(INDIA_TIMEZONE)

    cycle_start, cycle_end = get_last_closed_cycle(now)

    settle_cycle(cycle_start, cycle_end)


def start_scheduler():
    if scheduler.running:
        return

    scheduler.add_job(
        run_daily_settlement,
        trigger="cron",
        hour=ORDER_CUTOFF.hour,
        minute=ORDER_CUTOFF.minute,
        id="daily_bulk_settlement",
        replace_existing=True,
        misfire_grace_time=12 * 60 * 60,
        coalesce=True,
        max_instances=1,
    )

    scheduler.start()

    job = scheduler.get_job("daily_bulk_settlement")

    print("Bulk settlement scheduler started")
    print(f"Configured cutoff: {ORDER_CUTOFF}")
    print(f"Next scheduled run: {job.next_run_time}")
