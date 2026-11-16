import { Injectable } from '@angular/core';
import { createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

const AUTH_REQUEST_TIMEOUT_MS = 20_000;

function withAuthTimeout<T>(operation: () => Promise<T>): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;
  const operationPromise = Promise.resolve().then(operation);
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      console.warn('Authentication operation timed out after 21 seconds.');
      reject(new DOMException('Authentication request timed out after 20 seconds.', 'TimeoutError'));
    }, AUTH_REQUEST_TIMEOUT_MS + 1_000);
  });

  return Promise.race([operationPromise, timeoutPromise]).finally(() => clearTimeout(timeoutId));
}

const authFetchWithTimeout: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!/\/auth\/v1\/(signup|resend|token)(?:[/?#]|$)/.test(url)) {
    return fetch(input, init);
  }

  const controller = new AbortController();
  const originalSignal = init?.signal;
  const forwardAbort = () => controller.abort(originalSignal?.reason);
  if (originalSignal?.aborted) forwardAbort();
  else originalSignal?.addEventListener('abort', forwardAbort, { once: true });

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Authentication request timed out.', 'TimeoutError'));
  }, AUTH_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      throw new DOMException('Authentication request timed out after 20 seconds.', 'TimeoutError');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    originalSignal?.removeEventListener('abort', forwardAbort);
  }
};

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private supabase: SupabaseClient;
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$: Observable<User | null> = this.currentUserSubject.asObservable();

  constructor() {
    this.supabase = createClient(
      environment.supabase.url,
      environment.supabase.anonKey,
      { global: { fetch: authFetchWithTimeout } }
    );
    
    // Auto-refresh session and update current user
    this.supabase.auth.onAuthStateChange((event, session) => {
      this.currentUserSubject.next(session?.user ?? null);
    });

    // Check for existing session on init
    this.supabase.auth.getSession().then(({ data }) => {
      this.currentUserSubject.next(data.session?.user ?? null);
    });
  }

  /**
   * Sign in anonymously (for guest users)
   */
  async signInAnonymously() {
    const { data, error } = await withAuthTimeout(() => this.supabase.auth.signInAnonymously());
    if (error) throw error;
    this.currentUserSubject.next(data.user ?? null);
    return data;
  }

  async getSession(): Promise<Session | null> {
    const { data, error } = await withAuthTimeout(() => this.supabase.auth.getSession());
    if (error) throw error;
    return data.session;
  }

  /** Ensure every customer request has a Supabase JWT for the backend. */
  async ensureSession(): Promise<void> {
    const session = await this.getSession();
    if (session) {
      this.currentUserSubject.next(session.user);
      return;
    }

    await this.signInAnonymously();
  }

  /**
   * Sign up with email and password
   */
  async signUp(email: string, password: string, emailRedirectTo: string) {
    const { data, error } = await withAuthTimeout(() => this.supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo },
    }));
    if (error) throw error;
    return data;
  }

  async resendSignupConfirmation(email: string, emailRedirectTo: string): Promise<void> {
    const { error } = await withAuthTimeout(() => this.supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo },
    }));
    if (error) throw error;
  }

  /**
   * Sign in with email and password
   */
  async signIn(email: string, password: string) {
    const { data, error } = await withAuthTimeout(() => this.supabase.auth.signInWithPassword({
      email,
      password,
    }));
    if (error) throw error;
    return data;
  }

  /**
   * Sign out current user
   */
  async signOut() {
    const { error } = await this.supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    this.currentUserSubject.next(null);
  }

  /** Keep an anonymous booking available when the guest signs into an account. */
  async getAnonymousAccessToken(): Promise<string | null> {
    const session = await this.getSession();
    return session?.user.is_anonymous ? session.access_token : null;
  }

  /**
   * Get current access token for API requests
   */
  async getAccessToken(): Promise<string | null> {
    const { data } = await withAuthTimeout(() => this.supabase.auth.getSession());
    return data.session?.access_token ?? null;
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return this.currentUserSubject.value !== null;
  }

  /**
   * Get current user
   */
  getCurrentUser(): User | null {
    return this.currentUserSubject.value;
  }
}
