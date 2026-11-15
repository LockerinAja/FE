import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApiStream } from './stream';

describe('openApiStream', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('sends the token, parses split SSE frames, ignores heartbeats and deduplicates IDs', async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(':heartbeat\r\n\r\nid: a\r\nevent: rea'));
        controller.enqueue(encoder.encode('ding\r\ndata: {"temperatureC":4}\r\n\r\nid: a\nevent: reading\ndata: {"temperatureC":4}\n\n'));
        controller.enqueue(encoder.encode('id: b\nevent: box_status\ndata: {"status":"IN_USE"}\n\n'));
        controller.close();
      },
    });
    const fetch = vi.fn(async () => new Response(body, { headers: { 'content-type': 'text/event-stream' } }));
    vi.stubGlobal('fetch', fetch);
    const onStatus = vi.fn();
    const onEvent = vi.fn();
    const subscription = openApiStream('/api/stream/boxes/box-a', async () => 'test-token', onStatus).subscribe(onEvent);

    await vi.waitFor(() => expect(onEvent).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenCalledWith('/api/stream/boxes/box-a', expect.objectContaining({
      headers: { Authorization: 'Bearer test-token', Accept: 'text/event-stream' },
    }));
    expect(onEvent.mock.calls.map(([event]) => event)).toEqual([
      { id: 'a', type: 'reading', data: { temperatureC: 4 } },
      { id: 'b', type: 'box_status', data: { status: 'IN_USE' } },
    ]);
    expect(onStatus.mock.calls.flat()).toEqual(['connecting', 'connected', 'disconnected']);
    subscription.unsubscribe();
  });

  it('surfaces forbidden access without opening a live connection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 403 })));
    const onStatus = vi.fn();
    const onError = vi.fn();
    openApiStream('/api/stream/boxes/box-a', async () => 'test-token', onStatus).subscribe({ error: onError });

    await vi.waitFor(() => expect(onError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: 403 })));
    expect(onStatus.mock.calls.flat()).toEqual(['connecting', 'disconnected']);
  });

  it('reconnects with a fresh token after a transient service error', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response('id: n\nevent: notification\ndata: {"type":"BOOKING_OVERDUE"}\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      }));
    vi.stubGlobal('fetch', fetch);
    const getToken = vi.fn(async () => 'fresh-token').mockResolvedValueOnce('old-token');
    const onEvent = vi.fn();
    const subscription = openApiStream('/api/stream/me', getToken, () => undefined).subscribe(onEvent);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith('/api/stream/me', expect.objectContaining({
      headers: { Authorization: 'Bearer fresh-token', Accept: 'text/event-stream' },
    }));
    expect(onEvent).toHaveBeenCalledExactlyOnceWith({
      id: 'n', type: 'notification', data: { type: 'BOOKING_OVERDUE' },
    });
    subscription.unsubscribe();
  });
});
