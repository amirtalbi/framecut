<template>
  <div class="flex items-center gap-2 rounded-full border border-black/10 bg-white/60 p-1 text-sm">
    <button
      v-for="locale in locales"
      :key="locale.code"
      type="button"
      class="rounded-full px-3 py-1 transition"
      :class="locale.code === currentLocale ? 'bg-black text-white' : 'hover:bg-black/5'"
      @click="setLocale(locale.code)"
    >
      {{ locale.name }}
    </button>
  </div>
</template>

<script setup lang="ts">
const { locale: currentLocale, locales, setLocale } = useI18n();
</script>