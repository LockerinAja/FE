import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  it('sends a rejected booking command once and preserves its problem detail', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getAccessToken: async () => 'test-token' } },
      ],
    });

    const http = TestBed.inject(HttpTestingController);
    const url = `${environment.apiUrl}/bookings/booking-a/cooler-off`;
    const onError = vi.fn();
    TestBed.inject(ApiService).turnOffCooler('booking-a').subscribe({ error: onError });
    await Promise.resolve();
    const command = http.expectOne({ method: 'POST', url });
    expect(command.request.headers.get('Authorization')).toBe('Bearer test-token');
    command.flush({ code: 'device_offline' }, { status: 409, statusText: 'Conflict' });

    expect(onError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      status: 409,
      error: { code: 'device_offline' },
    }));
    http.verify();
  });
});
