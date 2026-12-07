import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, Award, BookOpen, Briefcase,
  Building2, Calendar, CalendarClock, CheckCircle2, ChevronRight,
  ClipboardCheck, Clock, Download, ExternalLink, FileText, Globe,
  IndianRupee, Landmark, Layers, ListChecks, Printer, Share2,
  ShieldCheck, Users,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import usePageMeta from '../../hooks/usePageMeta';
import { getImageUrl } from '../../lib/imageUrl';
import FormattedDescription from '../../components/shared/FormattedDescription';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function parseDateSafe(val) {
  if (!val) return null;
  const str = String(val).trim();
  const dmy = str.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/);
  if (dmy) {
    const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
    if (!Number.isNaN(d.getTime())) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
  }
  const ymd = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    const d = new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10));
    if (!Number.isNaN(d.getTime())) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    parsed.setHours(0, 0, 0, 0);
    return parsed;
  }
  return null;
}

function formatReadableDate(val, fallback = '—') {
  if (!val) return fallback;
  const d = parseDateSafe(val);
  if (!d) return String(val);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getDeadlineMeta(job) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = parseDateSafe(job?.applicationStartDate);
  const last = parseDateSafe(job?.applicationLastDate);
  const diffDays = last ? Math.ceil((last - today) / 86400000) : null;

  if (start && start > today) {
    return {
      code: 'upcoming',
      label: 'Coming Soon',
      hint: `Starts ${formatReadableDate(job.applicationStartDate)}`,
      darkBadge: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/30',
      lightBox: 'bg-indigo-50 border-indigo-200 text-indigo-800',
    };
  }
  if (last) {
    if (diffDays < 0) {
      return {
        code: 'closed',
        label: 'Deadline Passed',
        hint: `Closed on ${formatReadableDate(job.applicationLastDate)}`,
        darkBadge: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
        lightBox: 'bg-rose-50 border-rose-200 text-rose-800',
      };
    }
    if (diffDays <= 7) {
      return {
        code: 'closing',
        label: diffDays === 0 ? 'Closes Today' : `Closing in ${diffDays}d`,
        hint: `Last date: ${formatReadableDate(job.applicationLastDate)}`,
        darkBadge: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
        lightBox: 'bg-amber-50 border-amber-200 text-amber-900',
      };
    }
    return {
      code: 'open',
      label: 'Apply Open',
      hint: `${diffDays} days left`,
      darkBadge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
      lightBox: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    };
  }
  return {
    code: 'open',
    label: 'Active Notice',
    hint: 'Check notification details',
    darkBadge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
    lightBox: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  };
}

function normalizeTextRow(item) {
  if (item === null || item === undefined) return '';
  if (typeof item === 'string' || typeof item === 'number') return String(item).trim();
  if (typeof item === 'object') {
    return item.text || item.label || item.name || item.title || item.stage || item.description || JSON.stringify(item);
  }
  return String(item);
}

function normalizeDateEntry(item) {
  if (typeof item === 'string') {
    const idx = item.indexOf(':');
    if (idx > 0 && idx < 45) {
      return {
        event: item.slice(0, idx).trim(),
        date: item.slice(idx + 1).trim() || 'TBA',
      };
    }
    return { event: item.trim(), date: '' };
  }
  if (item && typeof item === 'object') {
    return {
      event: item.event || item.title || item.label || 'Important Date',
      date: item.date || item.value || 'TBA',
    };
  }
  return { event: 'Important Date', date: 'TBA' };
}

function normalizeFeeEntry(item, index) {
  if (typeof item === 'string') {
    const trimmed = item.trim();
    const parenMatch = trimmed.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      return {
        category: parenMatch[2].trim(),
        fee: parenMatch[1].trim(),
        mode: '',
      };
    }
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx > 0 && colonIdx < 40) {
      return {
        category: trimmed.slice(0, colonIdx).trim(),
        fee: trimmed.slice(colonIdx + 1).trim(),
        mode: '',
      };
    }
    return {
      category: `Category ${index + 1}`,
      fee: trimmed,
      mode: '',
    };
  }
  if (item && typeof item === 'object') {
    return {
      category: item.category || item.label || `Category ${index + 1}`,
      fee: item.fee || item.amount || 'Exempted / Check Notice',
      mode: item.paymentMode || '',
    };
  }
  return { category: `Category ${index + 1}`, fee: 'Check Notification', mode: '' };
}

function SectionPanel({ id, title, subtitle, icon: Icon, children }) {
  return (
    <section
      id={id}
      className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_14px_-4px_rgba(15,23,42,0.05)] p-5 sm:p-7 scroll-mt-24"
    >
      <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-100">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
        )}
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-snug">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview & Vacancy', icon: Layers },
  { id: 'eligibility', label: 'Eligibility & Age', icon: ClipboardCheck },
  { id: 'fee', label: 'Fees & Dates', icon: Calendar },
  { id: 'selection', label: 'Selection & Pattern', icon: Award },
  { id: 'howtoapply', label: 'How to Apply', icon: ListChecks },
];

export default function GovernmentJobDetailPage() {
  const { slug } = useParams();
  const [job, setJob] = useState(null);
  const [relatedJobs, setRelatedJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [showAllSections, setShowAllSections] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);
    setActiveTab('overview');

    fetch(`${API_BASE}/government-jobs/${slug}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || data.message || 'Government job not found');
        }
        return data;
      })
      .then((resData) => {
        if (isMounted) {
          setJob(resData.data);
          setRelatedJobs(Array.isArray(resData.related) ? resData.related : []);
        }
      })
      .catch((err) => {
        if (isMounted) setError(err.message);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [slug]);

  usePageMeta({
    title: job ? `${job.title} – Notification, Vacancies & Apply Online` : 'Government Job Notification | Abhyo',
    description:
      job?.description?.slice(0, 160) ||
      (job
        ? `${job.title} by ${job.organization}. Total Vacancies: ${job.totalVacancies || 'TBA'}. Check eligibility, dates and apply online.`
        : ''),
    canonical: `/government-jobs/${slug}`,
    image: job?.thumbnailImage ? getImageUrl(job.thumbnailImage) : undefined,
  });

  useEffect(() => {
    if (!job) return;
    const scriptId = 'job-posting-structured-data';
    let script = document.getElementById(scriptId);
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: job.title,
      description: job.description || job.tagline || job.title,
      identifier: {
        '@type': 'PropertyValue',
        name: job.organization || 'Government of India',
        value: `JOB-${job.id}`,
      },
      datePosted: job.publishedAt || job.createdAt,
      validThrough: job.applicationLastDate ? new Date(job.applicationLastDate).toISOString() : undefined,
      employmentType: 'FULL_TIME',
      hiringOrganization: {
        '@type': 'Organization',
        name: job.organization || 'Government of India',
        sameAs: job.officialWebsite || undefined,
      },
      jobLocation: {
        '@type': 'Place',
        address: {
          '@type': 'PostalAddress',
          addressCountry: 'IN',
        },
      },
      baseSalary: job.salary
        ? {
            '@type': 'MonetaryAmount',
            currency: 'INR',
            value: {
              '@type': 'QuantitativeValue',
              value: job.salary,
            },
          }
        : undefined,
    };

    script.textContent = JSON.stringify(structuredData);
    return () => {
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [job]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: job?.title,
          text: `Check out ${job?.title} on Abhyo`,
          url: window.location.href,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Recruitment link copied');
    } catch {
      toast.error('Failed to copy link');
    }
  };

  const handlePrint = () => {
    setShowAllSections(true);
    setTimeout(() => window.print(), 150);
  };

  const deadline = useMemo(() => (job ? getDeadlineMeta(job) : null), [job]);
  const feeRows = useMemo(
    () => (Array.isArray(job?.applicationFee) ? job.applicationFee.map((f, i) => normalizeFeeEntry(f, i)) : []),
    [job]
  );
  const dateRows = useMemo(() => {
    if (Array.isArray(job?.importantDates) && job.importantDates.length > 0) {
      return job.importantDates.map(normalizeDateEntry);
    }
    const fallbackDates = [];
    if (job?.applicationStartDate) {
      fallbackDates.push({ event: 'Application Start Date', date: formatReadableDate(job.applicationStartDate) });
    }
    if (job?.applicationLastDate) {
      fallbackDates.push({ event: 'Application Last Date', date: formatReadableDate(job.applicationLastDate) });
    }
    return fallbackDates;
  }, [job]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 pt-24 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-6 animate-pulse motion-reduce:animate-none">
          <div className="h-52 rounded-2xl bg-slate-200" />
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
            <div className="h-96 rounded-2xl bg-slate-200" />
            <div className="h-72 rounded-2xl bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="min-h-[80vh] bg-slate-50 pt-24 pb-16 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full border border-slate-200 text-center shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Job Not Found or Under Review</h1>
          <p className="text-sm text-slate-600">
            {error || 'This government recruitment is either not published or does not exist.'}
          </p>
          <Link
            to="/government-jobs"
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Return to Government Jobs
          </Link>
        </div>
      </div>
    );
  }

  const primaryHref = job.applyLink || job.officialNotificationUrl || job.officialWebsite || null;
  const primaryLabel = job.applyLink
    ? 'Apply Online (Official Portal)'
    : job.officialNotificationUrl
    ? 'Open Official Notification'
    : 'Visit Official Portal';

  const isVisible = (tabId) => showAllSections || activeTab === tabId;
  const prepCategoryHref = job.category ? `/exam-series?category=${encodeURIComponent(job.category)}` : '/exam-series';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 overflow-x-hidden">
      {/* ── DARK AUTHORITATIVE HERO BANNER (clears fixed navbar cleanly) ── */}
      <header className="relative bg-slate-950 pt-24 sm:pt-28 pb-9 overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle at 20% 20%, rgba(99,102,241,0.35), transparent 55%), radial-gradient(circle at 85% 30%, rgba(16,185,129,0.22), transparent 45%)',
          }}
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-300 flex-wrap mb-4">
            <Link to="/" className="hover:text-white transition-colors">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <Link to="/government-jobs" className="hover:text-white transition-colors">Government Jobs</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span className="text-indigo-300 font-medium">
              {job.jobLevel === 'State' ? (job.state ? `${job.state} Govt` : 'State Govt') : 'Central Govt'}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span className="text-white font-semibold truncate max-w-[260px] sm:max-w-md">
              {job.shortName || job.title}
            </span>
          </nav>

          {/* Header Top + Actions */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="space-y-3 max-w-4xl">
              {/* Semantic Pills */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                  {job.category || 'Recruitment'}
                </span>
                {job.subcategory && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-slate-200 border border-white/15">
                    {job.subcategory}
                  </span>
                )}
                {job.jobLevel === 'State' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-200 border border-amber-400/30">
                    <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                    {job.state ? `${job.state} Government` : 'State Government'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-200 border border-sky-400/30">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    Central Government (All India)
                  </span>
                )}
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${deadline.darkBadge}`}>
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  {deadline.label}
                </span>
                {job.verificationStatus === 'verified' && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-200 border border-emerald-400/25">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Verified Notice
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[2.25rem] font-black text-white tracking-tight leading-snug">
                {job.title}
              </h1>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-300 font-medium">
                <span className="inline-flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-300 flex-shrink-0" aria-hidden="true" />
                  {job.organization}
                </span>
                {job.applicationMode && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-300 bg-white/10 px-2.5 py-1 rounded-md">
                    Mode: <strong className="text-white">{job.applicationMode}</strong>
                  </span>
                )}
              </div>

              {job.tagline && job.tagline !== job.title && (
                <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
                  {job.tagline}
                </p>
              )}
            </div>

            {/* Utility Actions */}
            <div className="flex items-center gap-2.5 flex-shrink-0 print:hidden">
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" /> Print
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" /> Share
              </button>
            </div>
          </div>

          {/* Key Metric Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-7 pt-6 border-t border-white/10 tabular-nums">
            <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jurisdiction</div>
              <div className="text-sm font-bold text-white mt-1 flex items-center gap-1.5 truncate">
                {job.jobLevel === 'State' ? (
                  <>
                    <Landmark className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" aria-hidden="true" />
                    <span className="truncate">{job.state || 'State Govt'}</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5 text-sky-300 flex-shrink-0" aria-hidden="true" />
                    <span>Central Govt</span>
                  </>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Vacancies</div>
              <div className="text-base sm:text-lg font-extrabold text-indigo-300 mt-0.5">
                {job.totalVacancies ? `${Number(job.totalVacancies).toLocaleString('en-IN')} Posts` : 'Refer Notice'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pay / Salary</div>
              <div className="text-xs sm:text-sm font-bold text-white mt-1 line-clamp-1" title={job.salary || 'As per official norms'}>
                {job.salary || 'As per govt norms'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Start Date</div>
              <div className="text-sm font-bold text-white mt-1">
                {formatReadableDate(job.applicationStartDate, 'Open')}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/25 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-bold text-rose-200 uppercase tracking-wider">Last Date to Apply</div>
              <div className="text-sm font-extrabold text-white mt-1">
                {formatReadableDate(job.applicationLastDate, 'Check Notice')}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── MAIN TWO-COLUMN BODY ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-7 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-6 min-w-0">
          {/* Navigation Bar: Accessible Tabs + View All Toggle */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-2 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:hidden">
            <div
              role="tablist"
              aria-label="Notification Sections"
              className="flex items-center gap-1 overflow-x-auto scrollbar-none py-1"
            >
              {TABS.map((tab) => {
                const TabIcon = tab.icon;
                const selected = !showAllSections && activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    onClick={() => {
                      setShowAllSections(false);
                      setActiveTab(tab.id);
                    }}
                    className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      selected
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={showAllSections}
              onClick={() => setShowAllSections((v) => !v)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                showAllSections
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {showAllSections ? 'Showing All Sections' : 'View Full Notice'}
            </button>
          </div>

          {/* SECTION 1: OVERVIEW & VACANCY */}
          {isVisible('overview') && (
            <SectionPanel
              id="section-overview"
              icon={Layers}
              title="Notification Overview &amp; Vacancies"
              subtitle="Summary of announced posts, eligibility highlights & pay structure"
            >
              <div className="space-y-6">
                {job.description && (
                  <div className="text-sm text-slate-700 leading-relaxed">
                    <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-2">
                      About This Recruitment
                    </h3>
                    <FormattedDescription content={job.description} className="!text-slate-700 text-sm leading-relaxed" />
                  </div>
                )}

                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600" aria-hidden="true" /> Vacancy Details
                  </h3>

                  {Array.isArray(job.vacancyDetails) && job.vacancyDetails.length > 0 ? (
                    <div className="space-y-3">
                      {job.vacancyDetails.map((v, i) => {
                        const countVal = v.vacancies || v.count;
                        return (
                          <div
                            key={i}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <p className="font-bold text-slate-900 text-sm">
                                {v.postName || v.category || `Post ${i + 1}`}
                              </p>
                              {v.eligibilityCriteria && (
                                <p className="text-xs text-slate-600 leading-relaxed">{v.eligibilityCriteria}</p>
                              )}
                              {v.payScale && (
                                <p className="text-xs font-semibold text-emerald-700">Pay Scale: {v.payScale}</p>
                              )}
                            </div>
                            <div className="sm:text-right flex-shrink-0">
                              <span className="inline-flex items-center px-3 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-extrabold tabular-nums">
                                {countVal
                                  ? `${countVal} Posts`
                                  : job.totalVacancies
                                  ? `${Number(job.totalVacancies).toLocaleString('en-IN')} Total Posts`
                                  : 'See Notice'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-sm text-slate-700">
                      Total announced vacancies:{' '}
                      <strong className="text-indigo-700 tabular-nums">
                        {job.totalVacancies
                          ? `${Number(job.totalVacancies).toLocaleString('en-IN')} Posts`
                          : 'Refer to official notification'}
                      </strong>
                    </div>
                  )}
                </div>

                {Array.isArray(job.salaryDetails) && job.salaryDetails.length > 0 && (
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
                      <IndianRupee className="w-4 h-4 text-emerald-600" aria-hidden="true" /> Salary &amp; Allowances
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {job.salaryDetails.map((s, idx) => (
                        <li key={idx} className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-slate-800 font-medium">
                          {normalizeTextRow(s)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </SectionPanel>
          )}

          {/* SECTION 2: ELIGIBILITY & AGE LIMIT */}
          {isVisible('eligibility') && (
            <SectionPanel
              id="section-eligibility"
              icon={ClipboardCheck}
              title="Eligibility Criteria &amp; Age Limit"
              subtitle="Educational requirements, age brackets and statutory relaxation rules"
            >
              <div className="space-y-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                    Educational Qualification
                  </h3>
                  {Array.isArray(job.qualification) && job.qualification.length > 0 ? (
                    <ul className="space-y-2.5">
                      {job.qualification.map((q, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 leading-relaxed"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{normalizeTextRow(q)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Refer to the official notification PDF for exact degree, trade, or experience qualifications.
                    </p>
                  )}

                  {job.eligibilityDetails && (
                    <div className="mt-4 p-4 bg-indigo-50/60 rounded-xl border border-indigo-200/80 text-xs sm:text-sm leading-relaxed text-slate-700">
                      <FormattedDescription content={job.eligibilityDetails} className="!text-slate-700 text-xs sm:text-sm" />
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                    Age Limit &amp; Calculation Date
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="text-xs font-semibold text-slate-500">Minimum Age</div>
                      <div className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                        {job.ageLimit?.minimum || 'As per rules'}
                      </div>
                    </div>
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="text-xs font-semibold text-slate-500">Maximum Age</div>
                      <div className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                        {job.ageLimit?.maximum || 'As per rules'}
                      </div>
                    </div>
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="text-xs font-semibold text-slate-500">Age As On</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {job.ageLimit?.calculationDate || 'Notification Date'}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-3 leading-relaxed">
                    {job.ageLimit?.relaxationDetails ||
                      'Age relaxation applies to SC, ST, OBC, PwBD, and Ex-Servicemen categories strictly as per government norms.'}
                  </p>
                </div>
              </div>
            </SectionPanel>
          )}

          {/* SECTION 3: FEES & IMPORTANT DATES */}
          {isVisible('fee') && (
            <SectionPanel
              id="section-fee"
              icon={Calendar}
              title="Application Fee &amp; Important Dates"
              subtitle="Category-wise fee breakdown and official recruitment milestones"
            >
              <div className="space-y-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                    Application Fee
                  </h3>
                  {feeRows.length > 0 ? (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-xs sm:text-sm text-left tabular-nums">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3">Category / Group</th>
                            <th className="px-4 py-3 text-right">Fee Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {feeRows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-medium text-slate-800">
                                {row.category}
                                {row.mode ? <span className="block text-[11px] text-slate-500">{row.mode}</span> : null}
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-slate-900">{row.fee}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Refer to the official notification for exact fee exemption and payment mode instructions.
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                    Important Dates Schedule
                  </h3>
                  {dateRows.length > 0 ? (
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden tabular-nums">
                      {dateRows.map((d, idx) => (
                        <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white hover:bg-slate-50/70 text-xs sm:text-sm">
                          <span className="font-medium text-slate-700">{d.event}</span>
                          {d.date && <span className="font-bold text-indigo-700">{d.date}</span>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">Important dates will be updated per official notice.</p>
                  )}
                </div>
              </div>
            </SectionPanel>
          )}

          {/* SECTION 4: SELECTION PROCESS & EXAM PATTERN */}
          {isVisible('selection') && (
            <SectionPanel
              id="section-selection"
              icon={Award}
              title="Selection Process &amp; Exam Pattern"
              subtitle="Stages involved in shortlisting and examination scheme"
            >
              <div className="space-y-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                    Selection Stages
                  </h3>
                  {Array.isArray(job.selectionProcess) && job.selectionProcess.length > 0 ? (
                    <ol className="space-y-2.5">
                      {job.selectionProcess.map((step, i) => {
                        const isObj = step && typeof step === 'object';
                        const titleText = isObj ? (step.stage || step.title || `Stage ${i + 1}`) : normalizeTextRow(step);
                        const descText = isObj ? step.description : '';
                        return (
                          <li
                            key={i}
                            className="flex items-start gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80"
                          >
                            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center flex-shrink-0 text-xs tabular-nums">
                              {i + 1}
                            </span>
                            <div>
                              <p className="font-bold text-slate-900 text-xs sm:text-sm">{titleText}</p>
                              {descText && <p className="text-xs text-slate-600 mt-1">{descText}</p>}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Selection typically involves a Computer Based Test (CBT) / Written Examination followed by Skill Test, Document Verification, and Medical Examination per official guidelines.
                    </p>
                  )}
                </div>

                {Array.isArray(job.examPattern) && job.examPattern.length > 0 && (
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                      Exam Pattern Breakdown
                    </h3>
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm text-left tabular-nums">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3">Subject / Paper</th>
                            <th className="px-4 py-3">Questions</th>
                            <th className="px-4 py-3 text-right">Marks</th>
                            {job.examPattern.some((p) => p?.time) && <th className="px-4 py-3 text-right">Duration</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {job.examPattern.map((p, i) => (
                            <tr key={i} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-semibold text-slate-800">
                                {p.paper ? `${p.paper} — ` : ''}
                                {p.subject || p.section || `Section ${i + 1}`}
                              </td>
                              <td className="px-4 py-3 text-slate-600">{p.questions || '—'}</td>
                              <td className="px-4 py-3 text-right font-bold text-slate-900">{p.marks || '—'}</td>
                              {job.examPattern.some((x) => x?.time) && (
                                <td className="px-4 py-3 text-right text-slate-600">{p.time || '—'}</td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </SectionPanel>
          )}

          {/* SECTION 5: HOW TO APPLY & DOCUMENTS */}
          {isVisible('howtoapply') && (
            <SectionPanel
              id="section-howtoapply"
              icon={ListChecks}
              title="How to Apply &amp; Checklist"
              subtitle="Step-by-step instructions and documents required for submission"
            >
              <div className="space-y-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                    Step-by-Step Application Process
                  </h3>
                  {Array.isArray(job.howToApply) && job.howToApply.length > 0 ? (
                    <ol className="space-y-2.5">
                      {job.howToApply.map((step, i) => (
                        <li key={i} className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs sm:text-sm text-slate-700 leading-relaxed">
                          <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 font-extrabold text-xs flex items-center justify-center flex-shrink-0 tabular-nums">
                            {i + 1}
                          </span>
                          <span>{normalizeTextRow(step)}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                      {[
                        'Visit the official recruitment website linked in the Quick Actions panel.',
                        'Complete One-Time Registration (OTR) or sign in to the application portal.',
                        'Enter personal, academic, and category details carefully matching official certificates.',
                        'Upload scanned photograph, signature, and supporting eligibility documents.',
                        'Pay the applicable application fee and save the final submitted confirmation page.',
                      ].map((stepText, idx) => (
                        <li key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 font-extrabold text-xs flex items-center justify-center flex-shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span>{stepText}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {Array.isArray(job.requiredDocuments) && job.requiredDocuments.length > 0 && (
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider mb-3">
                      Required Documents
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                      {job.requiredDocuments.map((doc, i) => (
                        <li key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-2.5 text-slate-800">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" aria-hidden="true" />
                          <span>{normalizeTextRow(doc)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </SectionPanel>
          )}

          {/* MOCK TEST PRACTICE CTA BANNER */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-lg print:hidden">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> Abhyo Exam Preparation
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
                Preparing for {job.category || job.organization || 'Government'} Exams?
              </h2>
              <p className="text-xs sm:text-sm text-indigo-200 max-w-xl leading-relaxed">
                Practice latest syllabus mock tests, sectional quizzes, and previous year question papers with real exam timers.
              </p>
            </div>
            <Link
              to={prepCategoryHref}
              className="min-h-[44px] px-5 py-2.5 bg-white text-indigo-900 hover:bg-indigo-50 font-extrabold text-xs sm:text-sm rounded-xl shadow-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Explore Test Series <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* RIGHT STICKY SIDEBAR */}
        <aside className="space-y-5 lg:sticky lg:top-24 print:hidden">
          {/* Action Card: Official Links & Deadline */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
            <div className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${deadline.lightBox}`}>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                {deadline.label}
              </span>
              <span className="tabular-nums opacity-90">{deadline.hint}</span>
            </div>

            <div className="space-y-2.5">
              {primaryHref && (
                <a
                  href={primaryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {primaryLabel}
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}

              {job.officialNotificationUrl && job.applyLink && (
                <a
                  href={job.officialNotificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[42px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download Notification PDF
                </a>
              )}

              {job.officialWebsite && primaryHref !== job.officialWebsite && (
                <a
                  href={job.officialWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  <Globe className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  Official Portal
                </a>
              )}
            </div>

            {job.thumbnailImage && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={getImageUrl(job.thumbnailImage)}
                  alt={`${job.shortName || job.title} notice summary poster`}
                  className="w-full h-auto object-cover"
                />
              </div>
            )}
          </div>

          {/* Recruitment Snapshot Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
            <h3 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest mb-3">
              Recruitment Snapshot
            </h3>
            <dl className="divide-y divide-slate-100 text-xs tabular-nums">
              {[
                { label: 'Conducting Body', value: job.organization },
                { label: 'Exam Level', value: job.jobLevel === 'State' ? (job.state || 'State Govt') : 'Central (All India)' },
                { label: 'Vacancies', value: job.totalVacancies ? `${Number(job.totalVacancies).toLocaleString('en-IN')} Posts` : 'TBA' },
                { label: 'Apply Mode', value: job.applicationMode || 'Online' },
                { label: 'Start Date', value: formatReadableDate(job.applicationStartDate, 'Open') },
                { label: 'Last Date', value: formatReadableDate(job.applicationLastDate, 'Check Notice') },
              ].map((item) => (
                <div key={item.label} className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500 font-medium">{item.label}</dt>
                  <dd className="text-slate-900 font-bold text-right max-w-[180px] break-words">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Quick Dates Sidebar Preview (when important dates exist) */}
          {dateRows.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" /> Key Dates
                </h3>
              </div>
              <ol className="relative border-l-2 border-indigo-100 ml-1.5 space-y-3 tabular-nums">
                {dateRows.slice(0, 5).map((d, idx) => (
                  <li key={idx} className="pl-3.5 relative">
                    <span className="w-2 h-2 rounded-full bg-indigo-600 absolute -left-[5px] top-1.5 ring-4 ring-white" />
                    <p className="text-xs font-semibold text-slate-800">{d.event}</p>
                    {d.date && <p className="text-[11px] font-bold text-indigo-700 mt-0.5">{d.date}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Related Recruitments */}
          {relatedJobs.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" /> Related Recruitments
                </h3>
                <Link to="/government-jobs" className="text-[11px] font-bold text-indigo-600 hover:underline">
                  View All
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {relatedJobs.map((rj) => (
                  <Link
                    key={rj.id}
                    to={`/government-jobs/${rj.slug}`}
                    className="block py-3 first:pt-1 last:pb-1 group"
                  >
                    <p className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2 leading-snug">
                      {rj.title}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500 tabular-nums">
                      <span>{rj.totalVacancies ? `${Number(rj.totalVacancies).toLocaleString('en-IN')} Posts` : rj.category}</span>
                      {rj.applicationLastDate && (
                        <span className="font-semibold text-rose-600">
                          Ends {formatReadableDate(rj.applicationLastDate)}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
