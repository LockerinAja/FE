import { Injectable } from '@angular/core';
import { createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';

const AUTH_TIMEOUT_MS = 20_000;

const fetchWithPasswordSignInTimeout: typeof fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (!url.pathname.endsWith('/auth/v1/token') || url.searchParams.get('grant_type') !== 'password') {
    return fetch(input, init);
  }

  const timeout = AbortSignal.timeout(AUTH_TIMEOUT_MS);
  const requestSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
};

@Injectable({ providedIn: 'root' })
export class PartnerAuthService {
  private readonly client: SupabaseClient;
  private readonly userSubject = new BehaviorSubject<User | null>(null);
  readonly user$ = this.userSubject.asObservable();

  constructor() {
    this.client = createClient(environment.supabase.url, environment.supabase.anonKey, {
      global: { fetch: fetchWithPasswordSignInTimeout },
    });
    this.client.auth.onAuthStateChange((_event, session) => this.userSubject.next(session?.user ?? null));
  }

  async getSession(): Promise<Session | null> {
    const { data, error } = await this.withTimeout(() => this.client.auth.getSession());
    if (error) throw error;
    this.userSubject.next(data.session?.user ?? null);
    return data.session;
  }

  async getAccessToken(): Promise<string | null> {
    return (await this.getSession())?.access_token ?? null;
  }

  async signIn(email: string, password: string): Promise<User> {
    const { data, error } = await this.withTimeout(() => this.client.auth.signInWithPassword({ email, password }));
    if (error) throw error;
    this.userSubject.next(data.user);
    return data.user;
  }

  async signOut(): Promise<void> {
    const { error } = await this.withTimeout(() => this.client.auth.signOut({ scope: 'local' }));
    if (error) throw error;
    this.userSubject.next(null);
  }

  private async withTimeout<T>(operation: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new DOMException('Authentication request timed out.', 'TimeoutError')), AUTH_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
