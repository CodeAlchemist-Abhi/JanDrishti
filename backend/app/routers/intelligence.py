"""JanDrishti Intelligence endpoints: scorecards, predictive warnings, radar, digital twin, CSV export."""

from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.services.analytics import (
    compute_civic_radar,
    compute_digital_twin,
    compute_predictive_insights,
    compute_trust_scorecards,
    generate_csv_report,
    predict_application_delay,
)

router = APIRouter(prefix="/api/intelligence", tags=["intelligence"])


@router.get("/scorecards")
def get_scorecards():
    return compute_trust_scorecards()


@router.get("/predictive")
def get_predictive():
    return compute_predictive_insights()


@router.get("/radar")
def get_radar():
    return compute_civic_radar()


@router.get("/digital-twin")
def get_digital_twin():
    return compute_digital_twin()


@router.get("/delay-prediction")
def get_delay_prediction(service_code: str | None = Query(default=None)):
    return predict_application_delay(service_code=service_code)


@router.get("/reports/summary")
def get_reports_summary():
    scorecards = compute_trust_scorecards()
    predictive = compute_predictive_insights()
    radar = compute_civic_radar()
    return {
        "scorecards": scorecards,
        "predictive": predictive,
        "radar": radar,
    }


@router.get("/reports/export.csv")
def export_csv():
    csv_data = generate_csv_report()
    return Response(
        content=csv_data,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="jandrishti-governance-report.csv"',
            "Cache-Control": "no-store",
        },
    )
