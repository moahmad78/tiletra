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
  // What the vendor is typing in Customer Price; null while they are not editing it.
  const [customerInput, setCustomerInput] = useState<string | null>(null);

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

  // Customer price typed: work the vendor rate back with the same commission %.
  const handleCustomerPriceChange = (val: string) => {
    setCustomerInput(val);
    const targetNum = Number(val);
    if (!val || !Number.isFinite(targetNum) || targetNum <= 0) {
      onChangeVendorRate("");
      return;
    }
    const computedRate = rateFromTargetPrice(targetNum, marginPct);
    onChangeVendorRate(computedRate > 0 ? String(computedRate) : "");
    setRateTouched(true);
  };

  const customerValue =
    customerInput !== null ? customerInput : result.sellingPrice > 0 ? String(result.sellingPrice) : "";

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Pricing Setup</h4>
          <p className="text-xs text-slate-500">
            Enter Your Rate or the Customer Price (the other fills in automatically), plus Company MRP.
          </p>
        </div>
        <span className="rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
          IntriHub commission: {marginPct}%
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Input 1: Your Rate */}
        <div>
          <label className="block text-xs font-semibold text-slate-800 mb-1">
            Your Rate (₹) <span className="text-red-600">*</span>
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
                  Use ₹{result.maxVendorRate.toLocaleString("en-IN")}
                </button>
              )}
            </div>
          ) : result.valid ? (
            <p className="mt-1.5 text-xs font-medium text-emerald-700">
              ✓ Customer Price: ₹{result.sellingPrice.toLocaleString("en-IN")}
              {result.discountPercent > 0 ? ` (${result.discountPercent}% OFF)` : ""}
            </p>
          ) : null}
        </div>

        {/* Input 2: Customer Price (two-way with Your Rate) */}
        <div>
          <label className="block text-xs font-semibold text-slate-800 mb-1">
            Customer Price (₹)
          </label>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="e.g. 1000"
            value={customerValue}
            onChange={(e) => handleCustomerPriceChange(e.target.value)}
            onFocus={() => setCustomerInput(customerValue)}
            onBlur={() => setCustomerInput(null)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            {customerInput !== null && result.sellingPrice > 0 && Number(customerInput) !== result.sellingPrice
              ? `Rounded to ₹${result.sellingPrice.toLocaleString("en-IN")} so the ${marginPct}% commission is kept.`
              : "Price the customer pays."}
          </p>
        </div>

        {/* Input 3: Company MRP */}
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
                  Use ₹{result.minMrp.toLocaleString("en-IN")}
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
            <div className="text-[11px] text-slate-500">Customer Price</div>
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
            <div className="text-[11px] text-slate-500">Your Payout</div>
            <div className="text-sm font-bold text-blue-700">
              ₹{result.vendorRate.toLocaleString("en-IN")} / {unitLabel}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
