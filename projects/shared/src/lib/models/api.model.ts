export type CommandType =
  | 'UNLOCK'
  | 'DEACTIVATE'
  | 'ACTIVATE'
  | 'MAINTENANCE_ON'
  | 'MAINTENANCE_OFF'
  | 'COOLER_OFF'
  | 'RESET';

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
  boxId: string | null;
  bookingId: string | null;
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
