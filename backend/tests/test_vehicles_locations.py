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
from core.deps import get_current_user
from core.limiter import limiter
from db.database import Base, get_db
from main import app


@pytest.fixture(scope="module")
def phase4_session_factory():
    """Provision a clean CampusLift_Test SQL Server database for vehicle and location tests."""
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

    session_factory = sessionmaker(
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
        bind=engine,
    )
    yield session_factory

    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture(scope="module")
def seeded_users_and_campus(phase4_session_factory):
    """Insert a university, two verified users, and a campus gate location."""
    session: Session = phase4_session_factory()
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

        user_a = User(
            university_id=university.university_id,
            email="driver_a@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        user_b = User(
            university_id=university.university_id,
            email="student_b@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        session.add_all([user_a, user_b])
        session.flush()

        session.add_all(
            [
                UserProfile(user_id=user_a.user_id, full_name="Driver A", can_drive=False),
                UserProfile(user_id=user_b.user_id, full_name="Student B", can_drive=False),
            ]
        )

        session.execute(
            text(
                """
                INSERT INTO dbo.locations
                    (university_id, name, address_line, latitude, longitude, geo, is_campus)
                VALUES
                    (:univ_id, N'COMSATS Lahore Main Gate', N'Defence Road',
                     31.401000, 74.209500, geography::Point(31.401000, 74.209500, 4326), 1)
                """
            ),
            {"univ_id": university.university_id},
        )
        session.commit()
        session.expunge_all()
        return {"user_a": user_a, "user_b": user_b}
    finally:
        session.close()


@pytest.fixture()
def client_as_user_a(phase4_session_factory, seeded_users_and_campus):
    """TestClient authenticated as user_a."""
    def override_get_db():
        db = phase4_session_factory()
        try:
            yield db
        finally:
            db.close()

    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: seeded_users_and_campus["user_a"]
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    limiter.enabled = True


def test_vehicle_crud_ownership_and_enable_driver(client_as_user_a, seeded_users_and_campus):
    create_res = client_as_user_a.post(
        "/api/v1/vehicles",
        json={
            "make_model": "Honda Civic",
            "color": "White",
            "plate_number": " lea-4455 ",
            "passenger_seats": 4,
        },
    )
    assert create_res.status_code == 201
    vehicle = create_res.json()
    assert vehicle["plate_number"] == "LEA-4455"
    vehicle_id = vehicle["vehicle_id"]

    dup_res = client_as_user_a.post(
        "/api/v1/vehicles",
        json={
            "make_model": "Toyota Yaris",
            "plate_number": "LEA-4455",
            "passenger_seats": 4,
        },
    )
    assert dup_res.status_code == 409

    list_res = client_as_user_a.get("/api/v1/vehicles")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    patch_res = client_as_user_a.patch(
        f"/api/v1/vehicles/{vehicle_id}",
        json={"color": "Silver", "passenger_seats": 3},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["color"] == "Silver"
    assert patch_res.json()["passenger_seats"] == 3

    enable_res = client_as_user_a.post("/api/v1/users/me/enable-driver")
    assert enable_res.status_code == 200
    assert enable_res.json()["can_drive"] is True

    app.dependency_overrides[get_current_user] = lambda: seeded_users_and_campus["user_b"]
    other_patch = client_as_user_a.patch(
        f"/api/v1/vehicles/{vehicle_id}",
        json={"color": "Black"},
    )
    assert other_patch.status_code == 403

    app.dependency_overrides[get_current_user] = lambda: seeded_users_and_campus["user_a"]
    del_res = client_as_user_a.delete(f"/api/v1/vehicles/{vehicle_id}")
    assert del_res.status_code == 200
    assert del_res.json()["is_active"] is False


def test_location_crud_spatial_search_and_isolation(client_as_user_a, seeded_users_and_campus):
    campuses_res = client_as_user_a.get("/api/v1/locations/campuses")
    assert campuses_res.status_code == 200
    assert len(campuses_res.json()) == 1
    assert campuses_res.json()[0]["name"] == "COMSATS Lahore Main Gate"

    create_res = client_as_user_a.post(
        "/api/v1/locations",
        json={
            "name": "Mustafaabad Stop",
            "address_line": "Ferozepur Road",
            "latitude": 31.2800,
            "longitude": 74.3400,
        },
    )
    assert create_res.status_code == 201
    loc_id = create_res.json()["location_id"]

    nearby_res = client_as_user_a.get("/api/v1/locations?lat=31.2805&lon=74.3405&radius=2000")
    assert nearby_res.status_code == 200
    assert any(item["location_id"] == loc_id for item in nearby_res.json())

    # Private location created by user_a must not appear to user_b or be deletable by user_b.
    app.dependency_overrides[get_current_user] = lambda: seeded_users_and_campus["user_b"]
    b_nearby = client_as_user_a.get("/api/v1/locations?lat=31.2805&lon=74.3405&radius=2000")
    assert b_nearby.status_code == 200
    assert all(item["location_id"] != loc_id for item in b_nearby.json())

    b_del = client_as_user_a.delete(f"/api/v1/locations/{loc_id}")
    assert b_del.status_code == 403

    app.dependency_overrides[get_current_user] = lambda: seeded_users_and_campus["user_a"]
    a_del = client_as_user_a.delete(f"/api/v1/locations/{loc_id}")
    assert a_del.status_code == 200
