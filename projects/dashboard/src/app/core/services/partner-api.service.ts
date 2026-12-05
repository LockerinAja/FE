import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject, tap, timeout } from 'rxjs';
import { ApiStreamEvent, BookingDto, CommandOutcome, openApiStream, StreamStatus } from 'shared';
import { environment } from '../../../environments/environment';
import { PartnerAuthService } from './partner-auth.service';

export type BoxStatus = 'AVAILABLE' | 'BOOKED' | 'IN_USE' | 'OFFLINE' | 'DEACTIVATED' | 'MAINTENANCE';
export type BookingStatus = 'BOOKED' | 'IN_USE' | 'DELIVERED' | 'PICKED_UP' | 'OVERDUE' | 'COMPLETED' | 'CANCELLED';

export interface PartnerMe { userId: string; role: string; anonymous: boolean; }
export interface ReadingEvent {
  boxId: string;
  locationId: string;
  ts: string;
  temperatureC: number | null;
  humidityPct: number | null;
  objectPresent: boolean;
  doorOpen: boolean;
  locked: boolean;
  coolerOn: boolean;
}
export interface PartnerBox {
  id: string;
  label: string;
  hasCooler: boolean;
  status: BoxStatus;
  currentBookingId: string | null;
  reading: ReadingEvent | null;
}
export interface PartnerLocation {
  id: string;
  name: string;
  address: string;
  latencyMs: number | null;
  latencyTs: string | null;
  boxes: PartnerBox[];
}
export interface PartnerOverview { locations: PartnerLocation[]; }
export interface BoxSample {
  ts: string;
  temperatureC: number | null;
  humidityPct: number | null;
}
export interface PartnerBooking {
  id: string;
  locationId: string;
  locationName: string;
  boxId: string;
  boxLabel: string;
  mode: 'NORMAL' | 'COOLING';
  status: BookingStatus;
  startTime: string;
  endTime: string;
  durationMin: number;
  deliveryPinIssued: boolean;
  deliveryPinUsed: boolean;
  coolerSuppressed: boolean;
}
export interface BookingPage { items: PartnerBooking[]; page: number; size: number; total: number; }
export interface WeekStats { from: string; to: string; bookings: number; avgDurationMin: number; }
export interface WeeklyComparison { thisWeek: WeekStats; lastWeek: WeekStats; }
export interface DayCount { date: string; bookings: number; }
export interface LatencyPoint { ts: string; rttMs: number; }
export interface LocationLatency { locationId: string; currentMs: number | null; currentTs: string | null; series: LatencyPoint[]; }
export interface AcceptedCommand { commandId: string; }
export interface AcceptedCommands { commandIds: string[]; }
export type PartnerStreamEvent = ApiStreamEvent;

const API_TIMEOUT_MS = 20_000;

@Injectable({ providedIn: 'root' })
export class PartnerApiService {
  private readonly baseUrl = environment.apiUrl;
  private readonly partnerEventSubject = new Subject<PartnerStreamEvent>();
  private readonly streamStatusSubject = new BehaviorSubject<StreamStatus>('disconnected');
  readonly partnerEvents$ = this.partnerEventSubject.asObservable();
  readonly partnerStreamStatus$ = this.streamStatusSubject.asObservable();

  constructor(private readonly http: HttpClient, private readonly auth: PartnerAuthService) {}

  me(): Observable<PartnerMe> { return this.get<PartnerMe>('/me'); }
  overview(): Observable<PartnerOverview> { return this.get<PartnerOverview>('/partner/overview'); }
  boxBooking(boxId: string): Observable<BookingDto | null> {
    return this.get<BookingDto | null>(`/partner/boxes/${boxId}/booking`);
  }
  boxSamples(boxId: string, from: string, to: string): Observable<BoxSample[]> {
    return this.get<BoxSample[]>(`/partner/boxes/${boxId}/samples`, new HttpParams().set('from', from).set('to', to));
  }

  latency(locationId: string): Observable<LocationLatency[]> {
    return this.get<LocationLatency[]>('/partner/latency', new HttpParams().set('locationId', locationId));
  }

  getCommand(commandId: string): Observable<CommandOutcome> {
    return this.get<CommandOutcome>(`/commands/${commandId}`);
  }

  bookings(page = 0, size = 20, status?: BookingStatus): Observable<BookingPage> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status) params = params.set('status', status);
    return this.get<BookingPage>('/partner/bookings', params);
  }

  weeklyComparison(timezone = 'Asia/Jakarta'): Observable<WeeklyComparison> {
    return this.get<WeeklyComparison>('/partner/stats/weekly-comparison', new HttpParams().set('tz', timezone));
  }

  bookingsPerDay(from: string, to: string, timezone = 'Asia/Jakarta'): Observable<DayCount[]> {
    const params = new HttpParams().set('from', from).set('to', to).set('tz', timezone);
    return this.get<DayCount[]>('/partner/stats/bookings-per-day', params);
  }

  unlock(boxId: string): Observable<AcceptedCommand> { return this.post(`/partner/boxes/${boxId}/unlock`); }
  reset(boxId: string): Observable<AcceptedCommand> { return this.post(`/partner/boxes/${boxId}/reset`); }
  deactivate(boxId: string): Observable<AcceptedCommand> { return this.post(`/partner/boxes/${boxId}/deactivate`); }
  activate(boxId: string): Observable<AcceptedCommand> { return this.post(`/partner/boxes/${boxId}/activate`); }
  coolerOff(boxId: string): Observable<AcceptedCommand> { return this.post(`/partner/boxes/${boxId}/cooler-off`); }
  coolerOn(boxId: string): Observable<AcceptedCommand> { return this.post(`/partner/boxes/${boxId}/cooler-on`); }
  setMaintenance(boxId: string, enabled: boolean): Observable<AcceptedCommand> {
    return this.post(`/partner/boxes/${boxId}/maintenance`, { enabled });
  }
  deactivateAll(locationId: string): Observable<AcceptedCommands> {
    return this.post(`/partner/locations/${locationId}/deactivate-all`);
  }

  partnerStream(): Observable<PartnerStreamEvent> {
    return openApiStream(
      `${this.baseUrl}/partner/stream`,
      () => this.auth.getAccessToken(),
      (status) => this.streamStatusSubject.next(status),
    ).pipe(tap((event) => this.partnerEventSubject.next(event)));
  }

  private get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}${path}`, { params }).pipe(timeout(API_TIMEOUT_MS));
  }

  private post<T>(path: string, body?: unknown): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${path}`, body ?? {}).pipe(timeout(API_TIMEOUT_MS));
  }

}
