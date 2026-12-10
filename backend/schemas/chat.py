from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class SendMessageEvent(BaseModel):
    type: Literal["message.send"]
    conversation_id: int | None = Field(default=None, ge=1)
    recipient_id: int | None = Field(default=None, ge=1)
    ride_id: int | None = Field(default=None, ge=1)
    body: str = Field(..., min_length=1, max_length=2000)
    client_msg_id: str | None = Field(default=None, max_length=100)

    # Remove extra spaces from the message text and reject blank messages.
    @field_validator("body")
    @classmethod
    def clean_and_validate_body(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message body cannot be empty.")
        if len(cleaned) > 2000:
            raise ValueError("Message body cannot exceed 2000 characters.")
        return cleaned

    # Make sure the caller specifies either an existing conversation or a recipient user.
    @model_validator(mode="after")
    def require_target(self) -> "SendMessageEvent":
        if self.conversation_id is None and self.recipient_id is None:
            raise ValueError("Provide either conversation_id or recipient_id.")
        return self


class ReadReceiptEvent(BaseModel):
    type: Literal["message.read"]
    conversation_id: int = Field(..., ge=1)
    up_to_message_id: int = Field(..., ge=1)


class TypingEvent(BaseModel):
    type: Literal["typing"]
    conversation_id: int = Field(..., ge=1)


class HistoryRequestEvent(BaseModel):
    type: Literal["message.history"]
    conversation_id: int = Field(..., ge=1)
    before_id: int | None = Field(default=None, ge=1)
    after_id: int | None = Field(default=None, ge=1)
    limit: int = Field(default=30, ge=1, le=100)


class ConversationsListEvent(BaseModel):
    type: Literal["conversations.list"]


class MessageData(BaseModel):
    message_id: int
    conversation_id: int
    sender_id: int
    body: str
    sent_at: str
    delivered_at: str | None = None
    read_at: str | None = None


class ConversationSummary(BaseModel):
    conversation_id: int
    other_user_id: int
    other_user_name: str
    ride_id: int | None = None
    last_message_at: str | None = None
    unread_count: int
