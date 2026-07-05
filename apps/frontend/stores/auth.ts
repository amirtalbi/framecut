import { defineStore } from 'pinia';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null);
  const userEmail = ref<string | null>(null);

  function setSession(tokens: AuthTokens, email: string): void {
    accessToken.value = tokens.accessToken;
    userEmail.value = email;
    if (import.meta.client) {
      sessionStorage.setItem('framecut-access-token', tokens.accessToken);
    }
  }

  function setAccessToken(token: string): void {
    accessToken.value = token;
    if (import.meta.client) {
      sessionStorage.setItem('framecut-access-token', token);
    }
  }

  function clearSession(): void {
    accessToken.value = null;
    userEmail.value = null;
    if (import.meta.client) {
      sessionStorage.removeItem('framecut-access-token');
    }
  }

  function bootstrapFromStorage(): void {
    if (!import.meta.client) {
      return;
    }

    const stored = sessionStorage.getItem('framecut-access-token');
    if (stored !== null) {
      accessToken.value = stored;
    }
  }

  return { accessToken, userEmail, setSession, setAccessToken, clearSession, bootstrapFromStorage };
});