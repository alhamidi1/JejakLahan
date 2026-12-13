// R5: field photo classification check. Normative rules live in docs/build/03-rules.md.

import {
  FARM_PHOTO_CLASSES,
  PHOTO_CLASSES,
  type PhotoClass,
  type PhotoData,
  type SourceResult,
} from './types';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;

export type R5Evaluation =
  | {
      provided: false;
      valid: false;
      unavailable: false;
    }
  | {
      provided: true;
      valid: false;
      unavailable: true;
      message: 'photo check unavailable';
    }
  | {
      provided: true;
      valid: true;
      unavailable: false;
      photoClass: PhotoClass;
      isFarmClass: boolean;
      reason: string;
      visibleEvidence: string;
      capturedAt: string;
      source: string;
      version?: string;
      checkedAt: string;
    };

function isPhotoClass(value: string): value is PhotoClass {
  return (PHOTO_CLASSES as readonly string[]).includes(value);
}

function isFarmPhotoClass(value: PhotoClass): boolean {
  return (FARM_PHOTO_CLASSES as readonly string[]).includes(value);
}

export function evaluateR5(
  photo?: SourceResult<PhotoData>,
  checkedAt?: string
): R5Evaluation {
  if (!photo) {
    return {
      provided: false,
      valid: false,
      unavailable: false,
    };
  }

  if (!photo.ok || !photo.data) {
    return {
      provided: true,
      valid: false,
      unavailable: true,
      message: 'photo check unavailable',
    };
  }

  const rawClass = typeof photo.data.class === 'string' ? photo.data.class.trim() : '';
  if (!isPhotoClass(rawClass)) {
    return {
      provided: true,
      valid: false,
      unavailable: true,
      message: 'photo check unavailable',
    };
  }

  const referenceTime = photo.data.uploadedAt ?? photo.checkedAt ?? checkedAt;
  const capturedMs = Date.parse(photo.data.capturedAt);
  const referenceMs = referenceTime ? Date.parse(referenceTime) : NaN;

  if (
    !Number.isFinite(capturedMs) ||
    !Number.isFinite(referenceMs) ||
    referenceMs - capturedMs > THIRTY_DAYS_MS ||
    capturedMs - referenceMs > MAX_FUTURE_SKEW_MS
  ) {
    return {
      provided: true,
      valid: false,
      unavailable: true,
      message: 'photo check unavailable',
    };
  }

  return {
    provided: true,
    valid: true,
    unavailable: false,
    photoClass: rawClass,
    isFarmClass: isFarmPhotoClass(rawClass),
    reason: photo.data.reason,
    visibleEvidence: photo.data.visible_evidence,
    capturedAt: photo.data.capturedAt,
    source: photo.source,
    version: photo.version,
    checkedAt: photo.checkedAt || checkedAt || '',
  };
}
