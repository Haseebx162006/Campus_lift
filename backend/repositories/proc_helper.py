import time
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session


def execute_proc_with_deadlock_retry(
    db: Session,
    sql_text: str,
    params: dict,
    *,
    fetch_scalar: bool = False,
    max_attempts: int = 3,
):
    """Execute a stored procedure and retry up to max_attempts on SQL Server error 1205."""
    for attempt in range(max_attempts):
        try:
            result = db.execute(text(sql_text), params)
            value = result.scalar_one() if fetch_scalar else None
            db.commit()
            return value
        except DBAPIError as error:
            db.rollback()
            native_error = getattr(getattr(error, "orig", None), "native_error", None)
            if (native_error == 1205 or "1205" in str(error)) and attempt < max_attempts - 1:
                time.sleep(0.05 * (attempt + 1))
                continue
            raise
