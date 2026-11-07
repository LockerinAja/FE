export type BoxStatus =
  | 'AVAILABLE'
  | 'BOOKED'
  | 'IN_USE'
  | 'OFFLINE'
  | 'DEACTIVATED'
  | 'MAINTENANCE';

export type LockerMode = 'NORMAL' | 'COOLING';

export interface ReadingEvent {
  boxId: string;
  locationId: string;
  ts: string;
  temperatureC?: number | null;
  humidityPct?: number | null;
  objectPresent?: boolean;
  doorOpen?: boolean;
  locked?: boolean;
  coolerOn?: boolean;
}

export interface BoxOverviewDto {
  id: string;
  label: string;
  hasCooler: boolean;
  status: BoxStatus;
  currentBookingId?: string | null;
  reading?: ReadingEvent;
}

export interface LocationOverviewDto {
  id: string;
  name: string;
  address: string;
  latencyMs?: number;
  latencyTs?: string;
  boxes: BoxOverviewDto[];
}

export interface OverviewDto {
  locations: LocationOverviewDto[];
}

export interface BoxStatusEvent {
  locationId: string;
  boxId: string;
  status: BoxStatus;
  ts: string;
}

export interface SampleDto {
  ts: string;
  temperatureC?: number | null;
  humidityPct?: number | null;
}
