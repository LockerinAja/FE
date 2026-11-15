import { Component, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Avatar, BrandLogo } from 'shared';

@Component({
  selector: 'app-header',
  imports: [Avatar, BrandLogo, RouterLink, RouterLinkActive],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  @Input() userEmail: string | null = null;

  get avatarName(): string {
    return this.userEmail || 'Guest';
  }

  get profileLabel(): string {
    return this.userEmail || 'Guest account';
  }

  menuOpen = false;

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }
}
