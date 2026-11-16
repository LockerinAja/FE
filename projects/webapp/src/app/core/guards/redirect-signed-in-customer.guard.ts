import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const redirectSignedInCustomer: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    const session = await auth.getSession();
    return session && !session.user.is_anonymous ? router.createUrlTree(['/home']) : true;
  } catch {
    return true;
  }
};
