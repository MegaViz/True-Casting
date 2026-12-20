/**
 * Camera, photo library and document pickers with permission rationale
 * (docs/plans/PHASE_3_MOBILE.md §5.5). Android 13+ uses the system photo
 * picker, which needs no storage permission. Images are re-encoded to JPEG
 * at reduced quality so uploads stay small on mobile data.
 */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking } from 'react-native';

import i18n from '@/i18n';
import { normalizeMime, type LocalFile } from '@/upload/uploader';

export interface PickedFile extends LocalFile {
  size: number;
  width?: number;
  height?: number;
  durationMs?: number | null;
}

function explainDenied(what: 'camera' | 'photos') {
  Alert.alert(
    what === 'camera' ? i18n.t('Camera access needed') : i18n.t('Photo access needed'),
    what === 'camera'
      ? i18n.t('Allow camera access in Settings to take photos and record auditions.')
      : i18n.t('Allow photo access in Settings to choose photos and videos.'),
    [
      { text: i18n.t('Not now'), style: 'cancel' },
      { text: i18n.t('Open Settings'), onPress: () => void Linking.openSettings() },
    ]
  );
}

/** Camera permission (the picker asks for the microphone itself when recording video). */
async function ensureCamera(): Promise<boolean> {
  const camera = await ImagePicker.requestCameraPermissionsAsync();
  if (!camera.granted) {
    explainDenied('camera');
    return false;
  }
  return true;
}

async function ensureLibrary(): Promise<boolean> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (permission.granted || permission.accessPrivileges === 'limited') return true;
  explainDenied('photos');
  return false;
}

function toPicked(asset: ImagePicker.ImagePickerAsset, fallbackMime: string): PickedFile {
  return {
    uri: asset.uri,
    mimeType: normalizeMime(asset.mimeType ?? fallbackMime),
    name: asset.fileName ?? undefined,
    size: asset.fileSize ?? 0,
    width: asset.width,
    height: asset.height,
    durationMs: asset.duration ?? null,
  };
}

/** Photo from the camera (front camera for selfies) or the library. */
export async function pickImage(options: {
  source: 'camera' | 'library';
  front?: boolean;
  square?: boolean;
}): Promise<PickedFile | null> {
  const common: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.8,
    allowsEditing: Boolean(options.square),
    aspect: options.square ? [1, 1] : undefined,
    exif: false,
  };
  if (options.source === 'camera') {
    if (!(await ensureCamera())) return null;
    const result = await ImagePicker.launchCameraAsync({
      ...common,
      cameraType: options.front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    });
    const asset = result.canceled ? null : result.assets[0];
    return asset ? toPicked(asset, 'image/jpeg') : null;
  }
  if (!(await ensureLibrary())) return null;
  const result = await ImagePicker.launchImageLibraryAsync(common);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? toPicked(asset, 'image/jpeg') : null;
}

/** Video from the camera (duration limit, front/back) or the library. */
export async function pickVideo(options: {
  source: 'camera' | 'library';
  maxDurationSeconds?: number;
}): Promise<PickedFile | null> {
  const common: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['videos'],
    videoMaxDuration: options.maxDurationSeconds,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
  };
  if (options.source === 'camera') {
    if (!(await ensureCamera())) return null;
    const result = await ImagePicker.launchCameraAsync({
      ...common,
      cameraType: ImagePicker.CameraType.front,
    });
    const asset = result.canceled ? null : result.assets[0];
    return asset ? toPicked(asset, 'video/mp4') : null;
  }
  if (!(await ensureLibrary())) return null;
  const result = await ImagePicker.launchImageLibraryAsync(common);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? toPicked(asset, 'video/mp4') : null;
}

/** Image or PDF document (KYC, GST proof). */
export async function pickDocument(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? 'application/pdf',
    name: asset.name,
    size: asset.size ?? 0,
  };
}

/** Lets the person choose camera or library for a photo/document slot. */
export function chooseSource(
  title: string,
  onChoose: (source: 'camera' | 'library' | 'file') => void,
  allowFile = false
) {
  const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] = [
    { text: i18n.t('Take photo'), onPress: () => onChoose('camera') },
    { text: i18n.t('Choose from gallery'), onPress: () => onChoose('library') },
  ];
  if (allowFile) buttons.push({ text: i18n.t('Choose a PDF'), onPress: () => onChoose('file') });
  buttons.push({ text: i18n.t('Cancel'), style: 'cancel' });
  Alert.alert(title, undefined, buttons);
}
