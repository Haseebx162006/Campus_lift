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
