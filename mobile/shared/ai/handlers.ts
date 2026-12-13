import { GoogleGenAI, Type } from "@google/genai";

/**
 * Gemini request handlers shared by the backend (Express) and the Android app (when the user supplies their own
 * Gemini API key). The code below is the original server logic, unchanged except that the Express `req/res` objects
 * are replaced by the minimal AiRequest/AiResponse shapes and the Gemini client is injected.
 */
export interface AiRequest {
  body: any;
}
export interface AiResponse {
  json: (payload: any) => any;
  status: (code: number) => { json: (payload: any) => any };
}

/** Primary model; both the backend (GEMINI_MODEL env) and the app can override it. */
export const aiConfig = { model: "gemini-3.6-flash" };

// Helper: sleep utility for exponential backoff
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Helper: check if error is transient / retryable (503, 429, 500, UNAVAILABLE, quota, etc.)
function isTransientError(error: any): boolean {
  if (!error) return false;
  const status = error.status || error.code || error.statusCode || error?.error?.code || error?.error?.status;
  const msg = String(error.message || error?.error?.message || "").toLowerCase();
  const errorJson = typeof error === "object" ? JSON.stringify(error).toLowerCase() : "";

  if (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === "UNAVAILABLE" ||
    status === "RESOURCE_EXHAUSTED"
  ) {
    return true;
  }
  if (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("overloaded") ||
    errorJson.includes("unavailable") ||
    errorJson.includes("high demand") ||
    errorJson.includes("resource_exhausted") ||
    errorJson.includes("quota") ||
    errorJson.includes("429") ||
    errorJson.includes("503")
  ) {
    return true;
  }
  return false;
}

// In-memory model cooldown tracking to avoid repeatedly calling exhausted/rate-limited models
const modelCooldowns = new Map<string, number>();

function markModelCooldown(modelName: string, error: any) {
  const msg = String(error?.message || error?.error?.message || "").toLowerCase();
  // 5 minutes for quota exhaustion (429/RESOURCE_EXHAUSTED), 45 seconds for temporary demand spikes (503/UNAVAILABLE)
  const isQuota = msg.includes("quota") || msg.includes("429") || msg.includes("resource_exhausted");
  const cooldownMs = isQuota ? 5 * 60 * 1000 : 45 * 1000;
  modelCooldowns.set(modelName, Date.now() + cooldownMs);
}

function isModelOnCooldown(modelName: string): boolean {
  const expiresAt = modelCooldowns.get(modelName);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    modelCooldowns.delete(modelName);
    return false;
  }
  return true;
}

// Helper: robust generateContent with multi-model fallback and fast failover
async function generateContentWithRetry(
  ai: GoogleGenAI,
  primaryModel: string = aiConfig.model,
  params: any = {},
  maxRetriesPerModel: number = 2
): Promise<any> {
  // Model priority cascade: prefer active healthy models with high availability
  // (gemini-3.6-flash and gemini-3.5-flash have active capacity, followed by gemini-3.8-flash, etc.)
  const baseCascade = [
    primaryModel,
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-3.1-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.5-flash-lite",
  ].filter(
    (m) =>
      m &&
      !m.includes("2.5") &&
      !m.includes("3.7")
  );

  // Deduplicate candidate models
  const uniqueModels = Array.from(new Set(baseCascade));

  // Prioritize models not currently on cooldown
  const readyModels = uniqueModels.filter((m) => !isModelOnCooldown(m));
  const coolingModels = uniqueModels.filter((m) => isModelOnCooldown(m));
  const modelsToTry = readyModels.length > 0 ? [...readyModels, ...coolingModels] : uniqueModels;

  // Sanitize config to prevent invalid argument errors (e.g. invalid thinkingBudget)
  const sanitizedParams = { ...params };
  if (sanitizedParams.config) {
    sanitizedParams.config = { ...sanitizedParams.config };
    if (sanitizedParams.config.thinkingConfig) {
      const tc = { ...sanitizedParams.config.thinkingConfig };
      if ("thinkingBudget" in tc) {
        delete tc.thinkingBudget;
      }
      if (Object.keys(tc).length > 0) {
        sanitizedParams.config.thinkingConfig = tc;
      } else {
        delete sanitizedParams.config.thinkingConfig;
      }
    }
  }

  let lastError: any = null;

  for (const modelName of modelsToTry) {
    // If model is cooling down and we have ready alternatives left to try, skip it
    if (isModelOnCooldown(modelName) && readyModels.length > 0) {
      continue;
    }

    for (let attempt = 1; attempt <= maxRetriesPerModel; attempt++) {
      try {
        const response = await ai.models.generateContent({
          ...sanitizedParams,
          model: modelName,
        });
        // Clear cooldown if it previously was set
        modelCooldowns.delete(modelName);
        return response;
      } catch (error: any) {
        lastError = error;
        const isTransient = isTransientError(error);
        console.warn(
          `[Gemini API] Model ${modelName} attempt ${attempt}/${maxRetriesPerModel} failed:`,
          error?.message || error
        );

        if (isTransient) {
          markModelCooldown(modelName, error);
          if (attempt < maxRetriesPerModel && modelsToTry.indexOf(modelName) === modelsToTry.length - 1) {
            // Only backoff on the final model in cascade
            const delay = Math.pow(2, attempt - 1) * 400 + Math.random() * 200;
            await sleep(delay);
            continue;
          }
          // Break to immediately fail over to the next candidate model
          break;
        }

        // Non-transient error: try next model in cascade
        break;
      }
    }
  }

  throw lastError || new Error("All Gemini models were exhausted due to temporary high demand.");
}

// Helper: Smart Rule-Based Financial Audit Fallback
function generateRuleBasedAudit(financialContext: any) {
  const currentTotal = Number(financialContext?.currentMonthTotal) || 0;
  const prevTotal = Number(financialContext?.previousMonthTotal) || 0;
  const subTotal = Number(financialContext?.monthlySubscriptionCommitment) || 0;
  const topCategories = Array.isArray(financialContext?.topCategories) ? financialContext.topCategories : [];
  const topCategory = topCategories[0]?.category || "General Spending";
  const topCategoryAmount = topCategories[0]?.amount || 0;
  const budgetStatus = Array.isArray(financialContext?.budgetStatus) ? financialContext.budgetStatus : [];
  const exceededBudgets = budgetStatus.filter((b: any) => b.status === "EXCEEDED" || b.percentage >= 100);
  const warningBudgets = budgetStatus.filter((b: any) => b.status === "WARNING" || (b.percentage >= 80 && b.percentage < 100));

  let healthScore = 85;
  if (exceededBudgets.length > 0) healthScore -= exceededBudgets.length * 15;
  if (warningBudgets.length > 0) healthScore -= warningBudgets.length * 5;
  if (prevTotal > 0 && currentTotal > prevTotal * 1.2) healthScore -= 10;
  if (subTotal > 150) healthScore -= 5;
  healthScore = Math.max(35, Math.min(98, healthScore));

  const insights: Array<{ type: "positive" | "warning" | "alert" | "tip"; title: string; description: string }> = [];

  if (exceededBudgets.length > 0) {
    insights.push({
      type: "alert",
      title: `${exceededBudgets[0].category} Cap Exceeded`,
      description: `You've reached ${exceededBudgets[0].percentage}% of your $${exceededBudgets[0].limit} limit ($${exceededBudgets[0].spent.toFixed(0)} spent). Consider freezing non-essential purchases here.`,
    });
  } else if (warningBudgets.length > 0) {
    insights.push({
      type: "warning",
      title: `${warningBudgets[0].category} Nearing Limit`,
      description: `Currently at ${warningBudgets[0].percentage}% of budget. You have $${Math.max(0, warningBudgets[0].limit - warningBudgets[0].spent).toFixed(0)} remaining for this month.`,
    });
  } else {
    insights.push({
      type: "positive",
      title: "Strong Budget Discipline",
      description: "All your active spending categories are comfortably tracking within designated monthly targets.",
    });
  }

  if (subTotal > 0) {
    insights.push({
      type: subTotal > 100 ? "warning" : "tip",
      title: "Subscription Run-rate",
      description: `Active recurring subscriptions total $${subTotal.toFixed(2)}/mo ($${(subTotal * 12).toFixed(0)}/yr). Auditing 1-2 rarely used services could save up to $25-$40/mo.`,
    });
  }

  if (topCategoryAmount > 0) {
    insights.push({
      type: "tip",
      title: `Top Category: ${topCategory}`,
      description: `${topCategory} accounts for $${topCategoryAmount.toFixed(0)} (${currentTotal > 0 ? Math.round((topCategoryAmount / currentTotal) * 100) : 0}% of your spending this month).`,
    });
  }

  const potentialSavings = Math.round(Math.max(30, currentTotal * 0.12 + (subTotal > 50 ? 20 : 0)));

  return {
    healthScore,
    headline:
      exceededBudgets.length > 0
        ? `Attention needed on ${exceededBudgets[0].category} budget`
        : healthScore >= 80
        ? "Solid financial pacing and balanced category distribution"
        : "Moderate spending pace; focus on top category optimizations",
    insights,
    potentialMonthlySavings: potentialSavings,
  };
}

// Endpoint 1: Multilingual & Multi-Currency OCR Receipt & Invoice Scanner
export const handleOcrReceipt = async (req: AiRequest, res: AiResponse, getGenAIClient: () => GoogleGenAI | null) => {
  try {
    const { imageBase64, mimeType = "image/jpeg", targetCurrency = "USD", allowedCategories = [] } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing imageBase64 payload" });
    }

    const ai = getGenAIClient();
    if (!ai) {
      // Fallback mock extraction for local testing without API key
      return res.json({
        merchant: "Supermarket / Store",
        date: new Date().toISOString().split("T")[0],
        totalAmount: 24.5,
        currency: targetCurrency || "USD",
        originalAmount: 24.5,
        originalCurrency: targetCurrency || "USD",
        exchangeRate: 1.0,
        taxAmount: 1.95,
        tipAmount: 0,
        category: "Groceries",
        suggestedTags: ["receipt", "grocery", "camera-scan"],
        items: [
          { name: "Scanned Item 1", quantity: 1, price: 15.5 },
          { name: "Scanned Item 2", quantity: 1, price: 7.05 },
        ],
        paymentMethod: "Credit Card",
        invoiceNumber: "REC-" + Math.floor(100000 + Math.random() * 900000),
        languageDetected: "en",
        notes: "Extracted in test mode (no GEMINI_API_KEY supplied)",
        confidenceScore: 75,
      });
    }

    // Clean base64 string if it contains data URI prefix
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");

    const imagePart = {
      inlineData: {
        mimeType: mimeType || "image/jpeg",
        data: cleanBase64,
      },
    };

    const categoriesListStr = allowedCategories.length > 0 
      ? allowedCategories.join(", ") 
      : "Food & Dining, Groceries, Shopping, Transportation, Utilities & Bills, Entertainment, Health & Medical, Travel, Subscriptions, Business, Education, Personal Care, Other";

    const prompt = `Analyze this image of a receipt or invoice carefully.
This receipt/invoice may be written in ANY language (e.g., English, Spanish, French, German, Japanese, Chinese, Hindi, Arabic, Italian, Portuguese, etc.) and in ANY global currency (e.g., USD, EUR, GBP, JPY, INR, CAD, AUD, CHF, CNY, BRL, MXN, SGD, etc.).

Extract all transaction details accurately into structured JSON:
1. 'merchant': Name of store, vendor, contractor, or service provider (transliterate or translate if necessary, keeping original merchant name recognizable).
2. 'date': Date of transaction in YYYY-MM-DD format (if ambiguous or missing, use today's date ${new Date().toISOString().split("T")[0]}).
3. 'originalAmount': The numerical final amount in the document's ORIGINAL currency as a positive float.
4. 'originalCurrency': 3-letter ISO code of the original currency detected on invoice (e.g. "EUR", "GBP", "JPY", "USD", "INR", "CAD", "AUD", "CNY", "CHF").
5. 'totalAmount': The converted amount in target currency "${targetCurrency}". If original currency is same as target currency, this is the same as originalAmount. If different, convert using realistic exchange rate.
6. 'currency': The target currency code (default: "${targetCurrency}").
7. 'exchangeRate': The exchange rate used (1.0 if same currency).
8. 'taxAmount': Sales tax / VAT / GST if present in original currency (or 0).
9. 'tipAmount': Tip or gratuity if present in original currency (or 0).
10. 'category': Choose best matching category from: [${categoriesListStr}].
11. 'suggestedTags': Array of 2 to 5 relevant lowercase single-word or hyphenated tags (e.g. ["dinner", "tax-deductible", "groceries", "hardware", "supplies", "international-travel"]).
12. 'items': Array of purchased items with 'name' (translated or transliterated to english if foreign), 'quantity' (number, default 1), and 'price' (number in original currency).
13. 'paymentMethod': Detected payment method, e.g. "Visa", "Mastercard", "Cash", "Apple Pay", "Google Pay", "Debit Card", "Bank Transfer", or "Credit Card".
14. 'invoiceNumber': Invoice or receipt reference code if visible, otherwise empty string.
15. 'languageDetected': ISO language code of the document (e.g. "en", "es", "fr", "de", "ja", "zh", "hi", "ar", "it", "pt").
16. 'notes': Brief translated English summary of what was purchased and any notable invoice terms.
17. 'confidenceScore': Number from 0 to 100 representing how confident you are in reading this document.`;

    const response = await generateContentWithRetry(ai, aiConfig.model, {
      contents: {
        parts: [imagePart, { text: prompt }],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchant: { type: Type.STRING },
            date: { type: Type.STRING },
            originalAmount: { type: Type.NUMBER },
            originalCurrency: { type: Type.STRING },
            totalAmount: { type: Type.NUMBER },
            currency: { type: Type.STRING },
            exchangeRate: { type: Type.NUMBER },
            taxAmount: { type: Type.NUMBER },
            tipAmount: { type: Type.NUMBER },
            category: { type: Type.STRING },
            suggestedTags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  price: { type: Type.NUMBER },
                },
                required: ["name", "price"],
              },
            },
            paymentMethod: { type: Type.STRING },
            invoiceNumber: { type: Type.STRING },
            languageDetected: { type: Type.STRING },
            notes: { type: Type.STRING },
            confidenceScore: { type: Type.NUMBER },
          },
          required: ["merchant", "originalAmount", "originalCurrency", "totalAmount", "category", "suggestedTags"],
        },
      },
    });

    const parsed = JSON.parse(response.text?.trim() || "{}");
    return res.json(parsed);
  } catch (error: any) {
    console.error("Error in /api/gemini/ocr-receipt:", error);
    return res.json({
      merchant: "Scanned Receipt",
      date: new Date().toISOString().split("T")[0],
      totalAmount: 0,
      originalAmount: 0,
      originalCurrency: "USD",
      currency: "USD",
      taxAmount: 0,
      tipAmount: 0,
      category: "Other",
      suggestedTags: ["receipt", "manual-review"],
      paymentMethod: "Credit Card",
      invoiceNumber: "",
      languageDetected: "en",
      notes: "Scanned image attached. Please verify or adjust transaction amount.",
      items: [],
      confidenceScore: 60,
    });
  }
};

// In-memory cache for ultra-fast repeated natural language parse queries
const nlParseCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 60 * 1000; // 1 minute cache

// Endpoint 2: High-Accuracy Natural Language Expense Parser & Action Engine (Create, Edit/Update, Delete)
export const handleParseExpenseNl = async (req: AiRequest, res: AiResponse, getGenAIClient: () => GoogleGenAI | null) => {
  const {
    text,
    currentDate = new Date().toISOString().split("T")[0],
    existingExpenses = [],
    allowedCategories = [],
  } = req.body;

  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "Missing or invalid 'text' input" });
  }

  const trimmedText = text.trim();
  const cacheKey = `${trimmedText.toLowerCase()}_${currentDate}_${Array.isArray(existingExpenses) ? existingExpenses.length : 0}`;
  const cached = nlParseCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return res.json(cached.data);
  }

  // Robust Rule-based Fallback Parser
  const runRuleParser = () => {
    const lowerText = trimmedText.toLowerCase();
    const isEditIntent = /^(edit|update|change|modify|adjust|correct|set)\b|to \$?\d+|\b(change|update|edit|modify)\b/i.test(trimmedText);
    const isDeleteIntent = /^(delete|remove|discard|trash|drop|cancel)\b/i.test(trimmedText);

    // 1. DELETE intent
    if (isDeleteIntent && Array.isArray(existingExpenses) && existingExpenses.length > 0) {
      const candidate = existingExpenses.find((e: any) => {
        const titleLower = (e.title || "").toLowerCase();
        const merchLower = (e.merchant || "").toLowerCase();
        const catLower = (e.category || "").toLowerCase();
        return (
          (titleLower && lowerText.includes(titleLower)) ||
          (merchLower && lowerText.includes(merchLower)) ||
          (catLower && lowerText.includes(catLower)) ||
          (e.amount && lowerText.includes(String(e.amount)))
        );
      }) || existingExpenses[0];

      if (candidate) {
        return {
          intent: "DELETE",
          targetExpenseId: candidate.id,
          matchedExpense: candidate,
          confidenceExplanation: `Identified expense "${candidate.title}" ($${candidate.amount}) for removal from ledger.`,
        };
      }
    }

    // 2. UPDATE / EDIT intent
    if (isEditIntent && Array.isArray(existingExpenses) && existingExpenses.length > 0) {
      let matchedCandidate: any = null;
      for (const e of existingExpenses) {
        const titleWords = (e.title || "").toLowerCase().split(/\s+/).filter((w: string) => w.length > 2);
        const merchLower = (e.merchant || "").toLowerCase();
        const catLower = (e.category || "").toLowerCase();

        const matchesWord = titleWords.some((w: string) => lowerText.includes(w));
        const matchesMerch = merchLower && lowerText.includes(merchLower);
        const matchesCat = catLower && lowerText.includes(catLower);

        if (matchesWord || matchesMerch || matchesCat) {
          matchedCandidate = e;
          break;
        }
      }

      if (!matchedCandidate && existingExpenses.length > 0) {
        matchedCandidate = existingExpenses[0];
      }

      if (matchedCandidate) {
        const toAmountMatch = trimmedText.match(/(?:to|as|is|=|\$)\s*\$?(\d+(?:\.\d{1,2})?)/i);
        const allAmountMatches = Array.from(trimmedText.matchAll(/\$?(\d+(?:\.\d{1,2})?)/g));
        let newAmount = matchedCandidate.amount;
        if (toAmountMatch) {
          newAmount = parseFloat(toAmountMatch[1]);
        } else if (allAmountMatches.length > 0) {
          newAmount = parseFloat(allAmountMatches[allAmountMatches.length - 1][1]);
        }

        const tagMatches = (trimmedText.match(/#([\w-]+)/g) || []).map((t) => t.replace("#", "").toLowerCase());
        const updatedTags = tagMatches.length > 0 ? tagMatches : matchedCandidate.tags;

        let updatedCategory = matchedCandidate.category;
        if (/dining|food|lunch|dinner|breakfast|restaurant|cafe/i.test(trimmedText)) updatedCategory = "Food & Dining";
        else if (/groceries|supermarket|market/i.test(trimmedText)) updatedCategory = "Groceries";
        else if (/uber|lyft|gas|transit|parking|transport/i.test(trimmedText)) updatedCategory = "Transportation";
        else if (/shopping|amazon|target/i.test(trimmedText)) updatedCategory = "Shopping";

        return {
          intent: "UPDATE",
          targetExpenseId: matchedCandidate.id,
          matchedExpense: matchedCandidate,
          updatedFields: {
            amount: newAmount,
            category: updatedCategory,
            tags: updatedTags,
          },
          confidenceExplanation: `Updated "${matchedCandidate.title}" amount to $${newAmount}`,
        };
      }
    }

    // 3. CREATE intent
    const amountMatch = trimmedText.match(/\$?(\d+(\.\d{1,2})?)/);
    const amount = amountMatch ? parseFloat(amountMatch[1]) : 15;
    const isRecurring = /recurring|subscription|monthly|yearly|weekly|netflix|spotify/i.test(trimmedText);
    
    let category = "Other";
    if (/dinner|lunch|breakfast|coffee|cafe|restaurant|burger|pizza|sushi|food|chipotle|starbucks|mcdonald/i.test(trimmedText)) {
      category = "Food & Dining";
    } else if (/groceries|supermarket|trader joe|whole foods|costco|safeway|market|walmart/i.test(trimmedText)) {
      category = "Groceries";
    } else if (/uber|lyft|taxi|gas|fuel|metro|train|transit|parking|flight|airline/i.test(trimmedText)) {
      category = "Transportation";
    } else if (/netflix|spotify|hulu|disney|movie|game|cinema|apple tv|prime/i.test(trimmedText)) {
      category = isRecurring ? "Subscriptions" : "Entertainment";
    } else if (/amazon|clothes|shoes|shopping|target|best buy/i.test(trimmedText)) {
      category = "Shopping";
    } else if (/electric|water|internet|utility|phone|verizon|at&t/i.test(trimmedText)) {
      category = "Utilities & Bills";
    }

    const tagMatches = (trimmedText.match(/#([\w-]+)/g) || []).map((t) => t.replace("#", "").toLowerCase());
    const tags = tagMatches.length > 0 ? tagMatches : [category.toLowerCase().replace(/[^a-z0-9]/g, "-")];

    // Compute relative date
    let detectedDate = currentDate;
    if (/\byesterday\b/i.test(trimmedText)) {
      const d = new Date(currentDate);
      d.setDate(d.getDate() - 1);
      detectedDate = d.toISOString().split("T")[0];
    }

    // Clean title
    let cleanTitle = trimmedText
      .replace(/#[\w-]+/g, "")
      .replace(/^(spent|paid|bought|add|log|record)\s+/i, "")
      .replace(/\s*(yesterday|today|last night|this morning)\s*/gi, " ")
      .trim();

    return {
      intent: "CREATE",
      description: cleanTitle || "Expense",
      amount: amount,
      category: category,
      tags: tags,
      date: detectedDate,
      merchant: cleanTitle.split(" ")[0] || "Merchant",
      isRecurring: isRecurring,
      recurringFrequency: /yearly|annual/i.test(trimmedText) ? "yearly" : /weekly/i.test(trimmedText) ? "weekly" : "monthly",
      paymentMethod: /apple pay/i.test(trimmedText) ? "Apple Pay" : /cash/i.test(trimmedText) ? "Cash" : "Credit Card",
      confidenceExplanation: `Logged ${category} expense: "${cleanTitle}" ($${amount})`,
    };
  };

  try {
    const ai = getGenAIClient();
    if (!ai) {
      const parsedRule = runRuleParser();
      nlParseCache.set(cacheKey, { data: parsedRule, timestamp: Date.now() });
      return res.json(parsedRule);
    }

    const categoriesListStr = allowedCategories.length > 0
      ? allowedCategories.join(", ")
      : "Food & Dining, Groceries, Shopping, Transportation, Utilities & Bills, Entertainment, Health & Medical, Travel, Subscriptions, Business, Education, Personal Care, Other";

    // Provide relevant candidate expenses for updates/deletions
    const candidateList = Array.isArray(existingExpenses)
      ? existingExpenses.slice(0, 25).map((e: any) => ({
          id: e.id,
          title: e.title,
          amount: e.amount,
          category: e.category,
          date: e.date,
          merchant: e.merchant,
          tags: e.tags,
        }))
      : [];

    const prompt = `You are a high-accuracy Financial NLP Parsing Engine for an expense tracker.
Current Reference Date: ${currentDate}.
Standard Categories: [${categoriesListStr}].

User Input Command: "${trimmedText}"

Recent Existing Expenses in Active Ledger:
${JSON.stringify(candidateList, null, 2)}

Instructions:
1. Determine User Intent:
   - "UPDATE": The user is asking to modify/change/edit an existing expense (e.g. "Change yesterday's Uber to $35", "Update Starbucks to $6.50 #coffee", "Make Chipotle $22", "Change date of groceries to 2026-08-28").
     -> Find the exact target expense from Recent Existing Expenses.
     -> Set 'targetExpenseId' to its ID.
     -> Set 'matchedExpense' object.
     -> Set 'updatedFields' object with only the modified fields (amount, category, tags, date, title, merchant, notes, paymentMethod).
     -> Set 'confidenceExplanation' describing what was changed.

   - "DELETE": The user wants to remove/delete an expense (e.g. "Delete yesterday's Starbucks", "Remove duplicate $15 lunch").
     -> Match the target expense.
     -> Set 'targetExpenseId' to its ID.
     -> Set 'matchedExpense'.
     -> Set 'confidenceExplanation' describing the expense to be removed.

   - "CREATE": The user wants to log a new expense or subscription (e.g. "Spent $42.50 at Trader Joes yesterday #groceries", "Paid $18 for lunch", "Bought running shoes on Nike $120", "Netflix $15.99 monthly").
     -> 'description': Clean, professional expense title (e.g. "Trader Joe's Groceries", "Nike Running Shoes", "Chipotle Lunch").
     -> 'amount': Number (positive float).
     -> 'category': Pick the most accurate category from [${categoriesListStr}].
     -> 'tags': Array of 1 to 4 clean lowercase tags without '#' (e.g. ["groceries", "food"]).
     -> 'date': Calculate exact YYYY-MM-DD (e.g. "yesterday" = 1 day before ${currentDate}, "last Friday", etc.).
     -> 'merchant': Merchant/vendor name if identified (e.g. "Trader Joe's", "Nike", "Chipotle").
     -> 'isRecurring': true if subscription/membership/monthly recurring, else false.
     -> 'recurringFrequency': "monthly" | "yearly" | "weekly" | "daily" (or null).
     -> 'paymentMethod': "Credit Card", "Debit Card", "Cash", "Apple Pay", "Google Pay", "Bank Transfer", etc.
     -> 'confidenceExplanation': A clean 1-sentence confirmation.

Respond strictly in structured JSON matching the schema.`;

    const response = await generateContentWithRetry(ai, aiConfig.model, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING, enum: ["CREATE", "UPDATE", "DELETE"] },
            targetExpenseId: { type: Type.STRING },
            matchedExpense: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                amount: { type: Type.NUMBER },
                date: { type: Type.STRING },
                category: { type: Type.STRING },
                merchant: { type: Type.STRING },
              },
            },
            updatedFields: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                amount: { type: Type.NUMBER },
                category: { type: Type.STRING },
                date: { type: Type.STRING },
                tags: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                merchant: { type: Type.STRING },
                paymentMethod: { type: Type.STRING },
                notes: { type: Type.STRING },
              },
            },
            description: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            category: { type: Type.STRING },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            date: { type: Type.STRING },
            merchant: { type: Type.STRING },
            isRecurring: { type: Type.BOOLEAN },
            recurringFrequency: { type: Type.STRING },
            paymentMethod: { type: Type.STRING },
            confidenceExplanation: { type: Type.STRING },
          },
          required: ["intent", "confidenceExplanation"],
        },
      },
    });

    const parsed = JSON.parse(response.text?.trim() || "{}");
    nlParseCache.set(cacheKey, { data: parsed, timestamp: Date.now() });
    return res.json(parsed);
  } catch (error: any) {
    console.warn("AI parsing fallback engaged:", error?.message);
    const fallback = runRuleParser();
    nlParseCache.set(cacheKey, { data: fallback, timestamp: Date.now() });
    return res.json(fallback);
  }
};

// Robust Natural Language Date Parser
function parseDateFromNaturalLanguage(text: string, referenceDateStr?: string): string {
  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date();
  const currentYear = refDate.getFullYear();
  const lower = text.toLowerCase();

  // 1. Explicit ISO YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, "0");
    const d = isoMatch[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  // 2. Explicit MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = text.match(/\b(0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])[-/](20\d{2})\b/);
  if (slashMatch) {
    const m = slashMatch[1].padStart(2, "0");
    const d = slashMatch[2].padStart(2, "0");
    const y = slashMatch[3];
    return `${y}-${m}-${d}`;
  }

  // 3. Month Name + Day (e.g. "Aug 20", "August 20th", "20 Aug", "20th of August", "on Aug 25, 2026")
  const months: Record<string, number> = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };

  const monthDayMatch = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/i);
  if (monthDayMatch) {
    const mNum = months[monthDayMatch[1].toLowerCase()];
    const dNum = parseInt(monthDayMatch[2], 10);
    const yNum = monthDayMatch[3] ? parseInt(monthDayMatch[3], 10) : currentYear;
    if (mNum && dNum >= 1 && dNum <= 31) {
      return `${yNum}-${String(mNum).padStart(2, "0")}-${String(dNum).padStart(2, "0")}`;
    }
  }

  const dayMonthMatch = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/i);
  if (dayMonthMatch) {
    const dNum = parseInt(dayMonthMatch[1], 10);
    const mNum = months[dayMonthMatch[2].toLowerCase()];
    const yNum = dayMonthMatch[3] ? parseInt(dayMonthMatch[3], 10) : currentYear;
    if (mNum && dNum >= 1 && dNum <= 31) {
      return `${yNum}-${String(mNum).padStart(2, "0")}-${String(dNum).padStart(2, "0")}`;
    }
  }

  // 4. Relative keywords
  if (/\bday before yesterday\b/i.test(lower)) {
    const d = new Date(refDate);
    d.setDate(d.getDate() - 2);
    return d.toISOString().split("T")[0];
  }
  if (/\byesterday\b/i.test(lower)) {
    const d = new Date(refDate);
    d.setDate(d.getDate() - 1);
    return d.toISOString().split("T")[0];
  }
  const daysAgoMatch = lower.match(/\b(\d+)\s+days?\s+ago\b/);
  if (daysAgoMatch) {
    const days = parseInt(daysAgoMatch[1], 10);
    const d = new Date(refDate);
    d.setDate(d.getDate() - days);
    return d.toISOString().split("T")[0];
  }
  if (/\blast\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(lower)) {
    const dayMap: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    const dayName = lower.match(/\blast\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)![1];
    const targetDay = dayMap[dayName];
    const d = new Date(refDate);
    const currentDay = d.getDay();
    let diff = currentDay - targetDay;
    if (diff <= 0) diff += 7;
    d.setDate(d.getDate() - diff);
    return d.toISOString().split("T")[0];
  }

  return refDate.toISOString().split("T")[0];
}

// Endpoint 3: Conversational Fin Chat & AI Financial Advisor with Real-time Ledger Action Execution
export const handleFinancialAdvisorChat = async (req: AiRequest, res: AiResponse, getGenAIClient: () => GoogleGenAI | null) => {
  const {
    messages,
    financialContext,
    currentDate = new Date().toISOString().split("T")[0],
    allowedCategories = [],
    existingExpenses = [],
  } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "Missing 'messages' array" });
  }

  const latestUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";

  // Helper multi-expense action analyzer
  const extractExpenseActionsRuleBased = (text: string) => {
    const trimmed = text.trim();
    const lower = trimmed.toLowerCase();
    const actions: any[] = [];

    // Check for DELETE intent
    const isDelete = /\b(delete|remove|discard|trash|drop|cancel)\b/i.test(trimmed);
    if (isDelete && Array.isArray(existingExpenses) && existingExpenses.length > 0) {
      const matched = existingExpenses.find((e: any) => {
        const titleLower = (e.title || "").toLowerCase();
        const merchLower = (e.merchant || "").toLowerCase();
        const catLower = (e.category || "").toLowerCase();
        return (
          (titleLower && lower.includes(titleLower)) ||
          (merchLower && lower.includes(merchLower)) ||
          (catLower && lower.includes(catLower)) ||
          (e.amount && lower.includes(String(e.amount)))
        );
      }) || existingExpenses[0];

      if (matched) {
        actions.push({
          intent: "DELETE",
          targetExpenseId: matched.id,
          matchedExpense: matched,
        });
        return actions;
      }
    }

    // Check for UPDATE intent
    const isEdit = /\b(edit|update|change|modify|adjust|correct|set)\b/i.test(trimmed) && /(?:to|as|is|=|\$)\s*\$?\d+/i.test(trimmed);
    if (isEdit && Array.isArray(existingExpenses) && existingExpenses.length > 0) {
      let matchedCandidate: any = null;
      for (const e of existingExpenses) {
        const titleWords = (e.title || "").toLowerCase().split(/\s+/).filter((w: string) => w.length > 2);
        const merchLower = (e.merchant || "").toLowerCase();
        const catLower = (e.category || "").toLowerCase();

        const matchesWord = titleWords.some((w: string) => lower.includes(w));
        const matchesMerch = merchLower && lower.includes(merchLower);
        const matchesCat = catLower && lower.includes(catLower);

        if (matchesWord || matchesMerch || matchesCat) {
          matchedCandidate = e;
          break;
        }
      }

      if (!matchedCandidate && existingExpenses.length > 0) {
        matchedCandidate = existingExpenses[0];
      }

      if (matchedCandidate) {
        const toAmountMatch = trimmed.match(/(?:to|as|is|=|\$)\s*\$?(\d+(?:\.\d{1,2})?)/i);
        const allAmountMatches = Array.from(trimmed.matchAll(/\$?(\d+(?:\.\d{1,2})?)/g));
        let newAmount = matchedCandidate.amount;
        if (toAmountMatch) {
          newAmount = parseFloat(toAmountMatch[1]);
        } else if (allAmountMatches.length > 0) {
          newAmount = parseFloat(allAmountMatches[allAmountMatches.length - 1][1]);
        }

        const tagMatches = (trimmed.match(/#([\w-]+)/g) || []).map((t) => t.replace("#", "").toLowerCase());
        const updatedTags = tagMatches.length > 0 ? tagMatches : matchedCandidate.tags;

        let updatedCategory = matchedCandidate.category;
        if (/dining|food|lunch|dinner|breakfast|restaurant|cafe/i.test(trimmed)) updatedCategory = "Food & Dining";
        else if (/groceries|supermarket|market/i.test(trimmed)) updatedCategory = "Groceries";
        else if (/uber|lyft|gas|transit|parking|transport/i.test(trimmed)) updatedCategory = "Transportation";
        else if (/shopping|amazon|target/i.test(trimmed)) updatedCategory = "Shopping";

        const updatedDate = parseDateFromNaturalLanguage(trimmed, currentDate);

        actions.push({
          intent: "UPDATE",
          targetExpenseId: matchedCandidate.id,
          updatedFields: {
            amount: newAmount,
            category: updatedCategory,
            tags: updatedTags,
            date: updatedDate !== currentDate ? updatedDate : matchedCandidate.date,
          },
        });
        return actions;
      }
    }

    // Split multi-expense statements (e.g. "Spent $45 on dinner on Aug 20 and $15 on uber on Aug 22", or comma/newline separated)
    const clauses = trimmed
      .split(/\b(?:and\s+(?:then\s+)?(?:also\s+)?(?:spent|paid|bought|add|log)?|also|plus|additionally|\n|;)\b/i)
      .map((c) => c.trim())
      .filter((c) => c.length > 0);

    const clausesToEvaluate = clauses.length > 1 ? clauses : [trimmed];

    for (const clause of clausesToEvaluate) {
      const hasCreateKeywords = /\b(add|log|record|spent|spend|paid|pay|bought|buy|subscribed|subscribe|cost|charged|charge|expense|receipt|bill|\$)\b/i.test(clause);
      const amountMatch = clause.match(/\$?(\d+(?:\.\d{1,2})?)\s*(?:dollars|usd|bucks|eur|gbp)?/i);

      if (hasCreateKeywords && amountMatch) {
        const amount = parseFloat(amountMatch[1]);
        if (amount > 0) {
          const isRecurring = /recurring|subscription|monthly|yearly|weekly|netflix|spotify|chatgpt|prime/i.test(clause);

          let category = "Other";
          if (/dinner|lunch|breakfast|coffee|cafe|restaurant|burger|pizza|sushi|food|chipotle|starbucks|mcdonald/i.test(clause)) {
            category = "Food & Dining";
          } else if (/groceries|supermarket|trader joe|whole foods|costco|safeway|market|walmart/i.test(clause)) {
            category = "Groceries";
          } else if (/uber|lyft|taxi|gas|fuel|metro|train|transit|parking|flight|airline/i.test(clause)) {
            category = "Transportation";
          } else if (/netflix|spotify|hulu|disney|movie|game|cinema|apple tv|prime/i.test(clause)) {
            category = isRecurring ? "Subscriptions" : "Entertainment";
          } else if (/amazon|clothes|shoes|shopping|target|best buy/i.test(clause)) {
            category = "Shopping";
          } else if (/electric|water|internet|utility|phone|verizon|at&t/i.test(clause)) {
            category = "Utilities & Bills";
          }

          const tagMatches = (clause.match(/#([\w-]+)/g) || []).map((t) => t.replace("#", "").toLowerCase());
          const tags = tagMatches.length > 0 ? tagMatches : [category.toLowerCase().replace(/[^a-z0-9]/g, "-")];

          // Parse exact clause date or overall text date
          const detectedDate = parseDateFromNaturalLanguage(clause, currentDate);

          let cleanTitle = clause
            .replace(/#[\w-]+/g, "")
            .replace(/^(spent|spend|paid|pay|bought|buy|add|log|record)\s+/i, "")
            .replace(/\s*(yesterday|today|last night|this morning|day before yesterday|\d+\s+days?\s+ago)\s*/gi, " ")
            .replace(/\s*(on|for|dated?)\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*20\d{2})?/gi, " ")
            .replace(/\s*(on|dated?)\s+20\d{2}[-/]\d{1,2}[-/]\d{1,2}/gi, " ")
            .replace(/\$?(\d+(?:\.\d{1,2})?)\s*(?:dollars|usd|bucks|eur|gbp)?/gi, " ")
            .replace(/\b(for|on|at)\b/gi, " ")
            .trim();

          actions.push({
            intent: "CREATE",
            expenseData: {
              title: cleanTitle || `${category} Expense`,
              amount: amount,
              category: category,
              tags: tags,
              date: detectedDate,
              merchant: cleanTitle.split(" ")[0] || "Merchant",
              isRecurring: isRecurring,
              recurringFrequency: /yearly|annual/i.test(clause) ? "yearly" : /weekly/i.test(clause) ? "weekly" : "monthly",
              paymentMethod: /apple pay/i.test(clause) ? "Apple Pay" : /cash/i.test(clause) ? "Cash" : "Credit Card",
              notes: `Logged via Fin Chat`,
            },
          });
        }
      }
    }

    return actions;
  };

  // Fallback financial summary builder
  const buildFallbackReply = () => {
    const currentTotal = financialContext?.currentMonthTotal || 0;
    const subsCount = financialContext?.subscriptionsCount || 0;
    const subsCommitment = financialContext?.monthlySubscriptionCommitment || 0;
    const topCats = financialContext?.topCategories || [];
    const topCatStr = topCats.slice(0, 3).map((c: any) => `- **${c.category}**: $${Number(c.amount).toFixed(2)} (${Math.round(c.percentage || 0)}%)`).join("\n");
    const ruleActions = extractExpenseActionsRuleBased(latestUserMsg);

    let replyText = `### Financial Health Summary
Based on your logged data:
- **This Month's Total**: $${Number(currentTotal).toFixed(2)}
- **Active Subscriptions**: ${subsCount} active subscriptions totaling **$${Number(subsCommitment).toFixed(2)}/mo** ($${(subsCommitment * 12).toFixed(0)}/yr)

**Top Expense Categories**:
${topCatStr || "- No categorized expenses yet."}

💡 **Actionable Savings Recommendations**:
1. **Subscription Audit**: Review your recurring subscriptions to eliminate services used fewer than twice a month.
2. **Category Cap Alerts**: Check your budget limit warnings to avoid end-of-month overspending.
3. **Custom Tags**: Categorize discretionary transactions with tags like \`#weekend\` or \`#dining-out\` to isolate variable costs.`;

    if (ruleActions.length > 0) {
      const createdItems = ruleActions.filter((a) => a.intent === "CREATE" && a.expenseData);
      const updatedItems = ruleActions.filter((a) => a.intent === "UPDATE" && a.updatedFields);
      const deletedItems = ruleActions.filter((a) => a.intent === "DELETE");

      if (createdItems.length > 0) {
        replyText = `✅ **${createdItems.length} Expense(s) Logged to Ledger!**\n` +
          createdItems.map((c, i) => `${i + 1}. **${c.expenseData.title}**: **$${c.expenseData.amount.toFixed(2)}** (${c.expenseData.category}) on **${c.expenseData.date}** ${c.expenseData.tags.map((t: string) => `#${t}`).join(" ")}`).join("\n") +
          `\n\n*These transactions have been written directly to your active workspace ledger, daily spending charts, and category budgets.*`;
      } else if (updatedItems.length > 0) {
        replyText = `✏️ **Expense Updated in Ledger!**\n` +
          `- **Updated Fields**: ${JSON.stringify(updatedItems[0].updatedFields)}\n\n*Your ledger and analytics have been updated accordingly.*`;
      } else if (deletedItems.length > 0) {
        replyText = `🗑️ **Expense Removed from Ledger!**\n- **Target ID**: \`${deletedItems[0].targetExpenseId}\`\n\n*The transaction was deleted from your active ledger.*`;
      }
    }

    return {
      reply: replyText,
      actions: ruleActions,
      action: ruleActions[0] || { intent: "NONE" },
    };
  };

  try {
    const ai = getGenAIClient();
    if (!ai) {
      return res.json(buildFallbackReply());
    }

    const categoriesListStr = allowedCategories.length > 0
      ? allowedCategories.join(", ")
      : "Food & Dining, Groceries, Shopping, Transportation, Utilities & Bills, Entertainment, Health & Medical, Travel, Subscriptions, Business, Education, Personal Care, Other";

    const candidateExpenses = Array.isArray(existingExpenses) ? existingExpenses.slice(0, 30) : [];

    const systemInstruction = `You are "FinWise AI", an expert personal financial advisor, spending analyst, and intelligent ledger manager embedded in this expense tracking app.
Current Reference Date: ${currentDate}.
Standard Categories: [${categoriesListStr}].

LIVE USER FINANCIAL CONTEXT SNAPSHOT:
${JSON.stringify(financialContext || {}, null, 2)}

RECENT EXPENSES IN ACTIVE LEDGER:
${JSON.stringify(candidateExpenses, null, 2)}

Your responsibilities:
1. Provide mathematically accurate, data-backed financial insights referencing the user's actual expenses, merchants, categories, and tags.
2. Spot spending leaks (e.g. high dining frequency, recurring subscriptions, weekend spikes, categories exceeding budget alerts).
3. If the user's latest prompt asks to log, add, record, spend, pay, edit, update, delete, or subscribe to ANY expense(s):
   - You MUST populate the 'actions' array!
   - CRITICAL: If the user provides multiple expenses (e.g., "Add $45 for dinner on Aug 20 and $15 for uber on Aug 22"), create a separate action object in 'actions' for EACH expense!
   - CRITICAL DATE RULE: If the prompt specifies a date (e.g., "on Aug 20", "yesterday", "2026-08-25", "3 days ago", "on 15th Aug"), compute the EXACT date in 'YYYY-MM-DD' format relative to ${currentDate}. DO NOT default to today's date if a specific date was mentioned!
   - For intent = "CREATE": populate 'expenseData' with title, amount (positive float), category (from standard categories), tags (array of strings without '#'), date (exact YYYY-MM-DD), merchant, paymentMethod, isRecurring, recurringFrequency, notes.
   - For intent = "UPDATE": find matching expense in Recent Expenses, set 'targetExpenseId', and set 'updatedFields' (with updated date if mentioned).
   - For intent = "DELETE": find matching expense, set 'targetExpenseId'.
4. In 'reply', provide a friendly, structured Markdown response answering questions or confirming the actions taken with bold figures and dates.
5. Always output structured JSON matching the provided schema.`;

    const contents: any[] = [];
    for (const msg of messages) {
      contents.push({
        role: msg.role === "assistant" || msg.role === "model" ? "model" : "user",
        parts: [{ text: msg.content }],
      });
    }

    const response = await generateContentWithRetry(ai, aiConfig.model, {
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING, description: "Markdown formatted conversational response and advice to user." },
            actions: {
              type: Type.ARRAY,
              description: "List of all financial actions detected in the prompt (can contain 1 or more items).",
              items: {
                type: Type.OBJECT,
                properties: {
                  intent: { type: Type.STRING, enum: ["CREATE", "UPDATE", "DELETE", "NONE"] },
                  targetExpenseId: { type: Type.STRING },
                  expenseData: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      amount: { type: Type.NUMBER },
                      category: { type: Type.STRING },
                      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                      date: { type: Type.STRING },
                      merchant: { type: Type.STRING },
                      paymentMethod: { type: Type.STRING },
                      isRecurring: { type: Type.BOOLEAN },
                      recurringFrequency: { type: Type.STRING },
                      notes: { type: Type.STRING },
                    },
                  },
                  updatedFields: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      amount: { type: Type.NUMBER },
                      category: { type: Type.STRING },
                      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                      date: { type: Type.STRING },
                      merchant: { type: Type.STRING },
                      paymentMethod: { type: Type.STRING },
                      notes: { type: Type.STRING },
                    },
                  },
                },
                required: ["intent"],
              },
            },
          },
          required: ["reply", "actions"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    let reply = parsed.reply || "I analyzed your finances.";
    let actions: any[] = Array.isArray(parsed.actions) ? parsed.actions : [];

    // Fallback if actions is empty or none detected but user message has create/update/delete keywords:
    if (actions.length === 0 || actions.every((a) => a.intent === "NONE")) {
      const ruleActions = extractExpenseActionsRuleBased(latestUserMsg);
      if (ruleActions.length > 0) {
        actions = ruleActions;
      }
    }

    return res.json({
      reply,
      actions,
      action: actions[0] || { intent: "NONE" },
      detectedExpenseAction: actions[0] || { intent: "NONE" },
    });
  } catch (error: any) {
    console.error("Error in /api/gemini/financial-advisor-chat:", error?.message);
    return res.json(buildFallbackReply());
  }
};

// Endpoint 4: Quick AI Financial Audit / Digest
export const handleQuickAudit = async (req: AiRequest, res: AiResponse, getGenAIClient: () => GoogleGenAI | null) => {
  const { financialContext } = req.body;

  try {
    const ai = getGenAIClient();

    if (!ai) {
      return res.json(generateRuleBasedAudit(financialContext));
    }

    const prompt = `Perform a rapid financial health audit on this user's current month spending data:
${JSON.stringify(financialContext || {}, null, 2)}

Return JSON with:
- 'healthScore': Integer from 0 to 100 based on budget adherence, subscription load, and spending discipline.
- 'headline': Catchy 1-sentence summary status (e.g. "Excellent pacing in groceries; dining needs attention").
- 'insights': Array of 3 to 4 objects with:
   - 'type': "positive" | "warning" | "alert" | "tip"
   - 'title': Short title (2-4 words)
   - 'description': 1-2 sentence concrete insight referencing actual data or potential $ savings.
- 'potentialMonthlySavings': Estimated realistic dollar amount user could save per month based on current habits.`;

    const response = await generateContentWithRetry(ai, aiConfig.model, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            healthScore: { type: Type.INTEGER },
            headline: { type: Type.STRING },
            potentialMonthlySavings: { type: Type.NUMBER },
            insights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                },
                required: ["type", "title", "description"],
              },
            },
          },
          required: ["healthScore", "headline", "insights"],
        },
      },
    });

    const parsed = JSON.parse(response.text?.trim() || "{}");
    return res.json(parsed);
  } catch (error: any) {
    console.error("Error in /api/gemini/quick-audit, utilizing dynamic rule-based audit fallback:", error?.message);
    return res.json(generateRuleBasedAudit(financialContext));
  }
};

