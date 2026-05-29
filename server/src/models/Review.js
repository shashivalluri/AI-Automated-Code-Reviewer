import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    codeQualityScore: { type: Number, min: 0, max: 10, required: true },
    summary: { type: String, default: "" },
    bugsAndIssues: { type: [String], default: [] },
    optimizationSuggestions: { type: [String], default: [] },
    securityRisks: { type: [String], default: [] },
    cleanCodeRecommendations: { type: [String], default: [] },
    improvedCode: { type: String, default: "" }
  },
  { _id: false }
);

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    language: { type: String, required: true, trim: true },
    fileName: { type: String, trim: true, default: "" },
    reviewTitle: { type: String, trim: true, default: "" },
    isFavorite: { type: Boolean, default: false },
    originalCode: { type: String, required: true },
    staticAnalysis: { type: feedbackSchema, required: true },
    feedback: { type: feedbackSchema, required: true }
  },
  { timestamps: true }
);

export const Review = mongoose.model("Review", reviewSchema);
