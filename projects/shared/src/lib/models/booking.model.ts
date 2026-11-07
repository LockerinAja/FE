export type BookingMode = 'NORMAL' | 'COOLING';

export type BookingStatus =
  | 'BOOKED'
  | 'IN_USE'
  | 'DELIVERED'
  | 'PICKED_UP'
  | 'OVERDUE'
  | 'COMPLETED'
  | 'CANCELLED';

export interface BookingDto {
  id: string;
  locationId: string;
  locationName: string;
  boxId: string;
  boxLabel: string;
  mode: BookingMode;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  durationMin: number;
  deliveryPinIssued?: boolean;
  deliveryPinUsed?: boolean;
  coolerSuppressed?: boolean;
}

export interface CreateBookingRequest {
  locationId: string;
  mode: BookingMode;
  start?: string;
  durationMin: number;
}

export interface CreateBookingResponse {
  booking: BookingDto;
  pin: string;
}

export interface DeliveryPinResponse {
  pin: string;
  validTo: string;
}

export interface BookingStatusEvent {
  bookingId: string;
  boxId: string;
  locationId: string;
  status: BookingStatus;
  ts: string;
}
