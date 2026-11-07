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
  @Input() userName = 'John Doe';
  @Input() avatarUrl: string | null = null;

  menuOpen = false;

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }
}
