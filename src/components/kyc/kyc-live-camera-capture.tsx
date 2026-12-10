"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  SwitchCamera,
  Trash2,
  Video,
  X,
} from "lucide-react";

interface KycLiveCameraCaptureProps {
  kind: "id_front" | "id_back" | "selfie";
  label: string;
  description: string;
  file: File | null;
  onChange: (file: File | null) => void;
  autoStart?: boolean;
  error?: string;
}

interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

interface BlendshapeCategory {
  categoryName: string;
  score: number;
}

interface FaceLandmarkerResult {
  faceLandmarks?: NormalizedLandmark[][];
  faceBlendshapes?: Array<{
    categories?: BlendshapeCategory[];
  }>;
}

interface FaceLandmarkerInstance {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => FaceLandmarkerResult;
  close?: () => void;
}

interface MediaPipeVisionModule {
  FilesetResolver: {
    forVisionTasks: (wasmPath: string) => Promise<unknown>;
  };
  FaceLandmarker: {
    createFromOptions: (
      fileset: unknown,
      options: {
        baseOptions: {
          modelAssetPath: string;
          delegate?: "GPU" | "CPU";
        };
        runningMode: "VIDEO";
        numFaces: number;
        outputFaceBlendshapes?: boolean;
        minFaceDetectionConfidence?: number;
        minFacePresenceConfidence?: number;
        minTrackingConfidence?: number;
      }
    ) => Promise<FaceLandmarkerInstance>;
  };
}

type LivenessStatus =
  | "idle"
  | "loading_model"
  | "searching"
  | "multiple_faces"
  | "centering"
  | "challenge"
  | "verified"
  | "model_error";

const FACE_LANDMARKER_BUNDLE_URL = "/mediapipe/vision_bundle.mjs";
const FACE_LANDMARKER_WASM_DIR = "/mediapipe/wasm";
const FACE_LANDMARKER_MODEL_URL = "/mediapipe/face_landmarker.task";

function getBlendshapeScore(
  categories: BlendshapeCategory[] | undefined,
  name: string
): number {
  if (!categories) return 0;
  return categories.find((c) => c.categoryName === name)?.score ?? 0;
}

/**
 * Capture KYC exclusivement en direct par caméra (aucune importation de fichier).
 * Pour `kind === "selfie"`, vérifie en temps réel via MediaPipe FaceLandmarker
 * qu'une seule personne humaine vivante se trouve devant la caméra (détection
 * faciale + preuve de vie par clignement ou mouvement naturel) avant capture automatique.
 */
export function KycLiveCameraCapture({
  kind,
  label,
  description,
  file,
  onChange,
  autoStart = false,
  error,
}: KycLiveCameraCaptureProps) {
  const isSelfie = kind === "selfie";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarkerInstance | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastTimestampMsRef = useRef<number>(0);

  // Suivi de vivacité sur la session caméra courante
  const blinkClosedSeenRef = useRef(false);
  const livenessConfirmedRef = useRef(false);
  const verifiedStableSinceRef = useRef<number | null>(null);
  const hasAutoCapturedRef = useRef(false);
  const noseHistoryRef = useRef<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    frames: number;
  }>({ minX: 1, maxX: 0, minY: 1, maxY: 0, frames: 0 });

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">(
    isSelfie ? "user" : "environment"
  );
  const [cameraError, setCameraError] = useState<string | null>(null);

  // État détection faciale & présence humaine (selfie uniquement)
  const [livenessStatus, setLivenessStatus] = useState<LivenessStatus>("idle");
  const [livenessMessage, setLivenessMessage] = useState<string>(
    "Initialisation de la vérification faciale..."
  );
  const [livenessProgress, setLivenessProgress] = useState<number>(0);
  const [humanVerified, setHumanVerified] = useState<boolean>(false);

  const previewUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const resetLivenessTracking = useCallback(() => {
    blinkClosedSeenRef.current = false;
    livenessConfirmedRef.current = false;
    verifiedStableSinceRef.current = null;
    hasAutoCapturedRef.current = false;
    lastVideoTimeRef.current = -1;
    noseHistoryRef.current = {
      minX: 1,
      maxX: 0,
      minY: 1,
      maxY: 0,
      frames: 0,
    };
    setHumanVerified(false);
    setLivenessProgress(0);
    setLivenessStatus(isSelfie ? "loading_model" : "idle");
    setLivenessMessage(
      isSelfie
        ? "Chargement de la détection humaine en direct..."
        : ""
    );
  }, [isSelfie]);

  const stopDetectionLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopDetectionLoop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsVideoReady(false);
    setIsCameraOpen(false);
  }, [stopDetectionLoop]);

  const startCamera = useCallback(
    async (requestedMode: "user" | "environment" = facingMode) => {
      setCameraError(null);

      if (
        typeof window === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Votre navigateur ne permet pas l'accès à la caméra en direct. Utilisez Chrome, Edge ou Safari sur une connexion sécurisée (localhost ou HTTPS)."
        );
        return;
      }

      stopCamera();
      resetLivenessTracking();
      setIsStarting(true);

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode:
                requestedMode === "user"
                  ? "user"
                  : { ideal: "environment" },
              width: { ideal: isSelfie ? 1080 : 1600 },
              height: { ideal: isSelfie ? 1080 : 1000 },
            },
            audio: false,
          });
        } catch {
          // Repli générique si la webcam ne supporte pas la contrainte exacte
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        setIsCameraOpen(true);

        requestAnimationFrame(() => {
          if (videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
          }
        });
      } catch (err) {
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Accès à la caméra refusé. Autorisez la caméra dans les réglages du navigateur puis réessayez."
            : err instanceof Error && err.name === "NotFoundError"
              ? "Aucune caméra détectée sur cet appareil."
              : "Impossible d'ouvrir la caméra en direct. Vérifiez qu'aucune autre application ne l'utilise.";
        setCameraError(msg);
        stopCamera();
      } finally {
        setIsStarting(false);
      }
    },
    [facingMode, isSelfie, resetLivenessTracking, stopCamera]
  );

  const captureCurrentFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError("Flux vidéo non prêt, patientez une seconde.");
      return;
    }

    if (isSelfie && !livenessConfirmedRef.current) {
      setCameraError(
        "Présence humaine non encore confirmée. Placez votre visage face à la caméra et clignez des yeux."
      );
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCameraError("Impossible de capturer l'image depuis la caméra.");
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Échec de l'enregistrement de la capture caméra.");
          return;
        }
        const capturedFile = new File(
          [blob],
          `${kind}-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );
        onChange(capturedFile);
        stopCamera();
      },
      "image/jpeg",
      0.92
    );
  }, [isSelfie, kind, onChange, stopCamera]);

  // Attache srcObject si le nœud vidéo apparaît juste après ouverture
  useEffect(() => {
    if (isCameraOpen && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
    }
  }, [isCameraOpen]);

  // Démarrage automatique optionnel (étape Selfie)
  useEffect(() => {
    if (autoStart && !file && !isCameraOpen && !isStarting) {
      void startCamera(isSelfie ? "user" : "environment");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  // Chargement et boucle d'analyse faciale MediaPipe pour le selfie en direct
  useEffect(() => {
    if (!isSelfie || !isCameraOpen || !isVideoReady) {
      stopDetectionLoop();
      return;
    }

    let cancelled = false;

    const originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      const first = typeof args[0] === "string" ? args[0] : "";
      if (
        /^INFO:\s*Created TensorFlow Lite/i.test(first) ||
        /XNNPACK delegate/i.test(first) ||
        /^WARNING:\s*Feedback manager requires a model/i.test(first)
      ) {
        console.info(...args);
        return;
      }
      originalConsoleError(...args);
    };

    const ensureLandmarker = async (): Promise<FaceLandmarkerInstance> => {
      if (landmarkerRef.current) {
        return landmarkerRef.current;
      }

      setLivenessStatus("loading_model");
      setLivenessMessage("Préparation du détecteur de visage humain...");

      const moduleUrl = `${window.location.origin}${FACE_LANDMARKER_BUNDLE_URL}`;
      const vision = (await import(
        /* webpackIgnore: true */ moduleUrl
      )) as MediaPipeVisionModule;

      const fileset = await vision.FilesetResolver.forVisionTasks(
        FACE_LANDMARKER_WASM_DIR
      );

      let instance: FaceLandmarkerInstance;
      try {
        instance = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 2,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.55,
          minFacePresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      } catch {
        // Repli CPU si l'accélération WebGL/GPU n'est pas disponible sur l'appareil
        instance = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 2,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.55,
          minFacePresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      }

      landmarkerRef.current = instance;
      return instance;
    };

    const runDetection = async () => {
      try {
        const landmarker = await ensureLandmarker();
        if (cancelled) return;

        setLivenessStatus("searching");
        setLivenessMessage(
          "Placez votre visage face à la caméra dans l'ovale..."
        );

        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          if (
            !video ||
            video.readyState < 2 ||
            video.videoWidth === 0 ||
            video.videoHeight === 0
          ) {
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            const nowMs = Math.max(
              lastTimestampMsRef.current + 1,
              Math.round(performance.now())
            );
            lastTimestampMsRef.current = nowMs;

            let result: FaceLandmarkerResult;
            try {
              result = landmarker.detectForVideo(video, nowMs);
            } catch {
              rafRef.current = requestAnimationFrame(tick);
              return;
            }
            const faces = result.faceLandmarks ?? [];

            if (faces.length === 0) {
              verifiedStableSinceRef.current = null;
              setLivenessStatus("searching");
              setLivenessMessage(
                "Aucun visage humain détecté — placez votre visage dans l'ovale."
              );
              if (!livenessConfirmedRef.current) {
                setLivenessProgress(10);
              }
            } else if (faces.length > 1) {
              verifiedStableSinceRef.current = null;
              blinkClosedSeenRef.current = false;
              livenessConfirmedRef.current = false;
              setHumanVerified(false);
              setLivenessStatus("multiple_faces");
              setLivenessMessage(
                "Plusieurs visages détectés : une seule personne doit apparaître devant la caméra."
              );
              setLivenessProgress(0);
            } else {
              const landmarks = faces[0];
              let minX = 1;
              let maxX = 0;
              let minY = 1;
              let maxY = 0;

              for (const pt of landmarks) {
                if (pt.x < minX) minX = pt.x;
                if (pt.x > maxX) maxX = pt.x;
                if (pt.y < minY) minY = pt.y;
                if (pt.y > maxY) maxY = pt.y;
              }

              const faceW = maxX - minX;
              const faceH = maxY - minY;
              const centerX = (minX + maxX) / 2;
              const centerY = (minY + maxY) / 2;
              const aspect = faceW > 0 ? faceH / faceW : 0;

              const anatomyOk =
                landmarks.length >= 264 && aspect >= 0.7 && aspect <= 2.2;
              const sizeTooSmall = faceW < 0.16;
              const sizeTooLarge =
                faceW > 0.74 ||
                minX < 0.03 ||
                maxX > 0.97 ||
                minY < 0.02 ||
                maxY > 0.98;
              const offCenter =
                Math.abs(centerX - 0.5) > 0.22 ||
                Math.abs(centerY - 0.48) > 0.22;

              if (!anatomyOk || sizeTooSmall || sizeTooLarge || offCenter) {
                verifiedStableSinceRef.current = null;
                setLivenessStatus("centering");
                setLivenessMessage(
                  sizeTooSmall
                    ? "Approchez votre visage un peu plus près de la caméra."
                    : sizeTooLarge
                      ? "Reculez légèrement pour que tout votre visage reste visible."
                      : "Centrez votre visage bien droit dans l'ovale."
                );
                if (!livenessConfirmedRef.current) {
                  setLivenessProgress(30);
                }
              } else {
                const categories = result.faceBlendshapes?.[0]?.categories;
                const blinkLeft = getBlendshapeScore(categories, "eyeBlinkLeft");
                const blinkRight = getBlendshapeScore(
                  categories,
                  "eyeBlinkRight"
                );
                const jawOpen = getBlendshapeScore(categories, "jawOpen");
                const smileScore =
                  getBlendshapeScore(categories, "mouthSmileLeft") +
                  getBlendshapeScore(categories, "mouthSmileRight");

                const eyesClosed = blinkLeft >= 0.34 && blinkRight >= 0.34;
                const eyesOpen = blinkLeft < 0.24 && blinkRight < 0.24;

                if (eyesClosed) {
                  blinkClosedSeenRef.current = true;
                }

                // Suivi des micro-mouvements 3D naturels (repère bout du nez #1)
                const nose = landmarks[1];
                if (nose) {
                  const hist = noseHistoryRef.current;
                  hist.frames += 1;
                  if (nose.x < hist.minX) hist.minX = nose.x;
                  if (nose.x > hist.maxX) hist.maxX = nose.x;
                  if (nose.y < hist.minY) hist.minY = nose.y;
                  if (nose.y > hist.maxY) hist.maxY = nose.y;
                }

                const hist = noseHistoryRef.current;
                const headMoved =
                  hist.frames >= 8 &&
                  (hist.maxX - hist.minX >= 0.045 ||
                    hist.maxY - hist.minY >= 0.035);
                const blinkCompleted = blinkClosedSeenRef.current && eyesOpen;
                const expressionDetected =
                  hist.frames >= 6 && (jawOpen >= 0.18 || smileScore >= 0.72);

                if (blinkCompleted || headMoved || expressionDetected) {
                  livenessConfirmedRef.current = true;
                  setHumanVerified(true);
                }

                if (!livenessConfirmedRef.current) {
                  setLivenessStatus("challenge");
                  setLivenessMessage(
                    blinkClosedSeenRef.current
                      ? "Parfait ! Gardez les yeux ouverts..."
                      : "Visage humain détecté — clignez des yeux ou tournez légèrement la tête."
                  );
                  setLivenessProgress(blinkClosedSeenRef.current ? 75 : 55);
                } else {
                  setLivenessStatus("verified");
                  setLivenessProgress(100);

                  if (eyesOpen) {
                    if (verifiedStableSinceRef.current === null) {
                      verifiedStableSinceRef.current = performance.now();
                    }
                    const elapsed =
                      performance.now() - verifiedStableSinceRef.current;
                    setLivenessMessage(
                      "Présence humaine confirmée — capture automatique..."
                    );

                    if (elapsed >= 350 && !hasAutoCapturedRef.current) {
                      hasAutoCapturedRef.current = true;
                      captureCurrentFrame();
                      return;
                    }
                  } else {
                    verifiedStableSinceRef.current = null;
                    setLivenessMessage(
                      "Présence humaine confirmée — ouvrez les yeux face à l'objectif..."
                    );
                  }
                }
              }
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (cancelled) return;
        setLivenessStatus("model_error");
        setLivenessMessage(
          "Impossible d'initialiser la vérification faciale automatique sur cet appareil."
        );
        setCameraError(
          "La vérification automatique du visage humain n'a pas pu démarrer. Utilisez un navigateur récent (Chrome, Edge ou Safari) avec accès caméra autorisé."
        );
      }
    };

    void runDetection();

    return () => {
      cancelled = true;
      console.error = originalConsoleError;
      stopDetectionLoop();
    };
  }, [
    captureCurrentFrame,
    isCameraOpen,
    isSelfie,
    isVideoReady,
    stopDetectionLoop,
  ]);

  // Libère la caméra et le modèle MediaPipe au démontage
  useEffect(() => {
    return () => {
      stopDetectionLoop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (landmarkerRef.current?.close) {
        try {
          landmarkerRef.current.close();
        } catch {
          // Ignore les erreurs de nettoyage WASM
        }
        landmarkerRef.current = null;
      }
    };
  }, [stopDetectionLoop]);

  const handleFlipCamera = () => {
    const nextMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextMode);
    if (isCameraOpen) {
      void startCamera(nextMode);
    }
  };

  const displayedError = error ?? cameraError;

  const badgeTone =
    livenessStatus === "verified"
      ? "bg-emerald-600/90 text-white"
      : livenessStatus === "multiple_faces" || livenessStatus === "model_error"
        ? "bg-red-600/90 text-white"
        : livenessStatus === "challenge"
          ? "bg-[#F5B700] text-[#071124]"
          : "bg-black/75 text-white";

  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        file
          ? "border-[#16A34A] bg-emerald-50/40"
          : displayedError
            ? "border-red-300 bg-red-50/40"
            : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-[#0B1B36]">
            {label} <span className="text-red-600">*</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600">{description}</p>
        </div>

        {file && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {isSelfie ? "Humain vérifié" : "Capturée"}
          </span>
        )}
      </div>

      {/* Mode aperçu caméra en direct */}
      {isCameraOpen ? (
        <div className="mt-3 space-y-3">
          <div
            className={`relative mx-auto overflow-hidden rounded-2xl bg-[#071124] ${
              isSelfie ? "aspect-square max-w-[340px]" : "aspect-[16/10] w-full"
            }`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => setIsVideoReady(true)}
              className={`h-full w-full object-cover ${
                isSelfie && facingMode === "user" ? "-scale-x-100" : ""
              }`}
            />

            {/* Cadre de visée blanc + ovale selfie */}
            <div className="pointer-events-none absolute inset-4 sm:inset-6">
              <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-lg border-l-[3px] border-t-[3px] border-white/90" />
              <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-lg border-r-[3px] border-t-[3px] border-white/90" />
              <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-lg border-b-[3px] border-l-[3px] border-white/90" />
              <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-lg border-b-[3px] border-r-[3px] border-white/90" />

              {isSelfie && (
                <div
                  className={`absolute inset-x-10 inset-y-4 rounded-full border-[3px] transition-colors ${
                    livenessStatus === "verified"
                      ? "border-[#16A34A]"
                      : livenessStatus === "multiple_faces"
                        ? "border-red-500"
                        : livenessStatus === "challenge"
                          ? "border-[#F5B700]"
                          : "border-dashed border-[#F5B700]/75"
                  }`}
                />
              )}
            </div>

            <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              Caméra en direct
            </div>

            {isSelfie && (
              <div className="absolute inset-x-3 bottom-3 space-y-1.5">
                <div
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold shadow-md backdrop-blur-sm ${badgeTone}`}
                >
                  {livenessStatus === "loading_model" ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : livenessStatus === "verified" ? (
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                  ) : livenessStatus === "multiple_faces" ||
                    livenessStatus === "model_error" ? (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  ) : (
                    <ScanFace className="h-4 w-4 shrink-0" />
                  )}
                  <span className="leading-snug">{livenessMessage}</span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/45">
                  <div
                    className={`h-full transition-all duration-200 ${
                      livenessStatus === "verified"
                        ? "bg-[#16A34A]"
                        : "bg-[#F5B700]"
                    }`}
                    style={{ width: `${livenessProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={!isVideoReady || (isSelfie && !humanVerified)}
              onClick={captureCurrentFrame}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#F5B700] px-5 py-2.5 text-sm font-bold text-[#071124] shadow-sm transition hover:bg-[#ffca28] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              {isSelfie
                ? humanVerified
                  ? "Capturer maintenant"
                  : "Vérification humaine automatique..."
                : "Capturer la pièce"}
            </button>

            <button
              type="button"
              onClick={handleFlipCamera}
              title="Changer de caméra"
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <SwitchCamera className="h-4 w-4" />
              <span className="hidden sm:inline">Basculer</span>
            </button>

            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
              Fermer
            </button>
          </div>
        </div>
      ) : file && previewUrl ? (
        /* Aperçu de la capture effectuée */
        <div className="mt-3 space-y-3">
          <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={label}
                className={`rounded-xl border border-slate-200 object-cover ${
                  isSelfie ? "h-20 w-20" : "h-20 w-28"
                }`}
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0B1B36]">
                  {isSelfie
                    ? "Selfie humain validé automatiquement"
                    : "Capture caméra validée"}
                </p>
                <p className="text-xs text-slate-500">
                  {(file.size / 1024).toFixed(0)} Ko • JPEG en direct
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1B36] hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reprendre
              </button>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Supprimer
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Bouton d'ouverture de la caméra (sans aucune option d'importation de fichier) */
        <div className="mt-3">
          <button
            type="button"
            disabled={isStarting}
            onClick={() => void startCamera(facingMode)}
            className={`flex min-h-[84px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-4 text-center transition ${
              isSelfie
                ? "border-[#F5B700] bg-amber-50/50 text-[#0B1B36] hover:bg-amber-100/60"
                : "border-slate-300 bg-[#F8FAFC] text-[#0B1B36] hover:border-[#0B1B36] hover:bg-slate-100/70"
            }`}
          >
            <span
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${
                isSelfie
                  ? "bg-[#F5B700] text-[#071124]"
                  : "bg-[#071124] text-[#F5B700]"
              }`}
            >
              {isSelfie ? (
                <ScanFace className="h-5 w-5" />
              ) : (
                <Video className="h-5 w-5" />
              )}
            </span>
            <span className="text-sm font-bold">
              {isStarting
                ? "Ouverture de la caméra..."
                : isSelfie
                  ? "Démarrer la vérification faciale en direct"
                  : `Filmer ${label.toLowerCase()} en direct`}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <CreditCard className="h-3 w-3" />
              {isSelfie
                ? "Détection automatique de personne humaine (importation désactivée)"
                : "Capture caméra directe uniquement (importation désactivée)"}
            </span>
          </button>
        </div>
      )}

      {displayedError && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {displayedError}
        </p>
      )}
    </div>
  );
}
