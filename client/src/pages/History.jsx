import {
  Clock3,
  FileCode2,
  RefreshCw,
  Trash2,
  Edit2,
  Star,
  Search,
  Download,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Award,
  Sparkles
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { getHistory, updateHistoryItem, deleteHistoryItem } from "../lib/api";
import { cn } from "../lib/utils";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

export default function History() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("All");
  const [selectedDateRange, setSelectedDateRange] = useState("all");
  const [showStarredOnly, setShowStarredOnly] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Rename state
  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const data = await getHistory();
      setItems(data);
      setCurrentPage(1); // Reset to first page on reload
    } catch {
      toast.error("Could not load review history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Handler for toggle starring
  const handleToggleStar = async (e, id, currentVal) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const newVal = !currentVal;
      await updateHistoryItem(id, { isFavorite: newVal });
      setItems(items.map((item) => (item._id === id ? { ...item, isFavorite: newVal } : item)));
      toast.success(newVal ? "Added to favorites ⭐" : "Removed from favorites");
    } catch {
      toast.error("Failed to update favorite status");
    }
  };

  // Handler for delete
  const handleDelete = async (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this review permanently?")) return;
    try {
      await deleteHistoryItem(id);
      setItems(items.filter((item) => item._id !== id));
      toast.success("Review deleted successfully");
    } catch {
      toast.error("Failed to delete review");
    }
  };

  // Inline rename trigger
  const startRename = (e, item) => {
    e.preventDefault();
    e.stopPropagation();
    setRenamingId(item._id);
    setRenameText(item.reviewTitle || item.fileName || "Untitled review");
  };

  const cancelRename = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setRenamingId(null);
    setRenameText("");
  };

  const saveRename = async (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    if (!renameText.trim()) {
      toast.error("Review title cannot be empty");
      return;
    }
    try {
      await updateHistoryItem(id, { reviewTitle: renameText.trim() });
      setItems(
        items.map((item) => (item._id === id ? { ...item, reviewTitle: renameText.trim() } : item))
      );
      setRenamingId(null);
      toast.success("Review renamed successfully");
    } catch {
      toast.error("Failed to rename review");
    }
  };

  // Export PDF functionality
  const exportAsPDF = () => {
    if (!items.length) {
      toast.error("No reviews in history to export");
      return;
    }
    const printWindow = window.open("", "_blank");
    const htmlContent = `
      <html>
        <head>
          <title>AI Code Reviewer - History Export</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 40px; color: #1f2937; line-height: 1.5; }
            h1 { color: #6d28d9; margin-bottom: 4px; }
            .subtitle { font-size: 14px; color: #6b7280; margin-bottom: 24px; border-bottom: 2px solid #6d28d9; padding-bottom: 12px; }
            .item { border-bottom: 1px solid #e5e7eb; padding: 20px 0; page-break-inside: avoid; }
            .title-row { display: flex; justify-content: space-between; font-size: 16px; font-weight: bold; margin-bottom: 8px; }
            .lang { color: #6d28d9; font-size: 13px; font-weight: normal; }
            .score { background: #f3f4f6; padding: 4px 10px; border-radius: 6px; font-size: 13px; color: #374151; }
            .summary { font-size: 14px; color: #4b5563; margin: 12px 0; background: #f9fafb; padding: 12px; border-left: 4px solid #6d28d9; border-radius: 4px; }
            .code { background: #1f2937; color: #f3f4f6; font-family: Menlo, Monaco, Consolas, monospace; font-size: 12px; padding: 12px; border-radius: 6px; overflow-x: auto; white-space: pre-wrap; max-height: 250px; }
          </style>
        </head>
        <body>
          <h1>AI Code Reviewer</h1>
          <div class="subtitle">Personal Code Review History - Exported on ${new Date().toLocaleDateString()}</div>
          ${items
            .map(
              (item) => `
            <div class="item">
              <div class="title-row">
                <div>${escapeHtml(item.reviewTitle || item.fileName || "Untitled Review")} <span class="lang">(${escapeHtml(item.language)})</span></div>
                <div class="score">Score: ${item.feedback?.codeQualityScore ?? 0}/10</div>
              </div>
              <div class="summary"><strong>AI Feedback Summary:</strong> ${escapeHtml(item.feedback?.summary || "No summary available")}</div>
              ${
                item.originalCode
                  ? `<div class="code">${item.originalCode
                      .replace(/&/g, "&amp;")
                      .replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;")
                      .slice(0, 1500)}${item.originalCode.length > 1500 ? "\n... (truncated)" : ""}</div>`
                  : ""
              }
            </div>
          `
            )
            .join("")}
          <script>
            window.onload = () => {
              window.print();
              window.close();
            };
          </script>
        </body>
      </html>
    `;
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  // Math metrics for widgets (computed from overall historical items)
  const totalReviewsCount = items.length;
  const starredReviewsCount = items.filter((item) => item.isFavorite).length;
  const averageQualityScore = items.length
    ? (items.reduce((sum, item) => sum + (item.feedback?.codeQualityScore ?? 0), 0) / items.length).toFixed(1)
    : "0.0";

  // Build dynamic language list
  const uniqueLanguages = ["All", ...new Set(items.map((item) => item.language).filter(Boolean))];

  // Filtering items
  const filteredItems = items.filter((item) => {
    const matchSearch =
      !searchTerm.trim() ||
      (item.reviewTitle || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.fileName || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.language || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.originalCode || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.feedback?.summary || "").toLowerCase().includes(searchTerm.toLowerCase());

    const matchLang = selectedLanguage === "All" || item.language === selectedLanguage;

    const matchStarred = !showStarredOnly || !!item.isFavorite;

    let matchDate = true;
    if (selectedDateRange !== "all") {
      const itemDate = new Date(item.createdAt);
      const now = new Date();
      if (selectedDateRange === "today") {
        matchDate = itemDate.toDateString() === now.toDateString();
      } else if (selectedDateRange === "week") {
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(now.getDate() - 7);
        matchDate = itemDate >= oneWeekAgo;
      } else if (selectedDateRange === "month") {
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(now.getMonth() - 1);
        matchDate = itemDate >= oneMonthAgo;
      }
    }

    return matchSearch && matchLang && matchStarred && matchDate;
  });

  // Paginated items
  const totalPages = Math.ceil(filteredItems.length / itemsPerPage) || 1;
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Auto-correct page if items count drops
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [filteredItems.length, totalPages, currentPage]);

  return (
    <div className="px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Header Block */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-primary" />
              Developer Analytics Dashboard
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Review stats, private histories, and secure session management.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportAsPDF} disabled={loading || !items.length}>
              <Download className="h-4 w-4" />
              Export PDF
            </Button>
            <Button variant="outline" onClick={load} disabled={loading}>
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
              Refresh Data
            </Button>
          </div>
        </div>

        {/* Analytics Widgets Grid */}
        <div className="mb-8 grid gap-4 grid-cols-1 sm:grid-cols-3">
          <Card className="relative overflow-hidden p-6 transition-all hover:shadow-md border-primary/10 bg-gradient-to-br from-card to-primary/5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Completed Reviews
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight">{totalReviewsCount}</span>
              <p className="mt-1 text-xs text-muted-foreground">
                All reviewed code blocks and files.
              </p>
            </div>
          </Card>

          <Card className="relative overflow-hidden p-6 transition-all hover:shadow-md border-primary/10 bg-gradient-to-br from-card to-emerald-500/5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Average Code Score
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
                <Award className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight">{averageQualityScore}</span>
              <span className="text-sm text-muted-foreground"> / 10</span>
              <p className="mt-1 text-xs text-muted-foreground">
                Based on LLM & static audit scoring.
              </p>
            </div>
          </Card>

          <Card className="relative overflow-hidden p-6 transition-all hover:shadow-md border-primary/10 bg-gradient-to-br from-card to-amber-500/5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Starred Highlights
              </span>
              <button
                onClick={() => setShowStarredOnly(!showStarredOnly)}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg transition-all",
                  starredReviewsCount > 0
                    ? "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                    : "bg-muted text-muted-foreground"
                )}
              >
                <Star className={cn("h-5 w-5", starredReviewsCount > 0 && "fill-amber-500")} />
              </button>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight">{starredReviewsCount}</span>
              <p className="mt-1 text-xs text-muted-foreground">
                Important snippets saved for reference.
              </p>
            </div>
          </Card>
        </div>

        {/* Filter Toolbar Card */}
        <Card className="mb-6 p-4 bg-card/60 backdrop-blur">
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search reviews by file, content, title..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-4 text-sm outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-3.5 text-muted-foreground hover:text-foreground text-xs"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Language Selector */}
            <div className="w-full md:w-48">
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="All">All Languages</option>
                {uniqueLanguages
                  .filter((lang) => lang !== "All")
                  .map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
              </select>
            </div>

            {/* Date Range Selector */}
            <div className="w-full md:w-44">
              <select
                value={selectedDateRange}
                onChange={(e) => setSelectedDateRange(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Past 7 Days</option>
                <option value="month">Past 30 Days</option>
              </select>
            </div>

            {/* Starred Checkbox Badge Toggle */}
            <button
              onClick={() => setShowStarredOnly(!showStarredOnly)}
              className={cn(
                "inline-flex h-10 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium transition cursor-pointer shrink-0 select-none",
                showStarredOnly
                  ? "bg-primary/10 border-primary text-primary"
                  : "bg-background border-input text-muted-foreground hover:bg-muted"
              )}
            >
              <Star className={cn("h-4 w-4", showStarredOnly && "fill-primary")} />
              Starred only
            </button>
          </div>
        </Card>

        {/* History Listing Content */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-28 animate-pulse rounded-lg border bg-muted" />
            ))}
          </div>
        ) : paginatedItems.length ? (
          <div className="grid gap-4">
            {paginatedItems.map((item) => {
              const score = item.feedback?.codeQualityScore ?? 0;
              const isFavorite = !!item.isFavorite;

              return (
                <div key={item._id} className="relative group">
                  <Link to={`/history/${item._id}`} className="block">
                    <Card className="p-5 transition hover:border-primary/60 hover:shadow-soft duration-200">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start justify-between">
                        <div className="flex min-w-0 gap-4 flex-1">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                            <FileCode2 className="h-6 w-6" />
                          </div>

                          <div className="min-w-0 flex-1">
                            {/* Title Editing Check */}
                            {renamingId === item._id ? (
                              <div
                                className="flex items-center gap-2"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                              >
                                <input
                                  type="text"
                                  value={renameText}
                                  onChange={(e) => setRenameText(e.target.value)}
                                  className="h-8 max-w-sm rounded border border-input bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-primary"
                                  autoFocus
                                />
                                <button
                                  onClick={(e) => saveRename(e, item._id)}
                                  className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded transition"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={cancelRename}
                                  className="p-1 text-rose-500 hover:bg-rose-500/10 rounded transition"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="truncate text-base font-bold text-foreground hover:text-primary transition duration-150">
                                  {item.reviewTitle || item.fileName || "Untitled snippet"}
                                </h3>
                                <button
                                  onClick={(e) => startRename(e, item)}
                                  className="p-1 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground rounded transition duration-150"
                                  title="Rename review"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}

                            {/* Additional metadata info */}
                            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                              {item.feedback?.summary || item.originalCode?.slice(0, 160)}
                            </p>

                            <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                              <span className="font-semibold text-primary">{item.language}</span>
                              <span className="flex items-center gap-1">
                                <Clock3 className="h-3.5 w-3.5" />
                                {new Date(item.createdAt).toLocaleDateString()} at{" "}
                                {new Date(item.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit"
                                })}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right side actions and scores */}
                        <div className="flex items-center sm:flex-col sm:items-end justify-between sm:justify-start gap-4 shrink-0">
                          {/* Quality Score Meter */}
                          <div className="text-right">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border",
                                score >= 8
                                  ? "text-emerald-500 bg-emerald-500/10 border-emerald-500/20"
                                  : score >= 5
                                  ? "text-amber-500 bg-amber-500/10 border-amber-500/20"
                                  : "text-rose-500 bg-rose-500/10 border-rose-500/20"
                              )}
                            >
                              Score: {score}/10
                            </span>
                            <div className="hidden sm:block mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                              <div
                                className={cn(
                                  "h-full rounded-full transition-all duration-500",
                                  score >= 8
                                    ? "bg-emerald-500"
                                    : score >= 5
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                                )}
                                style={{ width: `${score * 10}%` }}
                              />
                            </div>
                          </div>

                          {/* Quick management control panel */}
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => handleToggleStar(e, item._id, isFavorite)}
                              className={cn(
                                "p-2 rounded-md transition hover:bg-muted text-muted-foreground",
                                isFavorite && "text-amber-500"
                              )}
                              title={isFavorite ? "Remove Star" : "Star Review"}
                            >
                              <Star className={cn("h-4 w-4", isFavorite && "fill-amber-500")} />
                            </button>
                            <button
                              onClick={(e) => handleDelete(e, item._id)}
                              className="p-2 rounded-md hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 transition"
                              title="Delete permanently"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </Card>
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <Card className="p-12 text-center border-dashed border-2 flex flex-col items-center">
            <FileCode2 className="h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-lg font-bold text-foreground">No matches found</h2>
            <p className="mt-2 text-sm text-muted-foreground max-w-sm">
              We couldn't find any reviews matching your search criteria or date filters. Try modifying your filters or start a new review.
            </p>
            <Button className="mt-5" asChild>
              <Link to="/dashboard">Go to review playground</Link>
            </Button>
          </Card>
        )}

        {/* Premium Pagination Footer */}
        {filteredItems.length > itemsPerPage && (
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t pt-4 text-sm text-muted-foreground">
            <div>
              Showing <span className="font-semibold text-foreground">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
              <span className="font-semibold text-foreground">
                {Math.min(currentPage * itemsPerPage, filteredItems.length)}
              </span>{" "}
              of <span className="font-semibold text-foreground">{filteredItems.length}</span> reviews
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(currentPage - 1)}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="px-3 text-xs font-semibold">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
