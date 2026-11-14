import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { from, switchMap, catchError } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * HTTP Interceptor to automatically attach JWT token to API requests
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  // Only attach token to requests going to our backend API
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  // Get access token and attach to Authorization header
  return from(authService.getAccessToken()).pipe(
    switchMap(token => {
      if (token) {
        req = req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`
          }
        });
      }
      return next(req);
    }),
    catchError(error => {
      // If token fetch fails, proceed without token
      console.error('Failed to get access token:', error);
      return next(req);
    })
  );
};
