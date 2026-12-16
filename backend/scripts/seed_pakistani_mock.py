"""Idempotent Pakistani mock-data seeder for CampusLift (CUI Lahore).

Usage:
    cd backend
    uv run python scripts/seed_pakistani_mock.py
"""

from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
import os
from pathlib import Path
import sys

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from core.security import hash_password  # noqa: E402
from services.route_builder import build_route_linestring  # noqa: E402


MOCK_PASSWORD = os.getenv("SEED_PASSWORD", "CampusLift@2026")


def utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def ensure_university(conn) -> int:
    row = conn.execute(
        text("SELECT university_id FROM dbo.universities WHERE email_domain = 'cuilahore.edu.pk'")
    ).first()
    if row:
        return int(row[0])

    conn.execute(
        text(
            """
            INSERT INTO dbo.universities (name, short_name, email_domain, city, is_active)
            VALUES (N'COMSATS University Islamabad, Lahore Campus', N'CUI Lahore', 'cuilahore.edu.pk', N'Lahore', 1)
            """
        )
    )
    return int(
        conn.execute(
            text("SELECT university_id FROM dbo.universities WHERE email_domain = 'cuilahore.edu.pk'")
        ).scalar_one()
    )


def ensure_user(
    conn,
    *,
    university_id: int,
    email: str,
    password_hash: str,
    role: str,
    full_name: str,
    phone: str,
    university_id_number: str,
    department: str,
    bio: str,
    can_drive: bool,
    rating_avg: float | None = None,
    rating_count: int = 0,
) -> int:
    existing = conn.execute(
        text("SELECT user_id FROM dbo.users WHERE email = :email"),
        {"email": email},
    ).first()
    if existing:
        return int(existing[0])

    user_id = int(
        conn.execute(
            text(
                """
                INSERT INTO dbo.users (
                    university_id, email, password_hash, role,
                    is_email_verified, is_active, failed_login_count
                )
                OUTPUT INSERTED.user_id
                VALUES (
                    :university_id, :email, :password_hash, :role,
                    1, 1, 0
                )
                """
            ),
            {
                "university_id": university_id,
                "email": email,
                "password_hash": password_hash,
                "role": role,
            },
        ).scalar_one()
    )

    conn.execute(
        text(
            """
            INSERT INTO dbo.user_profiles (
                user_id, full_name, phone, university_id_number,
                department, bio, can_drive, rating_avg, rating_count
            )
            VALUES (
                :user_id, :full_name, :phone, :university_id_number,
                :department, :bio, :can_drive, :rating_avg, :rating_count
            )
            """
        ),
        {
            "user_id": user_id,
            "full_name": full_name,
            "phone": phone,
            "university_id_number": university_id_number,
            "department": department,
            "bio": bio,
            "can_drive": 1 if can_drive else 0,
            "rating_avg": rating_avg,
            "rating_count": rating_count,
        },
    )
    return user_id


def ensure_location(
    conn,
    *,
    university_id: int | None,
    owner_user_id: int | None,
    name: str,
    address_line: str,
    lat: float,
    lon: float,
    is_campus: bool,
) -> int:
    existing = conn.execute(
        text("SELECT location_id FROM dbo.locations WHERE name = :name"),
        {"name": name},
    ).first()
    if existing:
        return int(existing[0])

    return int(
        conn.execute(
            text(
                """
                INSERT INTO dbo.locations (
                    owner_user_id, university_id, name, address_line,
                    latitude, longitude, geo, is_campus
                )
                OUTPUT INSERTED.location_id
                VALUES (
                    :owner_user_id, :university_id, :name, :address_line,
                    :lat, :lon, geography::Point(:lat, :lon, 4326), :is_campus
                )
                """
            ),
            {
                "owner_user_id": owner_user_id,
                "university_id": university_id,
                "name": name,
                "address_line": address_line,
                "lat": lat,
                "lon": lon,
                "is_campus": 1 if is_campus else 0,
            },
        ).scalar_one()
    )


def ensure_vehicle(
    conn,
    *,
    owner_id: int,
    make_model: str,
    color: str,
    plate_number: str,
    passenger_seats: int,
) -> int:
    existing = conn.execute(
        text("SELECT vehicle_id FROM dbo.vehicles WHERE plate_number = :plate"),
        {"plate": plate_number},
    ).first()
    if existing:
        return int(existing[0])

    return int(
        conn.execute(
            text(
                """
                INSERT INTO dbo.vehicles (
                    owner_id, make_model, color, plate_number, passenger_seats, is_active
                )
                OUTPUT INSERTED.vehicle_id
                VALUES (
                    :owner_id, :make_model, :color, :plate_number, :passenger_seats, 1
                )
                """
            ),
            {
                "owner_id": owner_id,
                "make_model": make_model,
                "color": color,
                "plate_number": plate_number,
                "passenger_seats": passenger_seats,
            },
        ).scalar_one()
    )


def ensure_ride_with_waypoints(
    conn,
    *,
    driver_id: int,
    vehicle_id: int,
    origin_id: int,
    dest_id: int,
    waypoint_ids: list[tuple[int, int]],
    coords_seq: list[tuple[float, float]],
    departure_time: datetime,
    total_seats: int,
    available_seats: int,
    price_per_seat: float,
    status: str,
    max_detour_m: int = 3000,
) -> int:
    existing = conn.execute(
        text(
            """
            SELECT ride_id FROM dbo.rides
            WHERE driver_id = :driver_id
              AND origin_location_id = :origin_id
              AND destination_location_id = :dest_id
              AND status = :status
            """
        ),
        {
            "driver_id": driver_id,
            "origin_id": origin_id,
            "dest_id": dest_id,
            "status": status,
        },
    ).first()
    if existing:
        return int(existing[0])

    route_res = build_route_linestring(coords_seq)
    route_wkt = route_res.wkt_linestring
    route_distance_m = route_res.distance_m

    ride_id = int(
        conn.execute(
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
                    :departure_time, :total_seats, :available_seats, :price_per_seat,
                    :status, geography::STGeomFromText(:route_wkt, 4326), :route_distance_m, :max_detour_m
                )
                """
            ),
            {
                "driver_id": driver_id,
                "vehicle_id": vehicle_id,
                "origin_id": origin_id,
                "dest_id": dest_id,
                "departure_time": departure_time,
                "total_seats": total_seats,
                "available_seats": available_seats,
                "price_per_seat": price_per_seat,
                "status": status,
                "route_wkt": route_wkt,
                "route_distance_m": route_distance_m,
                "max_detour_m": max_detour_m,
            },
        ).scalar_one()
    )

    for seq_no, (loc_id, eta_min) in enumerate(waypoint_ids, start=1):
        conn.execute(
            text(
                """
                INSERT INTO dbo.ride_waypoints (ride_id, location_id, sequence_no, eta_offset_min)
                VALUES (:ride_id, :loc_id, :seq_no, :eta_min)
                """
            ),
            {"ride_id": ride_id, "loc_id": loc_id, "seq_no": seq_no, "eta_min": eta_min},
        )
    return ride_id


def seed_database(database_url: str) -> dict[str, int]:
    """Seed realistic Pakistani CUI Lahore mock data into database_url."""
    url = make_url(database_url)
    engine = create_engine(url, pool_pre_ping=True)
    pw_hash = hash_password(MOCK_PASSWORD)
    now = utcnow_naive()
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0)
    two_days_ago = (now - timedelta(days=2)).replace(hour=3, minute=0, second=0)

    with engine.begin() as conn:
        uni_id = ensure_university(conn)

        # 1. Users (Admin, Approved Drivers, Passengers, Pending Driver Applicant)
        admin_id = ensure_user(
            conn,
            university_id=uni_id,
            email="tariq.admin@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Admin",
            full_name="Tariq Mahmood",
            phone="+92 300 4011223",
            university_id_number="CUI-LHR-ADM-01",
            department="Administration",
            bio="CampusLift transport coordinator at COMSATS Lahore.",
            can_drive=False,
        )
        hamza_id = ensure_user(
            conn,
            university_id=uni_id,
            email="fa22-bcs-014@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Hamza Raza",
            phone="+92 301 4412890",
            university_id_number="FA22-BCS-014",
            department="Computer Science",
            bio="Daily commuter from Kasur & Mustafaabad via Ferozepur Road.",
            can_drive=True,
            rating_avg=4.85,
            rating_count=4,
        )
        usman_id = ensure_user(
            conn,
            university_id=uni_id,
            email="sp23-bee-031@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Usman Ghani",
            phone="+92 321 8471920",
            university_id_number="SP23-BEE-031",
            department="Electrical Engineering",
            bio="Evening commute toward Raiwind and Chunian.",
            can_drive=True,
            rating_avg=4.70,
            rating_count=2,
        )
        bilal_id = ensure_user(
            conn,
            university_id=uni_id,
            email="fa21-bba-072@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Bilal Chaudhry",
            phone="+92 333 4129855",
            university_id_number="FA21-BBA-072",
            department="Management Sciences",
            bio="Morning ride from Kalma Chowk through Johar Town & Wapda Town.",
            can_drive=True,
            rating_avg=4.90,
            rating_count=6,
        )
        salman_id = ensure_user(
            conn,
            university_id=uni_id,
            email="salman.qureshi@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Staff",
            full_name="Dr. Salman Qureshi",
            phone="+92 300 4918273",
            university_id_number="CUI-FAC-CS-19",
            department="Computer Science",
            bio="Faculty member commuting from Thokar & Valencia Town.",
            can_drive=True,
            rating_avg=5.00,
            rating_count=3,
        )
        ayesha_id = ensure_user(
            conn,
            university_id=uni_id,
            email="fa23-bcs-055@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Ayesha Siddiqui",
            phone="+92 334 5567123",
            university_id_number="FA23-BCS-055",
            department="Computer Science",
            bio="Commuting between Mustafaabad and COMSATS Lahore.",
            can_drive=False,
        )
        zainab_id = ensure_user(
            conn,
            university_id=uni_id,
            email="sp24-bse-019@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Zainab Fatima",
            phone="+92 345 9823410",
            university_id_number="SP24-BSE-019",
            department="Software Engineering",
            bio="Looking for morning rides near Johar Town Expo Center.",
            can_drive=False,
        )
        saad_id = ensure_user(
            conn,
            university_id=uni_id,
            email="fa22-bse-088@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Muhammad Saad",
            phone="+92 312 6645091",
            university_id_number="FA22-BSE-088",
            department="Software Engineering",
            bio="Applied for driver verification (Suzuki Cultus).",
            can_drive=False,
        )
        hira_id = ensure_user(
            conn,
            university_id=uni_id,
            email="sp23-bcs-102@cuilahore.edu.pk",
            password_hash=pw_hash,
            role="Student",
            full_name="Hira Naveed",
            phone="+92 302 7781234",
            university_id_number="SP23-BCS-102",
            department="Computer Science",
            bio="Commutes from Kahna Nau stop on Ferozepur Road.",
            can_drive=False,
        )

        # 2. Vehicles
        civic_id = ensure_vehicle(
            conn,
            owner_id=hamza_id,
            make_model="Honda Civic Oriel 2021",
            color="Taffeta White",
            plate_number="LEA-4821",
            passenger_seats=3,
        )
        alto_id = ensure_vehicle(
            conn,
            owner_id=usman_id,
            make_model="Suzuki Alto VXL AGS",
            color="Silky Silver",
            plate_number="LEC-7719",
            passenger_seats=3,
        )
        corolla_id = ensure_vehicle(
            conn,
            owner_id=bilal_id,
            make_model="Toyota Corolla GLi",
            color="Graphite Grey",
            plate_number="LHR-9042",
            passenger_seats=3,
        )
        city_id = ensure_vehicle(
            conn,
            owner_id=salman_id,
            make_model="Honda City Aspire 1.5",
            color="Crystal Black",
            plate_number="LEB-2315",
            passenger_seats=3,
        )
        ensure_vehicle(
            conn,
            owner_id=saad_id,
            make_model="Suzuki Cultus VXR",
            color="Pearl White",
            plate_number="LED-5508",
            passenger_seats=3,
        )

        # Pending driver request for Muhammad Saad (visible in /admin)
        has_req = conn.execute(
            text("SELECT 1 FROM dbo.driver_requests WHERE user_id = :uid AND status = 'Pending'"),
            {"uid": saad_id},
        ).first()
        if not has_req:
            conn.execute(
                text(
                    """
                    INSERT INTO dbo.driver_requests (user_id, status, note)
                    VALUES (:uid, 'Pending', N'Daily commute from Model Town / Kalma Chowk in Suzuki Cultus LED-5508')
                    """
                ),
                {"uid": saad_id},
            )

        # 3. Locations across Lahore, Kasur, Raiwind & COMSATS Campus
        locs: dict[str, tuple[int, float, float]] = {}
        location_specs = [
            ("COMSATS Lahore Main Gate", "Defence Road, Off Raiwind Road, Lahore", 31.401000, 74.209500, True, uni_id, None),
            ("COMSATS Lahore Gate 2 (Defence Rd)", "Defence Road Side Entry, CUI Lahore", 31.402400, 74.211800, True, uni_id, None),
            ("Kasur Bus Stand", "Ferozepur Road, Kasur", 31.115600, 74.446700, False, None, None),
            ("Mustafaabad", "Ferozepur Road, Mustafaabad (Lulliani)", 31.280000, 74.340000, False, None, None),
            ("Chunian", "Chunian City, Kasur District", 30.966900, 73.980300, False, None, None),
            ("Gajjumata Metro Station", "Ferozepur Road, Gajjumata, Lahore", 31.349200, 74.357800, False, None, hamza_id),
            ("Kahna Nau Stop", "Ferozepur Road, Kahna Nau, Lahore", 31.371200, 74.361100, False, None, hira_id),
            ("Kalma Chowk", "Ferozepur Road / Main Blvd Gulberg, Lahore", 31.503700, 74.331200, False, None, bilal_id),
            ("Model Town Link Road", "Model Town Link Road, Lahore", 31.482000, 74.316800, False, None, bilal_id),
            ("Johar Town (Expo Center)", "Abdul Haque Road, Johar Town, Lahore", 31.466700, 74.267100, False, None, zainab_id),
            ("Wapda Town Roundabout", "Wapda Town Main Blvd, Lahore", 31.432600, 74.262500, False, None, bilal_id),
            ("Thokar Niaz Baig", "Multan Road / Canal Bank Interchange, Lahore", 31.491700, 74.241200, False, None, salman_id),
            ("Valencia Town Main Gate", "Defence Road, Valencia Town, Lahore", 31.408400, 74.253300, False, None, salman_id),
            ("Bahria Town (Talwar Chowk)", "Canal Bank Road, Bahria Town, Lahore", 31.367900, 74.180600, False, None, hamza_id),
            ("Raiwind Adda", "Raiwind Road, Raiwind", 31.248500, 74.215600, False, None, usman_id),
        ]
        for name, addr, lat, lon, is_campus, u_id, owner_id in location_specs:
            loc_id = ensure_location(
                conn,
                university_id=u_id,
                owner_user_id=owner_id,
                name=name,
                address_line=addr,
                lat=lat,
                lon=lon,
                is_campus=is_campus,
            )
            locs[name] = (loc_id, lat, lon)

        def lid(name: str) -> int:
            return locs[name][0]

        def pt(name: str) -> tuple[float, float]:
            return (locs[name][1], locs[name][2])

        # 4. Rides & Ordered Waypoints
        ride1_id = ensure_ride_with_waypoints(
            conn,
            driver_id=hamza_id,
            vehicle_id=civic_id,
            origin_id=lid("Kasur Bus Stand"),
            dest_id=lid("COMSATS Lahore Main Gate"),
            waypoint_ids=[(lid("Mustafaabad"), 22), (lid("Gajjumata Metro Station"), 34), (lid("Kahna Nau Stop"), 40)],
            coords_seq=[
                pt("Kasur Bus Stand"),
                pt("Mustafaabad"),
                pt("Gajjumata Metro Station"),
                pt("Kahna Nau Stop"),
                pt("COMSATS Lahore Main Gate"),
            ],
            departure_time=tomorrow.replace(hour=2, minute=30),  # 07:30 PKT
            total_seats=3,
            available_seats=2,
            price_per_seat=250.0,
            status="Scheduled",
        )

        ride2_id = ensure_ride_with_waypoints(
            conn,
            driver_id=bilal_id,
            vehicle_id=corolla_id,
            origin_id=lid("Kalma Chowk"),
            dest_id=lid("COMSATS Lahore Main Gate"),
            waypoint_ids=[
                (lid("Model Town Link Road"), 10),
                (lid("Johar Town (Expo Center)"), 22),
                (lid("Wapda Town Roundabout"), 32),
            ],
            coords_seq=[
                pt("Kalma Chowk"),
                pt("Model Town Link Road"),
                pt("Johar Town (Expo Center)"),
                pt("Wapda Town Roundabout"),
                pt("COMSATS Lahore Main Gate"),
            ],
            departure_time=tomorrow.replace(hour=3, minute=0),  # 08:00 PKT
            total_seats=3,
            available_seats=2,
            price_per_seat=200.0,
            status="Scheduled",
        )

        ensure_ride_with_waypoints(
            conn,
            driver_id=salman_id,
            vehicle_id=city_id,
            origin_id=lid("Thokar Niaz Baig"),
            dest_id=lid("COMSATS Lahore Main Gate"),
            waypoint_ids=[
                (lid("Johar Town (Expo Center)"), 12),
                (lid("Valencia Town Main Gate"), 24),
            ],
            coords_seq=[
                pt("Thokar Niaz Baig"),
                pt("Johar Town (Expo Center)"),
                pt("Valencia Town Main Gate"),
                pt("COMSATS Lahore Main Gate"),
            ],
            departure_time=tomorrow.replace(hour=3, minute=15),  # 08:15 PKT
            total_seats=3,
            available_seats=3,
            price_per_seat=150.0,
            status="Scheduled",
        )

        ensure_ride_with_waypoints(
            conn,
            driver_id=usman_id,
            vehicle_id=alto_id,
            origin_id=lid("COMSATS Lahore Main Gate"),
            dest_id=lid("Chunian"),
            waypoint_ids=[(lid("Raiwind Adda"), 25)],
            coords_seq=[
                pt("COMSATS Lahore Main Gate"),
                pt("Raiwind Adda"),
                pt("Chunian"),
            ],
            departure_time=tomorrow.replace(hour=11, minute=30),  # 16:30 PKT
            total_seats=3,
            available_seats=3,
            price_per_seat=300.0,
            status="Scheduled",
        )

        ensure_ride_with_waypoints(
            conn,
            driver_id=hamza_id,
            vehicle_id=civic_id,
            origin_id=lid("COMSATS Lahore Gate 2 (Defence Rd)"),
            dest_id=lid("Thokar Niaz Baig"),
            waypoint_ids=[(lid("Bahria Town (Talwar Chowk)"), 12)],
            coords_seq=[
                pt("COMSATS Lahore Gate 2 (Defence Rd)"),
                pt("Bahria Town (Talwar Chowk)"),
                pt("Thokar Niaz Baig"),
            ],
            departure_time=tomorrow.replace(hour=12, minute=15),  # 17:15 PKT
            total_seats=3,
            available_seats=3,
            price_per_seat=180.0,
            status="Scheduled",
        )

        completed_ride_id = ensure_ride_with_waypoints(
            conn,
            driver_id=bilal_id,
            vehicle_id=corolla_id,
            origin_id=lid("Johar Town (Expo Center)"),
            dest_id=lid("COMSATS Lahore Main Gate"),
            waypoint_ids=[(lid("Wapda Town Roundabout"), 10)],
            coords_seq=[
                pt("Johar Town (Expo Center)"),
                pt("Wapda Town Roundabout"),
                pt("COMSATS Lahore Main Gate"),
            ],
            departure_time=two_days_ago,
            total_seats=3,
            available_seats=2,
            price_per_seat=180.0,
            status="Completed",
        )

        # 5. Ride Requests & Confirmed Passengers
        def ensure_request(
            *,
            ride_id: int,
            passenger_id: int,
            pickup_id: int,
            dropoff_id: int,
            seats: int,
            match_score: float,
            detour_m: int,
            message: str,
            status: str,
            fare: float | None = None,
            passenger_status: str = "Confirmed",
        ) -> None:
            existing_req = conn.execute(
                text(
                    "SELECT request_id FROM dbo.ride_requests WHERE ride_id = :rid AND passenger_id = :pid"
                ),
                {"rid": ride_id, "pid": passenger_id},
            ).first()
            if existing_req:
                return

            req_id = int(
                conn.execute(
                    text(
                        """
                        INSERT INTO dbo.ride_requests (
                            ride_id, passenger_id, pickup_location_id, dropoff_location_id,
                            seats_requested, match_score, detour_m, message, status,
                            responded_at
                        )
                        OUTPUT INSERTED.request_id
                        VALUES (
                            :ride_id, :passenger_id, :pickup_id, :dropoff_id,
                            :seats, :match_score, :detour_m, :message, :status,
                            CASE WHEN :status IN ('Accepted','Rejected') THEN SYSUTCDATETIME() ELSE NULL END
                        )
                        """
                    ),
                    {
                        "ride_id": ride_id,
                        "passenger_id": passenger_id,
                        "pickup_id": pickup_id,
                        "dropoff_id": dropoff_id,
                        "seats": seats,
                        "match_score": match_score,
                        "detour_m": detour_m,
                        "message": message,
                        "status": status,
                    },
                ).scalar_one()
            )

            if status == "Accepted" and fare is not None:
                conn.execute(
                    text(
                        """
                        INSERT INTO dbo.ride_passengers (
                            request_id, ride_id, passenger_id, seats_booked, fare_amount, status
                        )
                        VALUES (:req_id, :ride_id, :passenger_id, :seats, :fare, :p_status)
                        """
                    ),
                    {
                        "req_id": req_id,
                        "ride_id": ride_id,
                        "passenger_id": passenger_id,
                        "seats": seats,
                        "fare": fare,
                        "p_status": passenger_status,
                    },
                )

        ensure_request(
            ride_id=ride1_id,
            passenger_id=ayesha_id,
            pickup_id=lid("Mustafaabad"),
            dropoff_id=lid("COMSATS Lahore Main Gate"),
            seats=1,
            match_score=94.50,
            detour_m=180,
            message="Assalam o Alaikum, I'll wait near Mustafaabad main stop.",
            status="Accepted",
            fare=250.0,
        )
        ensure_request(
            ride_id=ride1_id,
            passenger_id=hira_id,
            pickup_id=lid("Kahna Nau Stop"),
            dropoff_id=lid("COMSATS Lahore Main Gate"),
            seats=1,
            match_score=91.20,
            detour_m=240,
            message="Can you pick me up from Kahna Nau stop on Ferozepur Road?",
            status="Pending",
        )
        ensure_request(
            ride_id=ride2_id,
            passenger_id=zainab_id,
            pickup_id=lid("Johar Town (Expo Center)"),
            dropoff_id=lid("COMSATS Lahore Main Gate"),
            seats=1,
            match_score=96.00,
            detour_m=120,
            message="Will be at Expo Center Gate 1 by 8:20 AM.",
            status="Accepted",
            fare=200.0,
        )
        ensure_request(
            ride_id=completed_ride_id,
            passenger_id=zainab_id,
            pickup_id=lid("Johar Town (Expo Center)"),
            dropoff_id=lid("COMSATS Lahore Main Gate"),
            seats=1,
            match_score=97.00,
            detour_m=90,
            message="Thanks for the ride!",
            status="Accepted",
            fare=180.0,
            passenger_status="Completed",
        )

        # 6. Favorite Routes
        for uid, fname, orig, dest, ptime in [
            (ayesha_id, "Mustafaabad to COMSATS", lid("Mustafaabad"), lid("COMSATS Lahore Main Gate"), time(7, 30)),
            (zainab_id, "Expo Center to Campus", lid("Johar Town (Expo Center)"), lid("COMSATS Lahore Main Gate"), time(8, 0)),
        ]:
            exists_fav = conn.execute(
                text("SELECT 1 FROM dbo.favorite_routes WHERE user_id = :uid AND name = :name"),
                {"uid": uid, "name": fname},
            ).first()
            if not exists_fav:
                conn.execute(
                    text(
                        """
                        INSERT INTO dbo.favorite_routes (
                            user_id, name, origin_location_id, destination_location_id, preferred_time, days_mask
                        )
                        VALUES (:uid, :name, :orig, :dest, :ptime, 62)
                        """
                    ),
                    {"uid": uid, "name": fname, "orig": orig, "dest": dest, "ptime": ptime},
                )

        # 7. Conversation & Chat Messages
        low_id, high_id = sorted((hamza_id, ayesha_id))
        conv_row = conn.execute(
            text(
                "SELECT conversation_id FROM dbo.conversations WHERE user_low_id = :low AND user_high_id = :high"
            ),
            {"low": low_id, "high": high_id},
        ).first()
        if not conv_row:
            conv_id = int(
                conn.execute(
                    text(
                        """
                        INSERT INTO dbo.conversations (user_low_id, user_high_id, ride_id, last_message_at)
                        OUTPUT INSERTED.conversation_id
                        VALUES (:low, :high, :ride_id, SYSUTCDATETIME())
                        """
                    ),
                    {"low": low_id, "high": high_id, "ride_id": ride1_id},
                ).scalar_one()
            )
            conn.execute(
                text(
                    """
                    INSERT INTO dbo.messages (conversation_id, sender_id, body, delivered_at, read_at)
                    VALUES
                        (:cid, :ayesha, N'Assalam o Alaikum! I will be at Mustafaabad main stop by 7:45 AM.', SYSUTCDATETIME(), SYSUTCDATETIME()),
                        (:cid, :hamza, N'Walaikum Assalam, perfect! Look for a white Honda Civic (LEA-4821).', SYSUTCDATETIME(), NULL)
                    """
                ),
                {"cid": conv_id, "ayesha": ayesha_id, "hamza": hamza_id},
            )

        # 8. Post-ride Review on Completed Ride
        exists_rev = conn.execute(
            text(
                "SELECT 1 FROM dbo.reviews WHERE ride_id = :rid AND reviewer_id = :rev AND reviewee_id = :ee"
            ),
            {"rid": completed_ride_id, "rev": zainab_id, "ee": bilal_id},
        ).first()
        if not exists_rev:
            conn.execute(
                text(
                    """
                    INSERT INTO dbo.reviews (ride_id, reviewer_id, reviewee_id, rating, comment)
                    VALUES (:rid, :rev, :ee, 5, N'Punctual departure from Expo Center and smooth drive to COMSATS gate.')
                    """
                ),
                {"rid": completed_ride_id, "rev": zainab_id, "ee": bilal_id},
            )

        # Summary counts
        counts = {
            table: int(conn.execute(text(f"SELECT COUNT(*) FROM dbo.{table}")).scalar_one())
            for table in (
                "users",
                "vehicles",
                "locations",
                "rides",
                "ride_waypoints",
                "ride_requests",
                "ride_passengers",
                "driver_requests",
                "conversations",
                "messages",
                "reviews",
            )
        }
        _ = admin_id
    engine.dispose()
    return counts


def main() -> None:
    load_dotenv(BACKEND_DIR / ".env")
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError("DATABASE_URL is not set.")
    counts = seed_database(db_url)
    print("Seed complete. Current row counts:", counts)


if __name__ == "__main__":
    main()
