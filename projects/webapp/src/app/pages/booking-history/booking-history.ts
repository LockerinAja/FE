import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BookingDto } from 'shared';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-booking-history',
  imports: [RouterLink],
  templateUrl: './booking-history.html',
  styleUrl: './booking-history.scss',
})
export class BookingHistory implements OnInit {
  readonly bookings = signal<BookingDto[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  constructor(private readonly api: ApiService, private readonly auth: AuthService) {}
  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.ensureSession();
      this.bookings.set(await firstValueFrom(this.api.getMyBookings('past')));
    } catch {
      this.error.set('Could not load booking history. Check your connection and try again.');
    } finally {
      this.loading.set(false);
    }
  }

  formatDate(value: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
  }
}
