export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) {
    return;
  }

  const protectedRoute = to.path.startsWith('/projects');
  if (!protectedRoute) {
    return;
  }

  const auth = useAuthStore();
  if (auth.accessToken === null) {
    const refreshed = await useAuth().refreshSession();
    if (!refreshed) {
      return navigateTo('/login');
    }
  }

  if (auth.accessToken === null) {
    return navigateTo('/login');
  }
});