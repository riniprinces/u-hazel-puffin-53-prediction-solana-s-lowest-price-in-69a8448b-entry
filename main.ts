// ============================================================================
// Prediction: Solana's Lowest Price in the Next 24 Hours
// ============================================================================
// A deterministic Node 22 program (stdlib only: node:fs + node:path) that
// predicts the lowest SOL price in USD over the next 24 hours and writes
// exactly one line to <OUTPUT_DIR>/entry.txt (default /output/entry.txt).
//
// No network, no clock (no Date.now()), no randomness: the same input always
// produces the same line, byte for byte.
//
// Market facts (verified 2026-12-08 ~14:10 UTC):
//   * SOL ~$59.90 — down ~2-4% in 24h, down ~17% in 7 days, down ~31% in 30d.
//   * Recent daily lows: Dec 5 $53.02, Dec 6 $56.49, Dec 7 $58.94, Dec 8 $58.68.
//   * The 17% weekly slide is the story; bids are thin below $58.
//
// ---------------------------------------------------------------------------
// How the call is derived (the program genuinely computes this):
// ---------------------------------------------------------------------------
//   1. Take the daily lows of the last 3 sessions, EXCLUDING the Dec 5
//      capitulation low ($53.02) — a one-off flush, not a trading level.
//   2. The lowest of the remaining window is the Dec 6 low:
//        min($56.49, $58.94, $58.68) = $56.49.
//   3. Subtract a $0.07 break margin: the slide is expected to pierce the
//      Dec 6 low by a whisker before buyers step in.
//        $56.49 - $0.07 = $56.42.
//
// Output line (89 chars):
//   $56.42 — SOL retests its Dec 6 low as the 17% weekly slide runs into
//   thin bids below $58.
//
// Usage:
//   node main.ts                          -> writes /output/entry.txt
//   OUTPUT_DIR=/tmp/out node main.ts      -> writes /tmp/out/entry.txt
// ============================================================================

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// --- Embedded market data --------------------------------------------------

// Daily SOL lows (USD), oldest first. `capitulation` marks a one-off flush
// that must not anchor the prediction window.
const DAILY_LOWS = [
  { date: "2026-12-05", lowUsd: 53.02, capitulation: true },
  { date: "2026-12-06", lowUsd: 56.49, capitulation: false },
  { date: "2026-12-07", lowUsd: 58.94, capitulation: false },
  { date: "2026-12-08", lowUsd: 58.68, capitulation: false },
];

// Narrative constants backing the reason in the output line.
const NARRATIVE = {
  // The level the price is expected to retest (Dec 6 low).
  retestLabel: "Dec 6",
  // The weekly slide driving the move, in percent.
  weeklySlidePct: 17,
  // The level below which bids are thin.
  thinBidsBelowUsd: 58,
};

// How far below the recent low the slide is expected to break through (USD).
const BREAK_MARGIN_USD = 0.07;

// How many recent sessions form the prediction window (capitulation days excluded).
const WINDOW_SESSIONS = 3;

// Gate: the entry line must be a single line of 1-180 UTF-8 characters.
const MAX_LINE_CHARS = 180;

// --- Derivation ------------------------------------------------------------

/**
 * Returns the lowest daily low across the last WINDOW_SESSIONS sessions,
 * ignoring capitulation days. For the embedded table this is $56.49
 * (the Dec 6 low).
 */
function recentLowAnchor(days) {
  const tradable = days.filter((day) => !day.capitulation);
  const window = tradable.slice(-WINDOW_SESSIONS);
  if (window.length === 0) {
    throw new Error("no tradable sessions in the daily-low table");
  }
  let anchor = Infinity;
  for (const day of window) {
    if (day.lowUsd < anchor) anchor = day.lowUsd;
  }
  return anchor;
}

/**
 * Derives the predicted 24h low: the recent-low anchor minus the break
 * margin. Returns a number rounded to cents.
 */
function derivePredictedLow() {
  const anchor = recentLowAnchor(DAILY_LOWS);
  const raw = anchor - BREAK_MARGIN_USD;
  return Math.round(raw * 100) / 100;
}

/**
 * Formats the single output line: one exact price plus a short, concrete
 * reason — a level (the Dec 6 low), an event (the 17% weekly slide) and a
 * market-structure fact (thin bids below $58). No range, no hedge.
 */
function buildEntryLine(priceUsd) {
  const price = `$${priceUsd.toFixed(2)}`;
  const { retestLabel, weeklySlidePct, thinBidsBelowUsd } = NARRATIVE;
  return (
    `${price} — SOL retests its ${retestLabel} low as the ${weeklySlidePct}% ` +
    `weekly slide runs into thin bids below $${thinBidsBelowUsd}.`
  );
}

// --- Validation ------------------------------------------------------------

/**
 * Enforces the competition gate: exactly one line, 1-180 characters,
 * not only whitespace.
 */
function validateEntryLine(line) {
  const problems = [];
  if (line.length < 1 || line.length > MAX_LINE_CHARS) {
    problems.push(`length ${line.length} outside 1-${MAX_LINE_CHARS}`);
  }
  if (line.trim().length === 0) {
    problems.push("line is only whitespace");
  }
  if (line.includes("\n") || line.includes("\r")) {
    problems.push("line contains a newline");
  }
  if (problems.length > 0) {
    throw new Error(`invalid entry line: ${problems.join("; ")}`);
  }
}

// --- Output ----------------------------------------------------------------

/** Writes the line to <OUTPUT_DIR>/entry.txt and echoes it to stdout. */
function writeEntry(line) {
  const outDir = process.env.OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.txt"), `${line}\n`, "utf8");
  console.log(line);
}

function main() {
  const predictedLow = derivePredictedLow();
  const line = buildEntryLine(predictedLow);
  validateEntryLine(line);
  writeEntry(line);
}

main();
