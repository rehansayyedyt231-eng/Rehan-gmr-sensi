import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  PlusCircle,
  Search,
  Smartphone,
  X,
} from 'lucide-react';
import { normalizeModelString, SMARTPHONE_BRANDS } from '../data/smartphoneDatabase';
import { submitMissingDeviceRequest } from '../services/presetStorage';
import { RAM_OPTIONS, RamOption, SmartphoneModel } from '../types/preset';

interface DeviceDirectoryProps {
  catalog: SmartphoneModel[];
  onLoadModel: (modelName: string, ram: RamOption) => void;
  onCatalogRequestSubmitted: () => void;
}

const INITIAL_VISIBLE = 18;

export function DeviceDirectory({
  catalog,
  onLoadModel,
  onCatalogRequestSubmitted,
}: DeviceDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [ramFilter, setRamFilter] = useState<'ALL' | RamOption>('ALL');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  const [showMissingForm, setShowMissingForm] = useState(false);
  const [missingBrand, setMissingBrand] = useState<string>('Realme');
  const [missingModel, setMissingModel] = useState('');
  const [missingRam, setMissingRam] = useState<RamOption>('8GB');
  const [missingMessage, setMissingMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredModels = useMemo(() => {
    const q = normalizeModelString(searchQuery);
    return catalog.filter((item) => {
      const matchesBrand = brandFilter === 'ALL' || item.brand === brandFilter;
      const matchesRam = ramFilter === 'ALL' || item.ramOptions.includes(ramFilter);
      const matchesQuery =
        !q ||
        item.normalizedModel.includes(q) ||
        item.brand.toLowerCase().includes(q);
      return matchesBrand && matchesRam && matchesQuery;
    });
  }, [catalog, searchQuery, brandFilter, ramFilter]);

  const visibleModels = filteredModels.slice(0, visibleCount);

  const handleResetFilters = () => {
    setSearchQuery('');
    setBrandFilter('ALL');
    setRamFilter('ALL');
    setVisibleCount(INITIAL_VISIBLE);
  };

  const handleMissingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missingModel.trim().length < 2) {
      setMissingMessage('Please enter at least 2 characters for the missing phone model.');
      return;
    }
    setSubmitting(true);
    setMissingMessage(null);
    try {
      const res = await submitMissingDeviceRequest(
        missingBrand,
        missingModel.trim(),
        missingRam
      );
      setMissingMessage(
        res.syncedToCloud
          ? `Submitted "${missingModel.trim()}" (${missingRam}) for future database updates!`
          : `Saved "${missingModel.trim()}" (${missingRam}) to your device request queue!`
      );
      setMissingModel('');
      onCatalogRequestSubmitted();
    } catch (err) {
      setMissingMessage(
        err instanceof Error ? err.message : 'Could not submit missing device.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="directory"
      className="relative py-14 lg:py-16 border-b border-indigo-500/20 bg-[#050816]"
    >
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-wide silver-text-gradient">
              All Brands &amp; All Models Database
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Search {catalog.length} models across Apple iPhone, Realme, Vivo, Nothing, POCO,
              Samsung, Redmi, Xiaomi, OPPO, OnePlus, iQOO, Motorola, Infinix, Tecno, Google
              Pixel, Huawei, Honor, Nokia, ASUS, Sony, Lava, itel, and more. Submit any
              missing model below for future catalog updates.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono tabular-nums text-cyan-300">
              {filteredModels.length} matches
            </span>
            <button
              type="button"
              onClick={() => setShowMissingForm((prev) => !prev)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#091026] hover:bg-violet-600/25 border border-cyan-400/35 text-xs font-semibold text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{showMissingForm ? 'Hide Request Form' : 'Submit Missing Device'}</span>
            </button>
          </div>
        </div>

        {/* Missing Device Submission Drawer */}
        {showMissingForm && (
          <form
            onSubmit={handleMissingSubmit}
            className="relative glass-card rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-white">
                Submit a Missing Smartphone Model
              </h3>
              <p className="text-xs text-slate-300">
                Help expand the catalog. Meanwhile, your phone still gets the exact Brazilian
                Sensitivity preset based on its RAM in the generator above.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                aria-label="Phone brand"
                value={missingBrand}
                onChange={(e) => setMissingBrand(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm text-slate-100"
              >
                {SMARTPHONE_BRANDS.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                maxLength={80}
                value={missingModel}
                onChange={(e) => setMissingModel(e.target.value)}
                placeholder="Exact model name (e.g. POCO X7 Pro)"
                className="sm:col-span-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />

              <select
                aria-label="Phone RAM"
                value={missingRam}
                onChange={(e) => setMissingRam(e.target.value as RamOption)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm font-mono text-slate-100"
              >
                {RAM_OPTIONS.map((ram) => (
                  <option key={ram} value={ram}>
                    {ram}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold glow-purple-btn cursor-pointer whitespace-nowrap shrink-0"
              >
                {submitting ? 'Submitting...' : 'Submit Missing Phone'}
              </button>

              {missingMessage && (
                <p className="text-xs text-cyan-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{missingMessage}</span>
                </p>
              )}
            </div>
          </form>
        )}

        {/* Search & RAM Filter Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(INITIAL_VISIBLE);
              }}
              placeholder="Search exact phone model (e.g. Samsung Galaxy S24 Ultra)..."
              aria-label="Search worldwide smartphone database"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-[#091026] border border-indigo-400/25 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 transition-colors"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-indigo-950/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter models by RAM"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
          >
            <button
              type="button"
              onClick={() => {
                setRamFilter('ALL');
                setVisibleCount(INITIAL_VISIBLE);
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                ramFilter === 'ALL'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                  : 'bg-[#091026] border border-indigo-400/20 text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              All RAM
            </button>
            {RAM_OPTIONS.map((ram) => (
              <button
                key={ram}
                type="button"
                onClick={() => {
                  setRamFilter(ram);
                  setVisibleCount(INITIAL_VISIBLE);
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  ramFilter === ram
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                    : 'bg-[#091026] border border-indigo-400/20 text-slate-300 hover:border-cyan-400/50 hover:text-white'
                }`}
              >
                {ram}
              </button>
            ))}
          </div>
        </div>

        {/* Brand Filter Bar */}
        <div
          role="group"
          aria-label="Filter smartphones by brand"
          className="flex items-center gap-1.5 overflow-x-auto pb-2"
        >
          <button
            type="button"
            onClick={() => {
              setBrandFilter('ALL');
              setVisibleCount(INITIAL_VISIBLE);
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              brandFilter === 'ALL'
                ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                : 'bg-[#091026] border border-indigo-400/20 text-slate-300 hover:border-cyan-400/50 hover:text-white'
            }`}
          >
            All Brands
          </button>
          {SMARTPHONE_BRANDS.map((brand) => (
            <button
              key={brand}
              type="button"
              onClick={() => {
                setBrandFilter(brand);
                setVisibleCount(INITIAL_VISIBLE);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                brandFilter === brand
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                  : 'bg-[#091026] border border-indigo-400/20 text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              {brand}
            </button>
          ))}
        </div>

        {/* Catalog Grid or Missing Model Empty State */}
        {filteredModels.length === 0 ? (
          <div className="relative glass-card rounded-2xl p-8 sm:p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-violet-600/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 mx-auto">
              <Smartphone className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="font-display text-2xl font-bold text-white">
                Phone Model Not Found in Catalog
              </h3>
              <p className="text-sm text-slate-300">
                No catalog entry matches{' '}
                {searchQuery.trim() ? `"${searchQuery.trim()}"` : 'your current filter'}.
                Submit it as a missing device or load it directly with your RAM tier.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#091026] hover:bg-indigo-950/70 border border-indigo-400/30 text-sm font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                Reset Search &amp; Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setMissingModel(searchQuery.trim());
                  setShowMissingForm(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl text-white text-sm font-semibold glow-purple-btn cursor-pointer whitespace-nowrap shrink-0"
              >
                Submit Missing Device
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleModels.map((item) => {
                const defaultRam = item.ramOptions[0] ?? '8GB';
                return (
                  <div
                    key={item.id}
                    className="relative glass-card rounded-2xl hover:border-cyan-400/45 transition-colors p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs text-cyan-300 font-semibold">
                          {item.brand}
                        </span>
                        <h3 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                          {item.model}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLoadModel(item.model, defaultRam)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600 border border-cyan-400/35 text-cyan-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Load</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-indigo-400/15">
                      <span className="text-xs text-slate-400 mr-1">RAM Variants:</span>
                      {item.ramOptions.map((ram) => (
                        <button
                          key={ram}
                          type="button"
                          onClick={() => onLoadModel(item.model, ram)}
                          className="min-h-[30px] px-2.5 py-1 rounded-md bg-[#050918]/80 hover:bg-violet-600/30 border border-indigo-400/25 hover:border-cyan-400/50 text-xs font-mono tabular-nums text-slate-200 cursor-pointer transition-colors"
                        >
                          {ram}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleCount < filteredModels.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 24)}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#091026] hover:bg-violet-600/25 border border-cyan-400/35 text-sm font-semibold text-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Show More Models ({filteredModels.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
