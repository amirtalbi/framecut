export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export function useUpload() {
  const api = useApi();

  async function requestUploadUrl(projectId: string, filename: string): Promise<{ videoId: string; uploadUrl: string; fields: Record<string, string> }> {
    return api<{ videoId: string; uploadUrl: string; fields: Record<string, string> }>('/videos/upload-url', {
      method: 'POST',
      body: { projectId, filename },
    });
  }

  function putFile(uploadUrl: string, fields: Record<string, string>, file: File, onProgress?: (progress: UploadProgress) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        formData.append(key, value);
      }
      formData.append('file', file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', uploadUrl);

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
      xhr.send(formData);
    });
  }

  async function uploadVideo(
    projectId: string,
    file: File,
    onProgress?: (progress: UploadProgress) => void,
  ): Promise<string> {
    const { videoId, uploadUrl, fields } = await requestUploadUrl(projectId, file.name);
    await putFile(uploadUrl, fields, file, onProgress);
    await api(`/videos/${videoId}/confirm-upload`, { method: 'POST' });
    return videoId;
  }

  return { uploadVideo };
}