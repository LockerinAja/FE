import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Avatar, BrandLogo } from 'shared';

@Component({
  selector: 'app-dashboard-layout',
  imports: [Avatar, BrandLogo, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.scss',
})
export class DashboardLayout {
  mobileMenuOpen = false;
  notificationOpen = false;
  accountOpen = false;

  readonly today = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  closeOverlays(): void {
    this.mobileMenuOpen = false;
    this.notificationOpen = false;
    this.accountOpen = false;
  }
}
