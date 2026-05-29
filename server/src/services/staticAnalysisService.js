import { parse } from "@babel/parser";

const rule = (pattern, message, category = "bugsAndIssues") => ({ pattern, message, category });

const rules = {
  JavaScript: [
    rule(/\beval\s*\(/, "Avoid eval(); it can execute untrusted code.", "securityRisks"),
    rule(/\binnerHTML\s*=/, "Assigning innerHTML can introduce XSS; prefer textContent or sanitized HTML.", "securityRisks"),
    rule(/\bvar\s+/, "Prefer let or const instead of var for block scoping.", "cleanCodeRecommendations"),
    rule(/console\.log\s*\(/, "Remove console.log calls from production paths.", "cleanCodeRecommendations"),
    rule(/==(?!=)/, "Use strict equality to avoid coercion surprises.", "bugsAndIssues"),
    rule(/(api[_-]?key|secret|password|token)\s*[:=]\s*["'][^"']+["']/i, "A hardcoded secret-like value was detected.", "securityRisks")
  ],
  TypeScript: [
    rule(/\bany\b/, "Avoid broad any types when a precise type can describe the value.", "cleanCodeRecommendations"),
    rule(/\beval\s*\(/, "Avoid eval(); it can execute untrusted code.", "securityRisks"),
    rule(/\binnerHTML\s*=/, "Assigning innerHTML can introduce XSS; prefer sanitized rendering.", "securityRisks")
  ],
  Python: [
    rule(/\beval\s*\(/, "Avoid eval(); it can execute untrusted code.", "securityRisks"),
    rule(/\bexec\s*\(/, "Avoid exec(); it can execute untrusted code.", "securityRisks"),
    rule(/except\s*:/, "Avoid bare except clauses; catch specific exception types.", "bugsAndIssues"),
    rule(/(api[_-]?key|secret|password|token)\s*=\s*["'][^"']+["']/i, "A hardcoded secret-like value was detected.", "securityRisks")
  ]
};

export const analyzeStaticCode = ({ code, language }) => {
  const activeRules = [...(rules[language] || []), ...(language ? [] : rules.JavaScript)];
  const result = {
    bugsAndIssues: [],
    optimizationSuggestions: [],
    securityRisks: [],
    cleanCodeRecommendations: []
  };

  if (language === "JavaScript" || language === "TypeScript") {
    analyzeJavaScriptAst({ code, language, result });
  }

  for (const item of activeRules) {
    if (item.pattern.test(code)) {
      result[item.category].push(item.message);
    }
  }

  if (code.length > 10000) {
    result.optimizationSuggestions.push("Consider splitting this large file into smaller modules with focused ownership.");
  }

  if ((code.match(/\n/g) || []).length > 300) {
    result.cleanCodeRecommendations.push("This file is large; extract cohesive functions or classes to improve reviewability.");
  }

  return result;
};

const addUnique = (items, message) => {
  if (!items.includes(message)) items.push(message);
};

const walk = (node, visitor) => {
  if (!node || typeof node !== "object") return;
  visitor(node);

  for (const key of Object.keys(node)) {
    if (key === "loc" || key === "start" || key === "end") continue;
    const value = node[key];

    if (Array.isArray(value)) {
      for (const child of value) walk(child, visitor);
    } else if (value && typeof value.type === "string") {
      walk(value, visitor);
    }
  }
};

const analyzeJavaScriptAst = ({ code, language, result }) => {
  try {
    const ast = parse(code, {
      sourceType: "unambiguous",
      plugins: language === "TypeScript" ? ["typescript", "jsx"] : ["jsx"]
    });

    walk(ast, (node) => {
      if (node.type === "VariableDeclaration" && node.kind === "var") {
        addUnique(result.cleanCodeRecommendations, "AST: var declaration found; prefer let or const.");
      }

      if (node.type === "BinaryExpression" && ["==", "!="].includes(node.operator)) {
        addUnique(result.bugsAndIssues, "AST: loose equality operator found; prefer strict equality.");
      }

      if (node.type === "CallExpression" && node.callee?.name === "eval") {
        addUnique(result.securityRisks, "AST: eval() call found; remove dynamic code execution.");
      }

      if (
        node.type === "AssignmentExpression" &&
        node.left?.type === "MemberExpression" &&
        node.left.property?.name === "innerHTML"
      ) {
        addUnique(result.securityRisks, "AST: innerHTML assignment found; sanitize or avoid HTML injection.");
      }

      if (node.type === "FunctionDeclaration" && node.params?.length > 5) {
        addUnique(result.cleanCodeRecommendations, "AST: function has many parameters; consider an options object.");
      }
    });
  } catch (error) {
    result.bugsAndIssues.push(`AST parse failed: ${error.message}`);
  }
};
