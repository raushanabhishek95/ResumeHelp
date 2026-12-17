import "server-only";
import { GoogleGenAI, Type } from "@google/genai";
import mammoth from "mammoth";
import { z } from "zod";
import {
  computeRatingFromScore,
  EDUCATIONAL_ASSESSMENT_DISCLAIMER,
  RESUME_CATEGORY_DEFINITIONS,
  type ResumeAnalysisReport,
  type ResumeCategoryScore,
} from "./resume-analysis-types";

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class InvalidResumeContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidResumeContentError";
  }
}

export class GeminiRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiRateLimitError";
  }
}

const categoryScoreSchema = z.object({
  score: z.number().min(0).max(100),
  feedback: z.string().trim().min(1).max(600),
});

const rawGeminiReportSchema = z.object({
  is_valid_resume: z.boolean(),
  rejection_reason: z.string().trim().max(400).optional().default(""),
  formatting_readability: categoryScoreSchema,
  content_completeness: categoryScoreSchema,
  skills_keywords: categoryScoreSchema,
  projects_achievements: categoryScoreSchema,
  ats_compatibility: categoryScoreSchema,
  strengths: z.array(z.string().trim().min(1).max(400)).min(1).max(6),
  weaknesses: z.array(z.string().trim().min(1).max(400)).min(1).max(6),
  missing_sections: z.array(z.string().trim().min(1).max(400)).max(8),
  project_suggestions: z.array(z.string().trim().min(1).max(500)).min(1).max(6),
  skill_keyword_suggestions: z
    .array(z.string().trim().min(1).max(400))
    .min(1)
    .max(8),
  recommendations: z.array(z.string().trim().min(1).max(500)).min(1).max(6),
});

type RawGeminiReport = z.infer<typeof rawGeminiReportSchema>;

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    is_valid_resume: {
      type: Type.BOOLEAN,
      description:
        "True if the document is a CV or resume (even if sparse or poorly formatted). False only if it is clearly an unrelated document or unreadable.",
    },
    rejection_reason: {
      type: Type.STRING,
      description:
        "If is_valid_resume is false, brief polite reason explaining why the file cannot be evaluated as a resume.",
    },
    formatting_readability: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.INTEGER },
        feedback: { type: Type.STRING },
      },
      required: ["score", "feedback"],
    },
    content_completeness: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.INTEGER },
        feedback: { type: Type.STRING },
      },
      required: ["score", "feedback"],
    },
    skills_keywords: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.INTEGER },
        feedback: { type: Type.STRING },
      },
      required: ["score", "feedback"],
    },
    projects_achievements: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.INTEGER },
        feedback: { type: Type.STRING },
      },
      required: ["score", "feedback"],
    },
    ats_compatibility: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.INTEGER },
        feedback: { type: Type.STRING },
      },
      required: ["score", "feedback"],
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Exactly 3 concrete strengths observed in the resume.",
    },
    weaknesses: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Exactly 3 concrete weaknesses observed in the resume.",
    },
    missing_sections: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Missing sections or key details (e.g. GitHub/LinkedIn, graduation year, grouped skills, measurable project impact). Empty array if none are missing.",
    },
    project_suggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "2 to 4 actionable suggestions to clarify existing project bullets and outcomes without inventing fake experience or metrics.",
    },
    skill_keyword_suggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "3 to 6 relevant technical or role keywords the candidate should highlight only if they genuinely know or used them.",
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3 to 5 prioritized final improvement steps.",
    },
  },
  required: [
    "is_valid_resume",
    "rejection_reason",
    "formatting_readability",
    "content_completeness",
    "skills_keywords",
    "projects_achievements",
    "ats_compatibility",
    "strengths",
    "weaknesses",
    "missing_sections",
    "project_suggestions",
    "skill_keyword_suggestions",
    "recommendations",
  ],
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function isTransientGeminiError(err: unknown): boolean {
  const errMsg = err instanceof Error ? err.message : String(err);
  const lower = errMsg.toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted")
  );
}

function buildResumeAnalysisPrompt(params: {
  targetRole?: string;
  docxContext?: {
    text: string;
    wordCount: number;
    hasTables: boolean;
    headingCount: number;
    bulletCount: number;
  };
}): string {
  const roleLine = params.targetRole?.trim()
    ? `Target Job Role / Industry specified by user: "${params.targetRole.trim()}".`
    : "Target Job Role / Industry: Not specified (infer from education, skills, and projects in the resume).";

  const structuralNote = params.docxContext
    ? `
Extracted DOCX Resume Content & Structure Signals:
- Word count: ${params.docxContext.wordCount}
- Headings detected: ${params.docxContext.headingCount}
- Bullet items detected: ${params.docxContext.bulletCount}
- Tables detected: ${params.docxContext.hasTables ? "Yes (note: multi-column or complex tables in DOCX can confuse older ATS parsers)" : "No"}

--- RESUME TEXT START ---
${params.docxContext.text}
--- RESUME TEXT END ---`
    : "Analyze the attached PDF resume visually and textually (including layout, typography, spacing, columns/tables, section clarity, and written content).";

  return `You are a careful, supportive resume reviewer for ResumeHelp (resumehelp.in), evaluating resumes for Indian college students, freshers, and early-career job seekers.

${roleLine}

${structuralNote}

EVALUATION RULES (STRICT):
1. Consistent Scoring Rubric (0 to 100 per category):
   - 85-100 (Strong): Clean scannable structure, clear standard headings, well-grouped skills, concrete project descriptions with tools + genuine outcomes, no major gaps.
   - 65-84 (Solid): Good core details present, minor layout clutter, or project bullets lack clear contribution/tools/outcomes.
   - 45-64 (Basic/Average): Hard to scan, vague bullet points, ungrouped skills, missing key student sections (e.g. graduation year, links, project tech stack), or ATS layout hazards.
   - 0-44 (Weak/Needs Improvement): Very sparse, disorganized wall of text, heavy multi-column/table/graphic clutter hurting ATS parsing, or missing core sections.
2. Freshers & Students Fairness:
   - Do NOT penalize a student or fresher solely for having no full-time paid work experience. Evaluate how effectively they present education, coursework, internships, academic/personal projects, tools, and certifications.
3. Truthfulness & Safety Guardrails:
   - NEVER suggest inventing fake internships, fake skills, fake certifications, or fabricated numbers/metrics.
   - When suggesting project improvements, ask the student to clarify *their actual role, tools used, and any real outcome/scale they observed*.
   - When suggesting skills or keywords, explicitly frame them as skills/keywords to add *only if they genuinely possess them*.
   - NEVER claim or imply guaranteed ATS acceptance, shortlisting, or interviews.
4. Resume Validity Check:
   - Set "is_valid_resume" to true for ANY resume or CV, including sparse or poorly formatted ones.
   - Set "is_valid_resume" to false ONLY if the file is completely unrelated to a resume (e.g., textbook page, invoice, blank document, or random notes).
5. Output Precision:
   - Provide EXACTLY 3 concise strengths and EXACTLY 3 concise weaknesses observed directly in this document.
   - Keep feedback constructive, concrete, and tailored to Indian students/freshers.`;
}

const skipEmbeddedImages = mammoth.images.imgElement(async () => ({ src: "" }));

async function extractDocxResumeContext(buffer: Buffer): Promise<{
  text: string;
  wordCount: number;
  hasTables: boolean;
  headingCount: number;
  bulletCount: number;
}> {
  let rawResult: { value: string };
  let htmlResult: { value: string };

  try {
    [rawResult, htmlResult] = await Promise.all([
      mammoth.extractRawText({ buffer }),
      mammoth.convertToHtml({ buffer }, { convertImage: skipEmbeddedImages }),
    ]);
  } catch {
    throw new InvalidResumeContentError(
      "Could not read this DOCX file. Please verify it is a valid, uncorrupted Word (.docx) document or upload a PDF."
    );
  }

  const cleanedText = rawResult.value.replace(/\r\n/g, "\n").trim();
  if (cleanedText.length < 25) {
    throw new InvalidResumeContentError(
      "This DOCX file appears empty or contains only images without selectable text. Please upload a text-based DOCX or PDF resume."
    );
  }

  const wordCount = cleanedText.split(/\s+/).filter(Boolean).length;
  const html = htmlResult.value;
  const hasTables = /<table[\s>]/i.test(html);
  const headingCount = (html.match(/<h[1-6][\s>]/gi) ?? []).length;
  const bulletCount = (html.match(/<li[\s>]/gi) ?? []).length;

  return {
    text: cleanedText.slice(0, 30000),
    wordCount,
    hasTables,
    headingCount,
    bulletCount,
  };
}

function normalizeGeminiReport(
  raw: RawGeminiReport,
  meta: { fileName: string; targetRole?: string }
): ResumeAnalysisReport {
  const categoryMap: Record<
    (typeof RESUME_CATEGORY_DEFINITIONS)[number]["id"],
    { score: number; feedback: string }
  > = {
    formatting_readability: raw.formatting_readability,
    content_completeness: raw.content_completeness,
    skills_keywords: raw.skills_keywords,
    projects_achievements: raw.projects_achievements,
    ats_compatibility: raw.ats_compatibility,
  };

  const categories: ResumeCategoryScore[] = RESUME_CATEGORY_DEFINITIONS.map(
    (def) => ({
      id: def.id,
      label: def.label,
      score: clampScore(categoryMap[def.id].score),
      feedback: categoryMap[def.id].feedback,
    })
  );

  const scoreSum = categories.reduce((acc, cat) => acc + cat.score, 0);
  const overallScore = clampScore(scoreSum / categories.length);
  const rating = computeRatingFromScore(overallScore);

  const strengths = raw.strengths.slice(0, 3);
  const weaknesses = raw.weaknesses.slice(0, 3);

  return {
    overallScore,
    rating,
    categories,
    strengths,
    weaknesses,
    missingSections: raw.missing_sections,
    projectSuggestions: raw.project_suggestions,
    skillKeywordSuggestions: raw.skill_keyword_suggestions,
    recommendations: raw.recommendations,
    assessedTargetRole: meta.targetRole?.trim() || null,
    fileName: meta.fileName,
    analysedAt: new Date().toISOString(),
    disclaimer: EDUCATIONAL_ASSESSMENT_DISCLAIMER,
  };
}

export async function analyzeResumeWithGemini(params: {
  fileBuffer: Buffer;
  fileName: string;
  extension: ".pdf" | ".docx";
  targetRole?: string;
}): Promise<ResumeAnalysisReport> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      "AI resume checker is not configured yet. Please add GEMINI_API_KEY in environment variables."
    );
  }

  let prompt: string;
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.extension === ".docx") {
    const docxContext = await extractDocxResumeContext(params.fileBuffer);
    prompt = buildResumeAnalysisPrompt({
      targetRole: params.targetRole,
      docxContext,
    });
    parts.push({ text: prompt });
  } else {
    prompt = buildResumeAnalysisPrompt({
      targetRole: params.targetRole,
    });
    parts.push({
      inlineData: {
        mimeType: "application/pdf",
        data: params.fileBuffer.toString("base64"),
      },
    });
    parts.push({ text: prompt });
  }

  const ai = new GoogleGenAI({ apiKey });
  const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const candidateModels = Array.from(
    new Set([primaryModel, "gemini-3.5-flash", "gemini-3.1-flash-lite"])
  );

  let responseText: string | undefined;
  let lastError: unknown;

  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      });
      responseText = response.text;
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const lower = errMsg.toLowerCase();

      if (
        lower.includes("no pages") ||
        lower.includes("invalid pdf") ||
        lower.includes("unable to process input")
      ) {
        throw new InvalidResumeContentError(
          "Could not read this PDF file. Please ensure it is not password-protected or corrupted."
        );
      }

      if (!isTransientGeminiError(err)) {
        throw err;
      }
    }
  }

  if (lastError) {
    if (isTransientGeminiError(lastError)) {
      throw new GeminiRateLimitError(
        "The AI checker is experiencing high demand right now. Please wait a minute and try again."
      );
    }
    throw lastError;
  }

  if (!responseText) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(responseText);
  } catch {
    throw new Error("Gemini returned invalid JSON output.");
  }

  const validated = rawGeminiReportSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error("Gemini response did not match the expected report schema.");
  }

  if (!validated.data.is_valid_resume) {
    throw new InvalidResumeContentError(
      validated.data.rejection_reason ||
        "The uploaded file does not appear to be a resume or CV. Please upload your resume in PDF or DOCX format."
    );
  }

  return normalizeGeminiReport(validated.data, {
    fileName: params.fileName,
    targetRole: params.targetRole,
  });
}
