export default defineNuxtRouteMiddleware((to) => {
  if (import.meta.server) {
    return;
  }

  const protectedRoute = to.path.startsWith('/projects');
  if (!protectedRoute) {
    return;
  }

  const auth = useAuthStore();
  auth.bootstrapFromStorage();
  if (auth.accessToken === null) {
    return navigateTo('/login');
  }
});