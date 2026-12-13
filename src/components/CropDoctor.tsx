import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  Camera,
  CheckCircle2,
  Clock,
  Leaf,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  SwitchCamera,
  Thermometer,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { Farmer3DAvatar, type FarmerAvatarMood } from './Farmer3DAvatar';
import {
  deleteWorkspaceCropScan,
  listWorkspaceCropScans,
  saveWorkspaceCropScan,
} from '../services/workspaceStore';
import type {
  CropDiagnosisResult,
  CropDoctorMode,
  CropScanRecord,
  Language,
  UserProfile,
} from '../types/mandi';

interface CropDoctorProps {
  language: Language;
  profile: UserProfile | null;
  onCheckLivePrice: (commodity: string) => void;
  onFindTransport: (commodity: string) => void;
}

const COPY: Record<
  Language,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    modeBoth: string;
    modeHealth: string;
    modeFreshness: string;
    openCamera: string;
    uploadPhoto: string;
    analyzeBtn: string;
    analyzingBtn: string;
    whatToChange: string;
    shelfLifeTitle: string;
    keepFreshTitle: string;
    packagingTitle: string;
    checkPriceBtn: string;
    findVehicleBtn: string;
    saveReportBtn: string;
    savedHistory: string;
  }
> = {
  en: {
    eyebrow: 'Field Agronomist & Produce Grader',
    title: 'Crop Doctor & Freshness Check',
    subtitle:
      'Snap a quick photo from your field or harvest crate. Check whether your crop is healthy, what needs care, how many days your vegetables will stay fresh, and simple steps to keep them crisp till they are sold.',
    modeBoth: 'Health + Freshness',
    modeHealth: 'Crop Health & Care',
    modeFreshness: 'Freshness & Shelf-Life',
    openCamera: 'Open Camera',
    uploadPhoto: 'Upload Photo',
    analyzeBtn: 'Check My Crop',
    analyzingBtn: 'Checking your photo...',
    whatToChange: 'What Needs Attention',
    shelfLifeTitle: 'How Long Produce Stays Fresh',
    keepFreshTitle: 'How to Keep Fresh Until Sold',
    packagingTitle: 'Packing & Mandi Readiness',
    checkPriceBtn: 'Check Mandi Rate',
    findVehicleBtn: 'Find Shared Vehicle',
    saveReportBtn: 'Save Report',
    savedHistory: 'Your Saved Crop Checks',
  },
  hi: {
    eyebrow: 'एआई फसल डॉक्टर और ताज़गी जांच',
    title: 'फसल डॉक्टर और शेल्फ-लाइफ स्कैनर',
    subtitle:
      'कैमरा खोलें या फसल/सब्जियों की फोटो अपलोड करें। जानें फसल स्वस्थ है या नहीं, क्या बदलाव जरूरी है, सब्जियां कितने दिन ताज़ा रहेंगी और बिक्री तक ताज़ा कैसे रखें।',
    modeBoth: 'संपूर्ण स्वास्थ्य + ताज़गी जांच',
    modeHealth: 'फसल रोग और गुणवत्ता जांच',
    modeFreshness: 'बिक्री ताज़गी और शेल्फ-लाइफ',
    openCamera: 'कैमरा खोलें',
    uploadPhoto: 'फोटो अपलोड करें',
    analyzeBtn: 'फसल और ताज़गी की जांच करें',
    analyzingBtn: 'फोटो की जांच हो रही है...',
    whatToChange: 'क्या सुधार / बदलाव करना है',
    shelfLifeTitle: 'सब्जियां / फसल कितने समय तक ताज़ा रहेंगी',
    keepFreshTitle: 'बिक्री तक ताज़ा रखने के तरीके',
    packagingTitle: 'पैकेजिंग और मंडी तैयारी',
    checkPriceBtn: 'ताज़ा मंडी भाव देखें',
    findVehicleBtn: 'साझा वाहन खोजें',
    saveReportBtn: 'रिपोर्ट सेव करें',
    savedHistory: 'आपकी सेव की गई जांच रिपोर्ट',
  },
  te: {
    eyebrow: 'AI పంట డాక్టర్ & తాజాదనం పరీక్ష',
    title: 'పంట డాక్టర్ & ఫ్రెష్‌నెస్ స్కానర్',
    subtitle:
      'కెమెరా తెరవండి లేదా పంట/కూరగాయల ఫోటో అప్‌లోడ్ చేయండి. పంట ఆరోగ్యం, నాణ్యత గ్రేడ్, ఏమి మార్చాలి, కూరగాయలు ఎంతకాలం తాజాగా ఉంటాయి మరియు అమ్మకం వరకు ఎలా తాజాగా ఉంచాలో తెలుసుకోండి.',
    modeBoth: 'పూర్తి ఆరోగ్యం + తాజాదనం',
    modeHealth: 'పంట ఆరోగ్యం & లోపాలు',
    modeFreshness: 'అమ్మకం తాజాదనం & నిల్వ కాలం',
    openCamera: 'కెమెరా తెరవండి',
    uploadPhoto: 'ఫోటో అప్‌లోడ్ చేయండి',
    analyzeBtn: 'పంట & తాజాదనం పరీక్షించండి',
    analyzingBtn: 'ఫోటో విశ్లేషిస్తోంది...',
    whatToChange: 'మీరు ఏమి మార్చాలి / సరిదిద్దాలి',
    shelfLifeTitle: 'కూరగాయలు ఎంతకాలం తాజాగా ఉంటాయి',
    keepFreshTitle: 'అమ్మకం వరకు తాజాగా ఉంచే పద్ధతులు',
    packagingTitle: 'ప్యాకేజింగ్ & మండి సిద్ధత',
    checkPriceBtn: 'లైవ్ మండి ధర చూడండి',
    findVehicleBtn: 'షేర్డ్ వాహనం వెతకండి',
    saveReportBtn: 'రిపోర్ట్ సేవ్ చేయండి',
    savedHistory: 'మీ సేవ్ చేసిన పంట స్కాన్లు',
  },
};

const MAX_SERVERLESS_DATAURL_CHARS = 2_600_000;

function compressImageDataUrl(
  sourceDataUrl: string,
  maxDimension = 1024,
  quality = 0.78
): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: sourceDataUrl, mimeType: 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      let currentQuality = quality;
      let out = canvas.toDataURL('image/jpeg', currentQuality);
      while (out.length > MAX_SERVERLESS_DATAURL_CHARS && currentQuality > 0.45) {
        currentQuality = Math.max(0.42, currentQuality - 0.14);
        out = canvas.toDataURL('image/jpeg', currentQuality);
      }
      resolve({ dataUrl: out, mimeType: 'image/jpeg' });
    };
    img.onerror = () => reject(new Error('Could not decode selected image file.'));
    img.src = sourceDataUrl;
  });
}

function urgencyLabel(urgency: CropDiagnosisResult['freshnessWindow']['sellingUrgency']): {
  label: string;
  tone: string;
} {
  switch (urgency) {
    case 'immediate':
      return { label: 'Sell Immediately (Today)', tone: 'text-red-700 bg-red-50 border-red-200' };
    case 'within_24h':
      return { label: 'Dispatch Within 24 Hours', tone: 'text-amber-900 bg-amber-50 border-amber-200' };
    case 'within_3_days':
      return { label: 'Safe for 2–3 Days', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' };
    default:
      return { label: 'Storable / Long Shelf Life', tone: 'text-sky-800 bg-sky-50 border-sky-200' };
  }
}

export const CropDoctor: React.FC<CropDoctorProps> = ({
  language,
  profile,
  onCheckLivePrice,
  onFindTransport,
}) => {
  const t = COPY[language];

  const [mode, setMode] = useState<CropDoctorMode>('both');
  const [cropHint, setCropHint] = useState('');
  const [ambientTempC, setAmbientTempC] = useState(32);
  const [plannedTransitHours, setPlannedTransitHours] = useState(6);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Live Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<CropDiagnosisResult | null>(null);

  // Firestore history
  const [savedScans, setSavedScans] = useState<CropScanRecord[]>([]);
  const [savingScan, setSavingScan] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const loadScanHistory = useCallback(() => {
    setSavedScans(listWorkspaceCropScans());
  }, []);

  useEffect(() => {
    loadScanHistory();
  }, [loadScanHistory]);

  const startCamera = async (desiredFacing: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    setAnalysisError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser. Please upload a photo from your device instead.'
      );
      return;
    }

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: desiredFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setCameraOpen(true);
      setFacingMode(desiredFacing);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'Could not open camera (permission denied or no camera detected). You can upload any crop photo below.'
      );
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    let q = 0.78;
    let dataUrl = canvas.toDataURL('image/jpeg', q);
    while (dataUrl.length > MAX_SERVERLESS_DATAURL_CHARS && q > 0.45) {
      q = Math.max(0.42, q - 0.14);
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }
    setPreviewDataUrl(dataUrl);
    setImageMime('image/jpeg');
    setDiagnosis(null);
    setSavedSuccess(false);
    stopCamera();
  };

  const handleSelectedFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setAnalysisError('Please choose a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setAnalysisError(null);
    setCameraError(null);
    stopCamera();
    try {
      const reader = new FileReader();
      const rawUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const compressed = await compressImageDataUrl(rawUrl, 1024, 0.78);
      setPreviewDataUrl(compressed.dataUrl);
      setImageMime(compressed.mimeType);
      setDiagnosis(null);
      setSavedSuccess(false);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleAnalyze = async () => {
    if (!previewDataUrl) return;
    setAnalyzing(true);
    setAnalysisError(null);
    setSavedSuccess(false);
    try {
      const res = await fetch('/api/crop-doctor/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: previewDataUrl,
          mimeType: imageMime,
          mode,
          language,
          cropHint: cropHint.trim(),
          ambientTempC,
          plannedTransitHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Scan failed (HTTP ${res.status})`);
      }
      setDiagnosis(data.diagnosis as CropDiagnosisResult);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to complete crop inspection.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveScan = async () => {
    if (!diagnosis) return;
    setSavingScan(true);
    try {
      saveWorkspaceCropScan({
        uid: profile?.uid || 'local-farmer',
        mode,
        language,
        diagnosis,
      });
      setSavedSuccess(true);
      loadScanHistory();
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Could not save report.');
    } finally {
      setSavingScan(false);
    }
  };

  const avatarMood: FarmerAvatarMood = analyzing
    ? 'analyzing'
    : !diagnosis
      ? 'greeting'
      : diagnosis.overallStatus === 'critical' || diagnosis.overallStatus === 'caution'
        ? 'alert'
        : 'advising';

  const statusTone = (st: CropDiagnosisResult['overallStatus']) => {
    if (st === 'excellent' || st === 'good') {
      return 'bg-emerald-50 border-emerald-200 text-emerald-950';
    }
    if (st === 'caution') {
      return 'bg-amber-50 border-amber-200 text-amber-950';
    }
    return 'bg-red-50 border-red-200 text-red-950';
  };

  return (
    <div className="space-y-6">
      {/* Header Banner with 3D Farmer Advisor Avatar */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0F2A1F] via-[#133829] to-[#1A4331] text-white p-5 sm:p-7 border border-emerald-900/60">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-300 flex items-center gap-2">
              <Leaf className="w-4 h-4" />
              <span>{t.eyebrow}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              {t.title}
            </h1>
            <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed max-w-2xl">
              {t.subtitle}
            </p>

            {/* Inspection Mode Switcher */}
            <div className="pt-2 flex flex-wrap gap-2">
              {(
                [
                  ['both', t.modeBoth],
                  ['health', t.modeHealth],
                  ['freshness', t.modeFreshness],
                ] as Array<[CropDoctorMode, string]>
              ).map(([mKey, mLabel]) => (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => setMode(mKey)}
                  className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                    mode === mKey
                      ? 'bg-amber-400 text-stone-950 border-amber-300'
                      : 'bg-white/10 text-emerald-50 border-white/20 hover:bg-white/15'
                  }`}
                >
                  {mLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 flex justify-center lg:justify-end">
            <Farmer3DAvatar
              mood={avatarMood}
              compact
              caption={
                analyzing
                  ? 'Inspecting leaf, skin & ripeness...'
                  : diagnosis
                    ? `${diagnosis.detectedCrop} · ${diagnosis.qualityGrade} (${diagnosis.qualityScore}/100)`
                    : 'Show your crop or harvested produce to check health & shelf-life'
              }
            />
          </div>
        </div>
      </section>

      {/* Main Two-Column Capture + Diagnosis Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Camera / Photo Upload & Context Inputs */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void startCamera(facingMode)}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>{t.openCamera}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-stone-800 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-xl transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>{t.uploadPhoto}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleSelectedFile(file);
                e.target.value = '';
              }}
            />
          </div>

          {cameraError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {cameraError}
            </div>
          )}

          {/* Live Camera Viewfinder OR Preview / Dropzone */}
          {cameraOpen ? (
            <div className="relative rounded-xl overflow-hidden bg-stone-950 border border-stone-800">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-72 object-cover"
              />
              {/* Framing Guide */}
              <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-emerald-300/70 rounded-xl" />
              <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-stone-900/90 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" />
                  <span>Close</span>
                </button>
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void startCamera(facingMode === 'environment' ? 'user' : 'environment')
                  }
                  aria-label="Switch camera"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-stone-900/90 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span>Flip</span>
                </button>
              </div>
            </div>
          ) : previewDataUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
              <img
                src={previewDataUrl}
                alt="Selected crop or vegetable produce"
                className="w-full h-72 object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setPreviewDataUrl(null);
                  setDiagnosis(null);
                  setSavedSuccess(false);
                }}
                aria-label="Remove photo"
                className="absolute top-2.5 right-2.5 p-2 rounded-lg bg-stone-900/80 text-white hover:bg-stone-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleSelectedFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition-colors space-y-2 ${
                isDraggingFile
                  ? 'border-emerald-600 bg-emerald-50/70'
                  : 'border-stone-300 bg-[#FAF8F3] hover:border-emerald-700/60'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-900/10 text-emerald-800 flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-stone-900">
                Drop a crop, leaf, or harvested vegetable photo here
              </p>
              <p className="text-xs text-stone-500">
                Works with Tomatoes, Onions, Chillies, Paddy, Cotton, Leafy Greens, Fruits & Spices
              </p>
            </div>
          )}

          {/* Optional Field & Selling Context */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label htmlFor="cd-crop" className="block text-xs font-medium text-stone-600 mb-1">
                Crop Hint (Optional)
              </label>
              <input
                id="cd-crop"
                type="text"
                value={cropHint}
                onChange={(e) => setCropHint(e.target.value)}
                placeholder="e.g. Tomato"
                className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="cd-temp" className="block text-xs font-medium text-stone-600 mb-1">
                Local Temp (°C)
              </label>
              <input
                id="cd-temp"
                type="number"
                min={5}
                max={48}
                value={ambientTempC}
                onChange={(e) => setAmbientTempC(Math.max(5, Math.min(48, Number(e.target.value) || 32)))}
                className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="cd-hrs" className="block text-xs font-medium text-stone-600 mb-1">
                Transit (Hours)
              </label>
              <input
                id="cd-hrs"
                type="number"
                min={1}
                max={48}
                value={plannedTransitHours}
                onChange={(e) =>
                  setPlannedTransitHours(Math.max(1, Math.min(48, Number(e.target.value) || 6)))
                }
                className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-sm font-mono-num"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={!previewDataUrl || analyzing}
            onClick={() => void handleAnalyze()}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-stone-950 bg-amber-400 hover:bg-amber-300 rounded-xl disabled:opacity-45 transition-colors"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.analyzingBtn}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{t.analyzeBtn}</span>
              </>
            )}
          </button>

          {analysisError && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{analysisError}</span>
              </div>
              {previewDataUrl && !analyzing && (
                <button
                  type="button"
                  onClick={() => void handleAnalyze()}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-950 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry Scan</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Structured Agronomist & Freshness Report */}
        <div className="lg:col-span-7 space-y-4">
          {!diagnosis ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="space-y-2.5">
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    What KisanSetu Crop Doctor Inspects
                  </h2>
                  <ul className="space-y-2 text-sm text-stone-700">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Health & Disease Check:</strong> Spots fungal blight, pest bites, sunscald, bruising, or moisture damage.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>What Needs to Change:</strong> Exact treatment, sorting, or harvest-timing adjustments so buyers do not slash your rate.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Selling Freshness & Shelf-Life:</strong> How long your vegetables stay fresh at {ambientTempC}°C ambient vs transit vs cold storage.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Preservation Until Sold:</strong> Pre-cooling, ventilated crates, ethylene separation, and night dispatch tips.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="rounded-xl overflow-hidden border border-stone-200">
                  <img
                    src="/images/fresh-produce-real.jpg"
                    alt="Indian farmers sorting freshly harvested tomatoes in baskets"
                    className="w-full h-52 object-cover"
                  />
                  <div className="px-3 py-2 bg-[#FAF8F3] text-xs text-stone-600">
                    Tip: Photograph produce in natural daylight showing surface color, stem, and any spots clearly.
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Verdict & Quality Grade Header */}
              <div className={`rounded-2xl border p-5 space-y-3 ${statusTone(diagnosis.overallStatus)}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider opacity-80">
                      {diagnosis.detectedCrop} · {diagnosis.cropCategory}
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                      {diagnosis.verdictHeadline}
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-2xl sm:text-3xl font-extrabold">
                      {diagnosis.qualityScore}
                      <span className="text-sm font-semibold opacity-70">/100</span>
                    </div>
                    <div className="text-xs font-bold uppercase tracking-wide">
                      {diagnosis.qualityGrade} · {diagnosis.overallStatus}
                    </div>
                  </div>
                </div>
                <p className="text-sm leading-relaxed opacity-95">{diagnosis.healthSummary}</p>

                {/* Quick Cross-Platform Action Strip */}
                <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-black/10">
                  {diagnosis.isCropImage && (
                    <>
                      <button
                        type="button"
                        onClick={() => onCheckLivePrice(diagnosis.detectedCrop)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-900 text-white hover:bg-emerald-950 rounded-lg"
                      >
                        <span>
                          {t.checkPriceBtn}: {diagnosis.detectedCrop}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onFindTransport(diagnosis.detectedCrop)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white text-stone-900 border border-stone-300 hover:bg-stone-50 rounded-lg"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>{t.findVehicleBtn}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={savingScan || savedSuccess}
                    onClick={() => void handleSaveScan()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white text-emerald-900 border border-emerald-300 hover:bg-emerald-50 rounded-lg disabled:opacity-60"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>{savedSuccess ? 'Saved to History' : savingScan ? 'Saving...' : t.saveReportBtn}</span>
                  </button>
                </div>
              </div>

              {diagnosis.isCropImage && (
                <>
                  {/* Shelf-Life & Freshness Timeline */}
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-emerald-800" />
                        <span>{t.shelfLifeTitle}</span>
                      </h3>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
                          urgencyLabel(diagnosis.freshnessWindow.sellingUrgency).tone
                        }`}
                      >
                        {urgencyLabel(diagnosis.freshnessWindow.sellingUrgency).label}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-[#FAF8F3] border border-stone-200 p-3.5">
                        <div className="text-xs font-medium text-stone-500 flex items-center gap-1.5">
                          <Thermometer className="w-3.5 h-3.5 text-amber-700" />
                          <span>Ambient (~{ambientTempC}°C)</span>
                        </div>
                        <div className="font-mono-num text-lg font-bold text-stone-900 mt-1">
                          {diagnosis.freshnessWindow.ambientDays}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F3] border border-stone-200 p-3.5">
                        <div className="text-xs font-medium text-stone-500 flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-emerald-800" />
                          <span>Ventilated Transit</span>
                        </div>
                        <div className="font-mono-num text-lg font-bold text-stone-900 mt-1">
                          {diagnosis.freshnessWindow.ventilatedTransitDays}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F3] border border-stone-200 p-3.5">
                        <div className="text-xs font-medium text-stone-500 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-sky-700" />
                          <span>Cold Storage</span>
                        </div>
                        <div className="font-mono-num text-lg font-bold text-stone-900 mt-1">
                          {diagnosis.freshnessWindow.coldStorageDays}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 pt-1 border-t border-stone-100">
                      <span>
                        Ripeness Stage:{' '}
                        <strong className="text-stone-900">{diagnosis.freshnessWindow.ripenessStage}</strong>
                      </span>
                      <span className="font-mono-num">
                        Max safe road transit:{' '}
                        <strong className="text-stone-900">
                          {diagnosis.freshnessWindow.maxRecommendedTravelHours} hrs
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Detected Issues + What Needs to Change */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
                      <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-700" />
                        <span>{t.whatToChange}</span>
                      </h3>
                      <ol className="space-y-2 text-sm text-stone-700 list-decimal list-inside">
                        {diagnosis.whatToChange.map((item, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {item}
                          </li>
                        ))}
                      </ol>

                      {diagnosis.detectedIssues.length > 0 && (
                        <div className="pt-3 border-t border-stone-100 space-y-2">
                          <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                            Observed Defects / Risks
                          </div>
                          {diagnosis.detectedIssues.map((iss, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg bg-stone-50 border border-stone-200/80 p-2.5 text-xs space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold text-stone-900">
                                <span>{iss.name}</span>
                                <span className="uppercase text-[11px] text-amber-800">
                                  {iss.severity}
                                </span>
                              </div>
                              <div className="text-stone-600">{iss.evidence}</div>
                              <div className="text-stone-500">Mandi impact: {iss.impactOnPrice}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
                      <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
                        <PackageCheck className="w-4 h-4 text-emerald-800" />
                        <span>{t.keepFreshTitle}</span>
                      </h3>
                      <ul className="space-y-2 text-sm text-stone-700">
                        {diagnosis.howToKeepFresh.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-2 leading-relaxed">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="pt-3 border-t border-stone-100 space-y-1.5 text-xs text-stone-700">
                        <div className="font-semibold text-stone-900">{t.packagingTitle}</div>
                        <p>{diagnosis.packagingAdvice}</p>
                        <p className="text-emerald-900 font-medium">{diagnosis.marketReadinessTip}</p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <p className="text-xs text-stone-500 px-1">{diagnosis.disclaimer}</p>
            </div>
          )}
        </div>
      </div>

      {/* Saved Scan History */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-stone-900">
            {t.savedHistory} ({savedScans.length})
          </h2>
          <button
            type="button"
            onClick={() => loadScanHistory()}
            className="text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {savedScans.length === 0 ? (
          <p className="text-xs text-stone-500">
            No saved crop checks yet. Upload or snap a photo above and tap “{t.saveReportBtn}” to keep your harvest log handy.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedScans.map((scan) => (
              <div
                key={scan.id}
                className="rounded-xl border border-stone-200 p-3.5 bg-[#FAF8F3] space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-stone-900 text-sm">{scan.detectedCrop}</div>
                    <div className="text-stone-600">
                      {scan.qualityGrade} ·{' '}
                      <span className="font-mono-num font-semibold">{scan.qualityScore}/100</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete saved scan"
                    onClick={() => {
                      deleteWorkspaceCropScan(scan.id);
                      loadScanHistory();
                    }}
                    className="p-1 text-stone-400 hover:text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-stone-800 font-medium">{scan.verdictHeadline}</p>
                <div className="text-stone-600">
                  Freshness: {scan.ambientShelfLife} (ambient) · {scan.coldStorageShelfLife} (cold)
                </div>
                <div className="text-emerald-900">{scan.topAction}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
