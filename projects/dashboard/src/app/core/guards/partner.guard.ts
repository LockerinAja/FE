import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PartnerApiService } from '../services/partner-api.service';
import { PartnerAuthService } from '../services/partner-auth.service';

export const partnerGuard: CanActivateFn = async () => {
  const auth = inject(PartnerAuthService);
  const api = inject(PartnerApiService);
  const router = inject(Router);

  try {
    if (!(await auth.getAccessToken())) return router.createUrlTree(['/login']);
    const me = await firstValueFrom(api.me());
    return me.role.toUpperCase() === 'PARTNER'
      ? true
      : router.createUrlTree(['/login'], { queryParams: { reason: 'not-partner' } });
  } catch (error) {
    const reason = error instanceof HttpErrorResponse && error.status === 401 ? 'session' : 'backend';
    return router.createUrlTree(['/login'], { queryParams: { reason } });
  }
};
