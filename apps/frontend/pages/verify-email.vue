<template>
  <section class="mx-auto max-w-xl space-y-6">
    <h1 class="text-4xl font-bold">{{ t('auth.verifyTitle') }}</h1>
    <div class="framecut-card space-y-4 p-6">
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.code') }}</span>
        <input v-model="code" inputmode="numeric" class="framecut-input tracking-[0.35em] text-center text-xl font-semibold" />
      </label>
      <button class="framecut-button w-full" type="button" @click="submitCode">
        {{ t('auth.verifyAction') }}
      </button>
      <p v-if="message.length > 0" class="text-sm" :class="error !== null ? 'text-red-700' : 'text-emerald-700'">{{ message }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t } = useI18n();
const api = useApi();
const code = ref('');
const message = ref('');
const error = ref<string | null>(null);

async function submitCode(): Promise<void> {
  message.value = '';
  error.value = null;
  try {
    await api('/auth/verify-email', { method: 'POST', body: { code: code.value } });
    message.value = t('auth.verifySuccess');
  } catch (caughtError) {
    error.value = caughtError instanceof Error ? caughtError.message : t('auth.verifyError');
    message.value = error.value;
  }
}
</script>