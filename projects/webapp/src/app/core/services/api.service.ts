import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

// Import types from shared library
import {
  BookingDto,
  BookingMode,
  CommandOutcome,
  CreateBookingRequest,
  CreateBookingResponse,
  DeliveryPinResponse,
  LocationDto,
} from 'shared';

export interface AvailabilityResponse {
  available: boolean;
  freeBoxes: number;
}

export interface CalendarAvailabilityResponse {
  online: boolean;
  slots: { start: string; freeBoxes: number }[];
}

export interface CommandResponse {
  commandId: string;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // ==================== Location Endpoints ====================

  /**
   * Get all available locations
   */
  getLocations(): Observable<LocationDto[]> {
    return this.http.get<LocationDto[]>(`${this.apiUrl}/locations`);
  }

  /**
   * Check location availability for booking
   */
  getLocationAvailability(
    locationId: string,
    mode: BookingMode,
    start: string,
    durationMin: number
  ): Observable<AvailabilityResponse> {
    const params = new HttpParams()
      .set('mode', mode)
      .set('start', start)
      .set('durationMin', durationMin.toString());

    return this.http.get<AvailabilityResponse>(
      `${this.apiUrl}/locations/${locationId}/availability`,
      { params }
    );
  }

  getCalendarAvailability(locationId: string, mode: BookingMode, from: string, to: string, durationMin: number): Observable<CalendarAvailabilityResponse> {
    const params = new HttpParams().set('mode', mode).set('from', from).set('to', to).set('durationMin', durationMin);
    return this.http.get<CalendarAvailabilityResponse>(`${this.apiUrl}/locations/${locationId}/availability/calendar`, { params }).pipe(timeout(20_000));
  }

  // ==================== Booking Endpoints ====================

  /**
   * Create a new booking
   */
  createBooking(request: CreateBookingRequest): Observable<CreateBookingResponse> {
    return this.http.post<CreateBookingResponse>(
      `${this.apiUrl}/bookings`,
      request
    );
  }

  /**
   * Get user's bookings by scope
   */
  getMyBookings(scope: 'active' | 'upcoming' | 'past'): Observable<BookingDto[]> {
    const params = new HttpParams().set('scope', scope);
    return this.http.get<BookingDto[]>(`${this.apiUrl}/bookings`, { params });
  }

  /**
   * Get booking details by ID
   */
  getBooking(bookingId: string): Observable<BookingDto> {
    return this.http.get<BookingDto>(`${this.apiUrl}/bookings/${bookingId}`);
  }

  /**
   * Cancel a booking
   */
  cancelBooking(bookingId: string): Observable<BookingDto> {
    return this.http.post<BookingDto>(`${this.apiUrl}/bookings/${bookingId}/cancel`, {});
  }

  /**
   * Generate delivery PIN for a booking
   */
  generateDeliveryPin(bookingId: string): Observable<DeliveryPinResponse> {
    return this.http.post<DeliveryPinResponse>(
      `${this.apiUrl}/bookings/${bookingId}/delivery-pin`,
      {}
    );
  }

  /**
   * Unlock box for a booking
   */
  unlockBox(bookingId: string): Observable<CommandResponse> {
    return this.http.post<CommandResponse>(
      `${this.apiUrl}/bookings/${bookingId}/unlock`,
      {}
    );
  }

  /**
   * Turn off cooler for a booking
   */
  turnOffCooler(bookingId: string): Observable<CommandResponse> {
    return this.http.post<CommandResponse>(
      `${this.apiUrl}/bookings/${bookingId}/cooler-off`,
      {}
    );
  }

  turnOnCooler(bookingId: string): Observable<CommandResponse> {
    return this.http.post<CommandResponse>(`${this.apiUrl}/bookings/${bookingId}/cooler-on`, {});
  }

  getCommand(commandId: string): Observable<CommandOutcome> {
    return this.http.get<CommandOutcome>(`${this.apiUrl}/commands/${commandId}`);
  }

  // ==================== User Endpoints ====================

  /**
   * Get current user info
   */
  getMe(): Observable<{ userId: string; role: string; isAnonymous: boolean }> {
    return this.http.get<{ userId: string; role: string; isAnonymous: boolean }>(
      `${this.apiUrl}/me`
    );
  }

  /**
   * Merge guest bookings into account after signup
   */
  mergeGuestBookings(guestAccessToken: string): Observable<{ moved: number }> {
    return this.http.post<{ moved: number }>(
      `${this.apiUrl}/me/merge`,
      { guestAccessToken }
    ).pipe(timeout(30_000));
  }
}
