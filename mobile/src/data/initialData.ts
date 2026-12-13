import { CategoryType } from "../types";

export const CATEGORIES: { id: CategoryType; name: CategoryType; color: string; bgLight: string; icon: string }[] = [
  { id: "Food & Dining", name: "Food & Dining", color: "#f97316", bgLight: "#fff7ed", icon: "Utensils" },
  { id: "Groceries", name: "Groceries", color: "#10b981", bgLight: "#ecfdf5", icon: "ShoppingCart" },
  { id: "Shopping", name: "Shopping", color: "#ec4899", bgLight: "#fdf2f8", icon: "ShoppingBag" },
  { id: "Transportation", name: "Transportation", color: "#3b82f6", bgLight: "#eff6ff", icon: "Car" },
  { id: "Utilities & Bills", name: "Utilities & Bills", color: "#eab308", bgLight: "#fefce8", icon: "Zap" },
  { id: "Entertainment", name: "Entertainment", color: "#8b5cf6", bgLight: "#f5f3ff", icon: "Film" },
  { id: "Health & Medical", name: "Health & Medical", color: "#06b6d4", bgLight: "#ecfeff", icon: "Activity" },
  { id: "Travel", name: "Travel", color: "#14b8a6", bgLight: "#f0fdfa", icon: "Plane" },
  { id: "Subscriptions", name: "Subscriptions", color: "#6366f1", bgLight: "#eef2ff", icon: "Repeat" },
  { id: "Business", name: "Business", color: "#64748b", bgLight: "#f8fafc", icon: "Briefcase" },
  { id: "Education", name: "Education", color: "#a855f7", bgLight: "#faf5ff", icon: "GraduationCap" },
  { id: "Personal Care", name: "Personal Care", color: "#f43f5e", bgLight: "#fff1f2", icon: "Sparkles" },
  { id: "Other", name: "Other", color: "#94a3b8", bgLight: "#f1f5f9", icon: "MoreHorizontal" },
];

export const PRESET_TAG_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  emerald: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", text: "#047857", border: "#a7f3d0" },
  indigo: { bg: "bg-indigo-50 text-indigo-700 border-indigo-200", text: "#4338ca", border: "#c7d2fe" },
  amber: { bg: "bg-amber-50 text-amber-700 border-amber-200", text: "#b45309", border: "#fde68a" },
  rose: { bg: "bg-rose-50 text-rose-700 border-rose-200", text: "#be123c", border: "#fecdd3" },
  sky: { bg: "bg-sky-50 text-sky-700 border-sky-200", text: "#0369a1", border: "#bae6fd" },
  purple: { bg: "bg-purple-50 text-purple-700 border-purple-200", text: "#7e22ce", border: "#e9d5ff" },
  teal: { bg: "bg-teal-50 text-teal-700 border-teal-200", text: "#0f766e", border: "#99f6e4" },
  slate: { bg: "bg-slate-100 text-slate-700 border-slate-200", text: "#334155", border: "#e2e8f0" },
};
