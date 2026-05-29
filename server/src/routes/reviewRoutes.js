import express from "express";
import multer from "multer";
import { z } from "zod";
import { isDbConnected } from "../config/db.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { Review } from "../models/Review.js";
import { parseUploadedFile } from "../services/fileParserService.js";
import { reviewCodeWithAI } from "../services/aiReviewService.js";
import { analyzeStaticCode } from "../services/staticAnalysisService.js";

const router = express.Router();
global.memoryReviews = global.memoryReviews || [];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 }
});

const reviewSchema = z.object({
  code: z.string().trim().min(1, "Code input cannot be empty.").max(50000, "Code input is too large."),
  language: z.string().trim().min(1).default("JavaScript"),
  fileName: z.string().trim().optional().default("")
});

const mergeFeedback = (aiFeedback, staticAnalysis) => ({
  ...aiFeedback,
  bugsAndIssues: [...new Set([...staticAnalysis.bugsAndIssues, ...aiFeedback.bugsAndIssues])],
  optimizationSuggestions: [
    ...new Set([...staticAnalysis.optimizationSuggestions, ...aiFeedback.optimizationSuggestions])
  ],
  securityRisks: [...new Set([...staticAnalysis.securityRisks, ...aiFeedback.securityRisks])],
  cleanCodeRecommendations: [
    ...new Set([...staticAnalysis.cleanCodeRecommendations, ...aiFeedback.cleanCodeRecommendations])
  ]
});

const createReview = async ({ payload, userId }) => {
  const staticAnalysis = {
    codeQualityScore: 0,
    summary: "Deterministic static checks run before the LLM review.",
    improvedCode: "",
    ...analyzeStaticCode(payload)
  };

  let aiFeedback;
  try {
    aiFeedback = await reviewCodeWithAI(payload);
  } catch (error) {
    console.warn("AI Review Service is offline/busy, activating local fallback desk. Error:", error.message);
    
    // Calculate a logical quality score based on offline static issues
    const issueCount =
      staticAnalysis.bugsAndIssues.length +
      staticAnalysis.securityRisks.length +
      staticAnalysis.cleanCodeRecommendations.length;
    const fallbackScore = Math.max(3, 10 - issueCount);

    aiFeedback = {
      codeQualityScore: fallbackScore,
      summary: `Note: The AI review engine is currently experiencing exceptionally high demand (${error.message || "Service Temporarily Busy"}). To keep you moving, we have successfully run a local AST review with our offline analyzer.`,
      bugsAndIssues: [],
      optimizationSuggestions: [],
      securityRisks: [],
      cleanCodeRecommendations: [],
      improvedCode: `// Offline Optimizer Fallback Mode\n// The AI engine is temporarily busy. Below is your original code.\n\n${payload.code}`
    };
  }

  const feedback = mergeFeedback(aiFeedback, staticAnalysis);

  let reviewId = null;
  let createdAt = new Date();

  if (userId) {
    if (isDbConnected()) {
      const review = await Review.create({
        user: userId,
        language: payload.language,
        fileName: payload.fileName,
        reviewTitle: payload.fileName || "Untitled review",
        isFavorite: false,
        originalCode: payload.code,
        staticAnalysis,
        feedback
      });
      reviewId = review._id;
      createdAt = review.createdAt;
    } else {
      reviewId = "mem_rev_" + Math.random().toString(36).slice(2, 11);
      const review = {
        _id: reviewId,
        user: userId,
        language: payload.language,
        fileName: payload.fileName,
        reviewTitle: payload.fileName || "Untitled review",
        isFavorite: false,
        originalCode: payload.code,
        staticAnalysis,
        feedback,
        createdAt
      };
      global.memoryReviews.push(review);
    }
  }

  return {
    id: reviewId,
    language: payload.language,
    fileName: payload.fileName,
    originalCode: payload.code,
    staticAnalysis,
    feedback,
    createdAt
  };
};

router.post("/review-code", optionalAuth, async (req, res, next) => {
  try {
    const payload = reviewSchema.parse(req.body);
    const review = await createReview({ payload, userId: req.user?._id });
    res.status(201).json(review);
  } catch (error) {
    if (error instanceof z.ZodError) {
      error.statusCode = 400;
      error.message = error.errors[0]?.message || "Invalid review request.";
    }
    next(error);
  }
});

router.post("/upload-code", optionalAuth, upload.single("file"), async (req, res, next) => {
  try {
    const parsed = parseUploadedFile(req.file);
    res.json(parsed);
  } catch (error) {
    next(error);
  }
});

router.get("/history", requireAuth, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      const list = global.memoryReviews
        .filter((r) => r.user === req.user._id)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 500)
        .map((r) => ({
          _id: r._id,
          language: r.language,
          fileName: r.fileName,
          reviewTitle: r.reviewTitle || r.fileName || "Untitled review",
          isFavorite: !!r.isFavorite,
          originalCode: r.originalCode,
          feedback: {
            codeQualityScore: r.feedback.codeQualityScore,
            summary: r.feedback.summary
          },
          createdAt: r.createdAt
        }));
      return res.json(list);
    }

    const reviews = await Review.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .select("language fileName reviewTitle isFavorite originalCode feedback.codeQualityScore feedback.summary createdAt")
      .limit(500);

    res.json(reviews);
  } catch (error) {
    next(error);
  }
});

router.get("/history/:id", requireAuth, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      const review = global.memoryReviews.find((r) => r._id === req.params.id && r.user === req.user._id);
      if (!review) {
        return res.status(404).json({ message: "Review not found." });
      }
      return res.json(review);
    }

    const review = await Review.findOne({ _id: req.params.id, user: req.user._id });
    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }

    res.json(review);
  } catch (error) {
    next(error);
  }
});

router.patch("/history/:id", requireAuth, async (req, res, next) => {
  try {
    const { reviewTitle, isFavorite } = req.body || {};

    if (!isDbConnected()) {
      const review = global.memoryReviews.find((r) => r._id === req.params.id && r.user === req.user._id);
      if (!review) {
        return res.status(404).json({ message: "Review not found." });
      }
      if (reviewTitle !== undefined) review.reviewTitle = reviewTitle;
      if (isFavorite !== undefined) review.isFavorite = !!isFavorite;
      return res.json(review);
    }

    const review = await Review.findOne({ _id: req.params.id, user: req.user._id });
    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    if (reviewTitle !== undefined) review.reviewTitle = reviewTitle;
    if (isFavorite !== undefined) review.isFavorite = !!isFavorite;
    await review.save();
    res.json(review);
  } catch (error) {
    next(error);
  }
});

router.delete("/history/:id", requireAuth, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      const index = global.memoryReviews.findIndex((r) => r._id === req.params.id && r.user === req.user._id);
      if (index === -1) {
        return res.status(404).json({ message: "Review not found." });
      }
      global.memoryReviews.splice(index, 1);
      return res.json({ message: "Review deleted successfully." });
    }

    const review = await Review.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    res.json({ message: "Review deleted successfully." });
  } catch (error) {
    next(error);
  }
});

export default router;
