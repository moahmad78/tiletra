"use client";

import React, { useEffect, useState } from "react";
import {
  DEFAULT_MARGIN_PCT,
  rateFromTargetPrice,
  validateVendorPricing,
} from "@/lib/pricing";

interface VendorPricingFieldsProps {
  vendorRate: string;
  mrp: string;
  marginPct?: number;
  unitLabel?: string;
  onChangeVendorRate: (val: string) => void;
  onChangeMrp: (val: string) => void;
  onValidityChange?: (isValid: boolean) => void;
}

export default function VendorPricingFields({
  vendorRate,
  mrp,
  marginPct = DEFAULT_MARGIN_PCT,
  unitLabel = "unit",
  onChangeVendorRate,
  onChangeMrp,
  onValidityChange,
}: VendorPricingFieldsProps) {
  const [rateTouched, setRateTouched] = useState(false);
  const [mrpTouched, setMrpTouched] = useState(false);
  const [showReverseCalc, setShowReverseCalc] = useState(false);
  const [targetPrice, setTargetPrice] = useState("");

  // Debounce red-error display by 300ms while typing; immediate on blur
  useEffect(() => {
    if (!vendorRate) return;
    const t = setTimeout(() => setRateTouched(true), 300);
    return () => clearTimeout(t);
  }, [vendorRate]);

  useEffect(() => {
    if (!mrp) return;
    const t = setTimeout(() => setMrpTouched(true), 300);
    return () => clearTimeout(t);
  }, [mrp]);

  const result = validateVendorPricing({
    vendorRate,
    mrp,
    marginPct,
  });

  useEffect(() => {
    onValidityChange?.(result.valid);
  }, [result.valid, onValidityChange]);

  const showRateRed = Boolean(rateTouched && result.rateError);
  const showMrpRed = Boolean(mrpTouched && result.mrpError);

  const handleApplyTargetPrice = () => {
    const targetNum = Number(targetPrice);
    if (!Number.isFinite(targetNum) || targetNum <= 0) return;
    const computedRate = rateFromTargetPrice(targetNum, marginPct);
    if (computedRate > 0) {
      onChangeVendorRate(String(computedRate));
      setRateTouched(true);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Pricing Setup</h4>
          <p className="text-xs text-slate-500">
            Sirf Aapka Rate aur Company MRP daalo — Customer price auto-calculate hoga.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowReverseCalc((v) => !v)}
          className="text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
        >
          {showReverseCalc ? "Hide Calculator" : "Mujhe customer price rakhna hai"}
        </button>
      </div>

      {showReverseCalc && (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-medium text-blue-900 mb-1">
              Target Customer Price (₹)
            </label>
            <input
              type="number"
              min="1"
              placeholder="e.g. 950"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleApplyTargetPrice}
            className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Rate Calculate Karo
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Input 1: Aapka Rate */}
        <div>
          <label className="block text-xs font-semibold text-slate-800 mb-1">
            Aapka Rate (₹) <span className="text-red-600">*</span>
          </label>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="e.g. 900"
            value={vendorRate}
            onChange={(e) => onChangeVendorRate(e.target.value)}
            onBlur={() => setRateTouched(true)}
            className={`w-full rounded-lg border px-3 py-2.5 text-sm font-medium bg-white focus:outline-none ${
              showRateRed
                ? "border-red-500 text-red-700 focus:border-red-600"
                : result.valid
                  ? "border-emerald-400 text-slate-900 focus:border-emerald-600"
                  : "border-slate-300 text-slate-900 focus:border-blue-500"
            }`}
          />
          {showRateRed ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium text-red-600">{result.rateError}</p>
              {result.maxVendorRate > 0 && result.vendorRate > result.maxVendorRate && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeVendorRate(String(result.maxVendorRate));
                    setRateTouched(true);
                  }}
                  className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 border border-red-200 hover:bg-red-100"
                >
                  ₹{result.maxVendorRate.toLocaleString("en-IN")} use karo
                </button>
              )}
            </div>
          ) : result.valid ? (
            <p className="mt-1.5 text-xs font-medium text-emerald-700">
              ✓ Customer ko dikhega ₹{result.sellingPrice.toLocaleString("en-IN")}
              {result.discountPercent > 0 ? ` (${result.discountPercent}% OFF)` : ""}
            </p>
          ) : null}
        </div>

        {/* Input 2: Company MRP */}
        <div>
          <label className="block text-xs font-semibold text-slate-800 mb-1">
            Company MRP (₹) <span className="text-red-600">*</span>
          </label>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="e.g. 1200"
            value={mrp}
            onChange={(e) => onChangeMrp(e.target.value)}
            onBlur={() => setMrpTouched(true)}
            className={`w-full rounded-lg border px-3 py-2.5 text-sm font-medium bg-white focus:outline-none ${
              showMrpRed
                ? "border-red-500 text-red-700 focus:border-red-600"
                : result.valid
                  ? "border-emerald-400 text-slate-900 focus:border-emerald-600"
                  : "border-slate-300 text-slate-900 focus:border-blue-500"
            }`}
          />
          {showMrpRed && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium text-red-600">{result.mrpError}</p>
              {result.minMrp > 0 && result.mrp > 0 && result.mrp < result.minMrp && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeMrp(String(result.minMrp));
                    setMrpTouched(true);
                  }}
                  className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 border border-red-200 hover:bg-red-100"
                >
                  ₹{result.minMrp.toLocaleString("en-IN")} use karo
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Soft Hint or Admin Review Notice */}
      {result.valid && result.softHint && (
        <div
          className={`rounded-lg px-3 py-2 text-xs font-medium ${
            result.requiresAdminReview
              ? "bg-amber-50 text-amber-800 border border-amber-200"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {result.softHint}
        </div>
      )}

      {/* Live Summary Card */}
      {result.valid && (
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-white p-3 text-center">
          <div>
            <div className="text-[11px] text-slate-500">Customer ko dikhega</div>
            <div className="text-sm font-bold text-slate-900">
              ₹{result.sellingPrice.toLocaleString("en-IN")}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Discount</div>
            <div className="text-sm font-bold text-emerald-700">
              {result.discountPercent > 0 ? `${result.discountPercent}% OFF` : "0%"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Aapko milega</div>
            <div className="text-sm font-bold text-blue-700">
              ₹{result.vendorRate.toLocaleString("en-IN")} / {unitLabel}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
