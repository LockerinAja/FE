export type CommandType =
  | 'unlock'
  | 'deactivate'
  | 'activate'
  | 'maintenance_on'
  | 'maintenance_off'
  | 'cooler_off'
  | 'reset';

export type CommandState = 'PENDING' | 'SUCCESS' | 'FAILED';

export interface CommandAcceptedResponse {
  commandId: string;
}

export interface BulkCommandAcceptedResponse {
  commandIds: string[];
}

export interface CommandResultEvent {
  commandId: string;
  type: CommandType;
  boxId: string;
  state: CommandState;
  error?: string | null;
  ts: string;
}

export type NotificationType = 'DELIVERY_DETECTED' | 'BOOKING_OVERDUE' | 'BOX_OFFLINE';

export interface NotificationEvent {
  type: NotificationType;
  locationId: string;
  boxId: string;
  bookingId?: string | null;
  ts: string;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  properties?: Record<string, unknown>;
}

export interface CurrentUser {
  userId: string;
  role: 'customer' | 'PARTNER';
  isAnonymous: boolean;
}
