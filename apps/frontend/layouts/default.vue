<template>
  <div class="min-h-screen pb-12">
    <header class="framecut-shell pt-6">
      <div class="framecut-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <NuxtLinkLocale to="/" class="text-2xl font-bold tracking-tight">
          FrameCut
        </NuxtLinkLocale>
        <nav class="flex flex-wrap items-center gap-3 text-sm">
          <NuxtLinkLocale to="/projects" class="rounded-full px-4 py-2 hover:bg-black/5">
            {{ t('nav.projects') }}
          </NuxtLinkLocale>
          <NuxtLinkLocale to="/login" class="rounded-full px-4 py-2 hover:bg-black/5">
            {{ t('nav.login') }}
          </NuxtLinkLocale>
          <LanguageSwitch />
        </nav>
      </div>
    </header>

    <main class="framecut-shell pt-10">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
</script>