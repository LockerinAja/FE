import { inject, Injectable } from '@angular/core';
import { BehaviorSubject, catchError, distinctUntilChanged, EMPTY, map, Subject, switchMap, tap } from 'rxjs';
import { ApiStreamEvent, openApiStream, StreamStatus } from 'shared';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class CustomerLiveService {
  private readonly auth = inject(AuthService);
  private readonly userEvents = new Subject<ApiStreamEvent>();
  private readonly userStatus = new BehaviorSubject<StreamStatus>('disconnected');
  readonly events$ = this.userEvents.asObservable();
  readonly status$ = this.userStatus.asObservable();

  connect() {
    return this.auth.currentUser$.pipe(
      map((user) => user?.id),
      distinctUntilChanged(),
      switchMap((userId) => userId
        ? openApiStream(`${environment.apiUrl}/stream/me`, () => this.auth.getAccessToken(), (status) => {
          this.userStatus.next(status);
        }).pipe(catchError(() => EMPTY))
        : EMPTY),
      tap((event) => this.userEvents.next(event)),
    );
  }

  boxStream(boxId: string, onStatus: (status: StreamStatus) => void) {
    return openApiStream(`${environment.apiUrl}/stream/boxes/${boxId}`, () => this.auth.getAccessToken(), onStatus);
  }
}
