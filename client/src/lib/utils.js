import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs) => twMerge(clsx(inputs));

export const languageToMonaco = (language) => {
  const map = {
    JavaScript: "javascript",
    TypeScript: "typescript",
    Python: "python",
    "C++": "cpp",
    Java: "java",
    Go: "go",
    Rust: "rust",
    PHP: "php",
    Ruby: "ruby"
  };

  return map[language] || "javascript";
};

export const downloadText = (fileName, text) => {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
};
