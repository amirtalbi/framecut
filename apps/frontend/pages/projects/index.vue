<template>
  <section class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="text-sm uppercase tracking-[0.25em] text-black/60">{{ t('projects.kicker') }}</p>
        <h1 class="text-4xl font-bold">{{ t('projects.title') }}</h1>
      </div>
      <button class="framecut-button" type="button" @click="createProject">
        {{ t('projects.create') }}
      </button>
    </div>

    <div v-if="!loaded" class="framecut-card p-6 text-black/65">
      {{ t('projects.loading') }}
    </div>
    <div v-else class="grid gap-4">
      <article v-for="project in projects" :key="project.id" class="framecut-card p-5">
        <NuxtLinkLocale :to="`/projects/${project.id}`" class="block">
          <h2 class="text-2xl font-semibold">{{ project.name }}</h2>
          <p class="mt-2 text-black/65">{{ project.videos.length }} {{ t('projects.videos') }}</p>
        </NuxtLinkLocale>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
type Project = { id: string; name: string; videos: Array<{ id: string }> };

const { t } = useI18n();
const api = useApi();
const projects = ref<Project[]>([]);
const loaded = ref(false);

async function loadProjects(): Promise<void> {
  projects.value = await api<Project[]>('/projects', { method: 'GET' });
  loaded.value = true;
}

async function createProject(): Promise<void> {
  const name = window.prompt(t('projects.promptName'))?.trim();
  if (name === undefined || name.length === 0) {
    return;
  }

  await api('/projects', { method: 'POST', body: { name } });
  await loadProjects();
}

onMounted(loadProjects);
</script>