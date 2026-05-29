import Editor from "@monaco-editor/react";
import { Loader2, Upload, Wand2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { useReview } from "../context/ReviewContext";
import { useTheme } from "../context/ThemeContext";
import { reviewCode, uploadCodeFile } from "../lib/api";
import { languageToMonaco } from "../lib/utils";

const languages = ["JavaScript", "TypeScript", "Python", "C++", "Java", "Go", "Rust", "PHP", "Ruby"];

export default function Dashboard() {
  const navigate = useNavigate();
  const { setCurrentReview } = useReview();
  const { theme } = useTheme();
  const [code, setCode] = useState(`function sum(items) {
  let total = 0
  for (var i = 0; i < items.length; i++) {
    total += items[i]
  }
  return total
}`);
  const [language, setLanguage] = useState("JavaScript");
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const parsed = await uploadCodeFile(file);
      setCode(parsed.code);
      setFileName(parsed.fileName);
      setLanguage(parsed.language);
      toast.success("File parsed by server");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not parse that file");
    }
  };

  const submit = async () => {
    if (!code.trim()) {
      toast.error("Paste or upload code before reviewing");
      return;
    }

    setLoading(true);
    try {
      const review = await reviewCode({ code, language, fileName });
      setCurrentReview(review);
      navigate("/results");
      toast.success("Review complete");
    } catch (error) {
      toast.error(error.response?.data?.message || "Review failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-semibold">Dashboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">Review pasted code or upload a source file.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="h-10 rounded-md border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            >
              {languages.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border bg-card px-4 text-sm font-medium transition hover:bg-muted">
              <Upload className="h-4 w-4" />
              Upload
              <input
                className="sr-only"
                type="file"
                accept=".txt,.js,.jsx,.ts,.tsx,.py,.java,.cpp,.c,.go,.rs,.php,.rb,.cs"
                onChange={handleUpload}
              />
            </label>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fileName || "Untitled snippet"}</p>
              <p className="text-xs text-muted-foreground">{language}</p>
            </div>
            <Button onClick={submit} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              Review Code
            </Button>
          </div>
          <div className="h-[62vh] min-h-[420px]">
            <Editor
              height="100%"
              language={languageToMonaco(language)}
              value={code}
              theme={theme === "dark" ? "vs-dark" : "light"}
              onChange={(value) => setCode(value || "")}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                wordWrap: "on",
                scrollBeyondLastLine: false,
                automaticLayout: true
              }}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
