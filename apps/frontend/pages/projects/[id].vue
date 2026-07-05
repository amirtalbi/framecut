<template>
  <section class="space-y-6">
    <div class="framecut-card p-6">
      <h1 class="text-3xl font-bold">{{ project?.name ?? t('projects.loading') }}</h1>
      <p class="mt-2 text-black/65">{{ t('projects.detailSubtitle') }}</p>
    </div>
    <div class="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
      <div class="framecut-card p-6">
        <h2 class="text-xl font-semibold">{{ t('projects.uploadTitle') }}</h2>
        <p class="mt-2 text-black/65">{{ t('projects.uploadHint') }}</p>
        <div class="mt-5" v-if="project !== null">
          <VideoUploader :project-id="project.id" @uploaded="reloadProject" />
        </div>
      </div>
      <div class="framecut-card p-6">
        <h2 class="text-xl font-semibold">{{ t('projects.videosTitle') }}</h2>
        <div class="mt-4 space-y-4">
          <article v-for="video in project?.videos ?? []" :key="video.id" class="rounded-3xl border border-black/10 bg-white/70 p-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs uppercase tracking-[0.2em] text-black/45">{{ video.status }}</p>
                <p class="mt-1 font-semibold">{{ video.id }}</p>
              </div>
              <button class="framecut-button framecut-button--ghost" type="button" @click="createShareLink(video.id)">
                {{ t('projects.shareLink') }}
              </button>
            </div>
            <div v-if="shareLinks[video.id] !== undefined" class="mt-4 rounded-2xl bg-black/5 p-3 text-sm">
              <p class="break-all">{{ shareLinks[video.id] }}</p>
            </div>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
const route = useRoute();
const { t } = useI18n();
const api = useApi();
const authStore = useAuthStore();

type Project = { id: string; name: string; videos: Array<{ id: string; status: string }> };

const project = ref<Project | null>(null);
const shareLinks = reactive<Record<string, string>>({});
let socket: ReturnType<typeof useWebSocket> | null = null;

async function reloadProject(): Promise<void> {
  project.value = await api<Project>(`/projects/${route.params.id as string}`, { method: 'GET' });
}

async function createShareLink(videoId: string): Promise<void> {
  const created = await api<{ token: string }>(`/videos/${videoId}/share-links`, {
    method: 'POST',
    body: { permissions: 'COMMENT' },
  });
  shareLinks[videoId] = `${window.location.origin}/watch/${created.token}`;
}

onMounted(async () => {
  await reloadProject();

  if (authStore.accessToken === null) {
    return;
  }

  socket = useWebSocket(authStore.accessToken);
  socket.on('project:updated', async () => {
    await reloadProject();
  });
});

onBeforeUnmount(() => {
  socket?.disconnect();
});
</script>