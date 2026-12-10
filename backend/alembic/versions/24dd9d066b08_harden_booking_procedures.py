"""harden_booking_procedures

Revision ID: 24dd9d066b08
Revises: 2ca7c70ce51b
Create Date: 2026-12-10 14:53:30.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "24dd9d066b08"
down_revision: Union[str, Sequence[str], None] = "2ca7c70ce51b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Harden usp_CreateRideRequest and usp_CancelBooking edge cases."""
    op.execute(
        """
        CREATE OR ALTER PROCEDURE dbo.usp_CreateRideRequest
            @ride_id INT,
            @passenger_id INT,
            @pickup_location_id INT,
            @dropoff_location_id INT,
            @seats_requested TINYINT,
            @match_score DECIMAL(5,2) = NULL,
            @detour_m INT = NULL,
            @message NVARCHAR(300) = NULL
        AS
        BEGIN
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRY
                BEGIN TRAN;

                DECLARE @driver_id INT, @available_seats TINYINT, @status VARCHAR(12), @departure DATETIME2(0);

                SELECT @driver_id = driver_id,
                       @available_seats = available_seats,
                       @status = status,
                       @departure = departure_time
                FROM dbo.rides
                WHERE ride_id = @ride_id;

                IF @driver_id IS NULL
                    THROW 50001, 'Ride not found.', 1;
                IF @driver_id = @passenger_id
                    THROW 50012, 'Cannot request your own ride.', 1;
                IF @status <> 'Scheduled' OR @departure <= SYSUTCDATETIME() OR @available_seats < @seats_requested
                    THROW 50013, 'Ride is not open or lacks requested seats.', 1;
                IF EXISTS (
                    SELECT 1 FROM dbo.ride_passengers
                    WHERE ride_id = @ride_id AND passenger_id = @passenger_id
                )
                    THROW 50018, 'You already had a booking on this ride.', 1;

                INSERT dbo.ride_requests (
                    ride_id, passenger_id, pickup_location_id, dropoff_location_id,
                    seats_requested, match_score, detour_m, message
                )
                VALUES (
                    @ride_id, @passenger_id, @pickup_location_id, @dropoff_location_id,
                    @seats_requested, @match_score, @detour_m, @message
                );

                DECLARE @request_id INT = CAST(SCOPE_IDENTITY() AS INT);

                INSERT dbo.notifications (user_id, type, title, body, ref_type, ref_id)
                VALUES (@driver_id, 'RequestReceived', N'New ride request',
                        N'A passenger requested a seat on your ride.', 'request', @request_id);

                SELECT @request_id AS request_id;
                COMMIT;
            END TRY
            BEGIN CATCH
                IF @@TRANCOUNT > 0 ROLLBACK;
                THROW;
            END CATCH
        END;
        """
    )

    op.execute(
        """
        CREATE OR ALTER PROCEDURE dbo.usp_CancelBooking
            @request_id INT,
            @passenger_id INT
        AS
        BEGIN
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRY
                BEGIN TRAN;

                DECLARE @ride_id INT, @status VARCHAR(10), @seats TINYINT, @driver_id INT;

                SELECT @ride_id = rr.ride_id,
                       @status = rr.status,
                       @seats = rr.seats_requested
                FROM dbo.ride_requests rr WITH (UPDLOCK, ROWLOCK)
                WHERE rr.request_id = @request_id
                  AND rr.passenger_id = @passenger_id
                  AND rr.status IN ('Pending', 'Accepted');

                IF @ride_id IS NULL
                    THROW 50010, 'Active request or booking not found.', 1;

                IF @status = 'Accepted'
                BEGIN
                    UPDATE dbo.rides
                    SET available_seats = available_seats + @seats,
                        @driver_id = driver_id
                    WHERE ride_id = @ride_id AND status = 'Scheduled';

                    IF @@ROWCOUNT = 0
                        THROW 50011, 'Booking cannot be cancelled after ride has started or ended.', 1;

                    UPDATE dbo.ride_passengers
                    SET status = 'Cancelled', cancelled_at = SYSUTCDATETIME()
                    WHERE request_id = @request_id AND status = 'Confirmed';

                    IF @@ROWCOUNT = 0
                        THROW 50011, 'Confirmed booking not found.', 1;

                    INSERT dbo.notifications (user_id, type, title, body, ref_type, ref_id)
                    VALUES (@driver_id, 'RideCancelled', N'Passenger cancelled',
                            N'A passenger cancelled their confirmed seat.', 'ride', @ride_id);
                END

                UPDATE dbo.ride_requests
                SET status = 'Cancelled', responded_at = SYSUTCDATETIME()
                WHERE request_id = @request_id AND status IN ('Pending', 'Accepted');

                COMMIT;
            END TRY
            BEGIN CATCH
                IF @@TRANCOUNT > 0 ROLLBACK;
                THROW;
            END CATCH
        END;
        """
    )


def downgrade() -> None:
    """Restore previous usp_CreateRideRequest and usp_CancelBooking definitions."""
    op.execute(
        """
        CREATE OR ALTER PROCEDURE dbo.usp_CreateRideRequest
            @ride_id INT,
            @passenger_id INT,
            @pickup_location_id INT,
            @dropoff_location_id INT,
            @seats_requested TINYINT,
            @match_score DECIMAL(5,2) = NULL,
            @detour_m INT = NULL,
            @message NVARCHAR(300) = NULL
        AS
        BEGIN
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRY
                BEGIN TRAN;

                DECLARE @driver_id INT, @available_seats TINYINT, @status VARCHAR(12), @departure DATETIME2(0);

                SELECT @driver_id = driver_id,
                       @available_seats = available_seats,
                       @status = status,
                       @departure = departure_time
                FROM dbo.rides
                WHERE ride_id = @ride_id;

                IF @driver_id IS NULL
                    THROW 50001, 'Ride not found.', 1;
                IF @driver_id = @passenger_id
                    THROW 50012, 'Cannot request your own ride.', 1;
                IF @status <> 'Scheduled' OR @departure <= SYSUTCDATETIME() OR @available_seats < @seats_requested
                    THROW 50013, 'Ride is not open or lacks requested seats.', 1;

                INSERT dbo.ride_requests (
                    ride_id, passenger_id, pickup_location_id, dropoff_location_id,
                    seats_requested, match_score, detour_m, message
                )
                VALUES (
                    @ride_id, @passenger_id, @pickup_location_id, @dropoff_location_id,
                    @seats_requested, @match_score, @detour_m, @message
                );

                DECLARE @request_id INT = CAST(SCOPE_IDENTITY() AS INT);

                INSERT dbo.notifications (user_id, type, title, body, ref_type, ref_id)
                VALUES (@driver_id, 'RequestReceived', N'New ride request',
                        N'A passenger requested a seat on your ride.', 'request', @request_id);

                SELECT @request_id AS request_id;
                COMMIT;
            END TRY
            BEGIN CATCH
                IF @@TRANCOUNT > 0 ROLLBACK;
                THROW;
            END CATCH
        END;
        """
    )

    op.execute(
        """
        CREATE OR ALTER PROCEDURE dbo.usp_CancelBooking
            @request_id INT,
            @passenger_id INT
        AS
        BEGIN
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRY
                BEGIN TRAN;

                DECLARE @ride_id INT, @status VARCHAR(10), @seats TINYINT, @driver_id INT;

                SELECT @ride_id = rr.ride_id,
                       @status = rr.status,
                       @seats = rr.seats_requested
                FROM dbo.ride_requests rr WITH (UPDLOCK, ROWLOCK)
                WHERE rr.request_id = @request_id
                  AND rr.passenger_id = @passenger_id
                  AND rr.status IN ('Pending', 'Accepted');

                IF @ride_id IS NULL
                    THROW 50010, 'Active request or booking not found.', 1;

                IF @status = 'Accepted'
                BEGIN
                    UPDATE dbo.rides
                    SET available_seats = available_seats + @seats,
                        @driver_id = driver_id
                    FROM dbo.rides
                    WHERE ride_id = @ride_id;

                    UPDATE dbo.ride_passengers
                    SET status = 'Cancelled', cancelled_at = SYSUTCDATETIME()
                    WHERE request_id = @request_id AND status = 'Confirmed';

                    IF @@ROWCOUNT = 0
                        THROW 50011, 'Confirmed booking not found.', 1;

                    INSERT dbo.notifications (user_id, type, title, body, ref_type, ref_id)
                    VALUES (@driver_id, 'RideCancelled', N'Passenger cancelled',
                            N'A passenger cancelled their confirmed seat.', 'ride', @ride_id);
                END

                UPDATE dbo.ride_requests
                SET status = 'Cancelled', responded_at = SYSUTCDATETIME()
                WHERE request_id = @request_id AND status IN ('Pending', 'Accepted');

                COMMIT;
            END TRY
            BEGIN CATCH
                IF @@TRANCOUNT > 0 ROLLBACK;
                THROW;
            END CATCH
        END;
        """
    )
