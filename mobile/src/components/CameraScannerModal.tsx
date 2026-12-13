import React, { useState, useRef, useEffect } from "react";
import {
  Camera,
  Upload,
  X,
  Check,
  RefreshCw,
  Receipt,
  AlertCircle,
} from "lucide-react";
import { useExpenses } from "../context/ExpenseContext";
import { CategoryType, PaymentMethod, Expense } from "../types";
import { canReadBills, compressImage, readBillText } from "../scan/ocr";
import { parseReceipt } from "../scan/parseReceipt";
import { SERVER_CURRENCIES } from "../data/countries";
import { useSync } from "../sync/SyncContext";
import { useGroups } from "../groups/GroupsContext";

type ReadState = "idle" | "reading" | "done" | "partial" | "failed" | "unsupported";

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

interface CameraScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExpenseAdded?: (expense: Expense) => void;
}

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
  isOpen,
  onClose,
  onExpenseAdded,
}) => {
  const {
    addExpense,
    customTags,
    categoriesList,
    paymentMethodsList,
    settings,
    formatCurrency,
    activeCurrency,
  } = useExpenses();

  const [inputMode, setInputMode] = useState<"camera" | "upload">("camera");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  // Editable Form State
  const [merchant, setMerchant] = useState("");
  const [title, setTitle] = useState("");
  const [totalAmount, setTotalAmount] = useState<string>("");
  const [date, setDate] = useState(localToday());
  const [currency, setCurrency] = useState(settings.defaultCurrency);
  const [tax, setTax] = useState<number | null>(null);
  const [readState, setReadState] = useState<ReadState>("idle");
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [groupId, setGroupId] = useState("");
  const { profile } = useSync();
  const { groups, addGroupExpense, myUserId } = useGroups();
  const [category, setCategory] = useState<CategoryType>(categoriesList[0]?.name || "Groceries");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(paymentMethodsList[0] || "Credit Card");
  const [selectedTags, setSelectedTags] = useState<string[]>(["receipt"]);
  const [tagInput, setTagInput] = useState("");
  const [notes, setNotes] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startCamera = async () => {
    try {
      setCameraError(null);
      if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: any) {
      console.warn("Camera access failed or unavailable:", err);
      setCameraError("Camera unavailable or permission denied. Please upload an image file instead.");
      setInputMode("upload");
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
  };

  useEffect(() => {
    if (isOpen && inputMode === "camera" && !capturedImage) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, inputMode, facingMode, capturedImage]);

  // Read the bill on the phone as soon as there is a photo, then fill in what was found.
  useEffect(() => {
    if (!capturedImage) return;
    if (!canReadBills()) {
      setReadState("unsupported");
      return;
    }
    let cancelled = false;
    setReadState("reading");
    (async () => {
      let text = await readBillText(capturedImage);
      let parsed = text ? parseReceipt(text) : null;
      if ((!parsed || parsed.amount === null) && profile?.countryCode === "IN") {
        const hindi = await readBillText(capturedImage, true);
        if (hindi) {
          text = [text, hindi].filter(Boolean).join("\n");
          parsed = parseReceipt(text);
        }
      }
      if (cancelled) return;
      if (!parsed) {
        setReadState("failed");
        setMissing(new Set(["amount", "merchant", "date"]));
        return;
      }
      const gaps = new Set<string>();
      if (parsed.amount !== null) setTotalAmount(String(parsed.amount));
      else gaps.add("amount");
      if (parsed.merchant) {
        setMerchant(parsed.merchant);
        setTitle((t) => t || parsed!.merchant!);
      } else gaps.add("merchant");
      if (parsed.date) setDate(parsed.date);
      else gaps.add("date");
      if (parsed.currency && SERVER_CURRENCIES.has(parsed.currency)) setCurrency(parsed.currency);
      if (parsed.category && categoriesList.some((c) => c.name === parsed!.category)) setCategory(parsed.category as CategoryType);
      setTax(parsed.tax);
      setMissing(gaps);
      setReadState(gaps.size === 0 ? "done" : gaps.size === 3 ? "failed" : "partial");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capturedImage]);

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      setCapturedImage(dataUrl);
      stopCamera();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      setCapturedImage(await compressImage(event.target?.result as string));
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setReadState("idle");
    setMissing(new Set());
    setTax(null);
    if (inputMode === "camera") {
      startCamera();
    }
  };

  const handleAddTag = (tagToAdd: string) => {
    const clean = tagToAdd.trim().toLowerCase().replace(/^#/, "");
    if (!clean) return;
    if (!selectedTags.includes(clean)) {
      setSelectedTags([...selectedTags, clean]);
    }
    setTagInput("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setSelectedTags(selectedTags.filter((t) => t !== tagToRemove));
  };

  const handleSaveExpense = () => {
    const amt = parseFloat(totalAmount) || 0;
    if (amt <= 0 && !title && !merchant) return;

    const finalTitle = title.trim() || (merchant ? `${merchant} Purchase` : "Receipt Expense");
    const taxNote = tax ? `GST/Tax: ${tax.toFixed(2)}` : "";
    const fullNotes = [notes.trim(), taxNote].filter(Boolean).join("\n");

    const group = groups.find((g) => g.id === groupId);
    if (group && amt > 0) {
      addGroupExpense(group.id, {
        id: "gexp-" + crypto.randomUUID(),
        title: finalTitle,
        amount: Math.round(amt * 100) / 100,
        currency,
        date,
        category,
        paidBy: myUserId || group.members[0].userId,
        splitType: "equal",
        splits: group.members.map((m) => ({ userId: m.userId, value: null })),
        notes: fullNotes || null,
      }, capturedImage || undefined);
      onClose();
      setCapturedImage(null);
      setMerchant("");
      setTitle("");
      setTotalAmount("");
      setGroupId("");
      return;
    }

    const newExpense = addExpense({
      title: finalTitle,
      amount: amt,
      currency,
      date: date || new Date().toISOString().split("T")[0],
      category,
      tags: selectedTags,
      paymentMethod,
      merchant: merchant.trim() || undefined,
      receiptImage: capturedImage || undefined,
      notes: fullNotes || undefined,
      taxAmount: tax ?? undefined,
      source: "scan",
    });

    if (onExpenseAdded) {
      onExpenseAdded(newExpense);
    }

    onClose();
    setCapturedImage(null);
    setMerchant("");
    setTitle("");
    setTotalAmount("");
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-base">Scan bill</h2>
              <p className="text-xs text-slate-500">
                Take a photo or pick one from the gallery. The bill is read on your phone, even offline.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-6 space-y-6 flex-1">
          {!capturedImage && (
            <div className="space-y-4">
              <div className="flex bg-slate-100 p-1 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode("camera");
                    startCamera();
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    inputMode === "camera"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Camera
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode("upload");
                    stopCamera();
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    inputMode === "upload"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Gallery
                </button>
              </div>

              {inputMode === "camera" && (
                <div className="relative rounded-2xl bg-slate-950 overflow-hidden aspect-[4/3] max-h-[380px] flex items-center justify-center border border-slate-800">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />

                  <div className="absolute inset-8 border-2 border-indigo-400/60 rounded-xl pointer-events-none flex flex-col justify-between p-3">
                    <div className="flex justify-between">
                      <div className="w-5 h-5 border-t-2 border-l-2 border-indigo-400" />
                      <div className="w-5 h-5 border-t-2 border-r-2 border-indigo-400" />
                    </div>
                    <div className="text-center">
                      <span className="text-xs font-medium text-white/80 bg-black/40 backdrop-blur-xs px-3 py-1 rounded-full border border-white/10">
                        Position receipt inside frame
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <div className="w-5 h-5 border-b-2 border-l-2 border-indigo-400" />
                      <div className="w-5 h-5 border-b-2 border-r-2 border-indigo-400" />
                    </div>
                  </div>

                  <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((prev) =>
                          prev === "environment" ? "user" : "environment"
                        )
                      }
                      className="w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white flex items-center justify-center backdrop-blur-xs border border-white/20 transition-all cursor-pointer"
                      title="Switch Camera"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={capturePhoto}
                      id="btn-capture-receipt"
                      className="w-16 h-16 rounded-full bg-white hover:bg-indigo-50 border-4 border-indigo-600 flex items-center justify-center text-indigo-700 shadow-lg active:scale-90 transition-transform cursor-pointer"
                      title="Capture Photo"
                    >
                      <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white">
                        <Camera className="w-5 h-5" />
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {inputMode === "upload" && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/40 rounded-2xl p-10 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3"
                >
                  <div className="w-14 h-14 rounded-2xl bg-indigo-100 flex items-center justify-center text-indigo-600">
                    <Upload className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 text-sm">
                      Click to upload receipt photo
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Supports JPG, PNG, WEBP images
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
              )}

              {cameraError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 text-amber-800 text-xs border border-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}
            </div>
          )}

          <canvas ref={canvasRef} className="hidden" />

          {capturedImage && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Photo Preview */}
              <div className="md:col-span-5 flex flex-col items-center space-y-3">
                <div className="relative w-full rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-900 aspect-[3/4] max-h-[320px]">
                  <img
                    src={capturedImage}
                    alt="Receipt preview"
                    className="w-full h-full object-contain"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRetake}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retake / Change Photo
                </button>
              </div>

              {/* Expense Details Form */}
              <div className="md:col-span-7 space-y-3.5 text-xs">
                {readState !== "idle" && (
                  <div
                    id="bill-read-status"
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium ${
                      readState === "reading"
                        ? "bg-indigo-50 border-indigo-200 text-indigo-800"
                        : readState === "done"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-amber-50 border-amber-200 text-amber-800"
                    }`}
                  >
                    {readState === "reading" ? <RefreshCw className="w-4 h-4 animate-spin" /> : readState === "done" ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    <span>
                      {readState === "reading" && "Reading the bill…"}
                      {readState === "done" && "Filled in from the bill. Check the details and save."}
                      {readState === "partial" && "Some details couldn't be read. Fill in the highlighted fields."}
                      {readState === "failed" && "Couldn't read this bill. Type the amount, or retake a sharper photo."}
                      {readState === "unsupported" && "Bill reading works in the Android app. Type the details here."}
                    </span>
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Title / Item Description
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Grocery Purchase, Coffee & Pastry"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Merchant / Vendor
                    </label>
                    <input
                      type="text"
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg border ${missing.has("merchant") ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"} font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500`}
                      placeholder="e.g. Saravana Bhavan"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Total *
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="px-1.5 py-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900"
                        aria-label="Currency"
                      >
                        {[...SERVER_CURRENCIES].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={totalAmount}
                        onChange={(e) => setTotalAmount(e.target.value)}
                        placeholder="0.00"
                        className={`w-full min-w-0 px-3 py-2 rounded-lg border ${missing.has("amount") ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"} font-bold font-mono text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500`}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg border ${missing.has("date") ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"} font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CategoryType)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    >
                      {categoriesList.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {tax !== null && (
                  <div className="text-[11px] text-slate-600">
                    GST / tax on the bill: <b>{formatCurrency(tax, currency)}</b> (saved in notes)
                  </div>
                )}

                {groups.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Split with
                    </label>
                    <select
                      value={groupId}
                      onChange={(e) => setGroupId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800"
                    >
                      <option value="">Nobody (personal expense)</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}, split equally
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  >
                    {paymentMethodsList.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Categorization Tags
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200 min-h-[42px]">
                    {Array.from(new Set(selectedTags)).map((tag, idx) => (
                      <span
                        key={`scanner-tag-${tag}-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                      >
                        #{tag}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="hover:text-rose-600 ml-0.5 font-bold"
                        >
                          &times;
                        </button>
                      </span>
                    ))}

                    <div className="flex items-center gap-1 flex-1 min-w-[120px]">
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            handleAddTag(tagInput);
                          }
                        }}
                        placeholder="+ Add tag..."
                        className="w-full bg-transparent px-1 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={1900} // group expense notes are limited to 2000 characters, incl. the tax line
                    placeholder="Optional notes or details..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          {capturedImage && (
            <button
              type="button"
              onClick={handleSaveExpense}
              id="btn-confirm-scanned-expense"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all shadow-sm shadow-indigo-200 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                Save ({formatCurrency(parseFloat(totalAmount) || 0, currency)})
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
