import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { defer, firstValueFrom, switchMap, timeout, TimeoutError } from 'rxjs';
import { BrandLogo } from 'shared';
import { PartnerApiService } from '../../core/services/partner-api.service';
import { PartnerAuthService } from '../../core/services/partner-auth.service';

const SIGN_IN_TIMEOUT_MS = 20_000;

@Component({
  selector: 'app-partner-login',
  imports: [BrandLogo, FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class PartnerLogin implements OnInit {
  email = '';
  password = '';
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');
  readonly noticeMessage = signal('');

  constructor(
    private readonly auth: PartnerAuthService,
    private readonly api: PartnerApiService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'not-partner') this.errorMessage.set('This account needs Partner access to open the dashboard.');
    if (reason === 'session') this.noticeMessage.set('Your session expired. Please sign in again.');
    if (reason === 'backend') this.noticeMessage.set('We could not verify Partner access. Please try again.');
    if (!reason) void this.redirectExistingPartner();
  }

  private async redirectExistingPartner(): Promise<void> {
    try {
      if (!(await this.auth.getAccessToken())) return;
      const me = await firstValueFrom(this.api.me());
      if (!this.isSubmitting() && me.role.toUpperCase() === 'PARTNER') {
        await this.router.navigateByUrl('/dashboard/overview');
      }
    } catch {
      // Keep the sign-in form available if an old or expired session cannot be verified.
    }
  }

  async submit(): Promise<void> {
    if (this.isSubmitting()) return;

    this.errorMessage.set('');
    this.noticeMessage.set('');
    this.isSubmitting.set(true);
    try {
      const me = await firstValueFrom(
        defer(() => this.auth.signIn(this.email.trim(), this.password)).pipe(
          switchMap(() => this.api.me()),
          timeout({ first: SIGN_IN_TIMEOUT_MS }),
        ),
      );
      if (me.role.toUpperCase() !== 'PARTNER') {
        this.errorMessage.set('Signed in successfully. This account needs Partner access to open the dashboard.');
        return;
      }
      await this.router.navigateByUrl('/dashboard/overview');
    } catch (error) {
      if (error instanceof TimeoutError || (error instanceof DOMException && error.name === 'TimeoutError')) {
        this.errorMessage.set('Sign-in timed out. Check your connection and try again.');
      } else if (typeof error === 'object' && error !== null && 'status' in error) {
        const status = Number(error.status);
        if (status === 400 || status === 401) {
          this.errorMessage.set('Check your email and password, and confirm your account if needed.');
        } else if (status === 0 || status >= 500) {
          this.errorMessage.set('We could not verify your sign-in. Please try again.');
        } else {
          this.errorMessage.set('Unable to sign in. Please try again.');
        }
      } else {
        this.errorMessage.set('Unable to sign in. Please try again.');
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
