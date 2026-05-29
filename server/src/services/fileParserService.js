const languageByExtension = {
  js: "JavaScript",
  jsx: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  py: "Python",
  java: "Java",
  cpp: "C++",
  cc: "C++",
  cxx: "C++",
  c: "C++",
  go: "Go",
  rs: "Rust",
  php: "PHP",
  rb: "Ruby",
  txt: "JavaScript"
};

export const inferLanguageFromFileName = (fileName = "") => {
  const extension = fileName.split(".").pop()?.toLowerCase();
  return languageByExtension[extension] || "JavaScript";
};

export const parseUploadedFile = (file) => {
  if (!file) {
    const error = new Error("Upload a source file.");
    error.statusCode = 400;
    throw error;
  }

  const code = file.buffer.toString("utf8").trim();
  if (!code) {
    const error = new Error("Uploaded file is empty.");
    error.statusCode = 400;
    throw error;
  }

  return {
    code,
    fileName: file.originalname,
    language: inferLanguageFromFileName(file.originalname)
  };
};
