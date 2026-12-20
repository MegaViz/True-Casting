import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';

import type { MediaKind, MediaView } from '@/api/types';
import { UploadTile } from '@/components/ui';
import {
  chooseSource,
  pickDocument,
  pickImage,
  pickVideo,
  type PickedFile,
} from '@/upload/pickers';
import { useUpload } from '@/upload/useUpload';

export type SlotSource = 'image' | 'selfie' | 'video' | 'document';

/**
 * Upload tile bound to one media slot: picks (with permission flow),
 * uploads with progress, retries after failure, then calls `onUploaded`.
 */
export function UploadSlot({
  kind,
  title,
  subtitle,
  source,
  done,
  compact,
  style,
  maxDurationSeconds,
  onUploaded,
}: {
  kind: MediaKind;
  title: string;
  subtitle?: string;
  source: SlotSource;
  done?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  maxDurationSeconds?: number;
  onUploaded: (media: MediaView) => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const upload = useUpload(kind);

  const run = async (file: PickedFile | null) => {
    if (!file) return;
    const media = await upload.start(file);
    if (media) await onUploaded(media);
  };

  const onPress = () => {
    if (upload.state.status === 'failed') {
      void upload.retry().then((media) => (media ? onUploaded(media) : undefined));
      return;
    }
    switch (source) {
      case 'selfie':
        void pickImage({ source: 'camera', front: true }).then(run);
        return;
      case 'video':
        chooseSource(t('Add a video'), (choice) => {
          void pickVideo({
            source: choice === 'camera' ? 'camera' : 'library',
            maxDurationSeconds: maxDurationSeconds ?? upload.limit?.maxDurationSeconds ?? undefined,
          }).then(run);
        });
        return;
      case 'document':
        chooseSource(
          t('Add a document'),
          (choice) => {
            if (choice === 'file') void pickDocument().then(run);
            else void pickImage({ source: choice === 'camera' ? 'camera' : 'library' }).then(run);
          },
          true
        );
        return;
      default:
        chooseSource(t('Add a photo'), (choice) => {
          void pickImage({ source: choice === 'camera' ? 'camera' : 'library' }).then(run);
        });
    }
  };

  const uploading = upload.state.status === 'uploading';
  return (
    <UploadTile
      title={title}
      subtitle={subtitle}
      onPress={onPress}
      compact={compact}
      style={style}
      done={done || upload.state.status === 'done'}
      doneLabel={t('Uploaded · tap to replace')}
      progress={uploading ? upload.percent : null}
      error={upload.state.status === 'failed' ? t('Upload failed · tap to retry') : null}
    />
  );
}
