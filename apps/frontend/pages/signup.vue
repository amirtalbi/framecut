<template>
  <section class="mx-auto max-w-xl space-y-6">
    <h1 class="text-4xl font-bold">{{ t('auth.signupTitle') }}</h1>
    <div class="framecut-card space-y-4 p-6">
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.email') }}</span>
        <input v-model="email" type="email" class="framecut-input" />
      </label>
      <label class="block space-y-2">
        <span class="text-sm font-medium">{{ t('auth.password') }}</span>
        <input v-model="password" type="password" class="framecut-input" />
      </label>
      <button class="framecut-button w-full" type="button" @click="submitSignup">
        {{ t('auth.signupAction') }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t } = useI18n();
const { signup } = useAuth();
const email = ref('');
const password = ref('');

async function submitSignup(): Promise<void> {
  await signup(email.value, password.value);
  await navigateTo('/verify-email');
}
</script>