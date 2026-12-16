import React, { useRef } from 'react';
import { X, Upload, RotateCcw, Check } from 'lucide-react';

export interface BrandConfig {
  name: string;
  customLogoDataUrl: string | null;
  emblemVariant: 'prism' | 'orbit' | 'cube';
}

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  brand: BrandConfig;
  onChangeBrand: (next: BrandConfig) => void;
  theme: 'dark' | 'light';
}

export function BrandEmblem({
  brand,
  size = 36,
}: {
  brand: BrandConfig;
  size?: number;
}) {
  if (brand.customLogoDataUrl) {
    return (
      <img
        src={brand.customLogoDataUrl}
        alt={`${brand.name} logo`}
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className="rounded-xl object-cover shadow-md border border-white/15 shrink-0"
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-md"
    >
      <defs>
        <linearGradient id="auroraLogoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3478FF" />
          <stop offset="55%" stopColor="#8855FF" />
          <stop offset="100%" stopColor="#43D5ED" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#auroraLogoGrad)" />
      {brand.emblemVariant === 'prism' && (
        <g stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round">
          <polygon points="20,8 31,28 9,28" fill="rgba(255,255,255,0.18)" />
          <line x1="20" y1="8" x2="20" y2="28" strokeOpacity="0.85" />
          <circle cx="20" cy="21" r="3" fill="#FFFFFF" stroke="none" />
        </g>
      )}
      {brand.emblemVariant === 'orbit' && (
        <g stroke="#FFFFFF" strokeWidth="1.9">
          <circle cx="20" cy="20" r="8" fill="rgba(255,255,255,0.15)" />
          <ellipse cx="20" cy="20" rx="14" ry="5.5" transform="rotate(-28 20 20)" />
          <circle cx="28" cy="14" r="2.5" fill="#FFFFFF" stroke="none" />
        </g>
      )}
      {brand.emblemVariant === 'cube' && (
        <g stroke="#FFFFFF" strokeWidth="1.9" strokeLinejoin="round">
          <polygon points="20,8 30,14 20,20 10,14" fill="rgba(255,255,255,0.28)" />
          <polygon points="10,14 20,20 20,32 10,26" fill="rgba(255,255,255,0.12)" />
          <polygon points="30,14 20,20 20,32 30,26" fill="rgba(255,255,255,0.05)" />
        </g>
      )}
    </svg>
  );
}

export function AdminModal({ open, onClose, brand, onChangeBrand, theme }: AdminModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeBrand({ ...brand, customLogoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-6 animate-fade-soft ${
          theme === 'dark' ? 'bg-[#10182B] border-[#293652] text-[#F4F6FF]' : 'bg-white border-[#E4E9F3] text-[#18213A]'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Admin Brand & Logo Settings</h2>
            <p className={`text-xs mt-0.5 ${theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]'}`}>
              Upload a custom logo or switch the brand emblem instantly
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${
              theme === 'dark' ? 'hover:bg-[#18243D] text-[#A8B3CC]' : 'hover:bg-[#EDF2FC] text-[#69748C]'
            }`}
            aria-label="Close admin panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Preview */}
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
            theme === 'dark' ? 'bg-[#080D1B] border-[#293652]' : 'bg-[#F5F7FC] border-[#E4E9F3]'
          }`}
        >
          <BrandEmblem brand={brand} size={44} />
          <div>
            <div className="text-base font-extrabold tracking-tight">{brand.name || 'Aurora3D'}</div>
            <div className={`text-xs ${theme === 'dark' ? 'text-[#77849F]' : 'text-[#69748C]'}`}>
              Live Navbar Logo Preview
            </div>
          </div>
        </div>

        {/* Upload Custom Image Logo */}
        <div className="space-y-2">
          <label className="text-xs font-semibold block">Custom Logo Image (PNG, SVG, JPG, WebP)</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#3478FF] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#2968E8] transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Upload New Logo</span>
            </button>
            {brand.customLogoDataUrl && (
              <button
                type="button"
                onClick={() => onChangeBrand({ ...brand, customLogoDataUrl: null })}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                  theme === 'dark' ? 'border-[#293652] bg-[#18243D]' : 'border-[#E4E9F3] bg-[#EDF2FC]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

        {/* Preset Vector Emblems */}
        <div className="space-y-2">
          <span className="text-xs font-semibold block">Built-In 3D Logo Emblems</span>
          <div className="grid grid-cols-3 gap-3">
            {(['prism', 'orbit', 'cube'] as const).map((variant) => {
              const selected = !brand.customLogoDataUrl && brand.emblemVariant === variant;
              return (
                <button
                  key={variant}
                  type="button"
                  onClick={() =>
                    onChangeBrand({ ...brand, customLogoDataUrl: null, emblemVariant: variant })
                  }
                  className={`p-3 rounded-2xl border flex flex-col items-center gap-2 transition-colors ${
                    selected
                      ? 'border-[#3478FF] bg-[#3478FF]/10'
                      : theme === 'dark'
                        ? 'border-[#293652] bg-[#0D1527] hover:border-[#3478FF]/60'
                        : 'border-[#E4E9F3] bg-[#F8FAFF] hover:border-[#4169F5]/60'
                  }`}
                >
                  <BrandEmblem brand={{ ...brand, customLogoDataUrl: null, emblemVariant: variant }} size={34} />
                  <span className="text-xs font-semibold capitalize flex items-center gap-1">
                    {variant}
                    {selected && <Check className="w-3 h-3 text-[#3478FF]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Brand Name Input */}
        <div className="space-y-2">
          <label htmlFor="brand-name-input" className="text-xs font-semibold block">
            Website Brand Name
          </label>
          <input
            id="brand-name-input"
            type="text"
            value={brand.name}
            onChange={(e) => onChangeBrand({ ...brand, name: e.target.value })}
            placeholder="Aurora3D"
            maxLength={28}
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none ${
              theme === 'dark'
                ? 'bg-[#080D1B] border-[#293652] focus:border-[#3478FF]'
                : 'bg-[#F5F7FC] border-[#E4E9F3] focus:border-[#4169F5]'
            }`}
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() =>
              onChangeBrand({ name: 'Aurora3D', customLogoDataUrl: null, emblemVariant: 'prism' })
            }
            className={`text-xs font-medium hover:underline ${
              theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]'
            }`}
          >
            Reset to Default
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-semibold"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
}
