"""Analytics API route backed by live SQL aggregations."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import AnalyticsOut
from app.services.analytics_service import get_analytics_summary

router = APIRouter(prefix="/api", tags=["Analytics"])


@router.get("/analytics", response_model=AnalyticsOut)
def get_analytics(db: Session = Depends(get_db)) -> AnalyticsOut:
    return AnalyticsOut(**get_analytics_summary(db))
