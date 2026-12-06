export type MonitorStatus = 'pending' | 'up' | 'down' | 'paused';
export type IntervalMinutes = 2 | 5 | 10;

export interface Profile {
  id: string;
  email: string;
  default_interval_minutes: IntervalMinutes;
  timezone: string;
  auto_refresh_seconds: 0 | 15 | 30 | 60;
  is_admin: boolean;
  is_blocked: boolean;
  max_monitors: number;
  created_at: string;
  updated_at: string;
}

export interface AdminUserRow {
  id: string;
  email: string;
  is_admin: boolean;
  is_blocked: boolean;
  max_monitors: number;
  monitor_count: number;
  created_at: string;
}

export interface Monitor {
  id: string;
  user_id: string;
  name: string;
  url: string;
  description: string | null;
  interval_minutes: IntervalMinutes;
  status: MonitorStatus;
  is_active: boolean;
  expected_status_codes: number[];
  last_http_status: number | null;
  last_response_time_ms: number | null;
  last_error_message: string | null;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  next_check_at: string;
  locked_until: string | null;
  last_manual_check_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonitorCheck {
  id: string;
  monitor_id: string;
  user_id: string;
  requested_url: string;
  status: 'up' | 'down';
  http_status_code: number | null;
  response_time_ms: number;
  error_message: string | null;
  is_timeout: boolean;
  is_manual: boolean;
  checked_at: string;
  monitors?: {
    name: string;
    url: string;
  } | null;
}

export type MonitorEventType =
  | 'created'
  | 'up'
  | 'down'
  | 'recovered'
  | 'paused'
  | 'resumed'
  | 'updated'
  | 'manual_check';

export interface MonitorEvent {
  id: string;
  monitor_id: string;
  user_id: string;
  event_type: MonitorEventType;
  description: string;
  created_at: string;
}

export interface MonitorFormInput {
  name: string;
  url: string;
  description?: string;
  interval_minutes: IntervalMinutes;
  expected_status_codes: number[];
  is_active: boolean;
}
