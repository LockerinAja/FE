import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandOutcome, waitForCommand } from './command-result';
import { ApiStreamEvent } from './stream';

describe('waitForCommand', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('resolves on the matching terminal event and stops polling', () => {
    const events = new Subject<ApiStreamEvent>();
    const poll = vi.fn(() => of({ commandId: 'a', state: 'PENDING' } as const));
    const result = vi.fn();
    waitForCommand('a', events, poll).subscribe(result);

    events.next({ type: 'command_result', data: { commandId: 'b', state: 'SUCCESS' } });
    const completed = { commandId: 'a', state: 'SUCCESS' };
    events.next({ type: 'command_result', data: completed });
    vi.advanceTimersByTime(20_000);

    expect(result).toHaveBeenCalledExactlyOnceWith(completed);
    expect(poll).not.toHaveBeenCalled();
  });

  it('polls past transient failures and pending responses until the backend reports failure', () => {
    const events = new Subject<ApiStreamEvent>();
    const failed: CommandOutcome = { commandId: 'a', state: 'FAILED', error: 'timeout' };
    const poll = vi.fn(() => of(failed))
      .mockReturnValueOnce(throwError(() => new Error('Offline')))
      .mockReturnValueOnce(of({ commandId: 'a', state: 'PENDING' }));
    const result = vi.fn();
    waitForCommand('a', events, poll).subscribe(result);
    vi.advanceTimersByTime(20_000);

    expect(poll).toHaveBeenCalledTimes(3);
    expect(result).toHaveBeenCalledExactlyOnceWith(failed);
  });

  it('reports an unconfirmed result when the backend never reaches a terminal state', () => {
    const result = vi.fn();
    waitForCommand('a', new Subject(), () => of({ commandId: 'a', state: 'PENDING' })).subscribe(result);
    vi.advanceTimersByTime(16_000);
    expect(result).toHaveBeenCalledExactlyOnceWith(null);
  });
});
