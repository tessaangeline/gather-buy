
import logging
from datetime import datetime, timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.events import (
    EVENT_JOB_ERROR,
    EVENT_JOB_MISSED,
    EVENT_JOB_EXECUTED,
)

from app.db.session import SessionLocal
from app.models.order import Order
from app.services.order import settle_community_orders
from app.utils.order_utils import ORDER_CUTOFF, INDIA_TIMEZONE


logger = logging.getLogger(__name__)

scheduler = BackgroundScheduler(
    timezone=INDIA_TIMEZONE
)


def get_last_closed_cycle(now: datetime):
    """
    Return the most recently closed 9 PM to 9 PM cycle.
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


def settle_cycle(
    cycle_start: datetime,
    cycle_end: datetime,
):
    """Settle all communities for a specific closed cycle."""

    db = SessionLocal()

    successful_communities = 0
    failed_communities = 0

    try:
        logger.info(
            "Settlement started. Cycle: %s to %s",
            cycle_start,
            cycle_end,
        )

        communities = (
            db.query(Order.community_id)
            .filter(Order.order_date >= cycle_start)
            .filter(Order.order_date < cycle_end)
            .distinct()
            .all()
        )

        if not communities:
            logger.info(
                "No orders found for cycle %s to %s",
                cycle_start,
                cycle_end,
            )
            return

        logger.info(
            "Found %s communities for settlement",
            len(communities),
        )

        for (community_id,) in communities:
            try:
                result = settle_community_orders(
                    db,
                    community_id,
                    cycle_start,
                )

                db.commit()

                successful_communities += 1

                logger.info(
                    "Community %s settlement result: %s",
                    community_id,
                    result,
                )

            except Exception:
                db.rollback()
                failed_communities += 1

                logger.exception(
                    "Settlement failed for community %s",
                    community_id,
                )

        logger.info(
            "Settlement finished. Successful: %s, Failed: %s",
            successful_communities,
            failed_communities,
        )

    except Exception:
        db.rollback()
        logger.exception("Settlement scheduler failed")

    finally:
        db.close()


def run_daily_settlement():
    logger.info("AUTOMATIC SETTLEMENT JOB TRIGGERED")

    now = datetime.now(INDIA_TIMEZONE)

    logger.info("Current IST time: %s", now)

    cycle_start, cycle_end = get_last_closed_cycle(now)

    logger.info(
        "Closed cycle selected: %s to %s",
        cycle_start,
        cycle_end,
    )

    settle_cycle(cycle_start, cycle_end)


def scheduler_event_listener(event):
    if event.code == EVENT_JOB_ERROR:
        logger.error(
            "Scheduler job crashed. Job ID: %s",
            event.job_id,
            exc_info=(
                event.exception_type,
                event.exception,
                event.traceback,
            ),
        )

    elif event.code == EVENT_JOB_MISSED:
        logger.warning(
            "Scheduler missed its scheduled run. Job ID: %s",
            event.job_id,
        )

    elif event.code == EVENT_JOB_EXECUTED:
        logger.info(
            "Scheduler job execution completed. Job ID: %s",
            event.job_id,
        )


def start_scheduler():
    if scheduler.running:
        logger.info("Scheduler is already running")
        return

    scheduler.add_listener(
        scheduler_event_listener,
        EVENT_JOB_ERROR
        | EVENT_JOB_MISSED
        | EVENT_JOB_EXECUTED,
    )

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

    job = scheduler.get_job(
        "daily_bulk_settlement"
    )

    logger.info("Bulk settlement scheduler started")
    logger.info("Configured cutoff: %s IST", ORDER_CUTOFF)
    logger.info("Next scheduled run: %s", job.next_run_time)


def stop_scheduler():
    if scheduler.running:
        scheduler.shutdown()
        logger.info("Bulk settlement scheduler stopped")
