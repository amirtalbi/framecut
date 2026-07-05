export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export function useUpload() {
  const api = useApi();

  async function requestUploadUrl(projectId: string, filename: string): Promise<{ videoId: string; uploadUrl: string }> {
    return api<{ videoId: string; uploadUrl: string }>('/videos/upload-url', {
      method: 'POST',
      body: { projectId, filename },
    });
  }

  function putFile(uploadUrl: string, file: File, onProgress?: (progress: UploadProgress) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl);
      if (file.type.length > 0) {
        xhr.setRequestHeader('Content-Type', file.type);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress?.({
            loaded: event.loaded,
            total: event.total,
            percentage: Math.round((event.loaded / event.total) * 100),
          });
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
          return;
        }

        reject(new Error(`Upload failed with status ${xhr.status}`));
      };

      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(file);
    });
  }

  async function uploadVideo(
    projectId: string,
    file: File,
    onProgress?: (progress: UploadProgress) => void,
  ): Promise<string> {
    const { videoId, uploadUrl } = await requestUploadUrl(projectId, file.name);
    await putFile(uploadUrl, file, onProgress);
    await api(`/videos/${videoId}/confirm-upload`, { method: 'POST' });
    return videoId;
  }

  return { uploadVideo };
}