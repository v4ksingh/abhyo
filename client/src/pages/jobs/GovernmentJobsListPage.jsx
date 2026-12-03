import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar, Clock, ChevronRight, ChevronLeft, ExternalLink,
  BookOpen, Award, Shield, Zap, Globe, Users, TrendingUp, Filter,
  Search, MapPin, X, RotateCcw, Building
} from 'lucide-react';
import usePageMeta from '../../hooks/usePageMeta';
import { INDIAN_STATES } from '../../constants/indianStates';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const FALLBACK_CATEGORIES = ['All', 'UPSC', 'SSC', 'Banking', 'Railway', 'Defence', 'State PSC', 'Teaching', 'Police', 'Engineering'];

const STATUS_CONFIG = {
  open: { label: 'Apply Open', color: '#10b981', bg: '#d1fae5', dot: '#10b981' },
  closing: { label: 'Closing Soon', color: '#f59e0b', bg: '#fef3c7', dot: '#f59e0b' },
  upcoming: { label: 'Coming Soon', color: '#6366f1', bg: '#eef2ff', dot: '#6366f1' },
  closed: { label: 'Closed', color: '#64748b', bg: '#f1f5f9', dot: '#94a3b8' },
};

const CAT_ICONS = {
  SSC: BookOpen,
  Railway: Zap,
  Banking: Award,
  Defence: Shield,
  UPSC: Building,
  State: Globe,
  'State PSC': Globe,
  Teaching: Users,
  Police: TrendingUp,
  All: Filter,
};

function parseCustomDate(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();

  // Handle DD/MM/YYYY or DD-MM-YYYY
  const dmyRegex = /^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/;
  const match = str.match(dmyRegex);
  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    const d = new Date(year, month - 1, day);
    if (!isNaN(d.getTime())) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
  }

  // Handle YYYY-MM-DD cleanly in local time
  const ymdRegex = /^(\d{4})-(\d{1,2})-(\d{1,2})/;
  const ymdMatch = str.match(ymdRegex);
  if (ymdMatch) {
    const d = new Date(parseInt(ymdMatch[1], 10), parseInt(ymdMatch[2], 10) - 1, parseInt(ymdMatch[3], 10));
    if (!isNaN(d.getTime())) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    parsed.setHours(0, 0, 0, 0);
    return parsed;
  }

  return null;
}

function fmt(dateStr) {
  const d = parseCustomDate(dateStr);
  if (!d) return dateStr || '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getJobStatusInfo(job) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = parseCustomDate(job.applicationStartDate);
  const last = parseCustomDate(job.applicationLastDate);
  const diffDays = last ? Math.ceil((last - today) / 86400000) : null;

  if (start && start > today) {
    return { status: 'upcoming', daysLeft: diffDays !== null ? Math.max(0, diffDays) : null, hasDate: !!last };
  }

  if (last) {
    if (diffDays < 0) {
      return { status: 'closed', daysLeft: 0, hasDate: true };
    }
    if (diffDays <= 7) {
      return { status: 'closing', daysLeft: diffDays, hasDate: true };
    }
    return { status: 'open', daysLeft: diffDays, hasDate: true };
  }

  return { status: 'open', daysLeft: null, hasDate: false };
}

export default function GovernmentJobsListPage() {
  usePageMeta({
    title: 'Latest Government Jobs 2026 – SSC, Railway, Banking, UPSC & State PSC | Abhyo',
    description: 'Latest government job notifications for SSC CGL, UPSC, IBPS, Railway RRB, NDA, State PSC and more. Application dates, vacancies, and official apply links in one place.',
    canonical: '/government-jobs',
  });

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [activeCategory, setActiveCategory] = useState(() => searchParams.get('category') || 'All');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [activeStatus, setActiveStatus] = useState(() => searchParams.get('status') || 'all');
  const [selectedLevel, setSelectedLevel] = useState(() => searchParams.get('level') || 'All');
  const [selectedState, setSelectedState] = useState(() => searchParams.get('state') || '');
  const [sortBy, setSortBy] = useState('latest');

  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [catsLoading, setCatsLoading] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 });
  const [stats, setStats] = useState({ total: 0, open: 0, closing: 0, upcoming: 0, closed: 0, totalVacancies: 0 });

  // Sync URL query param updates (e.g. from footer category clicks)
  useEffect(() => {
    const urlCat = searchParams.get('category');
    const urlLevel = searchParams.get('level');
    const urlState = searchParams.get('state');
    const urlStatus = searchParams.get('status');
    const urlSearch = searchParams.get('search');

    if (urlCat !== null) {
      setActiveCategory(urlCat || 'All');
      setPagination(p => ({ ...p, page: 1 }));
    }
    if (urlLevel !== null) setSelectedLevel(urlLevel || 'All');
    if (urlState !== null) setSelectedState(urlState || '');
    if (urlStatus !== null) setActiveStatus(urlStatus || 'all');
    if (urlSearch !== null) setSearch(urlSearch || '');
  }, [searchParams]);

  // Fetch dynamic categories from /categories/public
  useEffect(() => {
    fetch(`${API_BASE}/categories/public`)
      .then(r => r.json())
      .then(res => {
        const list = Array.isArray(res) ? res : (res.data || []);
        const names = list.filter(c => !c.parentId && c.name).map(c => c.name.trim());
        const merged = ['All', ...names];
        FALLBACK_CATEGORIES.forEach(fc => {
          if (!merged.some(m => m.toLowerCase() === fc.toLowerCase())) {
            merged.push(fc);
          }
        });
        setCategories(names.length ? merged : FALLBACK_CATEGORIES);
      })
      .catch(() => setCategories(FALLBACK_CATEGORIES))
      .finally(() => setCatsLoading(false));
  }, []);

  // Fetch published jobs (10 per page)
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    const params = new URLSearchParams({
      page: pagination.page,
      limit: pagination.limit,
      sortBy,
    });

    if (search.trim()) params.append('search', search.trim());
    if (activeCategory && activeCategory !== 'All') params.append('category', activeCategory);
    if (selectedLevel && selectedLevel !== 'All') params.append('jobLevel', selectedLevel);
    if (selectedState && selectedState !== 'All') params.append('state', selectedState);
    if (activeStatus && activeStatus !== 'all') {
      params.append('deadlineFilter', activeStatus === 'closing' ? 'closing_soon' : activeStatus);
    }

    fetch(`${API_BASE}/government-jobs?${params.toString()}`)
      .then(r => r.json())
      .then(res => {
        if (isMounted && res.success) {
          const list = res.data || [];
          setJobs(list);
          const total = res.pagination?.total ?? res.total ?? list.length;
          const limit = res.pagination?.limit ?? res.limit ?? pagination.limit ?? 10;
          const pages = res.pagination?.totalPages || res.pagination?.pages || res.totalPages || res.pages || Math.ceil(total / limit) || 1;
          setPagination(p => ({ ...p, total, limit, pages }));
          if (res.stats) {
            setStats(res.stats);
          } else {
            const fallback = { total, open: 0, closing: 0, upcoming: 0, closed: 0, totalVacancies: 0 };
            for (const j of list) {
              fallback.totalVacancies += parseInt(j.totalVacancies, 10) || 0;
              const info = getJobStatusInfo(j);
              if (info.status === 'upcoming') fallback.upcoming++;
              else if (info.status === 'closing') fallback.closing++;
              else if (info.status === 'closed') fallback.closed++;
              else fallback.open++;
            }
            setStats(fallback);
          }
        }
      })
      .catch(err => console.error('Failed to load government jobs:', err))
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, [pagination.page, pagination.limit, search, activeCategory, selectedLevel, selectedState, activeStatus, sortBy]);

  const counts = useMemo(() => ({
    total: stats.total || pagination.total || jobs.length,
    open: stats.open,
    closing: stats.closing,
    upcoming: stats.upcoming,
    vacancies: stats.totalVacancies,
  }), [stats, pagination.total, jobs.length]);

  const hasActiveFilters = activeCategory !== 'All' || activeStatus !== 'all' || selectedLevel !== 'All' || !!selectedState || !!search.trim();

  const handleResetFilters = () => {
    setActiveCategory('All');
    setActiveStatus('all');
    setSelectedLevel('All');
    setSelectedState('');
    setSearch('');
    setSortBy('latest');
    setPagination(p => ({ ...p, page: 1 }));
  };

  const scrollToJobs = () => {
    document.getElementById('jobs-grid')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", minHeight: '100vh', background: 'linear-gradient(160deg, #f8faff 0%, #eef2ff 50%, #f0fdf4 100%)' }}>

      {/* ── Hero Banner ── */}
      <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 45%, #24243e 100%)' }}>

        {/* Decorative blobs */}
        <div className="absolute -top-16 -left-16 w-72 h-72 rounded-full opacity-20 blur-3xl pointer-events-none" style={{ background: 'radial-gradient(circle, #818cf8, transparent 70%)' }} />
        <div className="absolute top-0 right-0 w-64 h-64 rounded-full opacity-15 blur-3xl pointer-events-none" style={{ background: 'radial-gradient(circle, #06b6d4, transparent 70%)' }} />

        {/* Grid pattern overlay */}
        <div className="absolute inset-0 opacity-5 pointer-events-none" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

        <div className="relative max-w-7xl mx-auto px-4 pt-24 pb-8 sm:pt-28 sm:pb-12 flex flex-col lg:flex-row items-center gap-8">

          {/* ── LEFT: Text Content ── */}
          <div className="lg:w-1/2 text-center lg:text-left space-y-3">

            {/* Badge */}
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold"
              style={{ background: 'rgba(99,102,241,0.25)', border: '1px solid rgba(165,180,252,0.5)', color: '#c7d2fe', backdropFilter: 'blur(8px)' }}>
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              Live Govt Notifications 2026
            </span>

            {/* Headline */}
            <div>
              <h1 className="text-2xl sm:text-4xl font-bold leading-tight tracking-tight" style={{ color: '#fff' }}>
                PREPARE TODAY
              </h1>
              <h2 className="text-2xl sm:text-4xl font-bold leading-tight tracking-tight" style={{ background: 'linear-gradient(90deg, #a5f3fc 0%, #818cf8 50%, #f472b6 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                ACHIEVE TOMORROW
              </h2>
            </div>

            {/* Sub-heading */}
            <p className="text-indigo-300 text-xs sm:text-sm leading-relaxed max-w-md mx-auto lg:mx-0">
              SSC · Railway · Banking · Defence · State PSC — all latest Central &amp; State govt notifications in one place. Never miss an exam! 🎯
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-wrap gap-3 justify-center lg:justify-start pt-2">
              <button
                type="button"
                onClick={scrollToJobs}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-bold text-xs text-white transition-all duration-200 hover:scale-105 cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 4px 16px rgba(16,185,129,0.35)' }}>
                🏛️ Latest Govt Recruitments
              </button>
              <Link to="/register"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-semibold text-xs text-white transition-all duration-200 hover:scale-105 hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', boxShadow: '0 4px 16px rgba(99,102,241,0.45)' }}>
                🚀 Start Free Preparation
              </Link>
              <Link to="/exam-series"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-semibold text-xs transition-all duration-200 hover:scale-105"
                style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(165,180,252,0.4)', color: '#e0e7ff', backdropFilter: 'blur(8px)' }}>
                📚 Explore Mock Tests
              </Link>
            </div>

            {/* Stat Pills */}
            <div className="flex flex-wrap gap-3 justify-center lg:justify-start pt-1">
              {[
                { label: 'Total Jobs', val: counts.total, color: '#a5f3fc', bg: 'rgba(165,243,252,0.1)' },
                { label: 'Apply Open', val: counts.open, color: '#6ee7b7', bg: 'rgba(110,231,183,0.1)' },
                { label: 'Closing Soon', val: counts.closing, color: '#fcd34d', bg: 'rgba(252,211,77,0.1)' },
                {
                  label: counts.vacancies > 0 ? 'Vacancies' : 'Coming Soon',
                  val: counts.vacancies > 0 ? counts.vacancies.toLocaleString('en-IN') : counts.upcoming,
                  color: '#c4b5fd',
                  bg: 'rgba(196,181,253,0.1)'
                },
              ].map(s => (
                <div key={s.label} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
                  style={{ background: s.bg, border: `1px solid ${s.color}30` }}>
                  <span className="text-base font-bold" style={{ color: s.color }}>{s.val}</span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-300">{s.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── RIGHT: Illustration ── */}
          <div className="lg:w-1/2 flex justify-center w-full">
            <div className="relative w-full max-w-xs">
              <div className="absolute inset-0 rounded-3xl blur-2xl opacity-40" style={{ background: 'linear-gradient(135deg, #6366f1, #06b6d4)' }} />
              <img
                src="/abhyo-hero.png"
                onError={e => { e.target.style.display = 'none'; }}
                alt="Abhyo AI Exam & Government Job Preparation"
                className="relative w-full rounded-3xl shadow-2xl border border-white/10"
                style={{ background: 'rgba(255,255,255,0.03)' }}
              />
            </div>
          </div>

        </div>
      </div>

      {/* ── Filters ── */}
      <div className="sticky top-[80px] sm:top-[96px] z-30 shadow-sm" style={{ background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(16px)', borderBottom: '1px solid #e8edf8' }}>
        <div className="max-w-7xl mx-auto px-4 py-3 space-y-2.5">
          {/* Primary Row: Category & Status Tabs (Matching UpcomingExams style) */}
          <div className="flex items-center gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
            {catsLoading ? (
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="h-8 w-20 rounded-xl bg-slate-200 animate-pulse" />
                ))}
              </div>
            ) : categories.map(cat => {
              const Icon = CAT_ICONS[cat] || Filter;
              const active = activeCategory.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  onClick={() => {
                    setActiveCategory(cat);
                    setPagination(p => ({ ...p, page: 1 }));
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-bold whitespace-nowrap flex-shrink-0 transition-all cursor-pointer"
                  style={{
                    background: active ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : '#f1f5f9',
                    color: active ? '#fff' : '#64748b',
                    boxShadow: active ? '0 4px 12px rgba(99,102,241,0.35)' : 'none',
                  }}
                >
                  <Icon size={11} /> {cat}
                </button>
              );
            })}

            <div className="h-6 w-px bg-slate-200 mx-1 flex-shrink-0" />

            {/* Status filters */}
            {[
              { val: 'all', label: 'All Status' },
              { val: 'open', label: '🟢 Open' },
              { val: 'closing', label: '🟡 Closing' },
              { val: 'upcoming', label: '🔵 Upcoming' },
            ].map(s => (
              <button
                key={s.val}
                onClick={() => {
                  setActiveStatus(s.val);
                  setPagination(p => ({ ...p, page: 1 }));
                }}
                className="px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap flex-shrink-0 transition-all cursor-pointer"
                style={{
                  background: activeStatus === s.val ? '#1e293b' : '#f1f5f9',
                  color: activeStatus === s.val ? '#fff' : '#64748b',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Secondary Compact Strip: Central vs State Level, State Selector, Search & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { val: 'All', label: 'All Levels' },
                { val: 'Central', label: '🇮🇳 Central Govt' },
                { val: 'State', label: '🏛️ State Govt' },
              ].map(lv => (
                <button
                  key={lv.val}
                  onClick={() => {
                    setSelectedLevel(lv.val);
                    if (lv.val !== 'State') setSelectedState('');
                    setPagination(p => ({ ...p, page: 1 }));
                  }}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer"
                  style={{
                    background: selectedLevel === lv.val ? '#1e293b' : '#f1f5f9',
                    color: selectedLevel === lv.val ? '#fff' : '#64748b',
                  }}
                >
                  {lv.label}
                </button>
              ))}

              {/* State Selector */}
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-[#f1f5f9] text-slate-700 border border-slate-200/70">
                <MapPin size={12} className="text-indigo-500 shrink-0" />
                <select
                  value={selectedState}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedState(val);
                    if (val) setSelectedLevel('State');
                    setPagination(p => ({ ...p, page: 1 }));
                  }}
                  className="bg-transparent font-bold text-slate-700 focus:outline-none cursor-pointer max-w-[170px]"
                >
                  <option value="">All States &amp; UTs</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                {selectedState && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedState('');
                      setPagination(p => ({ ...p, page: 1 }));
                    }}
                    className="text-slate-400 hover:text-rose-600 transition-colors"
                    title="Clear state filter"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Search & Sort */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search post or board..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPagination(p => ({ ...p, page: 1 }));
                  }}
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-[#f1f5f9] border border-slate-200/70 text-[11.5px] font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-indigo-400 transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setPagination(p => ({ ...p, page: 1 }));
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPagination(p => ({ ...p, page: 1 }));
                }}
                className="px-2.5 py-1.5 rounded-xl bg-[#f1f5f9] border border-slate-200/70 text-[11px] font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="latest">Latest First</option>
                <option value="deadline">Closing Soon</option>
                <option value="vacancies">Most Vacancies</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  title="Reset all filters"
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Jobs Cards Grid ── */}
      <div id="jobs-grid" className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <h2 className="text-lg font-black text-slate-800">
            {pagination.total} Recruitment{pagination.total !== 1 ? 's' : ''} Found
            {activeCategory !== 'All' && <span className="ml-2 text-indigo-500">in {activeCategory}</span>}
            {selectedLevel !== 'All' && (
              <span className="ml-2 text-indigo-500">
                · {selectedLevel === 'State' && selectedState ? selectedState : `${selectedLevel} Level`}
              </span>
            )}
          </h2>
          <span className="text-[12px] text-slate-400 font-medium">
            {pagination.total > 0
              ? `Showing ${(pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.total)} of ${pagination.total}`
              : 'Live Updates 2026'}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-80 rounded-3xl border border-slate-200/70 p-6 animate-pulse flex flex-col justify-between"
                style={{ background: 'rgba(255, 255, 255, 0.7)' }}>
                <div className="space-y-3">
                  <div className="flex justify-between gap-3">
                    <div className="h-5 bg-slate-200 rounded-lg w-3/4" />
                    <div className="h-5 bg-slate-200 rounded-full w-20" />
                  </div>
                  <div className="h-3.5 bg-slate-200 rounded w-1/2" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="h-12 bg-slate-100 rounded-2xl" />
                  <div className="h-12 bg-slate-100 rounded-2xl" />
                  <div className="h-12 bg-slate-100 rounded-2xl" />
                  <div className="h-12 bg-slate-100 rounded-2xl" />
                </div>
                <div className="h-14 bg-slate-100 rounded-2xl" />
                <div className="h-10 bg-slate-200 rounded-2xl" />
              </div>
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-20 rounded-3xl border border-slate-200/70" style={{ background: 'rgba(255, 255, 255, 0.7)' }}>
            <p className="text-5xl mb-4">🔍</p>
            <p className="text-slate-600 font-semibold">No recruitments found. Try different filters.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-bold text-white transition-all hover:scale-105 cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
              >
                <RotateCcw size={13} /> Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {jobs.map(job => {
              const { status, daysLeft, hasDate } = getJobStatusInfo(job);
              const st = STATUS_CONFIG[status] || STATUS_CONFIG.open;
              const levelLabel = job.jobLevel === 'State'
                ? (job.state ? `${job.state}` : 'State Govt')
                : 'Central (All India)';
              const qualValue = Array.isArray(job.qualification) && job.qualification.length > 0
                ? job.qualification[0]
                : (job.salary || job.applicationMode || 'Check Notice');
              const officialUrl = job.applyLink || job.officialWebsite || job.officialNotificationUrl;
              const isClosingUrgent = status === 'closing' || (hasDate && daysLeft !== null && daysLeft <= 7 && status !== 'closed');

              return (
                <div
                  key={job.id}
                  onClick={() => navigate(`/government-jobs/${job.slug}`)}
                  className="flex flex-col justify-between rounded-3xl overflow-hidden transition-all duration-300 hover:-translate-y-1.5 cursor-pointer border"
                  style={{
                    background: 'rgba(255, 255, 255, 0.75)',
                    backdropFilter: 'blur(20px)',
                    borderColor: 'rgba(226, 232, 240, 0.8)',
                    boxShadow: '0 10px 30px -10px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.02)',
                  }}
                >
                  <div>
                    {/* Card Header */}
                    <div className="px-6 pt-6 pb-4 relative" style={{ background: 'linear-gradient(135deg, rgba(248, 250, 255, 0.6), rgba(238, 242, 255, 0.4))' }}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 text-[15px] leading-tight tracking-tight line-clamp-2">{job.title}</p>
                          <p className="text-slate-400 text-[11px] font-light mt-1 truncate">{job.organization || 'Government Department'}</p>
                        </div>
                        {/* Status badge */}
                        <span className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-normal tracking-wide"
                          style={{
                            background: st.bg,
                            color: st.color,
                            border: `1px solid ${st.dot}20`
                          }}>
                          <span className="w-1.5 h-1.5 rounded-full" style={{ background: st.dot }} />
                          {st.label}
                        </span>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="px-6 py-5 space-y-4">
                      {/* Key info grid */}
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { label: 'Category', val: job.category || 'Govt Job' },
                          { label: 'Level', val: levelLabel },
                          { label: 'Vacancies', val: job.totalVacancies ? job.totalVacancies.toLocaleString('en-IN') : 'TBA' },
                          { label: Array.isArray(job.qualification) && job.qualification.length > 0 ? 'Qualification' : 'Mode / Pay', val: qualValue },
                        ].map(d => (
                          <div key={d.label} className="rounded-2xl px-3.5 py-2.5 border" style={{ background: 'rgba(248, 250, 255, 0.35)', borderColor: 'rgba(226, 232, 240, 0.5)' }}>
                            <p className="text-[9px] text-slate-400 font-normal uppercase tracking-wider">{d.label}</p>
                            <p className="text-[12px] font-medium text-slate-700 mt-0.5 truncate" title={String(d.val)}>{d.val}</p>
                          </div>
                        ))}
                      </div>

                      {/* Deadline countdown */}
                      {status === 'closed' ? (
                        <div className="rounded-2xl px-4 py-3 flex items-center justify-between border"
                          style={{
                            background: 'rgba(241, 245, 249, 0.7)',
                            borderColor: 'rgba(203, 213, 225, 0.6)',
                          }}>
                          <div className="flex items-center gap-2.5">
                            <Clock size={12} style={{ color: '#64748b' }} className="stroke-[1.5]" />
                            <div>
                              <p className="text-[9px] font-normal uppercase tracking-wider text-slate-500">Application Closed</p>
                              <p className="text-[12px] font-medium mt-0.5 text-slate-600">{fmt(job.applicationLastDate)}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-[12px] font-medium text-slate-500">Closed</p>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl px-4 py-3 flex items-center justify-between border"
                          style={{
                            background: isClosingUrgent ? 'rgba(254, 243, 199, 0.4)' : 'rgba(240, 253, 244, 0.4)',
                            borderColor: isClosingUrgent ? 'rgba(253, 230, 138, 0.4)' : 'rgba(187, 247, 208, 0.4)',
                          }}>
                          <div className="flex items-center gap-2.5">
                            <Clock size={12} style={{ color: isClosingUrgent ? '#d97706' : '#16a34a' }} className="stroke-[1.5]" />
                            <div>
                              <p className="text-[9px] font-normal uppercase tracking-wider" style={{ color: isClosingUrgent ? '#92400e' : '#14532d' }}>Last Date to Apply</p>
                              <p className="text-[12px] font-medium mt-0.5" style={{ color: isClosingUrgent ? '#b45309' : '#15803d' }}>
                                {hasDate ? fmt(job.applicationLastDate) : 'Ongoing / TBA'}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            {hasDate && daysLeft !== null ? (
                              daysLeft === 0 ? (
                                <>
                                  <p className="text-[14px] font-medium leading-none" style={{ color: '#dc2626' }}>Today</p>
                                  <p className="text-[8px] font-normal uppercase mt-0.5" style={{ color: '#dc2626' }}>last day</p>
                                </>
                              ) : (
                                <>
                                  <p className="text-[18px] font-light leading-none" style={{ color: isClosingUrgent ? '#dc2626' : '#16a34a' }}>{daysLeft}</p>
                                  <p className="text-[8px] font-normal uppercase mt-0.5" style={{ color: isClosingUrgent ? '#dc2626' : '#16a34a' }}>days left</p>
                                </>
                              )
                            ) : (
                              <>
                                <p className="text-[14px] font-light leading-none" style={{ color: '#16a34a' }}>Open</p>
                                <p className="text-[8px] font-normal uppercase mt-0.5" style={{ color: '#16a34a' }}>active</p>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Notification / Apply start meta */}
                      <div className="flex items-center gap-2 text-[10.5px] text-slate-400 font-light pt-0.5 truncate">
                        <Calendar size={11} className="stroke-[1.5] shrink-0" />
                        <span>Apply from: {job.applicationStartDate ? fmt(job.applicationStartDate) : 'Open'}</span>
                        <span className="opacity-40">|</span>
                        <span className="truncate">Mode: {job.applicationMode || 'Online'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="px-6 pb-6 flex gap-2.5">
                    {officialUrl ? (
                      <a
                        href={officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={e => e.stopPropagation()}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-[11.5px] font-normal transition-all duration-200 hover:brightness-105 active:scale-95 text-white"
                        style={{
                          background: 'linear-gradient(135deg, #818cf8, #6366f1)',
                          boxShadow: '0 4px 12px rgba(99, 102, 241, 0.15)',
                        }}
                      >
                        <ExternalLink size={11} className="stroke-[1.5]" /> Official Site
                      </a>
                    ) : (
                      <Link
                        to="/categories"
                        onClick={e => e.stopPropagation()}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-[11.5px] font-normal transition-all duration-200 hover:brightness-105 active:scale-95 text-white"
                        style={{
                          background: 'linear-gradient(135deg, #818cf8, #6366f1)',
                          boxShadow: '0 4px 12px rgba(99, 102, 241, 0.15)',
                        }}
                      >
                        <BookOpen size={11} className="stroke-[1.5]" /> Practice Tests
                      </Link>
                    )}
                    <Link
                      to={`/government-jobs/${job.slug}`}
                      onClick={e => e.stopPropagation()}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-[11.5px] font-normal transition-all duration-200 hover:bg-slate-50 border"
                      style={{
                        color: '#6366f1',
                        borderColor: 'rgba(99, 102, 241, 0.25)',
                      }}
                    >
                      View Details <ChevronRight size={11} className="stroke-[1.5]" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination (10 per page) */}
        {pagination.pages > 1 && (
          <div className="mt-10 pt-6 border-t border-slate-200/70 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs font-medium text-slate-500">
              Showing <strong className="text-slate-800">{(pagination.page - 1) * pagination.limit + 1}</strong>–<strong className="text-slate-800">{Math.min(pagination.page * pagination.limit, pagination.total)}</strong> of <strong className="text-slate-800">{pagination.total}</strong> notifications
            </div>
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => {
                  setPagination(p => ({ ...p, page: Math.max(1, p.page - 1) }));
                  scrollToJobs();
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-2xl text-xs font-bold text-slate-700 border border-slate-200/80 disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:border-indigo-300 cursor-pointer"
                style={{ background: 'rgba(255, 255, 255, 0.8)' }}
              >
                <ChevronLeft size={14} /> Previous
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: pagination.pages }, (_, i) => i + 1)
                  .filter(num => {
                    if (pagination.pages <= 7) return true;
                    return num === 1 || num === pagination.pages || Math.abs(num - pagination.page) <= 1;
                  })
                  .map((num, idx, arr) => {
                    const prevNum = arr[idx - 1];
                    const showEllipsis = prevNum && num - prevNum > 1;
                    const active = pagination.page === num;
                    return (
                      <React.Fragment key={num}>
                        {showEllipsis && (
                          <span className="px-1 text-xs text-slate-400 font-bold">...</span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPagination(p => ({ ...p, page: num }));
                            scrollToJobs();
                          }}
                          className="min-w-9 h-9 px-2 rounded-2xl text-xs font-bold transition-all cursor-pointer"
                          style={{
                            background: active ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'rgba(255, 255, 255, 0.8)',
                            color: active ? '#fff' : '#475569',
                            border: active ? 'none' : '1px solid rgba(226, 232, 240, 0.8)',
                            boxShadow: active ? '0 4px 12px rgba(99, 102, 241, 0.3)' : 'none',
                          }}
                        >
                          {num}
                        </button>
                      </React.Fragment>
                    );
                  })}
              </div>

              <button
                type="button"
                disabled={pagination.page >= pagination.pages}
                onClick={() => {
                  setPagination(p => ({ ...p, page: Math.min(p.pages, p.page + 1) }));
                  scrollToJobs();
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-2xl text-xs font-bold text-slate-700 border border-slate-200/80 disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:border-indigo-300 cursor-pointer"
                style={{ background: 'rgba(255, 255, 255, 0.8)' }}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Bottom CTA ── */}
      <div className="max-w-7xl mx-auto px-4 pb-16">
        <div className="rounded-3xl p-8 sm:p-12 text-center relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 60%, #0c4a6e 100%)' }}>
          <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 70% 50%, #818cf8 0%, transparent 60%)' }} />
          <div className="relative">
            <p className="text-3xl mb-3">🚀</p>
            <h2 className="text-2xl sm:text-3xl font-black text-white mb-3">Exam Ki Taiyari Abhi Shuru Karo!</h2>
            <p className="text-indigo-200 mb-7 max-w-xl mx-auto">
              Abhyo AI ke saath unlimited mock tests, doubt solving, aur study plans. Free mein start karo.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link to="/register"
                className="px-7 py-3.5 rounded-2xl font-black text-[14px] transition-all hover:scale-105 active:scale-95"
                style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', color: '#fff', boxShadow: '0 6px 20px rgba(99,102,241,0.5)' }}>
                Free Account Banao →
              </Link>
              <Link to="/exam-series"
                className="px-7 py-3.5 rounded-2xl font-black text-[14px] transition-all hover:bg-white/20 border-2 border-white/30 text-white">
                Mock Tests Dekho
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
