from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler

from app.db.session import SessionLocal
from app.models.order import Order
from app.services.order import settle_community_orders
from app.utils.order_utils import ORDER_CUTOFF, INDIA_TIMEZONE


scheduler = BackgroundScheduler(timezone=INDIA_TIMEZONE)


def run_daily_settlement():
    db = SessionLocal()

    def run_daily_settlement():
        print("AUTOMATIC SETTLEMENT JOB TRIGGERED")

        db = SessionLocal()

    try:
        now = datetime.now(INDIA_TIMEZONE)

        # The cycle that just closed at the configured cutoff time
        cycle_end = datetime.combine(
            now.date(),
            ORDER_CUTOFF,
            tzinfo=INDIA_TIMEZONE
        )
        cycle_start = cycle_end - timedelta(days=1)

        # Find communities that have orders in the closed cycle
        communities = (
            db.query(Order.community_id)
            .filter(Order.order_date >= cycle_start)
            .filter(Order.order_date < cycle_end)
            .distinct()
            .all()
        )

        for (community_id,) in communities:
            try:
                result = settle_community_orders(
                    db,
                    community_id,
                    cycle_start,
                )
                print(f"Settlement result: {result}")

            except Exception as e:
                db.rollback()
                print(
                    f"Settlement failed for community "
                    f"{community_id}: {e}"
                )

        print(
            f"Settlement job completed for cycle "
            f"{cycle_start} to {cycle_end}"
        )

    except Exception as e:
        db.rollback()
        print(f"Settlement scheduler failed: {e}")

    finally:
        db.close()


def start_scheduler():
    if scheduler.running:
        return

    scheduler.add_job(
        run_daily_settlement,
        trigger="cron",
        hour=ORDER_CUTOFF.hour,
        minute=ORDER_CUTOFF.minute,
        id="daily_bulk_settlement",
        replace_existing=True
    )

    scheduler.start()
    print("Bulk settlement scheduler started")

    job = scheduler.get_job("daily_bulk_settlement")

    print("Bulk settlement scheduler started")
    print(f"Configured cutoff: {ORDER_CUTOFF}")
    print(f"Next scheduled run: {job.next_run_time}")