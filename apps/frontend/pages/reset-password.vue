<template>
  <section class="mx-auto max-w-xl space-y-6">
    <h1 class="text-4xl font-bold">{{ t('auth.resetTitle') }}</h1>
    <div class="framecut-card space-y-4 p-6">
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.resetToken') }}</span>
        <input v-model="token" class="framecut-input" />
      </label>
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.newPassword') }}</span>
        <input v-model="newPassword" type="password" class="framecut-input" />
      </label>
      <button class="framecut-button w-full" type="button" @click="submitReset">
        {{ t('auth.resetAction') }}
      </button>
      <p v-if="message.length > 0" class="text-sm" :class="error !== null ? 'text-red-700' : 'text-emerald-700'">{{ message }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
const route = useRoute();
const { t } = useI18n();
const api = useApi();
const token = ref(String(route.query.token ?? ''));
const newPassword = ref('');
const message = ref('');
const error = ref<string | null>(null);

async function submitReset(): Promise<void> {
  message.value = '';
  error.value = null;
  try {
    await api('/auth/reset-password', { method: 'POST', body: { token: token.value, newPassword: newPassword.value } });
    message.value = t('auth.resetSuccess');
  } catch (caughtError) {
    error.value = caughtError instanceof Error ? caughtError.message : t('auth.resetError');
    message.value = error.value;
  }
}
</script>