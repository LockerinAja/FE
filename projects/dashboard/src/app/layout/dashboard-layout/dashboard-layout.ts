import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription } from 'rxjs';
import { Avatar, BrandLogo, NotificationEvent, StreamStatus } from 'shared';
import { PartnerApiService } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';

@Component({
  selector: 'app-dashboard-layout',
  imports: [Avatar, BrandLogo, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.scss',
})
export class DashboardLayout implements OnInit, OnDestroy {
  mobileMenuOpen = false;
  accountOpen = false;
  userEmail = 'Partner account';
  locationName = 'Partner locations';
  readonly streamStatus = signal<StreamStatus>('connecting');
  readonly notice = signal('');
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly auth: PartnerAuthService,
    private readonly api: PartnerApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(this.auth.user$.subscribe((user) => { this.userEmail = user?.email ?? 'Partner account'; }));
    this.subscriptions.add(this.api.partnerStreamStatus$.subscribe((status) => this.streamStatus.set(status)));
    this.subscriptions.add(this.api.partnerStream().subscribe({
      next: (event) => {
        if (event.type !== 'notification') return;
        const { type } = event.data as NotificationEvent;
        if (type === 'BOX_OFFLINE') this.notice.set('A locker went offline.');
        if (type === 'BOOKING_OVERDUE') this.notice.set('A booking is overdue.');
      },
      error: () => undefined,
    }));
    this.api.overview().subscribe({ next: (data) => { this.locationName = data.locations[0]?.name ?? 'Partner locations'; }, error: () => undefined });
  }

  ngOnDestroy(): void { this.subscriptions.unsubscribe(); }

  readonly today = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  closeOverlays(): void {
    this.mobileMenuOpen = false;
    this.accountOpen = false;
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    this.closeOverlays();
    await this.router.navigateByUrl('/login');
  }
}
