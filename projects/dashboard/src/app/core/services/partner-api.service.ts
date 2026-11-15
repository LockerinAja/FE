import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject, tap, timeout } from 'rxjs';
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
export interface AcceptedCommand { commandId: string; }
export interface AcceptedCommands { commandIds: string[]; }
export interface PartnerStreamEvent { type: string; data: unknown; }

const API_TIMEOUT_MS = 20_000;

@Injectable({ providedIn: 'root' })
export class PartnerApiService {
  private readonly baseUrl = environment.apiUrl;
  private readonly partnerEventSubject = new Subject<PartnerStreamEvent>();
  private readonly streamStatusSubject = new BehaviorSubject<'connecting' | 'connected' | 'disconnected'>('disconnected');
  readonly partnerEvents$ = this.partnerEventSubject.asObservable();
  readonly partnerStreamStatus$ = this.streamStatusSubject.asObservable();

  constructor(private readonly http: HttpClient, private readonly auth: PartnerAuthService) {}

  me(): Observable<PartnerMe> { return this.get<PartnerMe>('/me'); }
  overview(): Observable<PartnerOverview> { return this.get<PartnerOverview>('/partner/overview'); }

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
  setMaintenance(boxId: string, enabled: boolean): Observable<AcceptedCommand> {
    return this.post(`/partner/boxes/${boxId}/maintenance`, { enabled });
  }
  deactivateAll(locationId: string): Observable<AcceptedCommands> {
    return this.post(`/partner/locations/${locationId}/deactivate-all`);
  }

  partnerStream(): Observable<PartnerStreamEvent> {
    return new Observable<PartnerStreamEvent>((subscriber) => {
      const controller = new AbortController();
      let cancelled = false;
      this.streamStatusSubject.next('connecting');
      const handshakeTimeout = setTimeout(() => controller.abort(new DOMException('Partner event stream timed out.', 'TimeoutError')), API_TIMEOUT_MS);

      void this.readPartnerStream(controller, (event) => subscriber.next(event), () => {
        clearTimeout(handshakeTimeout);
        this.streamStatusSubject.next('connected');
      })
        .then(() => { if (!cancelled) subscriber.complete(); })
        .catch((error: unknown) => {
          if (!cancelled) {
            this.streamStatusSubject.next('disconnected');
            subscriber.error(error);
          }
        });

      return () => {
        cancelled = true;
        clearTimeout(handshakeTimeout);
        controller.abort();
        this.streamStatusSubject.next('disconnected');
      };
    }).pipe(tap((event) => this.partnerEventSubject.next(event)));
  }

  private get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}${path}`, { params }).pipe(timeout(API_TIMEOUT_MS));
  }

  private post<T>(path: string, body?: unknown): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${path}`, body ?? {}).pipe(timeout(API_TIMEOUT_MS));
  }

  private async readPartnerStream(
    controller: AbortController,
    onEvent: (event: PartnerStreamEvent) => void,
    onConnected: () => void,
  ): Promise<void> {
    const token = await this.auth.getAccessToken();
    if (!token) throw new Error('Partner session is missing.');

    const response = await fetch(`${this.baseUrl}/partner/stream`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
      signal: controller.signal,
    });
    onConnected();
    if (!response.ok) throw Object.assign(new Error(`Partner event stream returned ${response.status}.`), { status: response.status });
    if (!response.body) throw new Error('Partner event stream did not return a readable body.');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let separator: RegExpExecArray | null;
        while ((separator = /\r?\n\r?\n/.exec(buffer))) {
          const block = buffer.slice(0, separator.index);
          buffer = buffer.slice(separator.index + separator[0].length);
          const event = this.parseSseBlock(block);
          if (event) onEvent(event);
        }
      }
      if (!controller.signal.aborted) throw new Error('Partner event stream closed.');
    } finally {
      reader.releaseLock();
    }
  }

  private parseSseBlock(block: string): PartnerStreamEvent | null {
    let type = 'message';
    const data: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (!line || line.startsWith(':')) continue;
      const separator = line.indexOf(':');
      const field = separator < 0 ? line : line.slice(0, separator);
      const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
      if (field === 'event') type = value;
      if (field === 'data') data.push(value);
    }
    if (!data.length) return null;
    return { type, data: JSON.parse(data.join('\n')) as unknown };
  }
}
