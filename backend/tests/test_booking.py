from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import os
from alembic import command
from alembic.config import Config
from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.User import User
from Models.UserProfile import UserProfile
from Models.Vehicle import Vehicle
from core.deps import get_current_user
from core.limiter import limiter
from db.database import get_db
from main import app
from repositories.proc_helper import execute_proc_with_deadlock_retry
from services import booking_service
from services.route_builder import build_route_linestring


KASUR = (31.1156, 74.4467)
MUSTAFAABAD = (31.2800, 74.3400)
COMSATS_LAHORE = (31.4010, 74.2095)


@pytest.fixture(scope="module")
def booking_session_factory():
    """Run Alembic migrations on a clean CampusLift_Test SQL Server database."""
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

    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option(
        "sqlalchemy.url",
        test_url.render_as_string(hide_password=False).replace("%", "%%"),
    )
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=10, max_overflow=10)
    with engine.begin() as conn:
        for proc in (
            "usp_CreateReview",
            "usp_CancelRide",
            "usp_CancelBooking",
            "usp_RejectRideRequest",
            "usp_AcceptRideRequest",
            "usp_CreateRideRequest",
        ):
            conn.execute(text(f"DROP PROCEDURE IF EXISTS dbo.{proc};"))
        conn.execute(text("DROP TABLE IF EXISTS dbo.alembic_version;"))
    Models.Base.metadata.drop_all(engine) if hasattr(Models, "Base") else None
    from db.database import Base
    Base.metadata.drop_all(engine)

    command.upgrade(alembic_cfg, "head")

    session_factory = sessionmaker(
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
        bind=engine,
    )
    yield session_factory

    command.downgrade(alembic_cfg, "base")
    engine.dispose()


@pytest.fixture(scope="module")
def seeded_booking_env(booking_session_factory):
    """Seed one driver with vehicle, six passengers, and seeded campus/corridor locations."""
    session: Session = booking_session_factory()
    try:
        university_id = int(
            session.execute(
                text("SELECT university_id FROM dbo.universities WHERE email_domain = 'cuilahore.edu.pk'")
            ).scalar_one()
        )
        mustafaabad_id = int(
            session.execute(
                text("SELECT location_id FROM dbo.locations WHERE name = N'Mustafaabad'")
            ).scalar_one()
        )
        kasur_id = int(
            session.execute(
                text("SELECT location_id FROM dbo.locations WHERE name = N'Kasur Bus Stand'")
            ).scalar_one()
        )
        comsats_id = int(
            session.execute(
                text("SELECT location_id FROM dbo.locations WHERE name = N'COMSATS Lahore Main Gate'")
            ).scalar_one()
        )

        driver = User(
            university_id=university_id,
            email="booking_driver@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        session.add(driver)
        session.flush()
        session.add(UserProfile(user_id=driver.user_id, full_name="Booking Driver", can_drive=True))

        vehicle = Vehicle(
            owner_id=driver.user_id,
            make_model="Honda City",
            plate_number="LEA-3344",
            passenger_seats=4,
            is_active=True,
        )
        session.add(vehicle)

        passengers: list[User] = []
        for idx in range(1, 7):
            p = User(
                university_id=university_id,
                email=f"pass_{idx}@cuilahore.edu.pk",
                password_hash="hashed",
                role="Student",
                is_active=True,
                is_email_verified=True,
            )
            session.add(p)
            session.flush()
            session.add(UserProfile(user_id=p.user_id, full_name=f"Passenger {idx}", can_drive=False))
            passengers.append(p)

        route = build_route_linestring([KASUR, MUSTAFAABAD, COMSATS_LAHORE], osrm_base_url="")
        departure_utc = (datetime.now(timezone.utc) + timedelta(hours=10)).replace(tzinfo=None)

        def create_ride_row(seats: int) -> int:
            return int(
                session.execute(
                    text(
                        """
                        INSERT INTO dbo.rides (
                            driver_id, vehicle_id, origin_location_id, destination_location_id,
                            departure_time, total_seats, available_seats, price_per_seat,
                            status, route_line, route_distance_m, max_detour_m
                        )
                        OUTPUT INSERTED.ride_id
                        VALUES (
                            :driver_id, :vehicle_id, :origin_id, :dest_id,
                            :departure_time, :seats, :seats, 250.00,
                            'Scheduled', geography::STGeomFromText(:wkt, 4326), :dist_m, 3000
                        )
                        """
                    ),
                    {
                        "driver_id": driver.user_id,
                        "vehicle_id": vehicle.vehicle_id,
                        "origin_id": kasur_id,
                        "dest_id": comsats_id,
                        "departure_time": departure_utc,
                        "seats": seats,
                        "wkt": route.wkt_linestring,
                        "dist_m": route.distance_m,
                    },
                ).scalar_one()
            )

        lifecycle_ride_id = create_ride_row(seats=2)
        session.commit()
        session.expunge_all()

        return {
            "driver": driver,
            "passengers": passengers,
            "vehicle_id": vehicle.vehicle_id,
            "kasur_id": kasur_id,
            "mustafaabad_id": mustafaabad_id,
            "comsats_id": comsats_id,
            "lifecycle_ride_id": lifecycle_ride_id,
            "create_ride_row": create_ride_row,
        }
    finally:
        session.close()


@pytest.fixture()
def booking_client(booking_session_factory, seeded_booking_env):
    """TestClient wired to booking_session_factory."""
    def override_get_db():
        db = booking_session_factory()
        try:
            yield db
        finally:
            db.close()

    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: seeded_booking_env["passengers"][0]
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    limiter.enabled = True


def test_request_reject_re_request_accept_and_cancel_lifecycle(
    booking_client,
    booking_session_factory,
    seeded_booking_env,
):
    ride_id = seeded_booking_env["lifecycle_ride_id"]
    driver = seeded_booking_env["driver"]
    passenger = seeded_booking_env["passengers"][0]

    # Driver cannot request own ride.
    app.dependency_overrides[get_current_user] = lambda: driver
    own_res = booking_client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={
            "pickup_location_id": seeded_booking_env["mustafaabad_id"],
            "dropoff_location_id": seeded_booking_env["comsats_id"],
            "seats_requested": 1,
        },
    )
    assert own_res.status_code == 409

    # Passenger creates request and gets automatic match_score + detour_m.
    app.dependency_overrides[get_current_user] = lambda: passenger
    req_res = booking_client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={
            "pickup_location_id": seeded_booking_env["mustafaabad_id"],
            "dropoff_location_id": seeded_booking_env["comsats_id"],
            "seats_requested": 1,
            "message": "Waiting at Mustafaabad",
        },
    )
    assert req_res.status_code == 201
    req_data = req_res.json()
    assert req_data["status"] == "Pending"
    assert req_data["match_score"] is not None and req_data["match_score"] > 70.0
    first_req_id = req_data["request_id"]

    # Duplicate active request is blocked.
    dup_res = booking_client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={
            "pickup_location_id": seeded_booking_env["mustafaabad_id"],
            "dropoff_location_id": seeded_booking_env["comsats_id"],
            "seats_requested": 1,
        },
    )
    assert dup_res.status_code == 409

    # Driver checks incoming, rejects, and passenger re-requests.
    app.dependency_overrides[get_current_user] = lambda: driver
    incoming = booking_client.get("/api/v1/requests/incoming")
    assert incoming.status_code == 200
    assert any(item["request_id"] == first_req_id for item in incoming.json())

    reject_res = booking_client.post(f"/api/v1/requests/{first_req_id}/reject")
    assert reject_res.status_code == 200
    assert reject_res.json()["status"] == "Rejected"

    app.dependency_overrides[get_current_user] = lambda: passenger
    rereq_res = booking_client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={
            "pickup_location_id": seeded_booking_env["mustafaabad_id"],
            "dropoff_location_id": seeded_booking_env["comsats_id"],
            "seats_requested": 1,
        },
    )
    assert rereq_res.status_code == 201
    second_req_id = rereq_res.json()["request_id"]

    # Driver accepts -> available_seats decrements from 2 to 1.
    app.dependency_overrides[get_current_user] = lambda: driver
    accept_res = booking_client.post(f"/api/v1/requests/{second_req_id}/accept")
    assert accept_res.status_code == 200
    assert accept_res.json()["status"] == "Accepted"

    session: Session = booking_session_factory()
    try:
        seats_after_accept = session.execute(
            text("SELECT available_seats FROM dbo.rides WHERE ride_id = :rid"),
            {"rid": ride_id},
        ).scalar_one()
        assert seats_after_accept == 1
    finally:
        session.close()

    # Passenger cancels booking -> available_seats restores to 2, and re-request is blocked cleanly.
    app.dependency_overrides[get_current_user] = lambda: passenger
    mine_res = booking_client.get("/api/v1/requests/mine")
    assert mine_res.status_code == 200
    assert any(item["request_id"] == second_req_id for item in mine_res.json())

    cancel_res = booking_client.post(f"/api/v1/requests/{second_req_id}/cancel")
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "Cancelled"

    session = booking_session_factory()
    try:
        seats_after_cancel = session.execute(
            text("SELECT available_seats FROM dbo.rides WHERE ride_id = :rid"),
            {"rid": ride_id},
        ).scalar_one()
        assert seats_after_cancel == 2
    finally:
        session.close()

    after_cancel_rereq = booking_client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={
            "pickup_location_id": seeded_booking_env["mustafaabad_id"],
            "dropoff_location_id": seeded_booking_env["comsats_id"],
            "seats_requested": 1,
        },
    )
    assert after_cancel_rereq.status_code == 409


def test_concurrent_accept_last_seat_allows_exactly_one_winner(
    booking_session_factory,
    seeded_booking_env,
):
    """Run 5 concurrent usp_AcceptRideRequest calls for a 1-seat ride; assert 1 wins and 4 fail."""
    driver_id = seeded_booking_env["driver"].user_id
    competing_passengers = seeded_booking_env["passengers"][1:6]

    for _round in range(5):
        session: Session = booking_session_factory()
        try:
            route = build_route_linestring([KASUR, MUSTAFAABAD, COMSATS_LAHORE], osrm_base_url="")
            departure_utc = (datetime.now(timezone.utc) + timedelta(hours=12)).replace(tzinfo=None)
            ride_id = int(
                session.execute(
                    text(
                        """
                        INSERT INTO dbo.rides (
                            driver_id, vehicle_id, origin_location_id, destination_location_id,
                            departure_time, total_seats, available_seats, price_per_seat,
                            status, route_line, route_distance_m, max_detour_m
                        )
                        OUTPUT INSERTED.ride_id
                        VALUES (
                            :driver_id, :vehicle_id, :origin_id, :dest_id,
                            :departure_time, 1, 1, 250.00,
                            'Scheduled', geography::STGeomFromText(:wkt, 4326), :dist_m, 3000
                        )
                        """
                    ),
                    {
                        "driver_id": driver_id,
                        "vehicle_id": seeded_booking_env["vehicle_id"],
                        "origin_id": seeded_booking_env["kasur_id"],
                        "dest_id": seeded_booking_env["comsats_id"],
                        "departure_time": departure_utc,
                        "wkt": route.wkt_linestring,
                        "dist_m": route.distance_m,
                    },
                ).scalar_one()
            )
            session.commit()

            request_ids: list[int] = []
            for passenger in competing_passengers:
                req_id = int(
                    session.execute(
                        text(
                            """
                            EXEC dbo.usp_CreateRideRequest
                                @ride_id = :ride_id,
                                @passenger_id = :passenger_id,
                                @pickup_location_id = :pickup_id,
                                @dropoff_location_id = :dropoff_id,
                                @seats_requested = 1
                            """
                        ),
                        {
                            "ride_id": ride_id,
                            "passenger_id": passenger.user_id,
                            "pickup_id": seeded_booking_env["mustafaabad_id"],
                            "dropoff_id": seeded_booking_env["comsats_id"],
                        },
                    ).scalar_one()
                )
                session.commit()
                request_ids.append(req_id)
        finally:
            session.close()

        def try_accept(req_id: int) -> int:
            thread_db: Session = booking_session_factory()
            try:
                booking_service.accept_ride_request(thread_db, req_id, driver_id)
                return 200
            except HTTPException as exc:
                return exc.status_code
            finally:
                thread_db.close()

        with ThreadPoolExecutor(max_workers=5) as pool:
            statuses = list(pool.map(try_accept, request_ids))

        assert statuses.count(200) == 1
        assert statuses.count(409) == 4

        verify_db: Session = booking_session_factory()
        try:
            remaining = verify_db.execute(
                text("SELECT available_seats FROM dbo.rides WHERE ride_id = :rid"),
                {"rid": ride_id},
            ).scalar_one()
            confirmed_count = verify_db.execute(
                text("SELECT COUNT(*) FROM dbo.ride_passengers WHERE ride_id = :rid AND status = 'Confirmed'"),
                {"rid": ride_id},
            ).scalar_one()
            assert remaining == 0
            assert confirmed_count == 1
        finally:
            verify_db.close()


def test_deadlock_retry_helper_retries_on_error_1205():
    """Verify execute_proc_with_deadlock_retry retries SQL Server error 1205 up to 3 attempts."""
    attempts = {"count": 0}

    class FakeSession:
        def execute(self, statement, params):
            attempts["count"] += 1
            if attempts["count"] < 3:
                raise DBAPIError("stmt", {}, Exception("[SQL Server] Error 1205: deadlock victim"))
            return None

        def commit(self):
            return None

        def rollback(self):
            return None

    execute_proc_with_deadlock_retry(FakeSession(), "EXEC dbo.usp_AcceptRideRequest", {})
    assert attempts["count"] == 3
