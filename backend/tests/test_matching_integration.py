from datetime import datetime, timedelta
import os
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.University import University
from Models.User import User
from Models.UserProfile import UserProfile
from Models.Vehicle import Vehicle
from core.deps import get_current_user
from core.limiter import limiter
from db.database import Base, get_db
from main import app
from services.route_builder import build_route_linestring


KASUR = (31.1156, 74.4467)
MUSTAFAABAD = (31.2800, 74.3400)
CHUNIAN = (30.9669, 73.9803)
COMSATS_LAHORE = (31.4010, 74.2095)


@pytest.fixture(scope="module")
def sql_server_session_factory():
    """Create a clean CampusLift_Test SQL Server database for integration tests."""
    test_db_url_raw = os.getenv("TEST_DATABASE_URL")
    if test_db_url_raw:
        test_url = make_url(test_db_url_raw)
    else:
        base_url = make_url(os.getenv("DATABASE_URL", ""))
        master_engine = create_engine(
            base_url.set(database="master"),
            isolation_level="AUTOCOMMIT",
        )
        with master_engine.connect() as connection:
            connection.execute(
                text("IF DB_ID('CampusLift_Test') IS NULL CREATE DATABASE CampusLift_Test;")
            )
        master_engine.dispose()
        test_url = base_url.set(database="CampusLift_Test")

    engine = create_engine(test_url, pool_pre_ping=True)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)

    session_factory = sessionmaker(autoflush=False, autocommit=False, bind=engine)
    yield session_factory

    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture(scope="module")
def seeded_data(sql_server_session_factory):
    """Insert sample university, drivers, locations, and corridor rides."""
    session: Session = sql_server_session_factory()
    try:
        university = University(
            name="COMSATS University Islamabad Lahore",
            short_name="CUI Lahore",
            email_domain="cuilahore.edu.pk",
            city="Lahore",
            is_active=True,
        )
        session.add(university)
        session.flush()

        driver_ahmed = User(
            university_id=university.university_id,
            email="ahmed@cuilahore.edu.pk",
            password_hash="hashed_password_placeholder",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        driver_bilal = User(
            university_id=university.university_id,
            email="bilal@cuilahore.edu.pk",
            password_hash="hashed_password_placeholder",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        passenger_sara = User(
            university_id=university.university_id,
            email="sara@cuilahore.edu.pk",
            password_hash="hashed_password_placeholder",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        session.add_all([driver_ahmed, driver_bilal, passenger_sara])
        session.flush()

        session.add_all(
            [
                UserProfile(
                    user_id=driver_ahmed.user_id,
                    full_name="Ahmed Khan",
                    phone="03001112233",
                    department="CS",
                    can_drive=True,
                    rating_avg=4.90,
                    rating_count=12,
                ),
                UserProfile(
                    user_id=driver_bilal.user_id,
                    full_name="Bilal Raza",
                    phone="03004445566",
                    department="SE",
                    can_drive=True,
                    rating_avg=4.20,
                    rating_count=5,
                ),
                UserProfile(
                    user_id=passenger_sara.user_id,
                    full_name="Sara Ali",
                    phone="03007778899",
                    department="EE",
                    can_drive=False,
                ),
            ]
        )

        vehicle_ahmed = Vehicle(
            owner_id=driver_ahmed.user_id,
            make_model="Toyota Corolla",
            plate_number="LEA-1234",
            passenger_seats=3,
            is_active=True,
        )
        vehicle_bilal = Vehicle(
            owner_id=driver_bilal.user_id,
            make_model="Honda City",
            plate_number="LEA-5678",
            passenger_seats=3,
            is_active=True,
        )
        session.add_all([vehicle_ahmed, vehicle_bilal])
        session.flush()

        def insert_location(name: str, lat: float, lon: float, is_campus: bool) -> int:
            result = session.execute(
                text(
                    """
                    INSERT INTO dbo.locations
                        (university_id, name, latitude, longitude, geo, is_campus)
                    OUTPUT INSERTED.location_id
                    VALUES
                        (:univ_id, :name, :lat, :lon, geography::Point(:lat, :lon, 4326), :is_campus)
                    """
                ),
                {
                    "univ_id": university.university_id,
                    "name": name,
                    "lat": lat,
                    "lon": lon,
                    "is_campus": 1 if is_campus else 0,
                },
            )
            return int(result.scalar_one())

        kasur_id = insert_location("Kasur Bus Stand", KASUR[0], KASUR[1], False)
        comsats_id = insert_location("COMSATS Lahore Main Gate", COMSATS_LAHORE[0], COMSATS_LAHORE[1], True)

        corridor_route = build_route_linestring([KASUR, MUSTAFAABAD, COMSATS_LAHORE], osrm_base_url="")
        base_departure = datetime(2026, 12, 10, 7, 0, 0)

        def insert_ride(
            driver_id: int,
            vehicle_id: int,
            departure_time: datetime,
            available_seats: int,
            price: float,
        ) -> int:
            result = session.execute(
                text(
                    """
                    INSERT INTO dbo.rides
                        (driver_id, vehicle_id, origin_location_id,
                         destination_location_id, total_seats, departure_time,
                         available_seats, price_per_seat, status, route_line, route_distance_m,
                         max_detour_m)
                    OUTPUT INSERTED.ride_id
                    VALUES
                        (:driver_id, :vehicle_id, :origin_id, :dest_id,
                         3, :departure_time, :available_seats, :price, 'Scheduled',
                         geography::STGeomFromText(:wkt, 4326), :distance_m, 3000)
                    """
                ),
                {
                    "driver_id": driver_id,
                    "vehicle_id": vehicle_id,
                    "origin_id": kasur_id,
                    "dest_id": comsats_id,
                    "departure_time": departure_time,
                    "available_seats": available_seats,
                    "price": price,
                    "wkt": corridor_route.wkt_linestring,
                    "distance_m": corridor_route.distance_m,
                },
            )
            return int(result.scalar_one())

        ahmed_ride_id = insert_ride(
            driver_id=driver_ahmed.user_id,
            vehicle_id=vehicle_ahmed.vehicle_id,
            departure_time=base_departure,
            available_seats=2,
            price=250.0,
        )
        bilal_ride_id = insert_ride(
            driver_id=driver_bilal.user_id,
            vehicle_id=vehicle_bilal.vehicle_id,
            departure_time=base_departure,
            available_seats=2,
            price=250.0,
        )
        bilal_earlier_tie_ride_id = insert_ride(
            driver_id=driver_bilal.user_id,
            vehicle_id=vehicle_bilal.vehicle_id,
            departure_time=base_departure + timedelta(minutes=10),
            available_seats=2,
            price=250.0,
        )
        session.commit()

        return {
            "ahmed": driver_ahmed,
            "ahmed_id": driver_ahmed.user_id,
            "bilal_id": driver_bilal.user_id,
            "sara": passenger_sara,
            "sara_id": passenger_sara.user_id,
            "ahmed_ride_id": ahmed_ride_id,
            "bilal_ride_id": bilal_ride_id,
            "bilal_tie_later_ride_id": bilal_earlier_tie_ride_id,
            "base_departure": base_departure,
        }
    finally:
        session.close()


@pytest.fixture()
def api_client(sql_server_session_factory, seeded_data):
    """Configure TestClient with the test DB session and authenticated passenger."""
    def override_get_db():
        db = sql_server_session_factory()
        try:
            yield db
        finally:
            db.close()

    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: seeded_data["sara"]
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    limiter.enabled = True


def test_same_corridor_search_returns_ranked_matches_and_rounded_coords(api_client, seeded_data):
    response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "dropoff": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 1,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 3
    returned_ids = [item["ride_id"] for item in body["matches"]]
    assert returned_ids[0] == seeded_data["ahmed_ride_id"]
    assert returned_ids[1] == seeded_data["bilal_ride_id"]
    assert returned_ids[2] == seeded_data["bilal_tie_later_ride_id"]

    scores = [item["match_score"] for item in body["matches"]]
    assert scores[0] == scores[1] == scores[2]

    top_match = body["matches"][0]
    assert top_match["driver_name"] == "Ahmed Khan"
    assert top_match["origin"]["latitude"] == round(KASUR[0], 3)
    assert top_match["origin"]["longitude"] == round(KASUR[1], 3)


def test_opposite_direction_is_rejected(api_client):
    response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "dropoff": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 1,
        },
    )
    assert response.status_code == 200
    assert response.json()["count"] == 0


def test_off_route_chunian_pickup_is_rejected(api_client):
    response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": CHUNIAN[0], "longitude": CHUNIAN[1]},
            "dropoff": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 1,
        },
    )
    assert response.status_code == 200
    assert response.json()["count"] == 0


def test_time_window_and_seat_filters_and_own_ride_exclusion(api_client, seeded_data):
    late_response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "dropoff": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "desired_departure": "2026-12-10T08:30:00Z",
            "seats_requested": 1,
        },
    )
    assert late_response.status_code == 200
    assert late_response.json()["count"] == 0

    seats_response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "dropoff": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 4,
        },
    )
    assert seats_response.status_code == 200
    assert seats_response.json()["count"] == 0

    app.dependency_overrides[get_current_user] = lambda: seeded_data["ahmed"]
    own_ride_response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "dropoff": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 1,
        },
    )
    assert own_ride_response.status_code == 200
    returned_ids = [item["ride_id"] for item in own_ride_response.json()["matches"]]
    assert seeded_data["ahmed_ride_id"] not in returned_ids


def test_identical_pickup_and_dropoff_returns_validation_error(api_client):
    response = api_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "dropoff": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 1,
        },
    )
    assert response.status_code == 422
