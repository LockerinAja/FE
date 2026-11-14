import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Header } from './components/header/header';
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

  private readonly router = inject(Router);

  constructor() {
    this.updateHeader(this.router.url);
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.updateHeader(event.urlAfterRedirects));
  }

  private updateHeader(url: string): void {
    const path = url.split(/[?#]/, 1)[0];
    this.showHeader.set(path !== '/' && path !== '/login');
  }
}
