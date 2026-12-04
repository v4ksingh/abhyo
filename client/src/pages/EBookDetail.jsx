import { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Eye,
  FileText,
  Gift,
  Globe,
  GraduationCap,
  HardDrive,
  Heart,
  Landmark,
  Layers,
  Lock,
  MessageSquare,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Unlock,
  Users,
  Calculator,
  Cpu,
  FlaskConical,
} from "lucide-react";
import api from "../lib/api";
import useAuthStore from "../store/authStore";
import { getImageUrl } from "../lib/imageUrl";
import usePageMeta from "../hooks/usePageMeta";

function getCategoryCoverIcon(category = "") {
  const normalized = String(category).toLowerCase();
  if (normalized.includes("upsc") || normalized.includes("psc") || normalized.includes("polity")) {
    return Landmark;
  }
  if (normalized.includes("ssc") || normalized.includes("math") || normalized.includes("quant") || normalized.includes("bank")) {
    return Calculator;
  }
  if (normalized.includes("defen") || normalized.includes("police") || normalized.includes("nda") || normalized.includes("cds")) {
    return Shield;
  }
  if (normalized.includes("tech") || normalized.includes("computer") || normalized.includes("coding")) {
    return Cpu;
  }
  if (normalized.includes("science") || normalized.includes("neet") || normalized.includes("jee")) {
    return FlaskConical;
  }
  if (normalized.includes("teach") || normalized.includes("ctet") || normalized.includes("tet")) {
    return GraduationCap;
  }
  return BookOpen;
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function parseTags(rawTags) {
  if (Array.isArray(rawTags)) return rawTags.filter(Boolean);
  if (typeof rawTags === "string") {
    try {
      const parsed = JSON.parse(rawTags);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function EBookDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tocOpen, setTocOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState(false);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setImgError(false);
    setHasPurchased(false);
    api
      .get(`/ebooks/public/${slug}`)
      .then((res) => setBook(res.data?.data || null))
      .catch(() => setError("eBook not found or unavailable."))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!book?.id || !isAuthenticated) return;
    api
      .get(`/ebooks/has-purchased/${book.id}`)
      .then((res) => setHasPurchased(Boolean(res.data?.hasPurchased)))
      .catch(() => {});
  }, [book?.id, isAuthenticated]);

  const cleanDescription = book?.description
    ? String(book.description).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    : "";

  usePageMeta({
    title: book ? `${book.title} – eBook` : "eBook Details",
    description: cleanDescription
      ? cleanDescription.slice(0, 155)
      : "Download exam-focused study guides, solved papers, and digital eBooks in PDF format on Abhyo.",
    canonical: `/ebooks/${slug}`,
  });

  const isFreeAccess = Boolean(book && (book.isFree || book.accessType === "free"));
  const isPlan = book?.accessType === "plan";

  // Check if the logged-in user has an active plan subscription
  const hasPlan = Boolean(
    isAuthenticated &&
      (["superadmin", "admin", "content_manager", "teacher"].includes(user?.role) ||
        (["active", "trial"].includes(user?.studentSubscriptionStatus) &&
          (!user?.studentSubscriptionEndDate || new Date(user.studentSubscriptionEndDate) > new Date())) ||
        (user?.studentSubscriptionPlan &&
          user?.studentSubscriptionPlan !== "free" &&
          user?.studentSubscriptionStatus !== "expired") ||
        (user?.institute?.subscriptionStatus === "active" && user?.institute?.subscriptionPlan !== "free"))
  );

  const canDownload = Boolean(isFreeAccess || hasPurchased || (isPlan && hasPlan));

  const priceNum = Number(book?.price || 0);
  const mrpNum = Number(book?.mrp || 0);
  const discountPct =
    !isFreeAccess && mrpNum > priceNum && mrpNum > 0
      ? Math.round(((mrpNum - priceNum) / mrpNum) * 100)
      : 0;
  const savingsAmount = !isFreeAccess && mrpNum > priceNum ? Math.round(mrpNum - priceNum) : 0;

  const handleDownload = async () => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    const toastId = toast.loading("Preparing download...");
    try {
      const res = await api.get(`/ebooks/download/${book.id}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${book.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Download started!", { id: toastId });
    } catch (err) {
      toast.error(err.response?.data?.error || "Download failed. Please try again.", { id: toastId });
    }
  };

  const handleBuy = () => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    // Store ebook in sessionStorage so checkout page can render without extra API call
    sessionStorage.setItem(
      `ebook_checkout_${book.id}`,
      JSON.stringify({
        id: book.id,
        title: book.title,
        author: book.author,
        price: book.price,
        mrp: book.mrp,
        coverImage: book.coverImage,
        slug: book.slug,
      })
    );
    navigate(`/ebook-checkout/${book.id}`);
  };

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);
      }
      setCopied(true);
      toast.success("eBook link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleToggleLike = () => {
    setLiked((prev) => {
      const next = !prev;
      toast.success(next ? "Saved to favorites" : "Removed from favorites");
      return next;
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFF]">
        <div className="bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] pt-24 sm:pt-28 pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse motion-reduce:animate-none">
            <div className="h-4 w-48 bg-white/15 rounded mb-8" />
            <div className="flex flex-col md:flex-row gap-8 items-start">
              <div className="w-48 sm:w-56 aspect-[3/4] rounded-2xl bg-white/10 shrink-0 mx-auto md:mx-0" />
              <div className="flex-1 space-y-4 w-full">
                <div className="flex gap-2">
                  <div className="h-6 w-28 bg-white/15 rounded-full" />
                  <div className="h-6 w-24 bg-white/15 rounded-full" />
                </div>
                <div className="h-9 w-3/4 bg-white/15 rounded-lg" />
                <div className="h-5 w-1/3 bg-white/10 rounded" />
                <div className="h-4 w-2/3 bg-white/10 rounded" />
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse motion-reduce:animate-none">
          <div className="lg:col-span-8 space-y-6">
            <div className="h-56 bg-white rounded-2xl border border-indigo-100" />
            <div className="h-44 bg-white rounded-2xl border border-indigo-100" />
          </div>
          <div className="lg:col-span-4">
            <div className="h-96 bg-white rounded-2xl border border-indigo-100" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !book) {
    return (
      <div className="min-h-screen bg-[#F8FAFF] pt-28 sm:pt-32 pb-16 px-4">
        <div className="max-w-xl mx-auto bg-white rounded-2xl border border-indigo-100 shadow-sm p-8 sm:p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center mx-auto mb-5">
            <AlertCircle className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">eBook Not Found</h1>
          <p className="text-slate-600 mb-6">
            {error || "This eBook may have been unpublished or moved. Explore our digital library for other study guides."}
          </p>
          <Link
            to="/ebooks"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to eBook Store
          </Link>
        </div>
      </div>
    );
  }

  const CoverFallbackIcon = getCategoryCoverIcon(book.category);
  const coverSrc = book.coverImage ? getImageUrl(book.coverImage) : null;
  const tags = parseTags(book.tags);
  const fileSizeText = formatFileSize(book.fileSize);
  const publishedText = formatDate(book.createdAt);

  const specs = [
    { label: "Format", value: "PDF (Digital)", icon: FileText },
    { label: "Language", value: book.language || "English", icon: Globe },
    book.totalPages > 0 ? { label: "Pages", value: `${book.totalPages} pages`, icon: BookOpen } : null,
    fileSizeText ? { label: "File Size", value: fileSizeText, icon: HardDrive } : null,
    { label: "Category", value: book.category || "General", icon: Layers },
    { label: "Author", value: book.author || "Abhyo Editorial Team", icon: Users },
    publishedText ? { label: "Published", value: publishedText, icon: Calendar } : null,
    {
      label: "Access",
      value: isFreeAccess ? "Free Download" : isPlan ? "All-Access Plan" : "One-time Purchase",
      icon: canDownload ? Unlock : Lock,
    },
  ].filter(Boolean);

  const highlights = [
    {
      title: "Instant Verified PDF Delivery",
      detail: "Download immediately after unlocking with zero waiting time.",
    },
    {
      title: "Cross-Device Reading",
      detail: "Clean PDF formatting optimized for desktop, tablet, and smartphone.",
    },
    {
      title: "Exam-Focused Coverage",
      detail: "Curated structure aligned with recent syllabus patterns and core concepts.",
    },
    {
      title: "Persistent Library Access",
      detail: "Purchased eBooks remain accessible anytime under your My eBooks library.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFF] text-slate-900 pb-28 lg:pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] text-white pt-24 sm:pt-28 pb-12 sm:pb-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-indigo-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-violet-500/15 blur-3xl"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-indigo-200 mb-6 sm:mb-8">
            <Link
              to="/"
              className="hover:text-white transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              Home
            </Link>
            <ChevronRight className="w-4 h-4 text-indigo-300/70 shrink-0" aria-hidden="true" />
            <Link
              to="/ebooks"
              className="hover:text-white transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              eBooks
            </Link>
            {book.category && (
              <>
                <ChevronRight className="w-4 h-4 text-indigo-300/70 shrink-0" aria-hidden="true" />
                <Link
                  to={`/ebooks?category=${encodeURIComponent(book.category)}`}
                  className="hover:text-white transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {book.category}
                </Link>
              </>
            )}
            <ChevronRight className="w-4 h-4 text-indigo-300/70 shrink-0" aria-hidden="true" />
            <span className="text-white font-medium truncate max-w-[220px] sm:max-w-md" aria-current="page">
              {book.title}
            </span>
          </nav>

          {/* Hero Two-Column Layout */}
          <div className="flex flex-col md:flex-row gap-8 lg:gap-10 items-center md:items-start">
            {/* 3D Book Cover Stage */}
            <div className="w-48 sm:w-56 md:w-60 shrink-0">
              <div className="relative aspect-[3/4] rounded-r-2xl rounded-l-md overflow-hidden shadow-2xl shadow-black/50 border border-white/15 bg-gradient-to-br from-[#4F46E5] via-[#4338CA] to-[#1E1B4B]">
                {/* Spine highlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-black/40 via-white/15 to-transparent z-10"
                />

                {coverSrc && !imgError ? (
                  <img
                    src={coverSrc}
                    alt={`${book.title} book cover`}
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center mb-3">
                      <CoverFallbackIcon className="w-8 h-8 text-white" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200 line-clamp-1 mb-1">
                      {book.category || "Abhyo Digital"}
                    </p>
                    <p className="text-sm font-bold text-white line-clamp-3 leading-snug">
                      {book.title}
                    </p>
                  </div>
                )}

                {book.isFeatured && (
                  <div className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-bold shadow">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Featured
                  </div>
                )}
              </div>
            </div>

            {/* Metadata Column */}
            <div className="flex-1 min-w-0 text-center md:text-left">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-3.5">
                {book.category && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-indigo-100 border border-white/15">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    {book.category}
                  </span>
                )}

                {isFreeAccess ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                    <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                    Free PDF
                  </span>
                ) : isPlan ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-400/20 text-amber-200 border border-amber-300/30">
                    <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                    Included in Plan
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-400/20 text-indigo-100 border border-indigo-300/30">
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    Premium PDF
                  </span>
                )}

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-indigo-100 border border-white/15">
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  {book.language || "English"}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight mb-3">
                {book.title}
              </h1>

              <p className="text-indigo-200 text-sm sm:text-base mb-5">
                By <span className="text-white font-semibold">{book.author || "Abhyo Editorial Team"}</span>
                {publishedText ? <span className="text-indigo-300"> · Updated {publishedText}</span> : null}
              </p>

              {/* Key Stats Bar */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-2.5 text-sm text-indigo-100 mb-6 tabular-nums">
                <div className="inline-flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                  <span>{(book.totalViews || 0).toLocaleString("en-IN")} views</span>
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                  <span>{(book.totalDownloads || 0).toLocaleString("en-IN")} downloads</span>
                </div>
                {book.totalPages > 0 && (
                  <div className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                    <span>{book.totalPages} pages</span>
                  </div>
                )}
                {fileSizeText && (
                  <div className="inline-flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                    <span>{fileSizeText}</span>
                  </div>
                )}
              </div>

              {/* Save & Share Actions */}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                <button
                  type="button"
                  onClick={handleToggleLike}
                  aria-pressed={liked}
                  className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                    liked
                      ? "bg-rose-500/25 border-rose-300/60 text-white"
                      : "bg-white/10 hover:bg-white/20 border-white/20 text-white"
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${liked ? "fill-rose-400 text-rose-300" : "text-indigo-200"}`}
                    aria-hidden="true"
                  />
                  {liked ? "Saved" : "Save"}
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-indigo-200" aria-hidden="true" />
                      Copy Link
                    </>
                  )}
                </button>

                <Link
                  to="/ebooks"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium text-indigo-200 hover:text-white hover:bg-white/10 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  All eBooks
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content + Sticky Action Sidebar */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Main Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* About This eBook */}
            <section className="bg-white rounded-2xl border border-indigo-100 shadow-sm p-6 sm:p-8">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">About This eBook</h2>
              </div>
              <p className="text-slate-700 leading-relaxed whitespace-pre-line text-base">
                {cleanDescription ||
                  "Comprehensive exam-ready study material curated for structured revision, conceptual clarity, and high-scoring practice."}
              </p>
            </section>

            {/* What You'll Get (Collapsible) */}
            <section className="bg-white rounded-2xl border border-indigo-100 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setTocOpen((prev) => !prev)}
                aria-expanded={tocOpen}
                className="w-full flex items-center justify-between gap-4 p-6 sm:px-8 text-left cursor-pointer hover:bg-indigo-50/40 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4F46E5]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#16A34A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">What You&apos;ll Get</h2>
                    <p className="text-sm text-slate-600">Included features with this digital edition</p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-slate-500 shrink-0 transition-transform motion-reduce:transition-none ${
                    tocOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {tocOpen && (
                <div className="px-6 sm:px-8 pb-7 pt-1 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                    {highlights.map((item) => (
                      <div
                        key={item.title}
                        className="flex items-start gap-3 p-4 rounded-xl bg-[#F8FAFF] border border-indigo-100/80"
                      >
                        <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                          <p className="text-sm text-slate-600 mt-0.5 leading-snug">{item.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Topics Covered */}
            {tags.length > 0 && (
              <section className="bg-white rounded-2xl border border-indigo-100 shadow-sm p-6 sm:p-8">
                <div className="flex items-center gap-2.5 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                    <Tag className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">Topics Covered</h2>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EEF2FF] text-[#312E81] border border-[#C7D2FE] text-sm font-medium"
                    >
                      <Tag className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                      {tag}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Popularity Metrics */}
            <section className="bg-white rounded-2xl border border-indigo-100 shadow-sm p-6 sm:p-8">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Popularity & Engagement</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                <div className="p-4 rounded-xl bg-[#EEF2FF]/70 border border-indigo-100 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-white text-[#4F46E5] shadow-xs flex items-center justify-center shrink-0">
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-2xl font-extrabold text-slate-900">
                      {(book.totalViews || 0).toLocaleString("en-IN")}
                    </div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Total Views
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-100 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-white text-[#16A34A] shadow-xs flex items-center justify-center shrink-0">
                    <Download className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-2xl font-extrabold text-slate-900">
                      {(book.totalDownloads || 0).toLocaleString("en-IN")}
                    </div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Downloads
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-100 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-white text-amber-700 shadow-xs flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-2xl font-extrabold text-slate-900">
                      {(book.totalSales || 0).toLocaleString("en-IN")}
                    </div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Purchases
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Student Reviews Placeholder */}
            <section className="bg-white rounded-2xl border border-indigo-100 shadow-sm p-6 sm:p-8">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">Student Reviews</h2>
              </div>
              <div className="rounded-xl border border-dashed border-indigo-200 bg-[#F8FAFF] p-6 text-center">
                <p className="text-sm font-semibold text-slate-800 mb-1">No student reviews yet</p>
                <p className="text-sm text-slate-600">
                  Verified learner ratings and feedback for this eBook will appear here soon.
                </p>
              </div>
            </section>
          </div>

          {/* Right Sticky Purchase / Download Sidebar */}
          <aside className="lg:col-span-4 lg:sticky lg:top-[108px] space-y-5">
            <div className="bg-white rounded-2xl border border-indigo-200/80 shadow-lg shadow-indigo-950/5 p-6">
              {/* Price / Access Status Header */}
              {isFreeAccess ? (
                <div className="mb-5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold mb-2">
                    <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                    FREE ACCESS
                  </span>
                  <div className="text-3xl font-extrabold text-slate-900 tabular-nums">Free PDF</div>
                  <p className="text-sm text-slate-600 mt-1">
                    {isAuthenticated ? "Ready for instant download" : "Sign in to download for free"}
                  </p>
                </div>
              ) : hasPurchased ? (
                <div className="mb-5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold mb-2">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    PURCHASED
                  </span>
                  <div className="text-2xl font-extrabold text-slate-900">Unlocked in Library</div>
                  <p className="text-sm text-slate-600 mt-1">Download anytime from your account.</p>
                </div>
              ) : isPlan && hasPlan ? (
                <div className="mb-5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold mb-2">
                    <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                    INCLUDED IN YOUR PLAN
                  </span>
                  <div className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    ₹0 <span className="text-sm font-semibold text-emerald-700">with active plan</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1">Your subscription unlocks this PDF directly.</p>
                </div>
              ) : isPlan ? (
                <div className="mb-5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold mb-2">
                    <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                    SUBSCRIPTION PLAN eBOOK
                  </span>
                  {priceNum > 0 ? (
                    <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums mt-1">
                      <span className="text-3xl font-extrabold text-slate-900">
                        ₹{priceNum.toLocaleString("en-IN")}
                      </span>
                      {mrpNum > priceNum && (
                        <span className="text-base text-slate-500 line-through">
                          ₹{mrpNum.toLocaleString("en-IN")}
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-bold">
                          {discountPct}% OFF
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-2xl font-extrabold text-slate-900">Included in Plan</div>
                  )}
                  <p className="text-sm text-slate-600 mt-1">
                    Upgrade your plan to unlock all plan eBooks & mock tests.
                  </p>
                </div>
              ) : (
                <div className="mb-5">
                  <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
                    <span className="text-3xl font-extrabold text-slate-900">
                      ₹{priceNum.toLocaleString("en-IN")}
                    </span>
                    {mrpNum > priceNum && (
                      <span className="text-base text-slate-500 line-through">
                        ₹{mrpNum.toLocaleString("en-IN")}
                      </span>
                    )}
                    {discountPct > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        Save {discountPct}%
                      </span>
                    )}
                  </div>
                  {savingsAmount > 0 && (
                    <p className="text-sm font-medium text-emerald-700 mt-1 tabular-nums">
                      You save ₹{savingsAmount.toLocaleString("en-IN")} on MRP
                    </p>
                  )}
                </div>
              )}

              {/* Primary CTA Stack */}
              <div className="space-y-3">
                {canDownload ? (
                  <>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base shadow-md shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2"
                    >
                      <Download className="w-5 h-5" aria-hidden="true" />
                      {isAuthenticated ? "Download PDF Now" : "Sign In to Download"}
                    </button>
                    {hasPurchased && (
                      <Link
                        to="/student/my-ebooks"
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-indigo-200 bg-[#EEF2FF]/60 hover:bg-[#EEF2FF] text-[#312E81] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                      >
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                        Open My eBooks Library
                      </Link>
                    )}
                  </>
                ) : isPlan ? (
                  <>
                    <Link
                      to={isAuthenticated ? "/student/subscription" : "/plans"}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-bold text-base shadow-md shadow-indigo-600/20 inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2"
                    >
                      <Crown className="w-5 h-5" aria-hidden="true" />
                      Upgrade Plan to Unlock
                    </Link>
                    {priceNum > 0 && (
                      <button
                        type="button"
                        onClick={handleBuy}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                        Buy Individually — ₹{priceNum.toLocaleString("en-IN")}
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleBuy}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base shadow-md shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2 tabular-nums"
                  >
                    <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                    {isAuthenticated ? `Buy Now for ₹${priceNum.toLocaleString("en-IN")}` : "Sign In to Purchase"}
                  </button>
                )}
              </div>

              {/* Trust Strip */}
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" aria-hidden="true" />
                <span>
                  {isFreeAccess
                    ? "Verified PDF download hosted directly by Abhyo"
                    : "Secure Razorpay checkout & instant PDF download"}
                </span>
              </div>

              {/* Specifications List */}
              <dl className="mt-5 pt-5 border-t border-slate-100 space-y-3 text-sm">
                {specs.map((spec) => {
                  const SpecIcon = spec.icon;
                  return (
                    <div key={spec.label} className="flex items-center justify-between gap-3">
                      <dt className="inline-flex items-center gap-2 text-slate-600">
                        <SpecIcon className="w-4 h-4 text-[#4F46E5] shrink-0" aria-hidden="true" />
                        <span>{spec.label}</span>
                      </dt>
                      <dd className="font-semibold text-slate-900 text-right tabular-nums truncate max-w-[180px]">
                        {spec.value}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            {/* Subscription Upsell Card */}
            {!hasPlan && !isFreeAccess && (
              <div className="rounded-2xl bg-gradient-to-br from-[#312E81] to-[#4F46E5] text-white p-6 shadow-md">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold mb-3">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  ALL-ACCESS PASS
                </div>
                <h3 className="text-lg font-bold mb-1.5">Preparing for Multiple Exams?</h3>
                <p className="text-sm text-indigo-100 leading-relaxed mb-4">
                  Unlock unlimited mock test series plus plan-included eBooks with a single Abhyo subscription.
                </p>
                <Link
                  to="/plans"
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#312E81] hover:bg-indigo-50 font-bold text-sm transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Explore Subscription Plans
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-indigo-100 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="min-w-0 tabular-nums">
            {isFreeAccess ? (
              <>
                <div className="text-xs font-bold text-emerald-700 uppercase">Free eBook</div>
                <div className="text-base font-extrabold text-slate-900">₹0 PDF</div>
              </>
            ) : canDownload ? (
              <>
                <div className="text-xs font-bold text-emerald-700 uppercase">Unlocked</div>
                <div className="text-sm font-bold text-slate-900 truncate">{book.title}</div>
              </>
            ) : isPlan ? (
              <>
                <div className="text-xs font-bold text-amber-700 uppercase">Plan Included</div>
                <div className="text-base font-extrabold text-slate-900">
                  {priceNum > 0 ? `₹${priceNum.toLocaleString("en-IN")}` : "Pass Required"}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-extrabold text-slate-900">
                    ₹{priceNum.toLocaleString("en-IN")}
                  </span>
                  {mrpNum > priceNum && (
                    <span className="text-xs text-slate-500 line-through">
                      ₹{mrpNum.toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
                {discountPct > 0 && (
                  <div className="text-xs font-semibold text-emerald-700">{discountPct}% OFF</div>
                )}
              </>
            )}
          </div>

          {canDownload ? (
            <button
              type="button"
              onClick={handleDownload}
              className="shrink-0 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Download PDF
            </button>
          ) : isPlan ? (
            <Link
              to={isAuthenticated ? "/student/subscription" : "/plans"}
              className="shrink-0 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-bold text-sm inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              <Crown className="w-4 h-4" aria-hidden="true" />
              Upgrade Plan
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleBuy}
              className="shrink-0 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              Buy Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
