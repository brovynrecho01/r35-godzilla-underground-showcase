"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import {
  GTR_GODZILLA_HERITAGE,
  GTR_MODEL_CONFIG,
  GTR_TECH_SPECS,
} from "@/data/gtrData";

interface SpecsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SpecsModal({ isOpen, onClose }: SpecsModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="specs-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050608]/92 p-4 md:p-8"
      onClick={onClose}
    >
      {/* Solid Tactical NFS Technical Spec Panel — Zero Glassmorphism */}
      <div
        data-lenis-prevent
        className="nfs-tactical-panel relative flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Top Solid NISMO Red Racing Header Stripe */}
        <div className="h-[3px] w-full bg-[#E60026]" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/15 px-6 py-5 md:px-8">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="nfs-skew-block inline-block h-3.5 w-1.5 bg-[#E60026]"
              />
              <p className="font-subhead text-xs font-bold uppercase tracking-[0.2em] text-[#9CA3AF]">
                TECHNICAL DOSSIER{" "}
                <span className="text-[#E60026]">{"//"}</span>{" "}
                <span className="text-white">{GTR_MODEL_CONFIG.chassisCode}</span>
              </p>
            </div>
            <h2
              id="specs-modal-title"
              className="nfs-headline text-3xl text-white md:text-4xl"
            >
              GT-R {"//"} GODZILLA — R35 ROCKET BUNNY SPEC SHEET
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close specifications modal"
            className="nfs-skew-block flex shrink-0 cursor-pointer items-center border border-white/30 bg-[#0D0F14] px-4 py-2 text-white transition-colors hover:border-[#E60026] hover:bg-[#E60026]"
          >
            <span className="nfs-unskew inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.18em]">
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">ESC</span>
            </span>
          </button>
        </div>

        {/* Scrollable Heritage + Specifications Grid — Crisp 1px Hairline Dividers */}
        <div className="overflow-y-auto px-6 py-6 md:px-8">
          {/* LINEAGE // THE GODZILLA MONIKER + Extracted Shield Emblem */}
          <section className="mb-5 flex flex-col items-start gap-5 border border-[#E60026]/40 bg-[#0A0C11] p-5 sm:flex-row sm:items-center">
            <div className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/godzilla-emblem.png"
                alt="GT-R Godzilla Shield Emblem"
                width={82}
                height={84}
                className="h-20 w-auto select-none object-contain drop-shadow-[0_6px_18px_rgba(230,0,38,0.28)]"
              />
            </div>

            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="nfs-skew-block inline-block h-4 w-1.5 bg-[#E60026]"
                  />
                  <h3 className="font-subhead text-sm font-bold uppercase tracking-[0.18em] text-white">
                    {GTR_GODZILLA_HERITAGE.title}
                  </h3>
                </div>
                <span className="font-mono text-xs uppercase tabular-nums tracking-[0.16em] text-[#E60026]">
                  {GTR_GODZILLA_HERITAGE.code}
                </span>
              </div>
              <p className="font-sans text-xs leading-relaxed text-[#D1D5DB] sm:text-[13px]">
                {GTR_GODZILLA_HERITAGE.summary}
              </p>
            </div>
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            {GTR_TECH_SPECS.map((category) => (
              <section
                key={category.id}
                className={`border border-white/15 bg-[#0A0C11] p-5 ${
                  category.fullWidth ? "md:col-span-2" : ""
                }`}
              >
                <div className="mb-3.5 flex items-center justify-between border-b border-white/15 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="nfs-skew-block inline-block h-4 w-1.5 bg-[#E60026]"
                    />
                    <h3 className="font-subhead text-sm font-bold uppercase tracking-[0.18em] text-white">
                      {category.title}
                    </h3>
                  </div>
                  <span className="font-mono text-xs uppercase tabular-nums tracking-[0.16em] text-[#E60026]">
                    {category.code}
                  </span>
                </div>

                <table className="w-full border-collapse text-left">
                  <tbody className="divide-y divide-white/10">
                    {category.rows.map((row) => (
                      <tr key={row.parameter}>
                        <th
                          scope="row"
                          className="py-2.5 pr-3 align-top font-subhead text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9CA3AF]"
                        >
                          {row.parameter}
                        </th>
                        <td className="py-2.5 text-right align-top font-mono text-xs tabular-nums text-white">
                          {row.specification}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
        </div>

        {/* Solid Tactical Footer Strip */}
        <div className="flex items-center justify-between border-t border-white/15 bg-[#050608] px-6 py-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#9CA3AF] md:px-8">
          <span>{GTR_MODEL_CONFIG.facility}</span>
          <span className="text-white">
            TAKUMI CERTIFIED <span className="text-[#E60026]">{"//"}</span>{" "}
            VR38DETT
          </span>
        </div>
      </div>
    </div>
  );
}
