from datetime import datetime, timedelta, timezone
import os
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.RidePassenger import RidePassenger
from Models.RideRequest import RideRequest
from Models.University import University
from Models.User import User
from Models.UserProfile import UserProfile
from Models.Vehicle import Vehicle
from core.deps import get_current_user
from core.limiter import limiter
from db.database import Base, get_db
from main import app


KASUR = (31.1156, 74.4467)
MUSTAFAABAD = (31.2800, 74.3400)
COMSATS_LAHORE = (31.4010, 74.2095)


USP_CANCEL_RIDE_SQL = """
CREATE OR ALTER PROCEDURE dbo.usp_CancelRide
    @ride_id INT,
    @driver_id INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRAN;

        DECLARE @affected TABLE (user_id INT PRIMARY KEY);

        INSERT INTO @affected (user_id)
        SELECT DISTINCT rr.passenger_id
        FROM dbo.ride_requests rr WITH (UPDLOCK, ROWLOCK)
        WHERE rr.ride_id = @ride_id AND rr.status IN ('Pending', 'Accepted');

        UPDATE dbo.rides
        SET status = 'Cancelled'
        WHERE ride_id = @ride_id
          AND driver_id = @driver_id
          AND status = 'Scheduled';

        IF @@ROWCOUNT = 0
            THROW 50014, 'Scheduled ride not found or not owned by driver.', 1;

        UPDATE dbo.ride_requests
        SET status = 'Cancelled', responded_at = SYSUTCDATETIME()
        WHERE ride_id = @ride_id AND status = 'Pending';

        UPDATE dbo.ride_passengers
        SET status = 'Cancelled', cancelled_at = SYSUTCDATETIME()
        WHERE ride_id = @ride_id AND status = 'Confirmed';

        INSERT INTO dbo.notifications (user_id, type, title, body, ref_type, ref_id)
        SELECT user_id, 'RideCancelled', N'Ride cancelled',
               N'A ride you requested or joined was cancelled by the driver.', 'ride', @ride_id
        FROM @affected;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END;
"""


@pytest.fixture(scope="module")
def phase5_session_factory():
    """Provision CampusLift_Test SQL Server database with tables and usp_CancelRide."""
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
    with engine.begin() as conn:
        conn.execute(text(USP_CANCEL_RIDE_SQL))

    session_factory = sessionmaker(
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
        bind=engine,
    )
    yield session_factory

    with engine.begin() as conn:
        conn.execute(text("DROP PROCEDURE IF EXISTS dbo.usp_CancelRide;"))
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture(scope="module")
def seeded_ride_env(phase5_session_factory):
    """Seed a driver with vehicle, a non-driver passenger, and 3 corridor locations."""
    session: Session = phase5_session_factory()
    try:
        university = University(
            name="COMSATS University Islamabad, Lahore Campus",
            short_name="CUI Lahore",
            email_domain="cuilahore.edu.pk",
            city="Lahore",
            is_active=True,
        )
        session.add(university)
        session.flush()

        driver = User(
            university_id=university.university_id,
            email="ahmed_driver@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        passenger = User(
            university_id=university.university_id,
            email="sara_pass@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        session.add_all([driver, passenger])
        session.flush()

        session.add_all(
            [
                UserProfile(user_id=driver.user_id, full_name="Ahmed Driver", can_drive=True, rating_avg=4.8),
                UserProfile(user_id=passenger.user_id, full_name="Sara Passenger", phone="03001234567", can_drive=False),
            ]
        )

        vehicle = Vehicle(
            owner_id=driver.user_id,
            make_model="Toyota Corolla",
            color="Silver",
            plate_number="LEA-7788",
            passenger_seats=3,
            is_active=True,
        )
        session.add(vehicle)
        session.flush()

        def insert_loc(name: str, coords: tuple[float, float], is_campus: bool) -> int:
            return int(
                session.execute(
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
                        "lat": coords[0],
                        "lon": coords[1],
                        "is_campus": 1 if is_campus else 0,
                    },
                ).scalar_one()
            )

        kasur_id = insert_loc("Kasur Bus Stand", KASUR, False)
        mustafaabad_id = insert_loc("Mustafaabad", MUSTAFAABAD, False)
        comsats_id = insert_loc("COMSATS Lahore Main Gate", COMSATS_LAHORE, True)
        session.commit()
        session.expunge_all()

        return {
            "driver": driver,
            "passenger": passenger,
            "vehicle_id": vehicle.vehicle_id,
            "kasur_id": kasur_id,
            "mustafaabad_id": mustafaabad_id,
            "comsats_id": comsats_id,
        }
    finally:
        session.close()


@pytest.fixture()
def ride_client(phase5_session_factory, seeded_ride_env):
    """TestClient wired to phase5 test database."""
    def override_get_db():
        db = phase5_session_factory()
        try:
            yield db
        finally:
            db.close()

    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: seeded_ride_env["driver"]
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    limiter.enabled = True


def test_create_ride_validates_driver_seats_and_integrates_with_matching(ride_client, seeded_ride_env):
    future_departure = (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat()

    # Non-driver cannot create a ride.
    app.dependency_overrides[get_current_user] = lambda: seeded_ride_env["passenger"]
    non_driver_res = ride_client.post(
        "/api/v1/rides",
        json={
            "vehicle_id": seeded_ride_env["vehicle_id"],
            "origin_location_id": seeded_ride_env["kasur_id"],
            "destination_location_id": seeded_ride_env["comsats_id"],
            "departure_time": future_departure,
            "total_seats": 2,
            "price_per_seat": 250.0,
        },
    )
    assert non_driver_res.status_code == 403

    app.dependency_overrides[get_current_user] = lambda: seeded_ride_env["driver"]
    too_many_seats = ride_client.post(
        "/api/v1/rides",
        json={
            "vehicle_id": seeded_ride_env["vehicle_id"],
            "origin_location_id": seeded_ride_env["kasur_id"],
            "destination_location_id": seeded_ride_env["comsats_id"],
            "departure_time": future_departure,
            "total_seats": 6,
            "price_per_seat": 250.0,
        },
    )
    assert too_many_seats.status_code == 400

    create_res = ride_client.post(
        "/api/v1/rides",
        json={
            "vehicle_id": seeded_ride_env["vehicle_id"],
            "origin_location_id": seeded_ride_env["kasur_id"],
            "destination_location_id": seeded_ride_env["comsats_id"],
            "waypoints": [{"location_id": seeded_ride_env["mustafaabad_id"], "eta_offset_min": 25}],
            "departure_time": future_departure,
            "total_seats": 3,
            "price_per_seat": 300.0,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    ride_id = created["ride_id"]
    assert created["status"] == "Scheduled"
    assert created["route_distance_m"] > 35_000
    assert len(created["waypoints"]) == 1

    # Passenger can immediately find the created ride via Route Matching Engine and list filters.
    app.dependency_overrides[get_current_user] = lambda: seeded_ride_env["passenger"]
    search_res = ride_client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": MUSTAFAABAD[0], "longitude": MUSTAFAABAD[1]},
            "dropoff": {"latitude": COMSATS_LAHORE[0], "longitude": COMSATS_LAHORE[1]},
            "desired_departure": future_departure,
            "seats_requested": 1,
        },
    )
    assert search_res.status_code == 200
    assert any(m["ride_id"] == ride_id for m in search_res.json()["matches"])

    list_res = ride_client.get(
        f"/api/v1/rides?origin_lat={KASUR[0]}&origin_lon={KASUR[1]}&radius_m=2000&toward_campus=true"
    )
    assert list_res.status_code == 200
    listed_ride = next(r for r in list_res.json() if r["ride_id"] == ride_id)
    assert listed_ride["origin"]["latitude"] == round(KASUR[0], 3)

    # Browse Scheduled without origin coordinates (SQL Server must not evaluate Point(NULL, NULL, 4326)).
    browse_no_origin = ride_client.get(
        "/api/v1/rides?toward_campus=true&min_seats=1&limit=12&offset=0"
    )
    assert browse_no_origin.status_code == 200
    assert any(r["ride_id"] == ride_id for r in browse_no_origin.json())

    browse_partial_origin = ride_client.get(f"/api/v1/rides?origin_lat={KASUR[0]}")
    assert browse_partial_origin.status_code == 200
    assert any(r["ride_id"] == ride_id for r in browse_partial_origin.json())


def test_ride_edit_lifecycle_passengers_history_and_cancel_proc(
    ride_client,
    phase5_session_factory,
    seeded_ride_env,
):
    future_departure = (datetime.now(timezone.utc) + timedelta(hours=8)).isoformat()
    create_res = ride_client.post(
        "/api/v1/rides",
        json={
            "vehicle_id": seeded_ride_env["vehicle_id"],
            "origin_location_id": seeded_ride_env["kasur_id"],
            "destination_location_id": seeded_ride_env["comsats_id"],
            "departure_time": future_departure,
            "total_seats": 2,
            "price_per_seat": 200.0,
        },
    )
    assert create_res.status_code == 201
    ride_id = create_res.json()["ride_id"]

    patch_res = ride_client.patch(f"/api/v1/rides/{ride_id}", json={"price_per_seat": 220.0})
    assert patch_res.status_code == 200
    assert patch_res.json()["price_per_seat"] == 220.0

    # Insert a confirmed passenger and verify privacy + /passengers + /mine + start/complete.
    session: Session = phase5_session_factory()
    try:
        req = RideRequest(
            ride_id=ride_id,
            passenger_id=seeded_ride_env["passenger"].user_id,
            pickup_location_id=seeded_ride_env["mustafaabad_id"],
            dropoff_location_id=seeded_ride_env["comsats_id"],
            seats_requested=1,
            status="Accepted",
        )
        session.add(req)
        session.flush()
        session.add(
            RidePassenger(
                request_id=req.request_id,
                ride_id=ride_id,
                passenger_id=seeded_ride_env["passenger"].user_id,
                seats_booked=1,
                fare_amount=220.0,
                status="Confirmed",
            )
        )
        session.commit()
    finally:
        session.close()

    passengers_res = ride_client.get(f"/api/v1/rides/{ride_id}/passengers")
    assert passengers_res.status_code == 200
    assert len(passengers_res.json()) == 1
    assert passengers_res.json()[0]["full_name"] == "Sara Passenger"

    app.dependency_overrides[get_current_user] = lambda: seeded_ride_env["passenger"]
    detail_as_confirmed = ride_client.get(f"/api/v1/rides/{ride_id}")
    assert detail_as_confirmed.status_code == 200
    assert detail_as_confirmed.json()["origin"]["latitude"] == pytest.approx(KASUR[0], abs=1e-6)

    mine_as_passenger = ride_client.get("/api/v1/rides/mine")
    assert mine_as_passenger.status_code == 200
    assert any(r["ride_id"] == ride_id for r in mine_as_passenger.json()["as_passenger"])

    app.dependency_overrides[get_current_user] = lambda: seeded_ride_env["driver"]
    start_res = ride_client.post(f"/api/v1/rides/{ride_id}/start")
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "InProgress"

    edit_after_start = ride_client.patch(f"/api/v1/rides/{ride_id}", json={"price_per_seat": 300.0})
    assert edit_after_start.status_code == 409

    complete_res = ride_client.post(f"/api/v1/rides/{ride_id}/complete")
    assert complete_res.status_code == 200
    assert complete_res.json()["status"] == "Completed"

    # Create another Scheduled ride and test cancellation via usp_CancelRide.
    cancel_target_res = ride_client.post(
        "/api/v1/rides",
        json={
            "vehicle_id": seeded_ride_env["vehicle_id"],
            "origin_location_id": seeded_ride_env["kasur_id"],
            "destination_location_id": seeded_ride_env["comsats_id"],
            "departure_time": future_departure,
            "total_seats": 2,
            "price_per_seat": 200.0,
        },
    )
    cancel_ride_id = cancel_target_res.json()["ride_id"]

    session = phase5_session_factory()
    try:
        session.add(
            RideRequest(
                ride_id=cancel_ride_id,
                passenger_id=seeded_ride_env["passenger"].user_id,
                pickup_location_id=seeded_ride_env["mustafaabad_id"],
                dropoff_location_id=seeded_ride_env["comsats_id"],
                seats_requested=1,
                status="Pending",
            )
        )
        session.commit()
    finally:
        session.close()

    cancel_res = ride_client.post(f"/api/v1/rides/{cancel_ride_id}/cancel")
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "Cancelled"

    session = phase5_session_factory()
    try:
        req_status = session.execute(
            text("SELECT status FROM dbo.ride_requests WHERE ride_id = :rid"),
            {"rid": cancel_ride_id},
        ).scalar_one()
        notif_count = session.execute(
            text("SELECT COUNT(*) FROM dbo.notifications WHERE ref_id = :rid AND type = 'RideCancelled'"),
            {"rid": cancel_ride_id},
        ).scalar_one()
        assert req_status == "Cancelled"
        assert notif_count == 1
    finally:
        session.close()
