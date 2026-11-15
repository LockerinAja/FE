import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { PartnerAuthService } from '../../core/services/partner-auth.service';
import { Lockers } from './lockers';

describe('My Lockers', () => {
  it('shows booking details, handles 204, and confirms an offline reset through the command status API', async () => {
    TestBed.configureTestingModule({
      imports: [Lockers],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: PartnerAuthService, useValue: {} },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const api = environment.apiUrl;
    const fixture = TestBed.createComponent(Lockers);
    const view = fixture.nativeElement as HTMLElement;
    const overview = {
      locations: [{
        id: 'location-a', name: 'Campus Locker', address: 'Campus',
        boxes: [{ id: 'box-a', label: 'Locker A', status: 'OFFLINE', reading: null }],
      }],
    };
    fixture.detectChanges();
    http.expectOne(`${api}/partner/overview`).flush(overview);
    http.expectOne(`${api}/partner/boxes/box-a/booking`).flush({
      id: 'booking-a', status: 'OVERDUE', mode: 'COOLING',
      startTime: '2026-11-15T04:00:00Z', endTime: '2026-11-15T05:00:00Z',
    });
    fixture.detectChanges();
    expect(view.textContent).toContain('Overdue · Cooling');
    expect(view.textContent).toContain('booking-a');

    const reset = [...view.querySelectorAll('button')].find((button) => button.textContent === 'Reset')!;
    expect(reset.disabled).toBe(false);
    vi.useFakeTimers();
    try {
      reset.click();
      fixture.detectChanges();
      [...view.querySelectorAll('button')].find((button) => button.textContent === 'Send command')!.click();
      http.expectOne({ url: `${api}/partner/boxes/box-a/reset`, method: 'POST' }).flush(
        { commandId: 'reset-a' }, { status: 202, statusText: 'Accepted' },
      );
      fixture.detectChanges();
      expect(view.textContent).toContain('Waiting for the result');
      vi.advanceTimersByTime(2_000);
      http.expectOne({ url: `${api}/commands/reset-a`, method: 'GET' }).flush({ commandId: 'reset-a', state: 'SUCCESS' });
      http.expectOne(`${api}/partner/overview`).flush(overview);
      http.expectOne(`${api}/partner/boxes/box-a/booking`).flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(view.textContent).toContain('Command completed.');
      expect(view.textContent).toContain('No active booking');
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });
});
