import { AfterViewInit, Component, ElementRef, isDevMode, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription } from 'rxjs';
import { Avatar, BrandLogo, Button, NotificationEvent, StreamStatus } from 'shared';
import { PartnerApiService } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';

@Component({
  selector: 'app-dashboard-layout',
  imports: [Avatar, BrandLogo, Button, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.scss',
})
export class DashboardLayout implements OnInit, AfterViewInit, OnDestroy {
  mobileMenuOpen = false;
  accountOpen = false;
  userEmail = 'Partner account';
  readonly streamStatus = signal<StreamStatus>('connecting');
  readonly notice = signal('');
  readonly canResizeSidebar = isDevMode();
  readonly sidebarMaxWidth = signal<number | null>(null);
  readonly sidebarWidth = signal<number | null>(null);
  resizeDrag: { pointerId: number; startX: number; startWidth: number } | null = null;
  private readonly subscriptions = new Subscription();
  @ViewChild('sidebarBody', { static: true }) private sidebarBody!: ElementRef<HTMLElement>;
  @ViewChild('sidebarProfile', { static: true }) private sidebarProfile!: ElementRef<HTMLButtonElement>;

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
  }

  ngAfterViewInit(): void {
    if (!this.canResizeSidebar || typeof ResizeObserver === 'undefined') return;

    const body = this.sidebarBody.nativeElement;
    const profile = this.sidebarProfile.nativeElement;
    const observer = new ResizeObserver(() => {
      if (window.innerWidth <= 760) return;
      const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(body);
      const emailRowWidth = profile.getBoundingClientRect().width;
      const contentWidth = Math.ceil(emailRowWidth + parseFloat(paddingInlineStart) + parseFloat(paddingInlineEnd));
      const maximum = Math.min(contentWidth, Math.floor(window.innerWidth / 2));
      this.sidebarMaxWidth.set(maximum);

      const current = this.sidebarWidth();
      if (current !== null && current > maximum) this.setSidebarWidth(maximum);
    });
    observer.observe(profile);
    observer.observe(document.documentElement);
    this.subscriptions.add(() => observer.disconnect());
  }

  ngOnDestroy(): void { this.subscriptions.unsubscribe(); }

  private get defaultSidebarWidth(): number {
    return Math.round(Math.max(200, Math.min(312, window.innerWidth * 0.17)));
  }

  get currentSidebarWidth(): number {
    const defaultWidth = this.defaultSidebarWidth;
    return Math.min(this.sidebarMaxWidth() ?? defaultWidth, this.sidebarWidth() ?? defaultWidth);
  }

  startSidebarResize(event: PointerEvent, sidebar: HTMLElement): void {
    if (!event.isPrimary || event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    this.resizeDrag = { pointerId: event.pointerId, startX: event.clientX, startWidth: sidebar.offsetWidth };
    handle.setPointerCapture(event.pointerId);
  }

  moveSidebarResize(event: PointerEvent): void {
    const drag = this.resizeDrag;
    if (drag?.pointerId === event.pointerId) {
      this.setSidebarWidth(event.clientX <= 6 ? 0 : drag.startWidth + event.clientX - drag.startX);
    }
  }

  stopSidebarResize(event: PointerEvent): void {
    if (this.resizeDrag?.pointerId === event.pointerId) this.resizeDrag = null;
  }

  resizeSidebarWithKey(event: KeyboardEvent): void {
    const step = 16;
    switch (event.key) {
      case 'ArrowLeft': this.setSidebarWidth(this.currentSidebarWidth - step); break;
      case 'ArrowRight': this.setSidebarWidth(this.currentSidebarWidth + step); break;
      case 'Home': this.setSidebarWidth(0); break;
      case 'End': this.setSidebarWidth(this.sidebarMaxWidth() ?? this.defaultSidebarWidth); break;
      default: return;
    }
    event.preventDefault();
  }

  private setSidebarWidth(width: number): void {
    this.sidebarWidth.set(Math.min(this.sidebarMaxWidth() ?? this.defaultSidebarWidth, Math.max(0, width)));
    if (this.sidebarWidth() === 0) this.accountOpen = false;
  }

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
