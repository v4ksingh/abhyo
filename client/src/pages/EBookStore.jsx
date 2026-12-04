import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen, ArrowRight, ChevronLeft, ChevronRight, Search, Star, Globe,
  Download, Eye, FileText, ShoppingBag, Zap, BookMarked, Sparkles,
  CheckCircle2, X, ShieldCheck, Layers, Filter, Award, Gift,
  RotateCcw, SlidersHorizontal, Lock, Unlock, Compass, GraduationCap
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/api';
import useAuthStore from '../store/authStore';
import { getImageUrl } from '../lib/imageUrl';
import usePageMeta from '../hooks/usePageMeta';

const CATEGORY_ICON_MAP = {
  General: BookOpen,
  Mathematics: Layers,
  Science: Sparkles,
  English: FileText,
  History: BookMarked,
  Geography: Globe,
  'Current Affairs': Zap,
  Aptitude: Compass,
  Reasoning: Sparkles,
  Computer: Layers,
  GK: Globe,
  Economics: Award,
  Polity: ShieldCheck,
  SSC: Award,
  UPSC: ShieldCheck,
  Banking: ShoppingBag,
  Railway: Compass,
  Defence: ShieldCheck,
  Teaching: GraduationCap,
  Other: BookOpen,
};

const COVER_ACCENTS = [
  'from-indigo-50 via-blue-50 to-violet-50',
  'from-emerald-50 via-teal-50 to-cyan-50',
  'from-amber-50 via-orange-50 to-rose-50',
  'from-violet-50 via-purple-50 to-indigo-50',
];

function getCoverAccent(category) {
  if (!category) return COVER_ACCENTS[0];
  const hash = Array.from(category).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return COVER_ACCENTS[hash % COVER_ACCENTS.length];
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function EBookStorePage() {
  usePageMeta({
    title: 'eBooks Store 2026 – Digital Study Material, Notes & Guides | Abhyo',
    description: 'Download curated exam eBooks, solved previous year papers, and quick-revision PDF guides for SSC, UPSC, Banking, Railway, and State PSC exams on Abhyo.',
    canonical: '/ebooks',
  });

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useAuthStore();

  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catsLoading, setCatsLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [activeCategoryName, setActiveCategoryName] = useState(() => searchParams.get('category') || 'All');
  const [accessFilter, setAccessFilter] = useState('all'); // 'all' | 'free' | 'plan' | 'paid'
  const [sortBy, setSortBy] = useState('featured'); // 'featured' | 'newest' | 'popular' | 'price_asc' | 'price_desc'
  const [page, setPage] = useState(1);
  const [downloadingId, setDownloadingId] = useState(null);

  const LIMIT = 12;

  // Fetch active categories from backend
  useEffect(() => {
    api.get('/categories/public')
      .then((res) => {
        const dbCats = (res.data?.data || []).filter((c) => c.isActive !== false && !c.parentId);
        setCategories(dbCats);
      })
      .catch(() => setCategories([]))
      .finally(() => setCatsLoading(false));
  }, []);

  // Sync URL ?category= changes cleanly
  useEffect(() => {
    const urlCat = searchParams.get('category');
    if (urlCat) {
      setActiveCategoryName(urlCat);
      setPage(1);
    }
  }, [searchParams]);

  const fetchBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: LIMIT, sort: sortBy };
      if (search.trim()) params.search = search.trim();
      if (activeCategoryName && activeCategoryName !== 'All') {
        params.category = activeCategoryName;
      }
      if (accessFilter !== 'all') {
        params.accessType = accessFilter;
      }
      const res = await api.get('/ebooks/public', { params });
      setBooks(res.data?.data || []);
      setTotal(res.data?.total ?? (res.data?.data?.length || 0));
    } catch {
      setBooks([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [search, activeCategoryName, accessFilter, sortBy, page]);

  useEffect(() => {
    const t = setTimeout(fetchBooks, 250);
    return () => clearTimeout(t);
  }, [fetchBooks]);

  // Client-side resilience fallback in case backend cache/filter lags
  const displayedBooks = useMemo(() => {
    let list = [...books];
    if (accessFilter === 'free') {
      list = list.filter((b) => b.isFree || b.accessType === 'free');
    } else if (accessFilter === 'plan') {
      list = list.filter((b) => b.accessType === 'plan');
    } else if (accessFilter === 'paid') {
      list = list.filter((b) => !b.isFree && b.accessType === 'paid');
    }
    return list;
  }, [books, accessFilter]);

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const selectedParentCat = useMemo(() => {
    if (!activeCategoryName || activeCategoryName === 'All') return null;
    const targetLower = activeCategoryName.toLowerCase();
    return (
      categories.find(
        (c) =>
          c.name?.toLowerCase() === targetLower ||
          (Array.isArray(c.subCategories) &&
            c.subCategories.some((s) => s.isActive !== false && s.name?.toLowerCase() === targetLower))
      ) || null
    );
  }, [categories, activeCategoryName]);
  const activeSubCategories = useMemo(
    () => (selectedParentCat?.subCategories || []).filter((s) => s.isActive !== false),
    [selectedParentCat]
  );
  const hasActiveFilters =
    activeCategoryName !== 'All' || accessFilter !== 'all' || sortBy !== 'featured' || search.trim() !== '';

  const handleResetFilters = () => {
    setActiveCategoryName('All');
    setAccessFilter('all');
    setSortBy('featured');
    setSearch('');
    setPage(1);
  };

  const scrollToCatalog = () => {
    document.getElementById('ebooks-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDirectDownload = async (e, book) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (downloadingId) return;
    setDownloadingId(book.id);
    const toastId = toast.loading('Preparing PDF download...');
    try {
      const res = await api.get(`/ebooks/download/${book.id}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      const safeName = (book.title || 'Abhyo-eBook').replace(/[^a-zA-Z0-9_\-. ]/g, '_');
      link.download = `${safeName}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Download started!', { id: toastId });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Unable to download right now.', { id: toastId });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      className="min-h-screen text-slate-900"
      style={{
        fontFamily: "'Outfit', 'Inter', system-ui, sans-serif",
        background: 'linear-gradient(160deg, #f8faff 0%, #eef2ff 55%, #f0fdf4 100%)',
      }}
    >
      {/* ── Editorial Cosmic Hero Section ──────────────────────────────── */}
      <section
        className="relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 45%, #24243e 100%)' }}
      >
        {/* Ambient spotlights & grid */}
        <div
          className="absolute -top-20 -left-20 w-80 h-80 rounded-full opacity-25 blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, #818cf8, transparent 70%)' }}
        />
        <div
          className="absolute top-6 right-0 w-72 h-72 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, #10b981, transparent 70%)' }}
        />
        <div
          className="absolute inset-0 opacity-5 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-10 sm:pt-28 sm:pb-12 flex flex-col lg:flex-row items-center gap-8 lg:gap-12">
          {/* Left Content */}
          <div className="lg:w-3/5 text-center lg:text-left space-y-4">
            <span
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide"
              style={{
                background: 'rgba(99,102,241,0.22)',
                border: '1px solid rgba(165,180,252,0.45)',
                color: '#e0e7ff',
                backdropFilter: 'blur(8px)',
              }}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 motion-safe:animate-pulse" aria-hidden="true" />
              <BookMarked size={13} aria-hidden="true" className="text-indigo-200" />
              <span>Abhyo Digital Study Library • Instant PDF Access</span>
            </span>

            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.12]">
                SMART REVISION GUIDES &amp;{' '}
                <span
                  className="block sm:inline"
                  style={{
                    background: 'linear-gradient(90deg, #a5f3fc 0%, #c7d2fe 50%, #6ee7b7 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  EXAM EBOOKS
                </span>
              </h1>
            </div>

            <p className="text-indigo-200/90 text-sm sm:text-base leading-relaxed max-w-xl mx-auto lg:mx-0">
              High-yield PDF notes, solved previous year papers, formula handbooks, and topic-wise guides curated for SSC, UPSC, Banking, Railway, and State exams.
            </p>

            {/* Integrated Search Bar */}
            <div className="max-w-xl mx-auto lg:mx-0 pt-1">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 rounded-2xl bg-white/95 shadow-xl shadow-indigo-950/30 border border-indigo-200/40">
                <label htmlFor="ebook-hero-search" className="sr-only">
                  Search eBooks by title, author, or exam topic
                </label>
                <div className="flex items-center flex-1 px-3 py-1.5">
                  <Search size={18} aria-hidden="true" className="text-indigo-600 shrink-0" />
                  <input
                    id="ebook-hero-search"
                    type="text"
                    placeholder="Search eBooks, authors, or exam topics..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-3 py-1.5 text-sm text-slate-900 placeholder-slate-500 bg-transparent focus:outline-none font-medium"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setPage(1);
                      }}
                      aria-label="Clear search query"
                      className="p-1.5 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl font-bold text-xs sm:text-sm text-white cursor-pointer transition-all duration-200 hover:brightness-110 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-emerald-400 motion-reduce:transition-none"
                  style={{
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    boxShadow: '0 4px 14px rgba(16,185,129,0.35)',
                  }}
                >
                  <span>Browse Library</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Trust Metrics & Plan CTA */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-2">
              {[
                { icon: BookOpen, label: 'Books Available', val: total || books.length, accent: '#a5f3fc' },
                { icon: Download, label: 'Instant Delivery', val: 'PDF Format', accent: '#6ee7b7' },
                { icon: ShieldCheck, label: 'Verified Notes', val: 'Exam Latest', accent: '#fcd34d' },
              ].map((stat) => {
                const StatIcon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/15 bg-white/10 backdrop-blur-md"
                  >
                    <StatIcon size={14} aria-hidden="true" style={{ color: stat.accent }} />
                    <span className="text-xs font-bold text-white tabular-nums">{stat.val}</span>
                    <span className="text-[11px] font-medium text-indigo-200">{stat.label}</span>
                  </div>
                );
              })}

              <Link
                to="/plans"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-xl text-xs font-bold text-indigo-100 hover:text-white bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-300/35 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white"
              >
                <Zap size={13} aria-hidden="true" className="text-amber-300" />
                <span>Unlock All With Plan</span>
              </Link>
            </div>
          </div>

          {/* Right Visual Showcase — Abhyo native eBook illustration */}
          <div className="lg:w-2/5 flex justify-center w-full">
            <div className="relative w-full max-w-[300px] sm:max-w-[340px]">
              <div
                className="absolute -inset-3 rounded-3xl blur-2xl opacity-45 pointer-events-none"
                style={{ background: 'linear-gradient(135deg, #6366f1, #10b981)' }}
              />
              <div className="relative rounded-3xl p-4 pb-0 border border-white/15 bg-white/10 backdrop-blur-xl shadow-2xl overflow-hidden">
                <img
                  src="/hero_ebook.png"
                  alt="Student reading competitive exam eBooks on a tablet"
                  className="w-full h-auto object-contain relative z-10 mx-auto"
                />

                {/* Floating editorial pill top-left */}
                <div className="absolute top-4 left-4 z-20 flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/95 shadow-lg border border-indigo-100">
                  <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Download size={14} aria-hidden="true" />
                  </div>
                  <div className="leading-tight">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Format</p>
                    <p className="text-xs font-extrabold text-slate-900">Instant PDF</p>
                  </div>
                </div>

                {/* Floating editorial pill bottom-right */}
                <div className="hidden sm:flex absolute bottom-4 right-4 z-20 items-center gap-2 px-3 py-2 rounded-2xl bg-white/95 shadow-lg border border-indigo-100">
                  <div className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={14} aria-hidden="true" />
                  </div>
                  <div className="leading-tight">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Access</p>
                    <p className="text-xs font-extrabold text-slate-900">Lifetime Access</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Sticky Frosted Filter Bar ──────────────────────────────────── */}
      <div
        className="sticky top-[80px] sm:top-[96px] z-30 shadow-sm border-b border-indigo-100/80"
        style={{ background: 'rgba(255, 255, 255, 0.94)', backdropFilter: 'blur(16px)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 space-y-2.5">
          {/* Primary Row: Categories */}
          <div
            className="flex items-center gap-2 overflow-x-auto pb-0.5"
            style={{ scrollbarWidth: 'none' }}
            role="tablist"
            aria-label="Filter eBooks by category"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCategoryName === 'All'}
              onClick={() => {
                setActiveCategoryName('All');
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transition-none"
              style={{
                background:
                  activeCategoryName === 'All'
                    ? 'linear-gradient(135deg, #4f46e5, #7c3aed)'
                    : '#f1f5f9',
                color: activeCategoryName === 'All' ? '#ffffff' : '#334155',
                boxShadow:
                  activeCategoryName === 'All' ? '0 4px 12px rgba(79,70,229,0.28)' : 'none',
              }}
            >
              <Filter size={12} aria-hidden="true" />
              <span>All eBooks</span>
            </button>

            {catsLoading ? (
              <div className="flex gap-2" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-9 w-24 rounded-xl bg-slate-200 animate-pulse shrink-0" />
                ))}
              </div>
            ) : (
              categories.map((cat) => {
                const isActive =
                  activeCategoryName.toLowerCase() === cat.name.toLowerCase() ||
                  selectedParentCat?.id === cat.id;
                const CatIcon = CATEGORY_ICON_MAP[cat.name] || BookOpen;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveCategoryName(cat.name);
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transition-none"
                    style={{
                      background: isActive
                        ? 'linear-gradient(135deg, #4f46e5, #7c3aed)'
                        : '#f1f5f9',
                      color: isActive ? '#ffffff' : '#334155',
                      boxShadow: isActive ? '0 4px 12px rgba(79,70,229,0.28)' : 'none',
                    }}
                  >
                    {cat.image ? (
                      <img
                        src={getImageUrl(cat.image)}
                        alt=""
                        aria-hidden="true"
                        className="w-3.5 h-3.5 rounded-sm object-contain"
                      />
                    ) : (
                      <CatIcon size={12} aria-hidden="true" />
                    )}
                    <span>{cat.name}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Optional Subcategories Row when selected Admin category has active subcategories */}
          {activeSubCategories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'none' }}>
              <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap mr-1">
                {selectedParentCat.name}:
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveCategoryName(selectedParentCat.name);
                  setPage(1);
                }}
                className={`px-3 py-1 min-h-[30px] rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  activeCategoryName.toLowerCase() === selectedParentCat.name.toLowerCase()
                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                All {selectedParentCat.name}
              </button>
              {activeSubCategories.map((sub) => {
                const subActive = activeCategoryName.toLowerCase() === sub.name.toLowerCase();
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setActiveCategoryName(sub.name);
                      setPage(1);
                    }}
                    className={`px-3 py-1 min-h-[30px] rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      subActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Secondary Row: Access Type Pills + Sort + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { val: 'all', label: 'All Access', icon: Layers },
                { val: 'free', label: 'Free PDFs', icon: Gift },
                { val: 'plan', label: 'Included in Plan', icon: Zap },
                { val: 'paid', label: 'Buy Individually', icon: ShoppingBag },
              ].map((opt) => {
                const OptIcon = opt.icon;
                const active = accessFilter === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => {
                      setAccessFilter(opt.val);
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transition-none"
                    style={{
                      background: active ? '#1e293b' : '#f1f5f9',
                      color: active ? '#ffffff' : '#475569',
                    }}
                  >
                    <OptIcon size={12} aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200/80">
                <SlidersHorizontal size={12} aria-hidden="true" className="text-slate-600 shrink-0" />
                <label htmlFor="ebook-sort-select" className="sr-only">
                  Sort eBooks by
                </label>
                <select
                  id="ebook-sort-select"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="featured">Featured First</option>
                  <option value="newest">Newest Added</option>
                  <option value="popular">Most Popular</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Catalog Grid ──────────────────────────────────────────── */}
      <main id="ebooks-catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Catalog Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {activeCategoryName === 'All' ? 'Digital eBook Collection' : `${activeCategoryName} eBooks`}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5" role="status" aria-live="polite">
              {loading
                ? 'Loading digital library...'
                : `${displayedBooks.length} of ${total} study eBook${total === 1 ? '' : 's'} ready for download`}
            </p>
          </div>
        </div>

        {/* Grid / Loading / Empty State */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="rounded-3xl border border-slate-200/80 bg-white/80 overflow-hidden animate-pulse flex flex-col"
              >
                <div className="h-52 bg-slate-100" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-5 bg-slate-200 rounded w-5/6" />
                  <div className="h-4 bg-slate-100 rounded w-2/3" />
                  <div className="h-10 bg-slate-200 rounded-xl mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedBooks.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {displayedBooks.map((book) => (
              <EBookCard
                key={book.id}
                book={book}
                isAuthenticated={isAuthenticated}
                downloading={downloadingId === book.id}
                onDownload={handleDirectDownload}
                onOpen={() => navigate(`/ebooks/${book.slug}`)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 px-6 bg-white/85 backdrop-blur-md rounded-3xl border border-indigo-100 shadow-sm max-w-xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
              <Search size={28} aria-hidden="true" />
            </div>
            <h3 className="text-xl font-black text-slate-900 mb-2">No matching eBooks found</h3>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {search
                ? `We couldn't find any books matching "${search}". Try a broader term or reset filters.`
                : 'No eBooks match the selected category or access filter yet.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Show All eBooks</span>
              </button>
            )}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav
            aria-label="eBooks pagination"
            className="mt-10 pt-6 border-t border-indigo-100 flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <p className="text-xs font-semibold text-slate-600 tabular-nums">
              Showing {(page - 1) * LIMIT + 1}–{Math.min(page * LIMIT, total)} of {total} eBooks
            </p>
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  scrollToCatalog();
                }}
                className="inline-flex items-center gap-1 px-4 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <ChevronLeft size={14} aria-hidden="true" />
                <span>Previous</span>
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((num) => totalPages <= 7 || num === 1 || num === totalPages || Math.abs(num - page) <= 1)
                .map((num, idx, arr) => {
                  const prevNum = arr[idx - 1];
                  const ellipsis = prevNum && num - prevNum > 1;
                  const active = page === num;
                  return (
                    <React.Fragment key={num}>
                      {ellipsis && (
                        <span className="px-1.5 text-xs font-bold text-slate-400" aria-hidden="true">
                          ...
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPage(num);
                          scrollToCatalog();
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`min-w-[40px] h-[40px] px-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          active
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                            : 'bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700'
                        }`}
                      >
                        {num}
                      </button>
                    </React.Fragment>
                  );
                })}

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  scrollToCatalog();
                }}
                className="inline-flex items-center gap-1 px-4 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span>Next</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </nav>
        )}

        {/* ── 3-Step Value Conversion Strip ──────────────────────────── */}
        <section aria-label="Digital library benefits" className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: FileText,
              title: 'Exam-Pattern Curated',
              desc: 'Focused chapter notes, shortcut sheets, and solved PYQs updated for the latest syllabus.',
              color: 'bg-indigo-100 text-indigo-700',
            },
            {
              icon: Download,
              title: 'Instant PDF Access',
              desc: 'Download immediately to your phone, tablet, or laptop and revise anytime offline.',
              color: 'bg-emerald-100 text-emerald-700',
            },
            {
              icon: ShieldCheck,
              title: 'Included With Plans',
              desc: 'Access the entire eBook library along with full-length mock test series under one plan.',
              color: 'bg-violet-100 text-violet-700',
            },
          ].map((item) => {
            const ItemIcon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white/85 backdrop-blur-md border border-indigo-100 rounded-2xl p-5 flex items-start gap-4 shadow-sm"
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                  <ItemIcon size={20} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </section>

        {/* ── Bottom Conversion CTA Banner ───────────────────────────── */}
        <section className="mt-10 pb-8">
          <div
            className="rounded-3xl p-8 sm:p-12 text-center relative overflow-hidden shadow-xl"
            style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 60%, #0c4a6e 100%)' }}
          >
            <div
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{ backgroundImage: 'radial-gradient(circle at 75% 40%, #818cf8 0%, transparent 60%)' }}
            />
            <div className="relative z-10 max-w-2xl mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-indigo-100 text-xs font-bold mb-4">
                <Sparkles size={13} aria-hidden="true" className="text-amber-300" />
                <span>All-in-One Exam Prep Pass</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white mb-3">
                Prepare Smarter, Score Higher
              </h2>
              <p className="text-indigo-200 text-sm sm:text-base mb-7 leading-relaxed">
                Get unlimited access to premium study eBooks, full-length mock test series, and detailed AI analytics in one subscription.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/plans"
                  className="inline-flex items-center gap-2 px-7 py-3.5 min-h-[44px] rounded-2xl font-extrabold text-sm text-white cursor-pointer transition-all duration-200 hover:brightness-110 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
                  style={{
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    boxShadow: '0 6px 20px rgba(16,185,129,0.4)',
                  }}
                >
                  <span>Explore Subscription Plans</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  to="/exam-series"
                  className="inline-flex items-center gap-2 px-6 py-3.5 min-h-[44px] rounded-2xl font-bold text-sm text-white border border-white/30 hover:bg-white/15 cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Layers size={15} aria-hidden="true" />
                  <span>Browse Test Series</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function EBookCard({ book, isAuthenticated, downloading, onDownload, onOpen }) {
  const coverUrl = book.coverImage ? getImageUrl(book.coverImage) : null;
  const isFreeAccess = book.isFree || book.accessType === 'free';
  const isPlan = book.accessType === 'plan';
  const mrpNum = Number(book.mrp) || 0;
  const priceNum = Number(book.price) || 0;
  const discountPct = !isFreeAccess && mrpNum > priceNum && mrpNum > 0
    ? Math.round(((mrpNum - priceNum) / mrpNum) * 100)
    : 0;
  const fileSize = formatFileSize(book.fileSize);
  const CatIcon = CATEGORY_ICON_MAP[book.category] || BookOpen;
  const coverGradient = getCoverAccent(book.category);

  return (
    <article
      onClick={onOpen}
      className="group bg-white border border-slate-200/90 hover:border-indigo-400 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl hover:shadow-indigo-500/10 hover:-translate-y-1 transition-all duration-200 flex flex-col cursor-pointer motion-reduce:transition-none motion-reduce:transform-none"
    >
      {/* ── Book Cover Stage ──────────────────────────────────────── */}
      <div className={`relative px-5 pt-6 pb-5 bg-gradient-to-br ${coverGradient} border-b border-slate-100 flex items-center justify-center`}>
        {/* Access Type Badge (top-right) */}
        <span
          className={`absolute top-3.5 right-3.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shadow-2xs ${
            isFreeAccess
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              : isPlan
                ? 'bg-violet-100 text-violet-800 border border-violet-200'
                : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
          }`}
        >
          {isFreeAccess ? <Unlock size={11} aria-hidden="true" /> : isPlan ? <Zap size={11} aria-hidden="true" /> : <Lock size={11} aria-hidden="true" />}
          <span>{isFreeAccess ? 'Free PDF' : isPlan ? 'Plan Access' : 'Premium'}</span>
        </span>

        {/* Featured or Discount Badge (top-left) */}
        {book.isFeatured ? (
          <span className="absolute top-3.5 left-3.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-400 text-slate-950 shadow-sm whitespace-nowrap">
            <Star size={10} aria-hidden="true" className="fill-slate-950" />
            <span>Featured</span>
          </span>
        ) : discountPct > 0 ? (
          <span className="absolute top-3.5 left-3.5 inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white shadow-sm whitespace-nowrap">
            {discountPct}% OFF
          </span>
        ) : null}

        {/* 3D Framed Cover */}
        <div className="relative mt-4 w-28 h-36 sm:w-32 sm:h-40 rounded-r-xl rounded-l-md overflow-hidden bg-white border border-slate-200/80 shadow-[8px_12px_24px_-6px_rgba(30,27,75,0.22)] group-hover:-translate-y-0.5 transition-transform duration-200 motion-reduce:transition-none">
          {/* Subtle spine highlight */}
          <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/15 to-transparent z-10 pointer-events-none" />
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={`${book.title} cover`}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-indigo-600 to-violet-700 text-white">
              <CatIcon size={28} aria-hidden="true" className="mb-2 opacity-90" />
              <span className="text-[11px] font-bold leading-tight line-clamp-3">{book.title}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Content Body ──────────────────────────────────────────── */}
      <div className="p-5 flex-1 flex flex-col">
        {/* Category + Specs Chips */}
        <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
          {book.category && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 text-[11px] font-bold whitespace-nowrap">
              <CatIcon size={10} aria-hidden="true" />
              <span>{book.category}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold whitespace-nowrap">
            <Globe size={10} aria-hidden="true" />
            <span>{book.language || 'English'}</span>
          </span>
          {book.totalPages > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold whitespace-nowrap tabular-nums">
              <FileText size={10} aria-hidden="true" />
              <span>{book.totalPages}p</span>
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-base font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-indigo-700 transition-colors">
          <Link
            to={`/ebooks/${book.slug}`}
            onClick={(e) => e.stopPropagation()}
            className="focus:outline-none focus-visible:underline"
          >
            {book.title}
          </Link>
        </h3>

        {/* Author */}
        {book.author && (
          <p className="text-xs font-semibold text-slate-600 mt-1 truncate">
            by {book.author}
          </p>
        )}

        {/* Description Snippet */}
        {book.description && (
          <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
            {book.description}
          </p>
        )}

        {/* Meta strip: file size / views / downloads */}
        {(fileSize || book.totalViews > 0 || book.totalDownloads > 0) && (
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 mt-3 pt-2.5 border-t border-slate-100 tabular-nums">
            {fileSize && <span>PDF • {fileSize}</span>}
            {book.totalDownloads > 0 && (
              <span className="inline-flex items-center gap-1">
                <Download size={11} aria-hidden="true" />
                {book.totalDownloads.toLocaleString()}
              </span>
            )}
            {book.totalViews > 0 && (
              <span className="inline-flex items-center gap-1 ml-auto">
                <Eye size={11} aria-hidden="true" />
                {book.totalViews.toLocaleString()}
              </span>
            )}
          </div>
        )}

        {/* ── Price & Action Row ─────────────────────────────────── */}
        <div className="mt-auto pt-4 flex items-center justify-between gap-3">
          <div>
            {isFreeAccess ? (
              <span className="text-lg font-black text-emerald-700">FREE</span>
            ) : (
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-lg font-black text-slate-900">
                  ₹{priceNum.toFixed(0)}
                </span>
                {mrpNum > priceNum && (
                  <span className="text-xs font-semibold text-slate-400 line-through">
                    ₹{mrpNum.toFixed(0)}
                  </span>
                )}
              </div>
            )}
          </div>

          {isFreeAccess ? (
            isAuthenticated ? (
              <button
                type="button"
                disabled={downloading}
                onClick={(e) => onDownload(e, book)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer transition-colors shadow-sm focus-visible:ring-2 focus-visible:ring-emerald-500 whitespace-nowrap"
              >
                <Download size={13} aria-hidden="true" />
                <span>{downloading ? 'Saving...' : 'Download'}</span>
              </button>
            ) : (
              <Link
                to={`/ebooks/${book.slug}`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer transition-colors shadow-sm focus-visible:ring-2 focus-visible:ring-emerald-500 whitespace-nowrap"
              >
                <span>Get Free</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            )
          ) : (
            <Link
              to={`/ebooks/${book.slug}`}
              onClick={(e) => e.stopPropagation()}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-white cursor-pointer transition-colors shadow-sm whitespace-nowrap focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isPlan
                  ? 'bg-violet-600 hover:bg-violet-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {isPlan ? <Zap size={13} aria-hidden="true" /> : <ShoppingBag size={13} aria-hidden="true" />}
              <span>{isPlan ? 'View With Plan' : 'View Book'}</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
