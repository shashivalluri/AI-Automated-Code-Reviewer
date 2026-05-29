import { ChatOpenAI } from "@langchain/openai";
import { ChatPromptTemplate } from "@langchain/core/prompts";

const normalizeArray = (value) => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
};

const normalizeFeedback = (payload) => ({
  codeQualityScore: Math.max(0, Math.min(10, Number(payload.codeQualityScore ?? payload.score ?? 0))),
  summary: String(payload.summary ?? ""),
  bugsAndIssues: normalizeArray(payload.bugsAndIssues ?? payload.bugs ?? payload.issues),
  optimizationSuggestions: normalizeArray(payload.optimizationSuggestions ?? payload.optimizations),
  securityRisks: normalizeArray(payload.securityRisks ?? payload.securityIssues),
  cleanCodeRecommendations: normalizeArray(
    payload.cleanCodeRecommendations ?? payload.cleanCode ?? payload.recommendations
  ),
  improvedCode: String(payload.improvedCode ?? payload.improved_version ?? payload.improvedVersion ?? "")
});

const extractJson = (content) => {
  const text = typeof content === "string" ? content : JSON.stringify(content);
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ?? text;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("No JSON object found in AI response.");
  }

  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
};

export const reviewCodeWithAI = async ({ code, language }) => {
  const apiKey = process.env.OPENAI_API_KEY || process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    const error = new Error("OPENAI_API_KEY or GOOGLE_API_KEY is not configured.");
    error.statusCode = 500;
    throw error;
  }

  // Automatically use native Gemini API if GOOGLE_API_KEY is provided and no OPENAI_API_KEY is configured
  if (!process.env.OPENAI_API_KEY && process.env.GOOGLE_API_KEY) {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GOOGLE_API_KEY}`;
    
    const systemInstruction = "You are a senior software engineer and security reviewer. Return only valid JSON with no markdown.";
    const userPrompt = `Analyze the following ${language} code using real code-review reasoning. Return:

{
  "codeQualityScore": number from 0 to 10,
  "summary": "brief overall assessment",
  "bugsAndIssues": ["specific bugs or correctness issues"],
  "optimizationSuggestions": ["performance or maintainability optimizations"],
  "securityRisks": ["security concerns and mitigations"],
  "cleanCodeRecommendations": ["readability, naming, structure, tests"],
  "improvedCode": "complete improved version of the code"
}

Respond strictly in JSON format. Do not invent unavailable runtime context.

Code:
${code}`;

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: userPrompt }]
        }],
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      const err = new Error(`Gemini API error: ${response.status} - ${errorText}`);
      err.statusCode = response.status;
      throw err;
    }

    const result = await response.json();
    const textContent = result.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!textContent) {
      throw new Error("Empty response from Gemini API.");
    }

    try {
      return normalizeFeedback(JSON.parse(textContent));
    } catch (parseError) {
      console.error("Invalid Gemini JSON response:", parseError.message, textContent);
      const err = new Error("The Gemini provider returned an invalid JSON response. Please retry.");
      err.statusCode = 502;
      throw err;
    }
  }

  let baseURL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  let modelName = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const model = new ChatOpenAI({
    apiKey,
    model: modelName,
    temperature: 0.1,
    configuration: {
      baseURL
    }
  });

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", "You are a senior software engineer and security reviewer. Return only valid JSON with no markdown."],
    [
      "human",
      `Analyze the following {language} code using real code-review reasoning. Return:

{{
  "codeQualityScore": number from 0 to 10,
  "summary": "brief overall assessment",
  "bugsAndIssues": ["specific bugs or correctness issues"],
  "optimizationSuggestions": ["performance or maintainability optimizations"],
  "securityRisks": ["security concerns and mitigations"],
  "cleanCodeRecommendations": ["readability, naming, structure, tests"],
  "improvedCode": "complete improved version of the code"
}}

Respond strictly in JSON format. Do not invent unavailable runtime context.

Code:
{code}`
    ]
  ]);

  const chain = prompt.pipe(model);
  const response = await chain.invoke({ code, language });

  try {
    return normalizeFeedback(extractJson(response.content));
  } catch (error) {
    console.error("Invalid AI JSON response:", error.message, response.content);
    const parseError = new Error("The AI provider returned an invalid JSON response. Please retry.");
    parseError.statusCode = 502;
    throw parseError;
  }
};
