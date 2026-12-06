import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  ArrowRight, Award, BarChart3, BookOpen, Brain, Calendar, CalendarClock,
  CheckCircle2, ChevronDown, ChevronRight, Clock, Compass, Download,
  FileText, HelpCircle, Languages, Layers, Link2, Lock, Play,
  RefreshCw, Share2, ShieldCheck, Sparkles, Timer, Trophy, Users,
} from 'lucide-react';
import api from '../../lib/api';
import useAuthStore from '../../store/authStore';
import usePageMeta from '../../hooks/usePageMeta';
import { getImageUrl, SERVER_URL } from '../../lib/imageUrl';
import FormattedDescription from '../../components/shared/FormattedDescription';

const fmtDuration = (mins) => {
  if (!mins) return '—';
  return mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins} Mins`;
};

const fmtAvailShort = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const fmtAvailFull = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const LANG_LABEL = {
  en: 'English',
  hi: 'Hindi',
  bilingual: 'English, Hindi',
};

const TYPE_META = {
  mock: { label: 'Mock Tests', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  sectional: { label: 'Sectional Tests', pill: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  pyp: { label: 'Previous Year', pill: 'bg-amber-50 text-amber-700 border-amber-200' },
  daily_quiz: { label: 'Daily Quiz', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

const NOTE_BADGE_STYLE = {
  pdf: 'text-red-700 bg-red-50 border-red-200',
  doc: 'text-blue-700 bg-blue-50 border-blue-200',
  image: 'text-violet-700 bg-violet-50 border-violet-200',
  link: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  none: 'text-slate-700 bg-slate-50 border-slate-200',
};

function hasPaidAccess(user) {
  const hasActiveSub =
    user?.studentSubscriptionStatus === 'active' &&
    user?.studentSubscriptionEndDate &&
    new Date(user.studentSubscriptionEndDate) > new Date();
  const inst = user?.institute;
  const isInstitutePlanActive =
    !user?.institutePremiumBlocked &&
    inst &&
    ['basic', 'pro', 'enterprise'].includes(inst.subscriptionPlan) &&
    inst.subscriptionStatus === 'active' &&
    inst.subscriptionEndDate &&
    new Date(inst.subscriptionEndDate) > new Date();
  const isStaff = ['superadmin', 'admin', 'content_manager', 'teacher'].includes(user?.role);
  return Boolean(hasActiveSub || isInstitutePlanActive || isStaff);
}

function SectionCard({ title, subtitle, icon: Icon, children, id, action }) {
  return (
    <section
      id={id}
      className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_16px_-4px_rgba(15,23,42,0.05)] p-5 sm:p-7 scroll-mt-24"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="flex items-start gap-3">
          {Icon && (
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0">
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
        {action}
      </div>
      {children}
    </section>
  );
}

function TestRowCard({ test, user, onStart, isExpanded, onToggleSyllabus, onShare }) {
  const meta = TYPE_META[test.type] || { label: test.type, pill: 'bg-slate-100 text-slate-700 border-slate-200' };
  const isStaff = ['superadmin', 'admin', 'content_manager', 'teacher'].includes(user?.role);
  const isUpcoming = Boolean(test.scheduledAt && new Date(test.scheduledAt) > new Date() && !isStaff);
  const isPaid = !test.isFree && Number(test.price) > 0;
  const isLocked = isPaid && !hasPaidAccess(user);

  const availShort = fmtAvailShort(test.scheduledAt);
  const availFull = fmtAvailFull(test.scheduledAt);
  const langText = LANG_LABEL[test.language] || 'English';

  return (
    <article
      className={`group rounded-2xl border bg-white transition-all duration-200 ${
        isUpcoming
          ? 'border-sky-200/90 bg-sky-50/[0.18] hover:border-sky-300'
          : 'border-slate-200 hover:border-indigo-300 hover:shadow-[0_6px_22px_-6px_rgba(79,70,229,0.14)]'
      }`}
    >
      <div className="p-4 sm:p-5">
        {/* Top pill strip */}
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          {test.isFree ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500 text-white shadow-xs">
              FREE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
              PRO
            </span>
          )}

          {isUpcoming && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
              <CalendarClock className="w-3 h-3" aria-hidden="true" />
              Upcoming · {availShort}
            </span>
          )}

          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border ${meta.pill}`}>
            {meta.label}
          </span>

          {test.subCategory && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600">
              {test.subCategory}
            </span>
          )}

          {test.difficultyTag && (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                test.difficultyTag === 'hard'
                  ? 'bg-red-50 text-red-600'
                  : test.difficultyTag === 'easy'
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {test.difficultyTag}
            </span>
          )}
        </div>

        {/* Main Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold text-slate-900 leading-snug group-hover:text-indigo-700 transition-colors">
              {test.title}
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs text-slate-500 font-medium tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                {test.totalQuestions || 0} Questions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                {test.totalMarks || 0} Marks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                {fmtDuration(test.duration)}
              </span>
              {Number(test.totalAttempts) > 0 && (
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  {Number(test.totalAttempts).toLocaleString('en-IN')} Attempts
                </span>
              )}
            </div>
          </div>

          {/* CTA Button */}
          <div className="flex-shrink-0 flex sm:justify-end">
            {isUpcoming ? (
              <button
                type="button"
                title={`Unlocks on ${availFull}`}
                onClick={() => toast(`Available from ${availFull}`, { icon: '📅' })}
                className="w-full sm:w-auto min-w-[146px] min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-800 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <Calendar className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                Avail From {availShort}
              </button>
            ) : isLocked ? (
              <button
                type="button"
                onClick={() => onStart(test)}
                className="w-full sm:w-auto min-w-[146px] min-h-[40px] px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-600 text-indigo-700 hover:text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Unlock Now
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStart(test)}
                className="w-full sm:w-auto min-w-[146px] min-h-[40px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                Start Now
              </button>
            )}
          </div>
        </div>

        {/* Footer utility bar: Syllabus | Language | Share */}
        <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4 flex-wrap">
            <button
              type="button"
              onClick={onToggleSyllabus}
              aria-expanded={isExpanded}
              className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-800 transition-colors focus-visible:outline-none focus-visible:underline"
            >
              Syllabus
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            <span className="text-slate-300" aria-hidden="true">|</span>

            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <Languages className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              {langText}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onShare(test)}
            className="inline-flex items-center gap-1.5 text-slate-500 hover:text-indigo-600 font-semibold transition-colors focus-visible:outline-none focus-visible:underline"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            Share
          </button>
        </div>

        {/* Expandable Syllabus & Marking Drawer */}
        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-dashed border-slate-200 bg-slate-50/70 -mx-1 px-3.5 py-3 rounded-xl">
            {test.description ? (
              <FormattedDescription content={test.description} className="!text-slate-700 text-xs" />
            ) : (
              <p className="text-xs text-slate-600 leading-relaxed">
                Covers {test.subCategory ? `${test.subCategory} under ` : ''}{test.category || 'the full exam syllabus'} with {test.totalQuestions || 0} structured questions for {test.totalMarks || 0} marks in {fmtDuration(test.duration)}.
              </p>
            )}
            <div className="flex flex-wrap gap-2 mt-2.5 text-[11px] font-semibold text-slate-600">
              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md">
                {test.negativeMarkingEnabled
                  ? `Negative Marking: -${test.negativeMarkingValue || 0.25}`
                  : 'No Negative Marking'}
              </span>
              {Number(test.passingMarks) > 0 && (
                <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md">
                  Passing Marks: {test.passingMarks}
                </span>
              )}
              {isUpcoming && (
                <span className="px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-700 rounded-md">
                  Scheduled Release: {availFull}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export default function ExamSeriesPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();

  const [series, setSeries] = useState(null);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);

  const [activeType, setActiveType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'live' | 'upcoming' | 'free'
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [expandedSyllabusId, setExpandedSyllabusId] = useState(null);
  const [noteOpen, setNoteOpen] = useState(null);
  const [faqOpen, setFaqOpen] = useState(null);

  usePageMeta({
    title: series ? `${series.title} – Mock Tests & Schedule` : 'Exam Series – Abhyo',
    description: series
      ? `Prepare for ${series.examName || series.title} with ${series.totalTests || 0}+ mock tests, upcoming test timeline, and study notes on Abhyo. ${series.tagline || ''}`
      : 'Comprehensive exam series with scheduled mock tests, study notes, and analytics.',
    canonical: series ? `/exam-series/${series.slug}` : '/exam-series',
    image: series?.thumbnail ? getImageUrl(series.thumbnail) : undefined,
    type: 'article',
  });

  useEffect(() => {
    setLoading(true);
    api
      .get(`/exam-series/${slug}`)
      .then((r) => {
        const s = r.data.data;
        setSeries(s);
        if (s?.id) {
          api
            .get(`/exam-series/${s.id}/notes/public`)
            .then((nr) => setNotes(nr.data.grouped || {}))
            .catch(() => {});
        }
      })
      .catch(() => toast.error('Series not found'))
      .finally(() => setLoading(false));
  }, [slug]);

  const allTests = series?.tests || [];
  const isStaff = ['superadmin', 'admin', 'content_manager', 'teacher'].includes(user?.role);

  const {
    typeTabs,
    subjectsInTab,
    filteredTests,
    freeCount,
    liveTests,
    upcomingTests,
  } = useMemo(() => {
    const now = Date.now();
    const isTestUpcoming = (t) => Boolean(t.scheduledAt && new Date(t.scheduledAt).getTime() > now && !isStaff);

    const countsByType = allTests.reduce((acc, t) => {
      acc[t.type] = (acc[t.type] || 0) + 1;
      return acc;
    }, {});

    const tabs = [
      { id: 'all', label: 'All Tests', count: allTests.length },
      ...['mock', 'sectional', 'pyp', 'daily_quiz']
        .filter((k) => countsByType[k] > 0)
        .map((k) => ({ id: k, label: TYPE_META[k]?.label || k, count: countsByType[k] })),
    ];

    const byType = activeType === 'all' ? allTests : allTests.filter((t) => t.type === activeType);
    const subjSet = Array.from(new Set(byType.map((t) => t.subCategory).filter(Boolean)));

    const filtered = byType.filter((t) => {
      if (subjectFilter !== 'all' && t.subCategory !== subjectFilter) return false;
      if (statusFilter === 'live') return !isTestUpcoming(t);
      if (statusFilter === 'upcoming') return isTestUpcoming(t);
      if (statusFilter === 'free') return Boolean(t.isFree);
      return true;
    });

    const free = allTests.filter((t) => t.isFree).length;
    const live = allTests.filter((t) => !isTestUpcoming(t));
    const upcoming = allTests.filter((t) => isTestUpcoming(t));

    return {
      typeTabs: tabs,
      subjectsInTab: subjSet,
      filteredTests: filtered,
      freeCount: free,
      liveTests: live,
      upcomingTests: upcoming,
    };
  }, [allTests, activeType, statusFilter, subjectFilter, isStaff]);

  const handleStartTest = (test) => {
    if (test.scheduledAt && new Date(test.scheduledAt) > new Date() && !isStaff) {
      toast(`Available from ${fmtAvailFull(test.scheduledAt)}`, { icon: '📅' });
      return;
    }
    if (!isAuthenticated) {
      toast.error('Please login to attempt tests');
      navigate('/login');
      return;
    }
    const isPaid = !test.isFree && Number(test.price) > 0;
    if (isPaid && !hasPaidAccess(user)) {
      toast('Premium test — upgrade a plan to unlock', { duration: 4000 });
      navigate('/student/subscription');
      return;
    }
    navigate(`/test/${test.id}/lobby`);
  };

  const handleShareTest = async (test) => {
    const shareUrl = `${window.location.origin}/exam-series/${series?.slug || slug}#tests`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: test.title,
          text: `Check out "${test.title}" on Abhyo`,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Series link copied to clipboard');
    } catch {
      toast.error('Could not copy link');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center flex-col gap-4">
        <div
          className="w-10 h-10 rounded-full animate-spin"
          style={{ border: '3px solid #e0e7ff', borderTopColor: '#4f46e5' }}
        />
        <p className="text-sm text-slate-500 font-medium">Loading exam series…</p>
      </div>
    );
  }

  if (!series) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center flex-col gap-3 px-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
          <BookOpen className="w-7 h-7" aria-hidden="true" />
        </div>
        <p className="font-bold text-slate-900 text-lg">Exam series not found</p>
        <p className="text-sm text-slate-500 max-w-sm">
          This test pack may have been updated or moved. Browse all active exam series instead.
        </p>
        <Link
          to="/exam-series"
          className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition-colors"
        >
          Browse Exam Series <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  const totalNotes = Object.values(notes).reduce((a, arr) => a + arr.length, 0);
  const heroBgUrl = series.thumbnail
    ? getImageUrl(series.thumbnail)
    : 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?ixlib=rb-4.0.3&auto=format&fit=crop&w=1600&q=80';
  const primaryTest = liveTests[0] || allTests[0];
  const hasExamDetailsSection = Boolean(
    series.description ||
      series.highlights?.some(Boolean) ||
      series.examPattern?.some((p) => p?.subject || p?.paper) ||
      series.importantDates?.some((d) => d?.date) ||
      series.eligibility?.some((e) => e?.value)
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans overflow-x-hidden">
      {/* ── HERO ── */}
      <section className="relative overflow-hidden bg-slate-950 pt-24 sm:pt-28 pb-10 sm:pb-12">
        <div className="absolute inset-0 z-0">
          <img src={heroBgUrl} alt="" className="w-full h-full object-cover opacity-20 mix-blend-luminosity" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/92 to-indigo-950/80" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/50" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 relative z-10 flex flex-col items-start gap-4">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-indigo-300 font-medium flex-wrap">
            <Link to="/" className="hover:text-white transition-colors">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 text-indigo-400/60" aria-hidden="true" />
            <Link to="/exam-series" className="hover:text-white transition-colors">Exam Series</Link>
            <ChevronRight className="w-3.5 h-3.5 text-indigo-400/60" aria-hidden="true" />
            <span className="text-white/90 truncate max-w-[260px] sm:max-w-md">{series.title}</span>
          </nav>

          {/* Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200">
              {series.category}
            </span>
            {series.isFeatured && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200">
                <Sparkles className="w-3 h-3" aria-hidden="true" /> Featured
              </span>
            )}
            <span
              className={`text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full border ${
                series.isFree
                  ? 'bg-emerald-500/20 border-emerald-400/30 text-emerald-200'
                  : 'bg-violet-500/20 border-violet-400/30 text-violet-200'
              }`}
            >
              {series.isFree ? 'Free Access' : 'Pro Series'}
            </span>
          </div>

          {/* Title & Tagline */}
          <div className="max-w-4xl">
            <h1 className="text-2xl sm:text-3xl lg:text-[2.5rem] font-black text-white leading-tight tracking-tight">
              {series.title}
            </h1>
            {series.tagline && (
              <p className="text-sm sm:text-base text-slate-300 mt-2 max-w-2xl leading-relaxed">
                {series.tagline}
              </p>
            )}
          </div>

          {/* Linked Govt Exams */}
          {Array.isArray(series.linkedExams) && series.linkedExams.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">Prepares For:</span>
              {series.linkedExams.map((examSlug) => (
                <Link
                  key={examSlug}
                  to={`/government-jobs/${examSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors"
                >
                  <span>{examSlug.replace(/-/g, ' ').toUpperCase()}</span>
                  <span className="text-[11px] text-amber-300 font-medium inline-flex items-center gap-0.5">
                    Exam Details <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          )}

          {/* Hero Action Buttons */}
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href="#tests"
              className="min-h-[42px] px-5 py-2.5 bg-white text-indigo-950 hover:bg-indigo-50 font-extrabold rounded-xl text-sm inline-flex items-center gap-2 shadow-lg transition-colors"
            >
              <Play className="w-4 h-4 fill-current text-indigo-600" aria-hidden="true" />
              Explore Test Series
            </a>
            {upcomingTests.length > 0 && (
              <a
                href="#tests"
                onClick={() => {
                  setActiveType('all');
                  setStatusFilter('upcoming');
                }}
                className="min-h-[42px] px-4 py-2.5 bg-sky-500/20 border border-sky-400/30 hover:bg-sky-500/30 text-sky-100 font-bold rounded-xl text-sm inline-flex items-center gap-2 transition-colors"
              >
                <CalendarClock className="w-4 h-4" aria-hidden="true" />
                Upcoming Timeline ({upcomingTests.length})
              </a>
            )}
            {totalNotes > 0 && (
              <a
                href="#notes"
                className="min-h-[42px] px-4 py-2.5 bg-slate-900/70 border border-slate-700 hover:border-indigo-400/60 text-white font-bold rounded-xl text-sm inline-flex items-center gap-2 transition-colors"
              >
                <FileText className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                Study Notes ({totalNotes})
              </a>
            )}
          </div>

          {/* Stats Strip */}
          <div className="w-full max-w-5xl border-t border-white/10 pt-5 mt-2 flex flex-wrap items-center gap-3 tabular-nums">
            {[
              { icon: Layers, label: 'Total Tests', val: allTests.length || series.totalTests || 0 },
              { icon: CheckCircle2, label: 'Free Tests', val: freeCount },
              ...(upcomingTests.length > 0
                ? [{ icon: CalendarClock, label: 'Upcoming', val: upcomingTests.length }]
                : []),
              ...(totalNotes > 0 ? [{ icon: FileText, label: 'Study Notes', val: totalNotes }] : []),
              { icon: Users, label: 'Aspirants', val: series.totalStudents || '1,000+' },
            ].map(({ icon: StatIcon, label, val }) => (
              <div
                key={label}
                className="flex items-center gap-2.5 px-3.5 py-2 bg-white/[0.06] border border-white/10 rounded-xl"
              >
                <StatIcon className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                <div>
                  <div className="text-sm font-extrabold text-white leading-none">{val}</div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider mt-1">
                    {label}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── MAIN CONTENT + STICKY SIDEBAR ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-7 items-start">
        {/* LEFT COLUMN */}
        <div className="flex flex-col gap-6 min-w-0">
          {/* 1. MOCK TESTS & TEST TIMELINE */}
          <SectionCard
            id="tests"
            icon={Layers}
            title={`${series.examName || series.title} Test Series (${allTests.length})`}
            subtitle={
              upcomingTests.length > 0
                ? `${liveTests.length} live now · ${upcomingTests.length} scheduled upcoming`
                : 'Attempt full-length & chapter-wise practice tests'
            }
          >
            {allTests.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                <CalendarClock className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
                <p className="font-bold text-slate-800 text-sm">Tests are being scheduled for this series</p>
                <p className="text-xs text-slate-500 mt-1">Check back soon for mock tests and release dates.</p>
              </div>
            ) : (
              <>
                {/* Type Underline Tabs */}
                <div className="border-b border-slate-200 -mx-1 px-1 mb-4 overflow-x-auto">
                  <div className="flex items-center gap-6 min-w-max">
                    {typeTabs.map((tab) => {
                      const active = activeType === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveType(tab.id);
                            setSubjectFilter('all');
                          }}
                          className={`pb-3 text-xs sm:text-sm font-bold whitespace-nowrap border-b-2 transition-colors focus-visible:outline-none ${
                            active
                              ? 'border-indigo-600 text-indigo-600'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {tab.label}{' '}
                          <span className={`ml-0.5 tabular-nums ${active ? 'text-indigo-600' : 'text-slate-400'}`}>
                            ({tab.count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-filters: Status/Schedule + Subject Pills */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'live', label: `Live Now (${liveTests.length})` },
                      ...(upcomingTests.length > 0
                        ? [{ id: 'upcoming', label: `Upcoming (${upcomingTests.length})` }]
                        : []),
                      ...(freeCount > 0 ? [{ id: 'free', label: `Free (${freeCount})` }] : []),
                    ].map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setStatusFilter(pill.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          statusFilter === pill.id
                            ? 'bg-slate-800 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}

                    {subjectsInTab.length > 0 && (
                      <>
                        <span className="text-slate-300 mx-1 hidden sm:inline" aria-hidden="true">|</span>
                        <button
                          type="button"
                          onClick={() => setSubjectFilter('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            subjectFilter === 'all'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          All Subjects
                        </button>
                        {subjectsInTab.map((subj) => (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => setSubjectFilter(subj)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              subjectFilter === subj
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {subj}
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                  <span className="text-xs text-slate-400 font-medium tabular-nums">
                    Showing {filteredTests.length} test{filteredTests.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Upcoming Release Timeline Banner */}
                {upcomingTests.length > 0 && statusFilter !== 'live' && (
                  <div className="mb-4 px-4 py-3 rounded-xl bg-sky-50 border border-sky-200/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 text-xs text-sky-900">
                      <CalendarClock className="w-4 h-4 text-sky-600 flex-shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Release Schedule:</strong> {upcomingTests.length} upcoming test
                        {upcomingTests.length > 1 ? 's' : ''} queued — next test (
                        <strong>{upcomingTests[0].title}</strong>) unlocks{' '}
                        <strong>{fmtAvailShort(upcomingTests[0].scheduledAt)}</strong>.
                      </span>
                    </div>
                    {statusFilter !== 'upcoming' && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('upcoming')}
                        className="text-xs font-bold text-sky-700 hover:text-sky-900 underline"
                      >
                        View Timeline
                      </button>
                    )}
                  </div>
                )}

                {/* Test Rows */}
                {filteredTests.length === 0 ? (
                  <div className="text-center py-10 px-4 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-sm font-bold text-slate-700">No tests match these filters</p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveType('all');
                        setStatusFilter('all');
                        setSubjectFilter('all');
                      }}
                      className="mt-2 text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Reset all filters
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {filteredTests.map((t) => (
                      <TestRowCard
                        key={t.id}
                        test={t}
                        user={user}
                        onStart={handleStartTest}
                        isExpanded={expandedSyllabusId === t.id}
                        onToggleSyllabus={() => setExpandedSyllabusId((prev) => (prev === t.id ? null : t.id))}
                        onShare={handleShareTest}
                      />
                    ))}
                  </div>
                )}

                {/* Guest Login Strip */}
                {!isAuthenticated && (
                  <div className="mt-5 p-4 bg-indigo-50/80 border border-indigo-200 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-center sm:text-left">
                      <Lock className="w-4 h-4 text-indigo-600 flex-shrink-0 hidden sm:block" aria-hidden="true" />
                      <div>
                        <p className="font-bold text-indigo-950 text-sm">Sign in to attempt tests &amp; track your All-India Rank</p>
                        <p className="text-xs text-indigo-700">Create a free account to attempt free tests and save analytics.</p>
                      </div>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('/login')}
                        className="min-h-[38px] px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-colors"
                      >
                        Login
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/register')}
                        className="min-h-[38px] px-4 py-1.5 bg-white text-indigo-700 font-bold text-xs rounded-lg border border-indigo-200 hover:bg-indigo-50 transition-colors"
                      >
                        Register Free
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </SectionCard>

          {/* 2. EXAM SERIES OVERVIEW & PATTERN (renders when populated) */}
          {hasExamDetailsSection && (
            <SectionCard
              id="overview"
              icon={BookOpen}
              title={`About ${series.examName || series.title}`}
              subtitle="Exam pattern, important dates, highlights & eligibility"
            >
              <div className="space-y-6">
                {series.description && <FormattedDescription content={series.description} />}

                {series.highlights?.some(Boolean) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {series.highlights.filter(Boolean).map((item, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}

                {series.examPattern?.some((p) => p?.subject || p?.paper) && (
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">Exam Pattern</h3>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2.5">Paper / Subject</th>
                            <th className="px-3.5 py-2.5">Questions</th>
                            <th className="px-3.5 py-2.5">Marks</th>
                            <th className="px-3.5 py-2.5">Duration</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {series.examPattern
                            .filter((p) => p?.subject || p?.paper)
                            .map((p, idx) => (
                              <tr key={idx}>
                                <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                                  {p.paper ? `${p.paper} — ` : ''}{p.subject}
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-600">{p.questions || '—'}</td>
                                <td className="px-3.5 py-2.5 text-slate-600">{p.marks || '—'}</td>
                                <td className="px-3.5 py-2.5 text-slate-600">{p.time || '—'}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {series.importantDates?.some((d) => d?.date) && (
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">Important Dates</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {series.importantDates
                        .filter((d) => d?.date)
                        .map((d, idx) => (
                          <div key={idx} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                            <span className="font-semibold text-slate-600">{d.event}</span>
                            <span className="font-bold text-slate-900 tabular-nums">{d.date}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* 3. STUDY NOTES */}
          {Object.keys(notes).length > 0 && (
            <SectionCard
              id="notes"
              icon={FileText}
              title="Study Notes &amp; Materials"
              subtitle="Download curated subject-wise PDFs and quick revision sheets"
            >
              <div className="flex flex-col gap-5">
                {Object.entries(notes).map(([subject, subjectNotes]) => (
                  <div key={subject}>
                    <p className="text-xs font-extrabold text-indigo-600 uppercase tracking-wider mb-2.5">
                      {subject}
                    </p>
                    <div className="flex flex-col gap-2">
                      {subjectNotes.map((note) => {
                        const isExpanded = noteOpen === note.id;
                        const tCls = NOTE_BADGE_STYLE[note.fileType] || NOTE_BADGE_STYLE.none;
                        const isNoteLocked = !note.isFree && !hasPaidAccess(user);
                        const fileHref = note.fileUrl
                          ? (note.fileUrl.startsWith('http') ? note.fileUrl : `${SERVER_URL}${note.fileUrl}`)
                          : '';
                        const thumbSrc = note.thumbnail
                          ? (note.thumbnail.startsWith('http') ? note.thumbnail : `${SERVER_URL}${note.thumbnail}`)
                          : '';

                        return (
                          <div
                            key={note.id}
                            className={`border rounded-xl overflow-hidden transition-colors ${
                              isExpanded ? 'border-indigo-200 bg-indigo-50/30' : 'border-slate-200 bg-white'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setNoteOpen(isExpanded ? null : note.id)}
                              className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                            >
                              {thumbSrc ? (
                                <div className="w-16 h-14 rounded-lg overflow-hidden flex-shrink-0 border border-slate-200 bg-slate-50">
                                  <img src={thumbSrc} alt="" className="w-full h-full object-cover" />
                                </div>
                              ) : (
                                <div className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-100 text-slate-600 flex-shrink-0">
                                  <FileText className="w-5 h-5" aria-hidden="true" />
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="font-bold text-slate-900 text-sm truncate">{note.title}</p>
                                {note.description && (
                                  <p className="text-xs text-slate-500 truncate mt-0.5">{note.description}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                {!note.isFree && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700">
                                    PRO
                                  </span>
                                )}
                                {note.fileType !== 'none' && (
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase ${tCls}`}>
                                    {note.fileType}
                                  </span>
                                )}
                                <ChevronDown
                                  className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                  aria-hidden="true"
                                />
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="px-4 pb-4 border-t border-slate-100">
                                {!isAuthenticated ? (
                                  <div className="mt-3 p-4 bg-indigo-50 border border-indigo-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <p className="font-bold text-indigo-900 text-xs">Login required to view or download study notes</p>
                                    </div>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        onClick={() => navigate('/login')}
                                        className="px-4 py-1.5 bg-indigo-600 text-white font-bold text-xs rounded-lg"
                                      >
                                        Login
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => navigate('/register')}
                                        className="px-4 py-1.5 bg-white text-indigo-700 font-bold text-xs rounded-lg border border-indigo-200"
                                      >
                                        Register Free
                                      </button>
                                    </div>
                                  </div>
                                ) : isNoteLocked ? (
                                  <div className="mt-3 p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                                    <p className="font-bold text-amber-900 text-xs">Upgrade to Pro to unlock this study material</p>
                                    <button
                                      type="button"
                                      onClick={() => navigate('/student/subscription')}
                                      className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-lg"
                                    >
                                      Upgrade to Pro
                                    </button>
                                  </div>
                                ) : (
                                  <div className="pt-3 flex flex-col gap-3">
                                    {note.content && <FormattedDescription content={note.content} />}
                                    <div className="flex flex-wrap gap-2">
                                      {fileHref && (
                                        <a
                                          href={fileHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-lg border ${tCls} hover:shadow-xs transition-all`}
                                        >
                                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                          Download {note.fileType.toUpperCase()}
                                        </a>
                                      )}
                                      {note.externalLink && (
                                        <a
                                          href={note.externalLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-lg border bg-emerald-50 border-emerald-200 text-emerald-700 hover:shadow-xs transition-all"
                                        >
                                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" /> Open Link
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {/* 4. PREPARATION ROADMAP */}
          <SectionCard
            icon={Compass}
            title="Preparation Roadmap"
            subtitle="Structured 4-step system designed to maximize your final exam score"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                { step: '01', title: 'Study Notes', desc: 'Revise key concepts and formula sheets before attempting.', icon: BookOpen, col: 'from-blue-500 to-indigo-600' },
                { step: '02', title: 'Timed Mocks', desc: 'Attempt scheduled tests under authentic exam timers.', icon: Timer, col: 'from-indigo-500 to-violet-600' },
                { step: '03', title: 'Deep Analytics', desc: 'Diagnose accuracy, speed, and subject-level bottlenecks.', icon: BarChart3, col: 'from-violet-500 to-fuchsia-600' },
                { step: '04', title: 'Rank Boost', desc: 'Re-practice weak chapters to stay ahead of the cutoff.', icon: Trophy, col: 'from-emerald-500 to-teal-600' },
              ].map((s) => {
                const StepIcon = s.icon;
                return (
                  <div
                    key={s.step}
                    className="relative bg-slate-50 border border-slate-200/80 rounded-xl p-4 hover:bg-white hover:border-indigo-200 transition-colors"
                  >
                    <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${s.col} text-white flex items-center justify-center shadow-xs mb-3`}>
                      <StepIcon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <span className="absolute top-3.5 right-3.5 text-xs font-black text-slate-300 tabular-nums">
                      {s.step}
                    </span>
                    <h3 className="font-extrabold text-slate-900 text-sm mb-1">{s.title}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{s.desc}</p>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* 5. KEY FEATURES */}
          <SectionCard
            icon={Sparkles}
            title="Why Choose Abhyo Test Series"
            subtitle="Built to match real online examination interfaces and scoring patterns"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[
                { title: 'Real Exam Interface', desc: 'Attempt tests in a distraction-free CBT layout aligned with official portals.', icon: Layers },
                { title: 'Topic-Wise Analytics', desc: 'Pinpoint accurate vs weak subjects with clear section breakdowns.', icon: Brain },
                { title: 'All-India Leaderboard', desc: 'Benchmark your speed and score live against thousands of peers.', icon: Trophy },
                { title: 'Detailed Solutions', desc: 'Step-by-step explanations after submission to lock in concepts.', icon: CheckCircle2 },
                { title: 'Scheduled Releases', desc: 'Follow a steady test timeline with fresh full & chapter mocks.', icon: CalendarClock },
                { title: 'Unlimited Re-attempts', desc: 'Revisit missed questions anytime to raise consistency.', icon: RefreshCw },
              ].map((f) => {
                const FeatIcon = f.icon;
                return (
                  <div key={f.title} className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white transition-colors">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-2.5">
                      <FeatIcon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm mb-1">{f.title}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* 6. FAQs (when populated) */}
          {Array.isArray(series.faqs) && series.faqs.some((f) => f?.question) && (
            <SectionCard icon={HelpCircle} title="Frequently Asked Questions">
              <div className="flex flex-col gap-2">
                {series.faqs
                  .filter((f) => f?.question)
                  .map((faq, idx) => {
                    const open = faqOpen === idx;
                    return (
                      <div key={idx} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <button
                          type="button"
                          onClick={() => setFaqOpen(open ? null : idx)}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                        >
                          <span className="font-bold text-xs sm:text-sm text-slate-900">{faq.question}</span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                        {open && (
                          <div className="px-4 pb-3.5 pt-1 text-xs text-slate-600 leading-relaxed border-t border-slate-100">
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </SectionCard>
          )}
        </div>

        {/* STICKY SIDEBAR */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          {/* Primary Series CTA */}
          <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-700 rounded-2xl p-5 text-white shadow-lg shadow-indigo-500/20">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center mb-3">
              <Trophy className="w-5 h-5 text-amber-300" aria-hidden="true" />
            </div>
            <h3 className="font-extrabold text-base leading-snug">
              Crack {series.examName || series.title}
            </h3>
            <p className="text-indigo-100 text-xs mt-1 mb-4">
              {freeCount > 0
                ? `Start practicing with ${freeCount} free test${freeCount > 1 ? 's' : ''} right now.`
                : 'Timed tests with detailed solutions and rankings.'}
            </p>
            {primaryTest ? (
              <button
                type="button"
                onClick={() => handleStartTest(primaryTest)}
                className="w-full min-h-[42px] py-2.5 px-4 bg-white text-indigo-700 hover:bg-indigo-50 font-extrabold text-xs sm:text-sm rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                {liveTests.length > 0 ? 'Start Live Test' : `Avail From ${fmtAvailShort(primaryTest.scheduledAt)}`}
              </button>
            ) : (
              <p className="text-xs text-indigo-200 font-semibold">Tests launching soon</p>
            )}
          </div>

          {/* Series Stats */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
            <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-widest mb-3">
              Series Breakdown
            </p>
            <div className="divide-y divide-slate-100 tabular-nums">
              {[
                { icon: Layers, label: 'Total Tests', val: allTests.length || series.totalTests || 0 },
                { icon: CheckCircle2, label: 'Free Tests', val: freeCount },
                { icon: CalendarClock, label: 'Upcoming Tests', val: upcomingTests.length },
                { icon: FileText, label: 'Study Notes', val: totalNotes },
                { icon: Users, label: 'Enrolled', val: series.totalStudents || '1,000+' },
              ].map(({ icon: StatIcon, label, val }) => (
                <div key={label} className="flex justify-between items-center py-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-600 font-medium">
                    <StatIcon className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    {label}
                  </span>
                  <span className="font-extrabold text-slate-900">{val}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Timeline Preview (only when future tests exist) */}
          {upcomingTests.length > 0 && (
            <div className="bg-white rounded-2xl border border-sky-200 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[11px] font-extrabold text-sky-700 uppercase tracking-widest flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" /> Upcoming Schedule
                </p>
                <span className="text-[11px] font-bold text-sky-600 tabular-nums">{upcomingTests.length}</span>
              </div>
              <ol className="relative border-l-2 border-sky-100 ml-1.5 space-y-3">
                {upcomingTests.slice(0, 5).map((t) => (
                  <li key={t.id} className="pl-3.5 relative">
                    <span className="w-2 h-2 rounded-full bg-sky-500 absolute -left-[5px] top-1.5 ring-4 ring-white" />
                    <p className="text-xs font-bold text-slate-800 line-clamp-1">{t.title}</p>
                    <p className="text-[11px] font-semibold text-sky-600 mt-0.5">
                      Avail From {fmtAvailShort(t.scheduledAt)}
                    </p>
                  </li>
                ))}
              </ol>
              {upcomingTests.length > 5 && (
                <a
                  href="#tests"
                  onClick={() => setStatusFilter('upcoming')}
                  className="mt-3 block text-xs font-bold text-indigo-600 hover:underline"
                >
                  View all {upcomingTests.length} scheduled tests →
                </a>
              )}
            </div>
          )}

          {/* Preparation Tips */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5">
            <p className="font-extrabold text-amber-900 text-xs uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-600" aria-hidden="true" /> Exam Strategy
            </p>
            <ul className="space-y-2">
              {[
                'Attempt scheduled mocks on release day to gauge percentile',
                'Review incorrect & skipped solutions immediately after submission',
                'Focus sectional practice on lowest-accuracy topics',
                'Revisit bookmarked concepts every weekend',
              ].map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-xs text-amber-900/90 font-medium leading-relaxed">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
            <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">
              Quick Links
            </p>
            <div className="divide-y divide-slate-100">
              {[
                { label: 'All Exam Series', href: '/exam-series', isAnchor: false },
                ...(totalNotes > 0 ? [{ label: 'Study Notes', href: '#notes', isAnchor: true }] : []),
                { label: 'All-India Leaderboard', href: '/student/leaderboard', isAnchor: false },
                { label: 'Browse All Tests', href: '/student/tests', isAnchor: false },
              ].map((item) =>
                item.isAnchor ? (
                  <a
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between py-2.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
                  >
                    {item.label}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                  </a>
                ) : (
                  <Link
                    key={item.href}
                    to={item.href}
                    className="flex items-center justify-between py-2.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
                  >
                    {item.label}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                  </Link>
                )
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
