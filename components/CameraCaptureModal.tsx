'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import styles from './CameraCaptureModal.module.css';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export default function CameraCaptureModal({
  open,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const { lang } = useLanguage();
  const isId = lang === 'id';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(false);
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setReady(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    async function startCamera() {
      setCameraError(null);
      setReady(false);
      setStarting(true);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setStarting(false);
        setCameraError(
          isId
            ? 'Kamera langsung peramban tidak tersedia di perangkat ini. Gunakan tombol kamera perangkat di bawah.'
            : 'Live browser camera is unavailable on this device. Use the device camera button below instead.'
        );
        return;
      }

      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setReady(true);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? isId
              ? 'Izin kamera diblokir. Izinkan akses kamera atau ambil foto melalui kamera perangkat di bawah.'
              : 'Camera permission was blocked. Allow camera access or capture via your device camera below.'
            : isId
              ? 'Pratinjau kamera gagal dimulai. Anda tetap dapat menggunakan kamera perangkat di bawah.'
              : 'Could not start camera preview. You can still use your device camera below.';
        setCameraError(msg);
      } finally {
        if (!cancelled) setStarting(false);
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, stopStream, isId]);

  if (!open) return null;

  function handleSnap() {
    const video = videoRef.current;
    if (!video || !ready) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `field-photo-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopStream();
        onCapture(file);
        onClose();
      },
      'image/jpeg',
      0.86
    );
  }

  function handleNativeFallback(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopStream();
    onCapture(file);
    onClose();
  }

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Capture field photo">
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2 className={styles.title}>
            {isId ? 'Ambil Foto Lapangan (Aturan R5)' : 'Capture Field Photo (Rule 5)'}
          </h2>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className={styles.closeBtn}
          >
            {isId ? 'Batal' : 'Cancel'}
          </button>
        </div>

        <div className={styles.viewfinderWrap}>
          {cameraError ? (
            <div className={styles.errorBox}>
              <span>{cameraError}</span>
              <label className={styles.fallbackLabel}>
                {isId ? 'Buka Kamera Perangkat' : 'Open Device Camera'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleNativeFallback}
                  className={styles.hiddenInput}
                />
              </label>
            </div>
          ) : (
            <>
              <video ref={videoRef} playsInline muted className={styles.video} />
              {starting && !ready && (
                <p className={styles.statusText}>
                  {isId ? 'Membuka jendela bidik kamera…' : 'Starting camera viewfinder…'}
                </p>
              )}
            </>
          )}
        </div>

        <div className={styles.footer}>
          <p className={styles.note}>
            {isId
              ? 'Hanya mencatat tutupan tanam saat ini — tidak mengubah dasar hutan 2020.'
              : 'Current crop cover only — never alters 2020 baseline.'}
          </p>
          <div className={styles.actions}>
            {!cameraError && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  className={styles.switchBtn}
                >
                  {isId ? 'Balik Kamera' : 'Flip Camera'}
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={handleSnap}
                  className={styles.captureBtn}
                >
                  {isId ? 'Ambil Foto' : 'Capture Photo'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
