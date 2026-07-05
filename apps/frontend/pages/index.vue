<template>
  <section class="grid gap-8 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
    <div class="space-y-6">
      <p class="inline-flex rounded-full border border-black/10 bg-white/60 px-4 py-2 text-sm uppercase tracking-[0.25em]">
        {{ t('home.kicker') }}
      </p>
      <h1 class="max-w-3xl text-5xl font-bold leading-tight tracking-tight md:text-7xl">
        {{ t('home.title') }}
      </h1>
      <p class="max-w-2xl text-lg leading-8 text-black/75">
        {{ t('home.subtitle') }}
      </p>
      <div class="flex flex-wrap gap-3">
        <NuxtLinkLocale to="/signup" class="framecut-button">
          {{ t('home.ctaPrimary') }}
        </NuxtLinkLocale>
        <NuxtLinkLocale to="/login" class="framecut-button framecut-button--ghost">
          {{ t('home.ctaSecondary') }}
        </NuxtLinkLocale>
      </div>
    </div>

    <div class="framecut-card p-6">
      <div class="space-y-4">
        <div class="rounded-3xl bg-black/90 p-5 text-white">
          <p class="text-sm uppercase tracking-[0.25em] text-white/70">{{ t('home.previewLabel') }}</p>
          <p class="mt-4 text-2xl font-semibold">{{ t('home.previewTitle') }}</p>
          <p class="mt-2 text-white/80">{{ t('home.previewBody') }}</p>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <div class="rounded-2xl bg-white/70 p-4">
            <p class="text-sm text-black/60">{{ t('home.cardOneTitle') }}</p>
            <p class="mt-2 font-semibold">{{ t('home.cardOneBody') }}</p>
          </div>
          <div class="rounded-2xl bg-white/70 p-4">
            <p class="text-sm text-black/60">{{ t('home.cardTwoTitle') }}</p>
            <p class="mt-2 font-semibold">{{ t('home.cardTwoBody') }}</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t } = useI18n();
</script>