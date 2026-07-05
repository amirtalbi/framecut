<template>
  <section class="mx-auto max-w-xl space-y-6">
    <h1 class="text-4xl font-bold">{{ t('auth.loginTitle') }}</h1>
    <div class="framecut-card space-y-4 p-6">
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.email') }}</span>
        <input v-model="email" type="email" class="framecut-input" />
      </label>
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.password') }}</span>
        <input v-model="password" type="password" class="framecut-input" />
      </label>
      <button class="framecut-button w-full" type="button" @click="submitLogin">
        {{ t('auth.loginAction') }}
      </button>
      <div class="flex flex-wrap items-center justify-between gap-3 text-sm text-black/65">
        <NuxtLinkLocale to="/forgot-password" class="underline decoration-black/30 underline-offset-4">
          {{ t('auth.forgotTitle') }}
        </NuxtLinkLocale>
        <NuxtLinkLocale to="/verify-email" class="underline decoration-black/30 underline-offset-4">
          {{ t('auth.verifyTitle') }}
        </NuxtLinkLocale>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t } = useI18n();
const { login } = useAuth();
const email = ref('');
const password = ref('');

async function submitLogin(): Promise<void> {
  await login(email.value, password.value);
  await navigateTo('/projects');
}
</script>