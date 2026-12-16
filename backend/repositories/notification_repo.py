from datetime import datetime, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from Models.Notification import Notification


def count_unread(db: Session, user_id: int) -> int:
    """Count unread notifications for the given user."""
    return (
        db.query(func.count(Notification.notification_id))
        .filter(Notification.user_id == user_id, Notification.is_read == False)  # noqa: E712
        .scalar()
        or 0
    )


def list_user_notifications(
    db: Session,
    user_id: int,
    unread_only: bool = False,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Notification], int, int]:
    """Return paginated notifications, total unread count, and total matching count."""
    base_query = db.query(Notification).filter(Notification.user_id == user_id)
    if unread_only:
        base_query = base_query.filter(Notification.is_read == False)  # noqa: E712

    total_count = base_query.count()
    unread_count = count_unread(db, user_id)
    items = (
        base_query.order_by(Notification.created_at.desc(), Notification.notification_id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return items, unread_count, total_count


def get_user_notification(
    db: Session,
    notification_id: int,
    user_id: int,
) -> Notification | None:
    """Fetch a single notification owned by the user."""
    return (
        db.query(Notification)
        .filter(
            Notification.notification_id == notification_id,
            Notification.user_id == user_id,
        )
        .first()
    )


def mark_as_read(db: Session, notification: Notification) -> Notification:
    """Mark a single notification as read if not already read."""
    if not notification.is_read:
        notification.is_read = True
        notification.read_at = datetime.now(timezone.utc).replace(tzinfo=None)
        db.commit()
        db.refresh(notification)
    return notification


def mark_all_as_read(db: Session, user_id: int) -> int:
    """Mark all unread notifications for the user as read and return updated count."""
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == user_id, Notification.is_read == False)  # noqa: E712
        .update(
            {Notification.is_read: True, Notification.read_at: now_utc},
            synchronize_session=False,
        )
    )
    db.commit()
    return int(updated or 0)
