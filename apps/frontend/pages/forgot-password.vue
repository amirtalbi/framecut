<template>
  <section class="mx-auto max-w-xl space-y-6">
    <h1 class="text-4xl font-bold">{{ t('auth.forgotTitle') }}</h1>
    <div class="framecut-card space-y-4 p-6">
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.email') }}</span>
        <input v-model="email" type="email" class="framecut-input" />
      </label>
      <button class="framecut-button w-full" type="button" @click="submitRequest">
        {{ t('auth.forgotAction') }}
      </button>
      <p v-if="message.length > 0" class="text-sm" :class="error !== null ? 'text-red-700' : 'text-emerald-700'">{{ message }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t } = useI18n();
const api = useApi();
const email = ref('');
const message = ref('');
const error = ref<string | null>(null);

async function submitRequest(): Promise<void> {
  message.value = '';
  error.value = null;
  try {
    await api('/auth/forgot-password', { method: 'POST', body: { email: email.value } });
    message.value = t('auth.forgotSuccess');
  } catch (caughtError) {
    error.value = caughtError instanceof Error ? caughtError.message : t('auth.forgotError');
    message.value = error.value;
  }
}
</script>