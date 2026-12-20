import { useRef, useState } from 'react';

import { useAppConfig } from '@/api/account';
import type { MediaKind, MediaView } from '@/api/types';
import { toast } from '@/state/toast';
import {
  type UploadProgress,
  uploadErrorMessage,
  uploadFile,
  UploadError,
} from '@/upload/uploader';
import type { PickedFile } from '@/upload/pickers';

export type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; progress: UploadProgress; file: PickedFile }
  | { status: 'failed'; error: string; file: PickedFile }
  | { status: 'done'; media: MediaView; file: PickedFile };

/** One upload slot: progress, failure with retry (resumes multipart), cancel. */
export function useUpload(kind: MediaKind) {
  const { data: config } = useAppConfig();
  const [state, setState] = useState<UploadState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);

  const start = async (file: PickedFile): Promise<MediaView | null> => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setState({
      status: 'uploading',
      file,
      progress: { phase: 'preparing', loaded: 0, total: file.size },
    });
    try {
      const media = await uploadFile(file, {
        kind,
        limit: config?.mediaLimits[kind],
        signal: abort.signal,
        onProgress: (progress) => setState({ status: 'uploading', file, progress }),
      });
      setState({ status: 'done', media, file });
      return media;
    } catch (error) {
      if (error instanceof UploadError && error.code === 'ABORTED') {
        setState({ status: 'idle' });
        return null;
      }
      const message = uploadErrorMessage(error);
      setState({ status: 'failed', error: message, file });
      toast.error(message);
      return null;
    }
  };

  const retry = () => (state.status === 'failed' ? start(state.file) : Promise.resolve(null));

  const cancel = () => {
    controller.current?.abort();
    setState({ status: 'idle' });
  };

  const reset = () => setState({ status: 'idle' });

  const percent =
    state.status === 'uploading' && state.progress.total > 0
      ? Math.min(100, Math.round((state.progress.loaded / state.progress.total) * 100))
      : state.status === 'done'
        ? 100
        : 0;

  return { state, start, retry, cancel, reset, percent, limit: config?.mediaLimits[kind] };
}
