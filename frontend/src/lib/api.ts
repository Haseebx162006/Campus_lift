import {
  getStoredAccessToken,
  logoutSession,
  refreshAccessToken,
  storeAccessToken,
  type UserProfile,
} from "@/lib/auth";

export interface UpdateProfilePayload {
  full_name?: string | null;
  phone?: string | null;
  university_id_number?: string | null;
  department?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
}

export interface PublicUserProfile {
  user_id: number;
  full_name: string;
  department: string | null;
  bio: string | null;
  avatar_url: string | null;
  can_drive: boolean;
  rating_avg: number | null;
  rating_count: number;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function parseErrorDetail(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (first && typeof first === "object" && "msg" in first) {
      return String((first as { msg: unknown }).msg);
    }
  }
  return fallback;
}

let inFlightRefresh: Promise<string | null> | null = null;

async function refreshTokenOnce(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = refreshAccessToken()
      .then((res) => res.access_token)
      .catch(() => {
        storeAccessToken(null);
        return null;
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  let token = getStoredAccessToken();
  if (!token && retryOnUnauthorized) {
    token = await refreshTokenOnce();
  }

  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers,
  });

  if (res.status === 401 && retryOnUnauthorized) {
    const nextToken = await refreshTokenOnce();
    if (nextToken) {
      const retryHeaders = new Headers(headers);
      retryHeaders.set("Authorization", `Bearer ${nextToken}`);
      const retryRes = await fetch(path, {
        ...init,
        credentials: "include",
        headers: retryHeaders,
      });
      const retryData = await retryRes.json().catch(() => null);
      if (!retryRes.ok) {
        throw new ApiError(
          parseErrorDetail(retryData, `Request failed (${retryRes.status})`),
          retryRes.status
        );
      }
      return retryData as T;
    }
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      parseErrorDetail(data, `Request failed (${res.status})`),
      res.status
    );
  }
  return data as T;
}

export async function getMe(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me", { method: "GET" });
}

export async function updateMe(payload: UpdateProfilePayload): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function enableDriverMode(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me/enable-driver", {
    method: "POST",
  });
}

export async function getPublicUser(userId: number): Promise<PublicUserProfile> {
  return apiFetch<PublicUserProfile>(`/api/v1/users/${userId}`, {
    method: "GET",
  });
}

export async function logoutAllSessions(): Promise<{ message: string }> {
  try {
    return await apiFetch<{ message: string }>("/api/v1/auth/logout-all", {
      method: "POST",
    });
  } finally {
    storeAccessToken(null);
  }
}

export async function signOutCurrent(): Promise<void> {
  await logoutSession();
}

// ---------------------------------------------------------------------------
// Vehicles (Phase 2)
// ---------------------------------------------------------------------------

export interface Vehicle {
  vehicle_id: number;
  owner_id: number;
  make_model: string;
  color: string | null;
  plate_number: string;
  passenger_seats: number;
  is_active: boolean;
}

export interface VehicleCreatePayload {
  make_model: string;
  color?: string | null;
  plate_number: string;
  passenger_seats: number;
}

export interface VehicleUpdatePayload {
  make_model?: string | null;
  color?: string | null;
  passenger_seats?: number | null;
  is_active?: boolean | null;
}

export async function listVehicles(): Promise<Vehicle[]> {
  return apiFetch<Vehicle[]>("/api/v1/vehicles", { method: "GET" });
}

export async function createVehicle(payload: VehicleCreatePayload): Promise<Vehicle> {
  return apiFetch<Vehicle>("/api/v1/vehicles", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateVehicle(
  vehicleId: number,
  payload: VehicleUpdatePayload
): Promise<Vehicle> {
  return apiFetch<Vehicle>(`/api/v1/vehicles/${vehicleId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteVehicle(vehicleId: number): Promise<Vehicle> {
  return apiFetch<Vehicle>(`/api/v1/vehicles/${vehicleId}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Locations (Phase 2)
// ---------------------------------------------------------------------------

export interface LocationItem {
  location_id: number;
  owner_user_id: number | null;
  university_id: number | null;
  name: string;
  address_line: string | null;
  latitude: number;
  longitude: number;
  is_campus: boolean;
  distance_m: number | null;
}

export interface LocationCreatePayload {
  name: string;
  address_line?: string | null;
  latitude: number;
  longitude: number;
}

export async function listCampusLocations(): Promise<LocationItem[]> {
  return apiFetch<LocationItem[]>("/api/v1/locations/campuses", { method: "GET" });
}

export async function listNearbyLocations(
  lat: number,
  lon: number,
  radius = 5000
): Promise<LocationItem[]> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    radius: String(radius),
  });
  return apiFetch<LocationItem[]>(`/api/v1/locations?${params.toString()}`, {
    method: "GET",
  });
}

export async function createLocation(payload: LocationCreatePayload): Promise<LocationItem> {
  return apiFetch<LocationItem>("/api/v1/locations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteLocation(locationId: number): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(`/api/v1/locations/${locationId}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Rides (Phase 3)
// ---------------------------------------------------------------------------

export interface RideLocationPoint {
  location_id: number;
  name: string;
  latitude: number;
  longitude: number;
  is_campus: boolean;
}

export interface WaypointInput {
  location_id: number;
  eta_offset_min?: number | null;
}

export interface WaypointResponse {
  waypoint_id: number;
  sequence_no: number;
  eta_offset_min: number | null;
  location: RideLocationPoint;
}

export interface RideSummary {
  ride_id: number;
  driver_id: number;
  driver_name: string;
  driver_rating: number | null;
  departure_time: string;
  total_seats: number;
  available_seats: number;
  price_per_seat: number;
  status: string;
  route_distance_m: number | null;
  max_detour_m: number;
  origin: RideLocationPoint;
  destination: RideLocationPoint;
}

export interface RideDetail extends RideSummary {
  vehicle_id: number;
  vehicle_make_model: string;
  vehicle_color: string | null;
  vehicle_plate_number: string;
  waypoints: WaypointResponse[];
}

export interface ConfirmedPassengerItem {
  ride_passenger_id: number;
  passenger_id: number;
  full_name: string;
  phone: string | null;
  seats_booked: number;
  fare_amount: number;
  pickup: RideLocationPoint;
  dropoff: RideLocationPoint;
}

export interface MyRidesResponse {
  as_driver: RideSummary[];
  as_passenger: RideSummary[];
}

export interface RideCreatePayload {
  vehicle_id: number;
  origin_location_id: number;
  destination_location_id: number;
  waypoints: WaypointInput[];
  departure_time: string;
  total_seats: number;
  price_per_seat: number;
  max_detour_m: number;
}

export interface RideUpdatePayload {
  departure_time?: string;
  price_per_seat?: number;
  max_detour_m?: number;
}

export async function createRide(payload: RideCreatePayload): Promise<RideDetail> {
  return apiFetch<RideDetail>("/api/v1/rides", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getMyRides(): Promise<MyRidesResponse> {
  return apiFetch<MyRidesResponse>("/api/v1/rides/mine", { method: "GET" });
}

export async function getRideDetails(rideId: number): Promise<RideDetail> {
  return apiFetch<RideDetail>(`/api/v1/rides/${rideId}`, { method: "GET" });
}

export async function updateRide(
  rideId: number,
  payload: RideUpdatePayload
): Promise<RideDetail> {
  return apiFetch<RideDetail>(`/api/v1/rides/${rideId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function startRide(rideId: number): Promise<RideDetail> {
  return apiFetch<RideDetail>(`/api/v1/rides/${rideId}/start`, {
    method: "POST",
  });
}

export async function completeRide(rideId: number): Promise<RideDetail> {
  return apiFetch<RideDetail>(`/api/v1/rides/${rideId}/complete`, {
    method: "POST",
  });
}

export async function cancelRide(rideId: number): Promise<RideDetail> {
  return apiFetch<RideDetail>(`/api/v1/rides/${rideId}/cancel`, {
    method: "POST",
  });
}

export async function listRidePassengers(
  rideId: number
): Promise<ConfirmedPassengerItem[]> {
  return apiFetch<ConfirmedPassengerItem[]>(`/api/v1/rides/${rideId}/passengers`, {
    method: "GET",
  });
}

// ---------------------------------------------------------------------------
// Corridor Matching & Ride Discovery (Phase 4)
// ---------------------------------------------------------------------------

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface MatchSearchPayload {
  pickup: GeoPoint;
  dropoff: GeoPoint;
  desired_departure: string;
  seats_requested: number;
}

export interface RideEndpointSummary {
  name: string;
  latitude: number;
  longitude: number;
}

export interface MatchResultItem {
  ride_id: number;
  driver_id: number;
  driver_name: string;
  driver_rating: number | null;
  departure_time: string;
  available_seats: number;
  price_per_seat: number;
  match_score: number;
  estimated_detour_m: number;
  pickup_offset_m: number;
  dropoff_offset_m: number;
  overlap_ratio: number;
  time_diff_min: number;
  origin: RideEndpointSummary;
  destination: RideEndpointSummary;
}

export interface MatchSearchResponse {
  count: number;
  matches: MatchResultItem[];
}

export interface BrowseRidesParams {
  origin_lat?: number;
  origin_lon?: number;
  radius_m?: number;
  toward_campus?: boolean;
  departure_after?: string;
  departure_before?: string;
  min_seats?: number;
  limit?: number;
  offset?: number;
}

export async function searchMatchingRides(
  payload: MatchSearchPayload
): Promise<MatchSearchResponse> {
  return apiFetch<MatchSearchResponse>("/api/v1/matching/search", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function browseRides(
  params: BrowseRidesParams = {}
): Promise<RideSummary[]> {
  const qs = new URLSearchParams();
  if (params.origin_lat !== undefined && params.origin_lon !== undefined) {
    qs.set("origin_lat", String(params.origin_lat));
    qs.set("origin_lon", String(params.origin_lon));
  }
  if (params.radius_m !== undefined) qs.set("radius_m", String(params.radius_m));
  if (params.toward_campus) qs.set("toward_campus", "true");
  if (params.departure_after) qs.set("departure_after", params.departure_after);
  if (params.departure_before) qs.set("departure_before", params.departure_before);
  if (params.min_seats !== undefined) qs.set("min_seats", String(params.min_seats));
  if (params.limit !== undefined) qs.set("limit", String(params.limit));
  if (params.offset !== undefined) qs.set("offset", String(params.offset));

  const query = qs.toString();
  return apiFetch<RideSummary[]>(`/api/v1/rides${query ? `?${query}` : ""}`, {
    method: "GET",
  });
}

// ---------------------------------------------------------------------------
// Seat Booking & Requests (Phase 5)
// ---------------------------------------------------------------------------

export interface RideRequestCreatePayload {
  pickup_location_id: number;
  dropoff_location_id: number;
  seats_requested: number;
  message?: string | null;
}

export interface RideRequestResponse {
  request_id: number;
  ride_id: number;
  passenger_id: number;
  pickup_location_id: number;
  dropoff_location_id: number;
  seats_requested: number;
  match_score: number | null;
  detour_m: number | null;
  message: string | null;
  status: string;
  created_at: string;
  responded_at: string | null;
}

export interface IncomingRequestItem {
  request_id: number;
  ride_id: number;
  departure_time: string;
  passenger_id: number;
  passenger_name: string;
  passenger_rating: number | null;
  seats_requested: number;
  match_score: number | null;
  detour_m: number | null;
  message: string | null;
  pickup: RideLocationPoint;
  dropoff: RideLocationPoint;
  created_at: string;
}

export interface MyRequestItem {
  request_id: number;
  ride_id: number;
  departure_time: string;
  ride_status: string;
  driver_id: number;
  driver_name: string;
  price_per_seat: number;
  seats_requested: number;
  match_score: number | null;
  detour_m: number | null;
  message: string | null;
  status: string;
  pickup: RideLocationPoint;
  dropoff: RideLocationPoint;
  created_at: string;
  responded_at: string | null;
}

export async function createRideRequest(
  rideId: number,
  payload: RideRequestCreatePayload
): Promise<RideRequestResponse> {
  return apiFetch<RideRequestResponse>(`/api/v1/rides/${rideId}/requests`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listIncomingRequests(): Promise<IncomingRequestItem[]> {
  return apiFetch<IncomingRequestItem[]>("/api/v1/requests/incoming", {
    method: "GET",
  });
}

export async function listMyRequests(): Promise<MyRequestItem[]> {
  return apiFetch<MyRequestItem[]>("/api/v1/requests/mine", {
    method: "GET",
  });
}

export async function acceptRideRequest(
  requestId: number
): Promise<RideRequestResponse> {
  return apiFetch<RideRequestResponse>(`/api/v1/requests/${requestId}/accept`, {
    method: "POST",
  });
}

export async function rejectRideRequest(
  requestId: number
): Promise<RideRequestResponse> {
  return apiFetch<RideRequestResponse>(`/api/v1/requests/${requestId}/reject`, {
    method: "POST",
  });
}

export async function cancelRideRequest(
  requestId: number
): Promise<RideRequestResponse> {
  return apiFetch<RideRequestResponse>(`/api/v1/requests/${requestId}/cancel`, {
    method: "POST",
  });
}

// ---------------------------------------------------------------------------
// Driver Requests & Admin Panel
// ---------------------------------------------------------------------------

export interface AdminStats {
  total_users: number;
  active_users: number;
  blocked_users: number;
  total_drivers: number;
  pending_driver_requests: number;
  total_rides: number;
}

export interface DriverRequestItem {
  request_id: number;
  user_id: number;
  full_name: string;
  email: string;
  department: string | null;
  status: string;
  note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface AdminUserItem {
  user_id: number;
  email: string;
  full_name: string;
  role: string;
  department: string | null;
  is_active: boolean;
  is_email_verified: boolean;
  can_drive: boolean;
  created_at: string;
}

export async function requestDriverApproval(
  note?: string | null
): Promise<DriverRequestItem> {
  return apiFetch<DriverRequestItem>("/api/v1/users/me/driver-request", {
    method: "POST",
    body: JSON.stringify({ note: note?.trim() || null }),
  });
}

export async function getMyDriverRequest(): Promise<DriverRequestItem | null> {
  try {
    return await apiFetch<DriverRequestItem>("/api/v1/users/me/driver-request", {
      method: "GET",
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getAdminStats(): Promise<AdminStats> {
  return apiFetch<AdminStats>("/api/v1/admin/stats", { method: "GET" });
}

export async function listAdminDriverRequests(
  status?: string
): Promise<DriverRequestItem[]> {
  const params = new URLSearchParams();
  if (status) {
    params.set("status", status);
  }
  const qs = params.toString();
  return apiFetch<DriverRequestItem[]>(
    `/api/v1/admin/driver-requests${qs ? `?${qs}` : ""}`,
    { method: "GET" }
  );
}

export async function approveDriverRequest(
  requestId: number
): Promise<DriverRequestItem> {
  return apiFetch<DriverRequestItem>(
    `/api/v1/admin/driver-requests/${requestId}/approve`,
    { method: "POST" }
  );
}

export async function rejectDriverRequest(
  requestId: number
): Promise<DriverRequestItem> {
  return apiFetch<DriverRequestItem>(
    `/api/v1/admin/driver-requests/${requestId}/reject`,
    { method: "POST" }
  );
}

export async function listAdminUsers(search?: string): Promise<AdminUserItem[]> {
  const params = new URLSearchParams();
  if (search?.trim()) {
    params.set("search", search.trim());
  }
  const qs = params.toString();
  return apiFetch<AdminUserItem[]>(
    `/api/v1/admin/users${qs ? `?${qs}` : ""}`,
    { method: "GET" }
  );
}

export async function blockAdminUser(userId: number): Promise<AdminUserItem> {
  return apiFetch<AdminUserItem>(`/api/v1/admin/users/${userId}/block`, {
    method: "POST",
  });
}

export async function unblockAdminUser(userId: number): Promise<AdminUserItem> {
  return apiFetch<AdminUserItem>(`/api/v1/admin/users/${userId}/unblock`, {
    method: "POST",
  });
}

export async function deleteAdminUser(
  userId: number
): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(`/api/v1/admin/users/${userId}`, {
    method: "DELETE",
  });
}

export type NotificationType =
  | "RequestReceived"
  | "RequestAccepted"
  | "RequestRejected"
  | "RideCancelled"
  | "NewMessage"
  | "ReviewReceived"
  | string;

export interface NotificationItem {
  notification_id: number;
  type: NotificationType;
  title: string;
  body: string;
  ref_type: string | null;
  ref_id: number | null;
  is_read: boolean;
  created_at: string;
  read_at: string | null;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  unread_count: number;
  total_count: number;
}

export async function listNotifications(params?: {
  unreadOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<NotificationListResponse> {
  const qs = new URLSearchParams();
  if (params?.unreadOnly) qs.set("unread_only", "true");
  if (params?.limit !== undefined) qs.set("limit", String(params.limit));
  if (params?.offset !== undefined) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiFetch<NotificationListResponse>(
    `/api/v1/notifications${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
}

export async function getNotificationUnreadCount(): Promise<{ unread_count: number }> {
  return apiFetch<{ unread_count: number }>(
    "/api/v1/notifications/unread-count",
    { method: "GET" }
  );
}

export async function markNotificationRead(
  notificationId: number
): Promise<NotificationItem> {
  return apiFetch<NotificationItem>(
    `/api/v1/notifications/${notificationId}/read`,
    { method: "POST" }
  );
}

export async function markAllNotificationsRead(): Promise<{ marked_count: number }> {
  return apiFetch<{ marked_count: number }>("/api/v1/notifications/read-all", {
    method: "POST",
  });
}
