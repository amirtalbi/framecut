import { useAuthStore } from '~/stores/auth';

type LoginResponse = {
  accessToken: string;
};

export function useAuth() {
  const authStore = useAuthStore();
  const api = useApi();

  async function login(email: string, password: string): Promise<void> {
    const response = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    authStore.setSession(response.accessToken, email);
  }

  async function signup(email: string, password: string): Promise<void> {
    await api('/auth/signup', {
      method: 'POST',
      body: { email, password },
    });
  }

  async function logout(): Promise<void> {
    await api('/auth/logout', { method: 'POST' });
    authStore.clearSession();
  }

  async function refreshSession(): Promise<boolean> {
    try {
      const response = await api<LoginResponse>('/auth/refresh', { method: 'POST' });
      authStore.setAccessToken(response.accessToken);
      return true;
    } catch {
      authStore.clearSession();
      return false;
    }
  }

  return { login, signup, logout, refreshSession };
}