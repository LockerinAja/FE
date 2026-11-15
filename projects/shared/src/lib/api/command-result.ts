import { EMPTY, Observable, catchError, exhaustMap, filter, map, merge, of, take, timeout, timer } from 'rxjs';
import { CommandResultEvent, CommandState } from '../models/api.model';
import { ApiStreamEvent } from './stream';

export interface CommandOutcome {
  commandId: string;
  state: CommandState;
  error?: string | null;
}

export function waitForCommand(
  commandId: string,
  events: Observable<ApiStreamEvent>,
  read: () => Observable<CommandOutcome>,
): Observable<CommandOutcome | null> {
  const pushed = events.pipe(
    filter((event) => event.type === 'command_result'),
    map((event) => event.data as CommandResultEvent),
  );
  const polled = timer(2_000, 2_000).pipe(
    exhaustMap(() => read().pipe(timeout(3_000), catchError(() => EMPTY))),
  );
  return merge(pushed, polled).pipe(
    filter((result) => result.commandId === commandId && (result.state === 'SUCCESS' || result.state === 'FAILED')),
    take(1),
    timeout({ first: 16_000, with: () => of(null) }),
  );
}

export function commandFailureMessage(error: string | null | undefined): string {
  switch (error) {
    case 'timeout': return 'The locker did not respond in time.';
    case 'no_active_booking': return 'There is no active booking to reset.';
    case 'publish_failed': return 'The backend could not send the command to the locker.';
    default: return 'The command failed.';
  }
}
