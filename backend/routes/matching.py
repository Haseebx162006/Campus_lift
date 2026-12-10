from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from db.database import get_db
from schemas.matching import MatchSearchRequest, MatchSearchResponse
from services.matching_service import find_matching_rides


router = APIRouter(prefix="/api/v1/matching", tags=["matching"])


def get_optional_searcher_id() -> int | None:
    """
    Placeholder dependency for the authenticated searcher's user ID.

    Returns None until the authentication dependency is wired up, and can be
    overridden in tests or replaced by get_current_user later without changing
    the route handler signature.
    """
    return None


@router.post("/search", response_model=MatchSearchResponse)
def search_matching_rides(
    search_request: MatchSearchRequest,
    db: Session = Depends(get_db),
    searcher_id: int | None = Depends(get_optional_searcher_id),
) -> MatchSearchResponse:
    """
    Search for scheduled rides matching a passenger's pickup, drop-off,
    desired departure time, and requested seat count.

    Delegates all spatial filtering and route scoring to find_matching_rides
    and returns the total match count alongside the ranked ride list.
    """
    matches = find_matching_rides(
        db=db,
        search_request=search_request,
        searcher_id=searcher_id,
    )
    return MatchSearchResponse(count=len(matches), matches=matches)
