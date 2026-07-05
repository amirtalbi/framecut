<template>
  <div class="space-y-4">
    <label class="block space-y-2">
      <span class="text-sm font-medium">{{ t('projects.uploadLabel') }}</span>
      <input ref="inputRef" type="file" accept="video/*" class="framecut-input p-3" @change="onFileChange" />
    </label>

    <div v-if="selectedFile !== null" class="rounded-3xl border border-black/10 bg-white/60 p-4">
      <p class="font-semibold">{{ selectedFile.name }}</p>
      <p class="text-sm text-black/60">{{ formatBytes(selectedFile.size) }}</p>
      <div class="mt-4 h-2 overflow-hidden rounded-full bg-black/10">
        <div class="h-full rounded-full bg-black transition-all" :style="{ width: `${progress.percentage}%` }"></div>
      </div>
      <p class="mt-2 text-sm text-black/70">{{ progress.percentage }}%</p>
    </div>

    <div class="flex flex-wrap gap-3">
      <button class="framecut-button" type="button" :disabled="uploading || selectedFile === null" @click="startUpload">
        {{ uploading ? t('projects.uploading') : t('projects.uploadAction') }}
      </button>
      <button class="framecut-button framecut-button--ghost" type="button" :disabled="uploading" @click="clearSelection">
        {{ t('projects.clearSelection') }}
      </button>
    </div>

    <p v-if="message.length > 0" class="text-sm" :class="error !== null ? 'text-red-700' : 'text-emerald-700'">
      {{ message }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { UploadProgress } from '~/composables/useUpload';

const props = defineProps<{ projectId: string }>();
const emit = defineEmits<{ uploaded: [] }>();

const { t } = useI18n();
const { uploadVideo } = useUpload();
const inputRef = ref<HTMLInputElement | null>(null);
const selectedFile = ref<File | null>(null);
const uploading = ref(false);
const progress = ref<UploadProgress>({ loaded: 0, total: 0, percentage: 0 });
const message = ref('');
const error = ref<string | null>(null);

function onFileChange(event: Event): void {
  const target = event.target as HTMLInputElement | null;
  selectedFile.value = target?.files?.[0] ?? null;
  message.value = '';
  error.value = null;
  progress.value = { loaded: 0, total: 0, percentage: 0 };
}

async function startUpload(): Promise<void> {
  if (selectedFile.value === null) {
    return;
  }

  uploading.value = true;
  error.value = null;
  message.value = '';

  try {
    await uploadVideo(props.projectId, selectedFile.value, (nextProgress) => {
      progress.value = nextProgress;
    });
    message.value = t('projects.uploadSuccess');
    selectedFile.value = null;
    if (inputRef.value !== null) {
      inputRef.value.value = '';
    }
    emit('uploaded');
  } catch (caughtError) {
    error.value = caughtError instanceof Error ? caughtError.message : t('projects.uploadError');
    message.value = error.value;
  } finally {
    uploading.value = false;
  }
}

function clearSelection(): void {
  selectedFile.value = null;
  message.value = '';
  error.value = null;
  progress.value = { loaded: 0, total: 0, percentage: 0 };
  if (inputRef.value !== null) {
    inputRef.value.value = '';
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(1)} ${units[unitIndex]}`;
}
</script>