import Editor from "@monaco-editor/react";
import { AlertTriangle, Bug, CheckCircle2, Copy, Download, Gauge, Lock, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { CollapsibleSection } from "../components/ui/CollapsibleSection";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { useReview } from "../context/ReviewContext";
import { useTheme } from "../context/ThemeContext";
import { getHistoryItem } from "../lib/api";
import { languageToMonaco } from "../lib/utils";

const ListBlock = ({ items, emptyText }) =>
  items?.length ? (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={`${item}-${index}`} className="rounded-md bg-muted px-3 py-2">
          {item}
        </li>
      ))}
    </ul>
  ) : (
    <p>{emptyText}</p>
  );

export default function Results() {
  const { id } = useParams();
  const { currentReview, setCurrentReview } = useReview();
  const { theme } = useTheme();
  const [review, setReview] = useState(currentReview);
  const [loading, setLoading] = useState(Boolean(id && !currentReview));

  useEffect(() => {
    const load = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const item = await getHistoryItem(id);
        setReview(item);
        setCurrentReview(item);
      } catch {
        toast.error("Could not load that review");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id, setCurrentReview]);

  const feedback = review?.feedback;
  const reportText = useMemo(() => {
    if (!review || !feedback) return "";
    return [
      "AI Automated Code Reviewer Report",
      `Language: ${review.language}`,
      `File: ${review.fileName || "Untitled snippet"}`,
      `Score: ${feedback.codeQualityScore}/10`,
      "",
      feedback.summary,
      "",
      "Bugs & Issues",
      ...(feedback.bugsAndIssues || []),
      "",
      "Optimization Suggestions",
      ...(feedback.optimizationSuggestions || []),
      "",
      "Security Risks",
      ...(feedback.securityRisks || []),
      "",
      "Clean Code Recommendations",
      ...(feedback.cleanCodeRecommendations || [])
    ].join("\n");
  }, [feedback, review]);

  const copyImproved = async () => {
    if (!feedback?.improvedCode) {
      toast.error("No improved code is available for this review.");
      return;
    }
    try {
      await navigator.clipboard.writeText(feedback.improvedCode);
      toast.success("Improved code copied");
    } catch {
      toast.error("Could not access the clipboard");
    }
  };

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      toast.success("AI review report copied");
    } catch {
      toast.error("Could not access the clipboard");
    }
  };

  const downloadPdf = async () => {
    const { default: jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    const lines = doc.splitTextToSize(reportText, 180);
    doc.text(lines, 14, 18);
    doc.save("code-review-report.pdf");
  };

  if (loading) {
    return <div className="px-8 py-10 text-sm text-muted-foreground">Loading review...</div>;
  }

  if (!review || !feedback) {
    return (
      <div className="px-4 py-10 sm:px-8">
        <Card className="mx-auto max-w-2xl p-6 text-center">
          <AlertTriangle className="mx-auto mb-4 h-8 w-8 text-primary" />
          <h1 className="text-lg font-semibold">No review selected</h1>
          <p className="mt-2 text-sm text-muted-foreground">Run a new review from the dashboard or open one from history.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-2xl font-semibold">Review Results</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {review.fileName || "Untitled snippet"} - {review.language}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={copyReport}>
              <Copy className="h-4 w-4" />
              Copy Report
            </Button>
            <Button variant="outline" onClick={copyImproved}>
              <Copy className="h-4 w-4" />
              Copy Code
            </Button>
            <Button variant="outline" onClick={downloadPdf}>
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Code Quality Score</p>
                  <p className="mt-1 text-4xl font-semibold">{feedback.codeQualityScore}<span className="text-lg text-muted-foreground">/10</span></p>
                </div>
                <Gauge className="h-9 w-9 text-primary" />
              </div>
              {feedback.summary ? <p className="mt-4 text-sm leading-6 text-muted-foreground">{feedback.summary}</p> : null}
            </Card>

            <CollapsibleSection title="Bugs & Issues" icon={Bug} copyText={(feedback.bugsAndIssues || []).join("\n")}>
              <ListBlock items={feedback.bugsAndIssues} emptyText="No bugs were reported." />
            </CollapsibleSection>
            <CollapsibleSection
              title="Optimization Suggestions"
              icon={Sparkles}
              copyText={(feedback.optimizationSuggestions || []).join("\n")}
            >
              <ListBlock items={feedback.optimizationSuggestions} emptyText="No optimization suggestions were reported." />
            </CollapsibleSection>
            <CollapsibleSection title="Security Risks" icon={Lock} copyText={(feedback.securityRisks || []).join("\n")}>
              <ListBlock items={feedback.securityRisks} emptyText="No security risks were reported." />
            </CollapsibleSection>
            <CollapsibleSection
              title="Clean Code Recommendations"
              icon={CheckCircle2}
              copyText={(feedback.cleanCodeRecommendations || []).join("\n")}
            >
              <ListBlock items={feedback.cleanCodeRecommendations} emptyText="No clean-code recommendations were reported." />
            </CollapsibleSection>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="border-b px-4 py-3 text-sm font-medium">Original</div>
              <div className="h-[640px]">
                <Editor
                  height="100%"
                  language={languageToMonaco(review.language)}
                  value={review.originalCode}
                  theme={theme === "dark" ? "vs-dark" : "light"}
                  options={{ readOnly: true, minimap: { enabled: false }, wordWrap: "on", fontSize: 13 }}
                />
              </div>
            </Card>
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b px-4 py-3 text-sm font-medium">
                <span className="flex items-center gap-2"><Wand2 className="h-4 w-4 text-primary" /> Improved</span>
              </div>
              <div className="h-[640px]">
                <Editor
                  height="100%"
                  language={languageToMonaco(review.language)}
                  value={feedback.improvedCode || "// No improved code returned."}
                  theme={theme === "dark" ? "vs-dark" : "light"}
                  options={{ readOnly: true, minimap: { enabled: false }, wordWrap: "on", fontSize: 13 }}
                />
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
