export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

const CHUNK_SIZE_BYTES = 8 * 1024 * 1024;
const MAX_RETRIES_PER_CHUNK = 3;

async function putChunk(url: string, headers: Record<string, string>, chunk: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      reject(new Error(`Chunk upload failed with status ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('Network error during chunk upload'));
    xhr.send(chunk);
  });
}

export function useUpload() {
  const api = useApi();
  const config = useRuntimeConfig();

  async function uploadChunked(
    projectId: string,
    file: File,
    onProgress?: (progress: UploadProgress) => void,
  ): Promise<string> {
    const { videoId } = await api<{ videoId: string }>('/videos/upload-url', {
      method: 'POST',
      body: { projectId, filename: file.name },
    });

    const contentType = file.type.length > 0 ? file.type : 'video/mp4';
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE_BYTES));

    await api(`/videos/${videoId}/chunks/init`, {
      method: 'POST',
      body: { totalChunks, chunkSizeBytes: CHUNK_SIZE_BYTES, contentType },
    });

    const { uploadedIndexes } = await api<{ uploadedIndexes: number[] }>(`/videos/${videoId}/chunks`, {
      method: 'GET',
    });
    const alreadyUploaded = new Set(uploadedIndexes);

    const authStore = useAuthStore();
    let uploadedBytes = alreadyUploaded.size * CHUNK_SIZE_BYTES;
    onProgress?.({
      loaded: uploadedBytes,
      total: file.size,
      percentage: Math.round((uploadedBytes / file.size) * 100),
    });

    for (let index = 0; index < totalChunks; index += 1) {
      if (alreadyUploaded.has(index)) {
        continue;
      }

      const start = index * CHUNK_SIZE_BYTES;
      const end = Math.min(start + CHUNK_SIZE_BYTES, file.size);
      const chunk = file.slice(start, end);

      let attempt = 0;
      let lastError: Error | null = null;
      let uploaded = false;
      while (attempt < MAX_RETRIES_PER_CHUNK && !uploaded) {
        try {
          await putChunk(
            `${config.public.apiUrl}/videos/${videoId}/chunks/${index}`,
            {
              Authorization: `Bearer ${authStore.accessToken ?? ''}`,
              'Content-Type': 'application/octet-stream',
            },
            chunk,
          );
          uploaded = true;
        } catch (error) {
          attempt += 1;
          lastError = error instanceof Error ? error : new Error('Chunk upload failed');
        }
      }

      if (!uploaded) {
        throw lastError ?? new Error('Chunk upload failed');
      }

      uploadedBytes = Math.min(uploadedBytes + chunk.size, file.size);
      onProgress?.({
        loaded: uploadedBytes,
        total: file.size,
        percentage: Math.round((uploadedBytes / file.size) * 100),
      });
    }

    await api(`/videos/${videoId}/chunks/complete`, { method: 'POST' });
    return videoId;
  }

  return { uploadVideo: uploadChunked };
}
