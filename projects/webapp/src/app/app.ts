import { Component, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NotificationEvent } from 'shared';
import { Header } from './components/header/header';
import { CustomerLiveService } from './core/services/customer-live.service';
import { ProfileStore } from './services/profile-store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly profileStore = inject(ProfileStore);
  readonly showHeader = signal(false);
  readonly notice = signal('');

  private readonly router = inject(Router);
  private readonly live = inject(CustomerLiveService);

  constructor() {
    this.removeLegacyPins();
    this.updateHeader(this.router.url);
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.updateHeader(event.urlAfterRedirects);
        if (this.router.lastSuccessfulNavigation()?.extras.state?.['guestBookingSyncFailed'] === true) {
          this.notice.set('You are signed in. Your guest bookings could not be moved to this account.');
        }
      });
    effect((onCleanup) => {
      if (!this.showHeader()) return;
      const stream = this.live.connect().subscribe((event) => {
        if (event.type !== 'notification') return;
        const { type } = event.data as NotificationEvent;
        if (type === 'DELIVERY_DETECTED') this.notice.set('A delivery was detected in your locker.');
        if (type === 'BOOKING_OVERDUE') this.notice.set('Your booking is overdue. Please collect your items.');
      });
      onCleanup(() => {
        stream.unsubscribe();
        this.notice.set('');
      });
    });
  }

  private removeLegacyPins(): void {
    try {
      for (let index = sessionStorage.length - 1; index >= 0; index--) {
        const key = sessionStorage.key(index);
        if (key?.startsWith('chillpod:locker-pin:') || key?.startsWith('chillpod:courier-pin:')) {
          sessionStorage.removeItem(key);
        }
      }
    } catch {
      // Storage can be disabled by the browser.
    }
  }

  private updateHeader(url: string): void {
    const path = url.split(/[?#]/, 1)[0];
    this.showHeader.set(path !== '/' && path !== '/login');
  }
}
