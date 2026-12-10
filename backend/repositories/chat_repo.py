from datetime import datetime

from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from Models.Conversation import Conversation
from Models.Message import Message
from Models.Notification import Notification
from Models.Ride import Ride
from Models.User import User
from Models.UserProfile import UserProfile


# Fetch a user record from the database by user ID.
def get_user_by_id(db: Session, user_id: int) -> User | None:
    return db.query(User).filter(User.user_id == user_id).first()


# Fetch a ride record from the database by ride ID.
def get_ride_by_id(db: Session, ride_id: int) -> Ride | None:
    return db.query(Ride).filter(Ride.ride_id == ride_id).first()


# Fetch a conversation record from the database by conversation ID.
def get_conversation_by_id(db: Session, conversation_id: int) -> Conversation | None:
    return (
        db.query(Conversation)
        .filter(Conversation.conversation_id == conversation_id)
        .first()
    )


# Fetch an existing conversation for an ordered pair of user IDs.
def get_conversation_by_pair(
    db: Session,
    low_id: int,
    high_id: int,
) -> Conversation | None:
    return (
        db.query(Conversation)
        .filter(
            Conversation.user_low_id == low_id,
            Conversation.user_high_id == high_id,
        )
        .first()
    )


# Create a new conversation for an ordered pair of user IDs or return an existing one.
def create_conversation(
    db: Session,
    low_id: int,
    high_id: int,
    ride_id: int | None,
) -> Conversation:
    conversation = Conversation(
        user_low_id=low_id,
        user_high_id=high_id,
        ride_id=ride_id,
    )
    db.add(conversation)
    try:
        db.commit()
        db.refresh(conversation)
        return conversation
    except IntegrityError:
        db.rollback()
        existing = get_conversation_by_pair(db, low_id, high_id)
        if existing is not None:
            return existing
        raise


# Save a new message row and update the parent conversation's last_message_at timestamp.
def create_message(
    db: Session,
    conversation: Conversation,
    sender_id: int,
    body: str,
    sent_at: datetime,
) -> Message:
    message = Message(
        conversation_id=conversation.conversation_id,
        sender_id=sender_id,
        body=body,
        sent_at=sent_at,
    )
    conversation.last_message_at = sent_at
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


# Record when a saved message was delivered to an online recipient's socket.
def mark_message_delivered(
    db: Session,
    message_id: int,
    delivered_at: datetime,
) -> None:
    (
        db.query(Message)
        .filter(
            Message.message_id == message_id,
            Message.delivered_at.is_(None),
        )
        .update({Message.delivered_at: delivered_at}, synchronize_session=False)
    )
    db.commit()


# Mark unread messages from the other participant as read up to up_to_message_id.
def mark_messages_read(
    db: Session,
    conversation_id: int,
    reader_id: int,
    up_to_message_id: int,
    read_at: datetime,
) -> int:
    updated_count = (
        db.query(Message)
        .filter(
            Message.conversation_id == conversation_id,
            Message.sender_id != reader_id,
            Message.message_id <= up_to_message_id,
            Message.read_at.is_(None),
        )
        .update({Message.read_at: read_at}, synchronize_session=False)
    )
    db.commit()
    return int(updated_count)


# Fetch paginated messages for a conversation in oldest-to-newest chronological order.
def get_conversation_messages(
    db: Session,
    conversation_id: int,
    before_id: int | None,
    after_id: int | None,
    limit: int,
) -> list[Message]:
    if after_id is not None:
        return (
            db.query(Message)
            .filter(
                Message.conversation_id == conversation_id,
                Message.message_id > after_id,
            )
            .order_by(Message.message_id.asc())
            .limit(limit)
            .all()
        )

    query = db.query(Message).filter(Message.conversation_id == conversation_id)
    if before_id is not None:
        query = query.filter(Message.message_id < before_id)

    rows = query.order_by(Message.message_id.desc()).limit(limit).all()
    rows.reverse()
    return rows


# Fetch all conversations a user belongs to along with participant names and unread counts.
def list_user_conversations(db: Session, user_id: int) -> list[dict]:
    conversations = (
        db.query(Conversation)
        .filter(
            or_(
                Conversation.user_low_id == user_id,
                Conversation.user_high_id == user_id,
            )
        )
        .order_by(
            Conversation.last_message_at.desc(),
            Conversation.conversation_id.desc(),
        )
        .all()
    )
    if not conversations:
        return []

    other_ids = [
        conv.user_high_id if conv.user_low_id == user_id else conv.user_low_id
        for conv in conversations
    ]
    profiles = (
        db.query(UserProfile)
        .filter(UserProfile.user_id.in_(other_ids))
        .all()
    )
    names_by_id = {profile.user_id: profile.full_name for profile in profiles}

    missing_name_ids = [uid for uid in other_ids if uid not in names_by_id]
    if missing_name_ids:
        users = db.query(User).filter(User.user_id.in_(missing_name_ids)).all()
        for user in users:
            names_by_id[user.user_id] = user.email

    unread_rows = (
        db.query(Message.conversation_id, func.count(Message.message_id))
        .join(Conversation, Conversation.conversation_id == Message.conversation_id)
        .filter(
            or_(
                Conversation.user_low_id == user_id,
                Conversation.user_high_id == user_id,
            ),
            Message.sender_id != user_id,
            Message.read_at.is_(None),
        )
        .group_by(Message.conversation_id)
        .all()
    )
    unread_by_conv = {conv_id: int(count) for conv_id, count in unread_rows}

    results: list[dict] = []
    for conv in conversations:
        other_id = conv.user_high_id if conv.user_low_id == user_id else conv.user_low_id
        results.append(
            {
                "conversation_id": conv.conversation_id,
                "other_user_id": other_id,
                "other_user_name": names_by_id.get(other_id, f"User {other_id}"),
                "ride_id": conv.ride_id,
                "last_message_at": conv.last_message_at,
                "unread_count": unread_by_conv.get(conv.conversation_id, 0),
            }
        )
    return results


# Save a NewMessage notification row when the recipient has no open WebSocket connection.
def create_new_message_notification(
    db: Session,
    recipient_id: int,
    conversation_id: int,
    preview_body: str,
) -> None:
    notification = Notification(
        user_id=recipient_id,
        type="NewMessage",
        title="New chat message",
        body=preview_body[:300],
        ref_type="conversation",
        ref_id=conversation_id,
    )
    db.add(notification)
    db.commit()
