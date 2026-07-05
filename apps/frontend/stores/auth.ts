import { defineStore } from 'pinia';

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null);
  const userEmail = ref<string | null>(null);

  function setSession(accessTokenValue: string, email: string): void {
    accessToken.value = accessTokenValue;
    userEmail.value = email;
  }

  function setAccessToken(token: string): void {
    accessToken.value = token;
  }

  function clearSession(): void {
    accessToken.value = null;
    userEmail.value = null;
  }

  return { accessToken, userEmail, setSession, setAccessToken, clearSession };
});