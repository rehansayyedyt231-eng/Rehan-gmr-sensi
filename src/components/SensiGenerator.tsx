import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Crosshair,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  X,
} from 'lucide-react';
import heroMidnightBg from '../assets/images/hero_midnight_esports_1796143565372.jpg';
import { CreatorAvatar } from './CreatorAvatar';
import {
  detectDeviceRamFromBrowser,
  formatSettingsForClipboard,
  resolveBrazilianSensitivity,
} from '../data/defaultPresets';
import { normalizeModelString, SMARTPHONE_BRANDS } from '../data/smartphoneDatabase';
import {
  submitMissingDeviceRequest,
  submitSensitivityFeedback,
} from '../services/presetStorage';
import { AuthUser } from '../types/auth';
import {
  FeedbackRating,
  GeneratedSensiResult,
  RAM_OPTIONS,
  RamDetectionResult,
  RamOption,
  RamPreset,
  SmartphoneModel,
} from '../types/preset';

interface SensiGeneratorProps {
  currentUser: AuthUser;
  ramPresets: RamPreset[];
  catalog: SmartphoneModel[];
  selectedModelRequest: { modelName: string; ram: RamOption; nonce: number } | null;
  onNavigate: (sectionId: string) => void;
  onCatalogRequestSubmitted: () => void;
  onFeedbackSubmitted: () => void;
}

interface MetricCardItem {
  key: string;
  label: string;
  value: number;
  max: number;
  suffix?: string;
}

const FEEDBACK_OPTIONS: Array<{ value: FeedbackRating; label: string }> = [
  { value: 'headshot_boost', label: 'Headshot Accuracy Improved' },
  { value: 'great', label: 'Works Smoothly' },
  { value: 'too_fast', label: 'Feels Too Fast' },
  { value: 'too_slow', label: 'Feels Too Slow' },
];

export function SensiGenerator({
  currentUser,
  ramPresets,
  catalog,
  selectedModelRequest,
  onNavigate,
  onCatalogRequestSubmitted,
  onFeedbackSubmitted,
}: SensiGeneratorProps) {
  const [ramDetection, setRamDetection] = useState<RamDetectionResult>(() =>
    detectDeviceRamFromBrowser()
  );
  const [deviceInput, setDeviceInput] = useState('Realme C75');
  const [selectedRam, setSelectedRam] = useState<RamOption>(
    () => ramDetection.detectedRam ?? '8GB'
  );
  const [ramSource, setRamSource] = useState<'auto' | 'model' | 'manual'>(() =>
    ramDetection.detectedRam ? 'auto' : 'manual'
  );

  const [result, setResult] = useState<GeneratedSensiResult | null>(() =>
    resolveBrazilianSensitivity(
      'Realme C75',
      ramDetection.detectedRam ?? '8GB',
      ramPresets,
      catalog,
      ramDetection.detectedRam ? 'auto' : 'manual'
    )
  );

  const [validationError, setValidationError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [tryModeActive, setTryModeActive] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<FeedbackRating>('headshot_boost');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);

  const [missingOpen, setMissingOpen] = useState(false);
  const [missingBrand, setMissingBrand] = useState('Other');
  const [missingStatus, setMissingStatus] = useState<string | null>(null);
  const [missingBusy, setMissingBusy] = useState(false);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const inputWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setResult((prev) => {
      if (!prev) return prev;
      return resolveBrazilianSensitivity(
        prev.queryDevice,
        prev.selectedRam,
        ramPresets,
        catalog,
        prev.ramSource
      );
    });
  }, [ramPresets, catalog]);

  useEffect(() => {
    if (!selectedModelRequest) {
      return;
    }
    setDeviceInput(selectedModelRequest.modelName);
    setSelectedRam(selectedModelRequest.ram);
    setRamSource('model');
    setValidationError(null);
    setDropdownOpen(false);
    setCopied(false);
    setTryModeActive(false);
    setFeedbackStatus(null);
    setMissingStatus(null);
    setResult(
      resolveBrazilianSensitivity(
        selectedModelRequest.modelName,
        selectedModelRequest.ram,
        ramPresets,
        catalog,
        'model'
      )
    );
  }, [selectedModelRequest, ramPresets, catalog]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        inputWrapperRef.current &&
        !inputWrapperRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const suggestions = useMemo(() => {
    const query = normalizeModelString(deviceInput);
    if (!query) {
      return catalog.slice(0, 8);
    }
    const exactOrStarts = catalog.filter(
      (item) =>
        item.normalizedModel === query || item.normalizedModel.startsWith(query)
    );
    const contains = catalog.filter(
      (item) =>
        item.normalizedModel !== query &&
        !item.normalizedModel.startsWith(query) &&
        (item.normalizedModel.includes(query) ||
          item.brand.toLowerCase().includes(query))
    );
    return [...exactOrStarts, ...contains].slice(0, 8);
  }, [deviceInput, catalog]);

  const supportedRams = useMemo(
    () => ramPresets.filter((p) => p.enabled).map((p) => p.ram),
    [ramPresets]
  );

  const handleDetectRam = () => {
    const detection = detectDeviceRamFromBrowser();
    setRamDetection(detection);
    if (detection.detectedRam) {
      setSelectedRam(detection.detectedRam);
      setRamSource('auto');
      setResult(
        resolveBrazilianSensitivity(
          deviceInput.trim() || 'Detected Device',
          detection.detectedRam,
          ramPresets,
          catalog,
          'auto'
        )
      );
    }
  };

  const handleGenerate = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
    }
    const trimmed = deviceInput.trim();
    if (trimmed.length < 2) {
      setValidationError('Enter at least 2 characters for your smartphone model name.');
      return;
    }
    setValidationError(null);
    setDropdownOpen(false);
    setCopied(false);
    setTryModeActive(false);
    setFeedbackStatus(null);
    setMissingStatus(null);
    setResult(
      resolveBrazilianSensitivity(trimmed, selectedRam, ramPresets, catalog, ramSource)
    );
  };

  const handleReset = () => {
    const detection = detectDeviceRamFromBrowser();
    setRamDetection(detection);
    setDeviceInput('');
    setSelectedRam(detection.detectedRam ?? '8GB');
    setRamSource(detection.detectedRam ? 'auto' : 'manual');
    setValidationError(null);
    setResult(null);
    setCopied(false);
    setTryModeActive(false);
    setFeedbackOpen(false);
    setFeedbackStatus(null);
    setMissingOpen(false);
    setMissingStatus(null);
    setDropdownOpen(false);
  };

  const handleSelectModelSuggestion = (item: SmartphoneModel) => {
    setDeviceInput(item.model);
    const preferredRam =
      item.ramOptions.find((r) => supportedRams.includes(r)) ?? item.ramOptions[0];
    setSelectedRam(preferredRam);
    setRamSource('model');
    setValidationError(null);
    setDropdownOpen(false);
    setCopied(false);
    setTryModeActive(false);
    setMissingStatus(null);
    setResult(
      resolveBrazilianSensitivity(
        item.model,
        preferredRam,
        ramPresets,
        catalog,
        'model'
      )
    );
  };

  const handleManualRamClick = (ram: RamOption) => {
    setSelectedRam(ram);
    setRamSource('manual');
    setCopied(false);
    setTryModeActive(false);
    setFeedbackStatus(null);
    if (deviceInput.trim().length >= 2) {
      setResult(
        resolveBrazilianSensitivity(
          deviceInput.trim(),
          ram,
          ramPresets,
          catalog,
          'manual'
        )
      );
    }
  };

  const handleCopyAll = async () => {
    if (!result || result.status !== 'available') {
      return;
    }
    const text = formatSettingsForClipboard(result);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleSubmitMissing = async (e: React.FormEvent) => {
    e.preventDefault();
    const modelName = deviceInput.trim();
    if (modelName.length < 2) {
      return;
    }
    setMissingBusy(true);
    setMissingStatus(null);
    try {
      const res = await submitMissingDeviceRequest(missingBrand, modelName, selectedRam);
      setMissingStatus(
        res.syncedToCloud
          ? `Submitted "${modelName}" to the update queue. Meanwhile, your ${selectedRam} RAM preset works right now!`
          : `Submitted "${modelName}" (${selectedRam}). You can still use the exact ${selectedRam} RAM preset below!`
      );
      setMissingOpen(false);
      onCatalogRequestSubmitted();
    } catch (err) {
      setMissingStatus(
        err instanceof Error ? err.message : 'Unable to submit missing device name.'
      );
    } finally {
      setMissingBusy(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setFeedbackBusy(true);
    setFeedbackStatus(null);
    try {
      await submitSensitivityFeedback(
        result.queryDevice || 'Manual RAM Selection',
        result.selectedRam,
        feedbackRating,
        feedbackComment
      );
      setFeedbackStatus('Thanks! Your sensitivity feedback has been saved.');
      setFeedbackComment('');
      onFeedbackSubmitted();
    } catch (err) {
      setFeedbackStatus(
        err instanceof Error ? err.message : 'Unable to save feedback right now.'
      );
    } finally {
      setFeedbackBusy(false);
    }
  };

  const metricCards: MetricCardItem[] =
    result && result.values
      ? [
          { key: 'general', label: 'General', value: result.values.general, max: 200 },
          { key: 'redDot', label: 'Red Dot', value: result.values.redDot, max: 200 },
          { key: 'scope2x', label: '2X Scope', value: result.values.scope2x, max: 200 },
          { key: 'scope4x', label: '4X Scope', value: result.values.scope4x, max: 200 },
          {
            key: 'sniperScope',
            label: 'Sniper Scope',
            value: result.values.sniperScope,
            max: 200,
          },
          { key: 'freeLook', label: 'Free Look', value: result.values.freeLook, max: 200 },
          { key: 'dpi', label: 'DPI', value: result.values.dpi, max: 960 },
          {
            key: 'fireButton',
            label: 'Fire Button',
            value: result.values.fireButton,
            max: 100,
            suffix: '%',
          },
        ]
      : [];

  return (
    <section
      id="generator"
      className="relative overflow-hidden border-b border-indigo-500/20"
    >
      {/* Midnight Navy + Electric Purple + Cyan Backdrop */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {!heroImgFailed ? (
          <img
            src={heroMidnightBg}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-full object-cover opacity-35"
          />
        ) : (
          <div className="w-full h-full midnight-grid-bg opacity-70" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#04060e]/85 via-[#070d20]/85 to-[#04060e]" />
        <div className="absolute -top-24 left-1/4 w-[520px] h-[300px] rounded-full bg-violet-600/20 blur-[110px]" />
        <div className="absolute top-12 right-1/5 w-[360px] h-[240px] rounded-full bg-cyan-500/12 blur-[95px]" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-12 lg:pb-20 space-y-8">
        {/* Premium Home Dashboard Header */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="flex items-start justify-between gap-4 w-full lg:w-auto">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-semibold tracking-widest uppercase text-cyan-300">
                🔥 BRAZILIAN SENSITIVITY 🇧🇷 · 💀 BEST HEADSHOT SENSITIVITY
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[0.98] [text-wrap:balance]">
                REHAN GMR
                <span className="block text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-violet-300 to-indigo-400">
                  AUTO SENSI GENERATOR
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Search any smartphone across {SMARTPHONE_BRANDS.length - 1} global brands or
                pick your phone&apos;s RAM tier. Every device with the same RAM receives the
                exact calibrated Brazilian Sensitivity preset.
              </p>
            </div>

            {/* Mobile/Android Top-Right Circular Creator Avatar */}
            <button
              type="button"
              onClick={() => onNavigate('user-profile')}
              aria-label="Open REHAN GMR Creator Profile"
              className="lg:hidden shrink-0 pt-0.5 cursor-pointer"
            >
              <CreatorAvatar size="sm" />
            </button>
          </div>

          {/* Top-Right Dashboard Corner: Authenticated User Quick Identity Card + Creator Avatar */}
          <div className="flex items-center gap-3 self-start lg:self-start shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('user-profile')}
                className="relative glass-card rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-cyan-400/50 transition-colors cursor-pointer text-left"
              >
                {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'Google avatar'}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full border border-cyan-400/40 object-cover shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-violet-600/40 border border-cyan-400/40 flex items-center justify-center font-display font-bold text-white shrink-0">
                  {(currentUser.displayName || currentUser.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate max-w-[170px]">
                  {currentUser.displayName || 'Signed-In Player'}
                </p>
                <p className="text-[11px] text-cyan-300 truncate max-w-[170px]">
                  {currentUser.email}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('user-profile')}
              aria-label="Open REHAN GMR Creator Profile"
              className="hidden lg:inline-flex shrink-0 cursor-pointer"
            >
              <CreatorAvatar size="sm" />
            </button>
          </div>
        </div>

        {/* Dashboard Section Quick-Jump Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            ['generator', 'Search Any Smartphone'],
            ['directory', 'All Brands & All Models'],
            ['ram-selector', 'Select RAM'],
            ['premium-sensi', 'Buy Premium QR'],
            ['admin', 'Admin Panel'],
            ['user-profile', 'User Profile'],
          ].map(([target, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => onNavigate(target)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#091128]/80 hover:bg-violet-600/25 border border-indigo-400/20 hover:border-cyan-400/50 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2"
            >
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Main 2-column Generator Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Column: Device Search + RAM Selector */}
          <div className="relative lg:col-span-5 glass-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <form onSubmit={handleGenerate} className="space-y-6">
              <div>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <label
                    htmlFor="device-name-input"
                    className="text-sm font-semibold text-slate-100"
                  >
                    Search Any Smartphone
                  </label>
                  <span className="text-xs font-mono tabular-nums text-cyan-300">
                    {catalog.length} models
                  </span>
                </div>

                <div ref={inputWrapperRef} className="relative">
                  <div className="relative flex items-center">
                    <Search
                      className="w-4 h-4 text-cyan-400 absolute left-3.5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="device-name-input"
                      type="text"
                      value={deviceInput}
                      onFocus={() => setDropdownOpen(true)}
                      onChange={(e) => {
                        setDeviceInput(e.target.value);
                        setDropdownOpen(true);
                        setMissingStatus(null);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder="e.g. iPhone 16 Pro, Realme C75, Samsung S24 Ultra"
                      autoComplete="off"
                      className="w-full min-h-[48px] pl-10 pr-11 py-2.5 rounded-xl bg-[#050918]/90 border border-indigo-400/25 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                    />
                    {deviceInput.length > 0 && (
                      <button
                        type="button"
                        aria-label="Clear device name"
                        onClick={() => {
                          setDeviceInput('');
                          setDropdownOpen(true);
                        }}
                        className="absolute right-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-indigo-950/60 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Worldwide Smartphone Suggestions Dropdown */}
                  {dropdownOpen && (
                    <div
                      role="listbox"
                      aria-label="Smartphone model search results"
                      className="absolute z-30 mt-2 w-full rounded-xl bg-[#080e24]/98 backdrop-blur-xl border border-cyan-400/30 shadow-2xl overflow-hidden"
                    >
                      <div className="px-3 py-2 border-b border-indigo-400/15 flex items-center justify-between text-xs text-slate-400">
                        <span>Smartphone Catalog Matches</span>
                        <span className="font-mono text-cyan-300">{suggestions.length}</span>
                      </div>
                      {suggestions.length > 0 ? (
                        <div className="max-h-60 overflow-y-auto divide-y divide-indigo-950/60">
                          {suggestions.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              role="option"
                              aria-selected={
                                normalizeModelString(deviceInput) === item.normalizedModel
                              }
                              onClick={() => handleSelectModelSuggestion(item)}
                              className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3 text-left hover:bg-violet-600/20 transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <span className="text-sm font-medium text-slate-100 block truncate">
                                  {item.model}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {item.brand}
                                </span>
                              </div>
                              <span className="text-xs font-mono tabular-nums text-cyan-300 shrink-0">
                                {item.ramOptions.join(' / ')}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="p-3.5 space-y-2 text-xs text-slate-300">
                          <p>
                            &ldquo;{deviceInput.trim()}&rdquo; is not in the catalog yet.
                            Select your RAM below for the exact Brazilian Sensitivity preset,
                            or submit this model name.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setDropdownOpen(false);
                              setMissingOpen(true);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-violet-600/30 border border-cyan-400/40 text-cyan-200 font-semibold cursor-pointer"
                          >
                            Submit Missing Device Name
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {validationError && (
                  <p role="alert" className="mt-2 text-xs text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{validationError}</span>
                  </p>
                )}
              </div>

              {/* RAM Selection + Auto Detect */}
              <div id="ram-selector" className="relative rounded-2xl bg-[#050918]/55 border border-indigo-400/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    Select RAM (Determines Sensitivity)
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectRam}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#050918] hover:bg-violet-950/60 border border-indigo-400/25 text-[11px] font-semibold text-cyan-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Auto-Detect RAM</span>
                  </button>
                </div>

                <div className="rounded-xl bg-[#050918]/75 border border-indigo-400/15 px-3 py-2 text-xs text-slate-300 leading-relaxed">
                  {ramDetection.message}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-4 gap-2">
                  {RAM_OPTIONS.map((ram) => {
                    const active = selectedRam === ram;
                    const isSupported = supportedRams.includes(ram);
                    return (
                      <button
                        key={ram}
                        type="button"
                        onClick={() => handleManualRamClick(ram)}
                        aria-pressed={active}
                        className={`relative min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-mono font-semibold tabular-nums border transition-all cursor-pointer whitespace-nowrap shrink-0 text-center ${
                          active
                            ? 'bg-gradient-to-r from-violet-600 to-indigo-600 border-cyan-300 text-white shadow-[0_0_20px_-4px_rgba(34,211,238,0.65)]'
                            : isSupported
                              ? 'bg-[#050918]/80 border-indigo-400/25 text-slate-200 hover:border-cyan-400/50 hover:text-white'
                              : 'bg-[#050918]/50 border-indigo-950/70 text-slate-500 hover:border-indigo-700/60 hover:text-slate-300'
                        }`}
                      >
                        <span>{ram}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">
                  Active RAM presets: {supportedRams.join(', ') || 'None'}. Other tiers display
                  &ldquo;RAM preset not available&rdquo;.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl text-white font-display text-lg font-bold tracking-wider uppercase glow-purple-btn inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Crosshair className="w-5 h-5" />
                  <span>GENERATE BRAZILIAN SENSI</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-[#050918]/90 hover:bg-indigo-950/70 border border-indigo-400/25 text-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
            </form>

            {/* Quick Sample Smartphones Across Brands */}
            <div className="pt-4 border-t border-indigo-400/15">
              <p className="text-xs font-medium text-slate-400 mb-2.5">
                Quick Test Any Brand (Same RAM = Same Preset)
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Realme C75 · 8GB', model: 'Realme C75', ram: '8GB' as RamOption },
                  {
                    label: 'Samsung S24 Ultra · 12GB',
                    model: 'Samsung Galaxy S24 Ultra',
                    ram: '12GB' as RamOption,
                  },
                  { label: 'Redmi A3 · 4GB', model: 'Redmi A3', ram: '4GB' as RamOption },
                  { label: 'Nokia C12 · 2GB', model: 'Nokia C12', ram: '2GB' as RamOption },
                ].map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setDeviceInput(sample.model);
                      setSelectedRam(sample.ram);
                      setRamSource('model');
                      setValidationError(null);
                      setResult(
                        resolveBrazilianSensitivity(
                          sample.model,
                          sample.ram,
                          ramPresets,
                          catalog,
                          'model'
                        )
                      );
                    }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#050918]/80 hover:bg-violet-600/25 border border-indigo-400/20 hover:border-cyan-400/50 text-xs text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <span>{sample.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

          {/* Right Column: Brazilian Sensitivity Output */}
          <div className="relative lg:col-span-7 glass-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <AnimatePresence mode="wait">
              {result ? (
                <motion.div
                  key={`${result.queryDevice}-${result.selectedRam}-${result.status}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5 flex-1 flex flex-col justify-between"
                >
                  <div className="space-y-5">
                    {/* Required Brazilian Sensitivity Headline */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-indigo-400/15">
                      <div className="space-y-1">
                        <p className="text-xs font-bold tracking-wider text-cyan-300">
                          🔥 BRAZILIAN SENSITIVITY 🇧🇷 · 💀 BEST HEADSHOT SENSITIVITY
                        </p>
                        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                          {result.queryDevice || 'Your Smartphone'} · {result.selectedRam} RAM
                        </h2>
                        <p className="text-xs text-slate-400">
                          {result.matchedModel
                            ? `Exact model in catalog (${result.matchedModel.brand}) · Matched strictly by ${result.selectedRam} RAM`
                            : `Not listed in catalog yet · Matched strictly by ${result.selectedRam} RAM`}
                        </p>
                      </div>

                      {result.status === 'available' && (
                        <button
                          type="button"
                          onClick={handleCopyAll}
                          className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                            copied
                              ? 'bg-emerald-600 text-white border border-emerald-400'
                              : 'glow-purple-btn text-white'
                          }`}
                        >
                          {copied ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>Copied All Settings</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span>COPY ALL SETTINGS</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Missing Device Inline Notice + Submit Trigger */}
                    {!result.matchedModel && result.queryDevice.length >= 2 && (
                      <div className="relative rounded-xl bg-[#050918]/75 border border-indigo-400/20 px-4 py-3 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-start gap-2.5 text-xs text-slate-300">
                            <Smartphone className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                            <span>
                              &ldquo;{result.queryDevice}&rdquo; isn&apos;t in the smartphone
                              catalog yet. You still get the exact {result.selectedRam} RAM
                              preset, and you can submit this model name for future updates.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setMissingOpen((prev) => !prev)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-indigo-400/30 text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                          >
                            {missingOpen ? 'Close Form' : 'Submit Missing Device'}
                          </button>
                        </div>

                        {missingOpen && (
                          <form
                            onSubmit={handleSubmitMissing}
                            className="pt-2 border-t border-indigo-400/15 flex flex-col sm:flex-row gap-2"
                          >
                            <select
                              aria-label="Smartphone brand"
                              value={missingBrand}
                              onChange={(e) => setMissingBrand(e.target.value)}
                              className="min-h-[40px] px-3 rounded-lg bg-[#050918] border border-indigo-400/25 text-xs text-slate-100"
                            >
                              {SMARTPHONE_BRANDS.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              readOnly
                              value={`${result.queryDevice} (${result.selectedRam})`}
                              className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#050918] border border-indigo-400/20 text-xs text-slate-300"
                            />
                            <button
                              type="submit"
                              disabled={missingBusy}
                              className="min-h-[40px] px-4 rounded-lg glow-purple-btn text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {missingBusy ? 'Submitting...' : 'Submit Model'}
                            </button>
                          </form>
                        )}
                      </div>
                    )}

                    {missingStatus && (
                      <div className="rounded-xl bg-cyan-950/35 border border-cyan-400/40 px-4 py-2.5 text-xs text-cyan-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>{missingStatus}</span>
                      </div>
                    )}

                    {/* Available RAM Preset vs Unsupported RAM Message */}
                    {result.status === 'available' && result.values ? (
                      <>
                        <div className="rounded-xl bg-cyan-950/25 border border-cyan-400/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-cyan-100">
                            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                            <span className="font-semibold">
                              Exact {result.selectedRam} RAM Preset Applied · 🔥 COPY &amp; TRY NOW!
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-300">
                            {result.ramSource === 'auto'
                              ? 'Auto-detected RAM'
                              : result.ramSource === 'model'
                                ? 'Catalog RAM'
                                : 'Manual RAM'}
                          </span>
                        </div>

                        {/* 8 Sensitivity & Control Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {metricCards.map((item, idx) => {
                            const pct = Math.min(
                              100,
                              Math.max(0, (item.value / item.max) * 100)
                            );
                            return (
                              <motion.div
                                key={item.key}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.16,
                                  delay: idx * 0.02,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                className="relative rounded-xl bg-[#050918]/85 border border-indigo-400/25 hover:border-cyan-400/45 p-3.5 flex flex-col justify-between gap-2.5 transition-colors"
                              >
                                <span className="text-xs font-medium text-slate-400 truncate">
                                  {item.label}
                                </span>
                                <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white leading-none">
                                  {item.value}
                                  {item.suffix && (
                                    <span className="text-base text-slate-400 ml-0.5">
                                      {item.suffix}
                                    </span>
                                  )}
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                                  <motion.div
                                    initial={{ scaleX: 0 }}
                                    animate={{ scaleX: pct / 100 }}
                                    transition={{
                                      duration: 0.25,
                                      ease: [0.16, 1, 0.3, 1],
                                    }}
                                    style={{ transformOrigin: 'left center' }}
                                    className="h-full w-full bg-gradient-to-r from-violet-500 via-indigo-400 to-cyan-400 rounded-full"
                                  />
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>

                        {/* TRY THIS SENSITIVITY + GIVE YOUR FEEDBACK Buttons */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setTryModeActive((prev) => !prev)}
                            className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              tryModeActive
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                : 'bg-[#050918]/80 hover:bg-indigo-950/70 border-cyan-400/40 text-cyan-300'
                            }`}
                          >
                            <span>✅ TRY THIS SENSITIVITY</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setFeedbackOpen((prev) => !prev)}
                            className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              feedbackOpen
                                ? 'bg-violet-600/25 border-violet-400 text-violet-200'
                                : 'bg-[#050918]/80 hover:bg-indigo-950/70 border-violet-400/40 text-violet-300'
                            }`}
                          >
                            <MessageSquare className="w-4 h-4 shrink-0" />
                            <span>💬 GIVE YOUR FEEDBACK!</span>
                          </button>
                        </div>

                        {/* Interactive Try Mode Checklist */}
                        {tryModeActive && (
                          <div className="relative rounded-xl bg-[#050918]/85 border border-cyan-400/40 p-4 space-y-2.5 text-xs text-slate-300">
                            <p className="font-semibold text-cyan-300">
                              Quick Setup Checklist for {result.selectedRam} RAM:
                            </p>
                            <ol className="list-decimal list-inside space-y-1">
                              <li>
                                Set Phone Developer Option &rarr; Smallest Width (DPI) to{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.dpi}
                                </span>
                                .
                              </li>
                              <li>
                                Open Custom HUD &rarr; resize Fire Button to{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.fireButton}%
                                </span>
                                .
                              </li>
                              <li>
                                Apply General{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.general}
                                </span>
                                , Red Dot{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.redDot}
                                </span>
                                , 2X{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.scope2x}
                                </span>
                                , 4X{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.scope4x}
                                </span>
                                , Sniper{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.sniperScope}
                                </span>
                                , Free Look{' '}
                                <span className="font-mono font-bold text-white">
                                  {result.values.freeLook}
                                </span>{' '}
                                and test drag shots in Training Ground.
                              </li>
                            </ol>
                          </div>
                        )}

                        {/* Interactive Feedback Drawer */}
                        {feedbackOpen && (
                          <form
                            onSubmit={handleSubmitFeedback}
                            className="relative rounded-xl bg-[#050918]/85 border border-violet-400/40 p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-white">
                                Rate {result.selectedRam} Brazilian Sensitivity
                              </p>
                              <button
                                type="button"
                                onClick={() => setFeedbackOpen(false)}
                                className="text-xs text-slate-400 hover:text-white cursor-pointer"
                              >
                                Close
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {FEEDBACK_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => setFeedbackRating(opt.value)}
                                  className={`relative min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                                    feedbackRating === opt.value
                                      ? 'bg-violet-600/30 border-cyan-400 text-white'
                                      : 'bg-[#080e24] border-indigo-400/20 text-slate-300 hover:border-indigo-400/40'
                                  }`}
                                >
                                  <span>{opt.label}</span>
                                </button>
                              ))}
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                maxLength={240}
                                value={feedbackComment}
                                onChange={(e) => setFeedbackComment(e.target.value)}
                                placeholder="Optional feedback note (e.g. Smooth one-taps on 90Hz)"
                                className="flex-1 min-h-[42px] px-3 rounded-lg bg-[#080e24] border border-indigo-400/25 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                              />
                              <button
                                type="submit"
                                disabled={feedbackBusy}
                                className="min-h-[42px] px-4 rounded-lg glow-purple-btn text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{feedbackBusy ? 'Sending...' : 'Send Feedback'}</span>
                              </button>
                            </div>

                            {feedbackStatus && (
                              <p className="text-xs text-cyan-300 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{feedbackStatus}</span>
                              </p>
                            )}
                          </form>
                        )}
                      </>
                    ) : (
                      /* Unsupported RAM Tier Message — Zero Random Values */
                      <div className="relative rounded-2xl bg-indigo-950/45 border border-violet-400/40 p-6 space-y-4">
                        <div className="flex items-start gap-3">
                          <AlertCircle className="w-6 h-6 text-cyan-300 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h3 className="font-display text-2xl font-bold text-white">
                              RAM preset not available
                            </h3>
                            <p className="text-sm text-slate-300 leading-relaxed">
                              There is currently no active Brazilian Sensitivity preset for{' '}
                              <span className="font-mono font-semibold text-white">
                                {result.selectedRam}
                              </span>{' '}
                              RAM. We never generate random values—choose a supported RAM tier
                              below or configure {result.selectedRam} in the Admin Panel.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          {supportedRams.map((ram) => (
                            <button
                              key={ram}
                              type="button"
                              onClick={() => handleManualRamClick(ram)}
                              className="min-h-[40px] px-3.5 py-2 rounded-xl glow-purple-btn text-white text-xs font-mono font-semibold cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                            >
                              <span>Use {ram} Preset</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 mt-4 border-t border-indigo-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
                    <span>
                      Sensitivity is matched strictly by RAM across all smartphone brands.
                    </span>
                    <span className="font-mono tabular-nums text-cyan-300">
                      🔥 COPY &amp; TRY NOW!
                    </span>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="empty-state"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 space-y-4"
                >
                  <div className="w-14 h-14 rounded-2xl bg-violet-600/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
                    <Crosshair className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h2 className="font-display text-2xl font-bold text-white">
                      🔥 BRAZILIAN SENSITIVITY 🇧🇷
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Search your phone model or pick your RAM tier on the left, then click{' '}
                      <span className="text-white font-semibold">GENERATE BRAZILIAN SENSI</span>.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
