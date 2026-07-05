<template>
  <section class="space-y-6">
    <div class="framecut-card p-6">
      <p class="text-sm uppercase tracking-[0.25em] text-black/60">{{ t('watch.kicker') }}</p>
      <h1 class="text-4xl font-bold">{{ t('watch.title') }}</h1>
    </div>
    <div class="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <div class="framecut-card p-6">
        <video
          ref="videoRef"
          v-if="playbackUrl !== null"
          controls
          class="w-full rounded-3xl bg-black"
          :src="playbackUrl"
          @timeupdate="onTimeUpdate"
        />
        <p v-else>{{ t('watch.loading') }}</p>
      </div>
      <div class="framecut-card p-6 space-y-4">
        <div>
          <h2 class="text-xl font-semibold">{{ t('watch.comments') }}</h2>
          <p class="mt-2 text-black/65">{{ t('watch.commentsHint') }}</p>
        </div>

        <div v-if="canComment" class="space-y-3 rounded-3xl border border-black/10 bg-white/70 p-4">
          <p class="text-sm uppercase tracking-[0.2em] text-black/50">{{ t('watch.commentFormTitle') }}</p>
          <div class="grid gap-3">
            <label class="block space-y-2">
              <span class="text-sm font-medium">{{ t('watch.authorName') }}</span>
              <input v-model="authorName" class="framecut-input" />
            </label>
            <label class="block space-y-2">
              <span class="text-sm font-medium">{{ t('watch.currentTime') }}</span>
              <input v-model="timecodeLabel" class="framecut-input" readonly />
            </label>
            <label class="block space-y-2">
              <span class="text-sm font-medium">{{ t('watch.commentLabel') }}</span>
              <textarea v-model="commentText" rows="4" class="framecut-textarea"></textarea>
            </label>
            <button class="framecut-button" type="button" @click="submitComment">
              {{ t('watch.postComment') }}
            </button>
          </div>
        </div>

        <div class="space-y-3">
          <article v-for="comment in comments" :key="comment.id" class="rounded-3xl bg-white/70 p-4">
            <div class="flex items-center justify-between gap-3 text-sm text-black/60">
              <span>{{ comment.authorName }}</span>
              <span>{{ formatTimecode(comment.timecodeMs) }}</span>
            </div>
            <p class="mt-2 whitespace-pre-wrap">{{ comment.content }}</p>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
type ShareResponse = {
  link: { permissions: 'VIEW' | 'COMMENT' };
  video: { id: string; playbackUrl: string };
};

type Comment = {
  id: string;
  timecodeMs: number;
  authorName: string;
  content: string;
  resolved: boolean;
};

const route = useRoute();
const { t } = useI18n();
const api = useApi();
const playbackUrl = ref<string | null>(null);
const videoId = ref('');
const comments = ref<Comment[]>([]);
const commentText = ref('');
const authorName = ref('Reviewer');
const currentTimeMs = ref(0);
const timecodeLabel = computed(() => formatTimecode(currentTimeMs.value));
const canComment = ref(false);
const videoRef = ref<HTMLVideoElement | null>(null);
let socket: ReturnType<typeof useWebSocket> | null = null;

const response = await api<ShareResponse>(`/share/${route.params.token as string}`, { method: 'GET' });
playbackUrl.value = response.video.playbackUrl;
videoId.value = response.video.id;
canComment.value = response.link.permissions === 'COMMENT';

async function loadComments(): Promise<void> {
  comments.value = await api<Comment[]>(`/videos/${videoId.value}/comments`, {
    method: 'GET',
    headers: { 'x-share-token': String(route.params.token) },
  });
}

function onTimeUpdate(): void {
  if (videoRef.value === null) {
    return;
  }

  currentTimeMs.value = Math.round(videoRef.value.currentTime * 1000);
}

async function submitComment(): Promise<void> {
  if (!canComment.value || commentText.value.trim().length === 0) {
    return;
  }

  await api(`/videos/${videoId.value}/comments`, {
    method: 'POST',
    headers: { 'x-share-token': String(route.params.token) },
    body: {
      timecodeMs: currentTimeMs.value,
      authorName: authorName.value,
      content: commentText.value,
    },
  });

  commentText.value = '';
  await loadComments();
}

function formatTimecode(timecodeMs: number): string {
  const totalSeconds = Math.floor(timecodeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

onMounted(async () => {
  await loadComments();
  socket = useWebSocket(undefined, String(route.params.token));
  socket.on('comment:new', async () => {
    await loadComments();
  });
  socket.on('comment:resolved', async () => {
    await loadComments();
  });
});

onBeforeUnmount(() => {
  socket?.disconnect();
});
</script>