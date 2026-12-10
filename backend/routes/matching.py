from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from Models.User import User
from core.deps import get_current_user
from core.limiter import limiter
from db.database import get_db
from schemas.matching import MatchSearchRequest, MatchSearchResponse
from services.matching_service import find_matching_rides


router = APIRouter(prefix="/api/v1/matching", tags=["matching"])


@router.post("/search", response_model=MatchSearchResponse)
@limiter.limit("30/minute")
def search_matching_rides(
    request: Request,
    search_request: MatchSearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MatchSearchResponse:
    """Return ranked ride matches for the requested pickup, drop-off, time, and seats."""
    matches = find_matching_rides(
        db=db,
        search_request=search_request,
        searcher_id=current_user.user_id,
    )
    return MatchSearchResponse(count=len(matches), matches=matches)
