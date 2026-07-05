export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const authStore = useAuthStore();

  const client = $fetch.create({
    baseURL: config.public.apiUrl,
    credentials: 'include',
  });

  const api = async <T>(url: string, options: Parameters<typeof client>[1] = {}): Promise<T> => {
    const headers = new Headers(options.headers ?? undefined);
    if (authStore.accessToken !== null) {
      headers.set('Authorization', `Bearer ${authStore.accessToken}`);
    }

    try {
      return await client<T>(url, { ...options, headers });
    } catch (error) {
      const statusCode = typeof error === 'object' && error !== null ? Reflect.get(error, 'statusCode') : undefined;
      if (statusCode !== 401 || url === '/auth/login' || url === '/auth/signup' || url === '/auth/refresh') {
        throw error;
      }

      const refreshed = await client<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
        method: 'POST',
      });
      authStore.setAccessToken(refreshed.accessToken);
      headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
      return await client<T>(url, { ...options, headers });
    }
  };

  return {
    provide: {
      api,
    },
  };
});