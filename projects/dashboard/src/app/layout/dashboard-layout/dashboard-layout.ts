import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { retry, Subscription, timer } from 'rxjs';
import { Avatar, BrandLogo } from 'shared';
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
  streamStatus: 'connecting' | 'connected' | 'disconnected' = 'connecting';
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly auth: PartnerAuthService,
    private readonly api: PartnerApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(this.auth.user$.subscribe((user) => { this.userEmail = user?.email ?? 'Partner account'; }));
    this.subscriptions.add(this.api.partnerStreamStatus$.subscribe((status) => { this.streamStatus = status; }));
    this.subscriptions.add(this.api.partnerStream().pipe(
      retry({ delay: (_error, retryCount) => timer(Math.min(30_000, retryCount * 5_000)) }),
    ).subscribe({ error: () => undefined }));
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
