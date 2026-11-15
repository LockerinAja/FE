import { defer, Observable, retry, timer } from 'rxjs';

export type StreamStatus = 'connecting' | 'connected' | 'disconnected';

export interface ApiStreamEvent {
  id?: string;
  type: string;
  data: unknown;
}

function parseEvent(block: string): ApiStreamEvent | null {
  let id: string | undefined;
  let type = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'id') id = value;
    if (field === 'event') type = value;
    if (field === 'data') data.push(value);
  }
  if (!data.length) return null;
  return { id, type, data: JSON.parse(data.join('\n')) as unknown };
}

export function openApiStream(
  url: string,
  getToken: () => Promise<string | null>,
  onStatus: (status: StreamStatus) => void,
): Observable<ApiStreamEvent> {
  return defer(() => {
    const seen = new Set<string>();
    return new Observable<ApiStreamEvent>((subscriber) => {
      const controller = new AbortController();
      let deadline: ReturnType<typeof setTimeout>;
      const armTimeout = (milliseconds: number) => {
        clearTimeout(deadline);
        deadline = setTimeout(() => controller.abort(new Error('API stream timed out.')), milliseconds);
      };

      const read = async () => {
        const token = await getToken();
        if (!token) throw new Error('An authenticated session is required for live updates.');
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: controller.signal,
        });
        if (!response.ok) throw Object.assign(new Error(`API stream returned ${response.status}.`), { status: response.status });
        if (!response.body || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
          throw new Error('The API did not return an event stream.');
        }
        if (subscriber.closed) return;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        armTimeout(40_000);
        onStatus('connected');
        try {
          while (!controller.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            // The backend sends heartbeat comments every 15 seconds.
            armTimeout(40_000);
            buffer += decoder.decode(value, { stream: true });
            let separator: RegExpExecArray | null;
            while (!subscriber.closed && (separator = /\r?\n\r?\n/.exec(buffer))) {
              const event = parseEvent(buffer.slice(0, separator.index));
              buffer = buffer.slice(separator.index + separator[0].length);
              if (!event || (event.id && seen.has(event.id))) continue;
              if (event.id) {
                seen.add(event.id);
                if (seen.size > 256) seen.delete(seen.values().next().value!);
              }
              subscriber.next(event);
            }
          }
        } finally {
          reader.releaseLock();
        }
        throw new Error('API stream closed.');
      };

      onStatus('connecting');
      armTimeout(20_000);
      void read().catch((error: unknown) => subscriber.error(error));
      return () => {
        clearTimeout(deadline);
        controller.abort();
        onStatus('disconnected');
      };
    }).pipe(retry({
      delay: (error: { status?: number }, attempt) => {
        if (error.status === 403 || error.status === 404) throw error;
        return timer(Math.min(30_000, attempt * 2_000));
      },
    }));
  });
}
