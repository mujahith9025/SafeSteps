#!/usr/bin/env tsx
/**
 * SafeSteps System Usability Scale (SUS) Scoring Tool
 *
 * Implements John Brooke's (1996) standard System Usability Scale formula:
 * - Odd items (1, 3, 5, 7, 9): score contribution = response - 1
 * - Even items (2, 4, 6, 8, 10): score contribution = 5 - response
 * - Composite score = (sum of contributions) * 2.5 (Range: 0 - 100)
 *
 * Usage:
 *   npx tsx scripts/sus-score.ts [path/to/sus-responses.csv]
 */

import * as fs from 'fs';
import * as path from 'path';

interface ParticipantResponse {
  participantCode: string;
  responses: number[];
  scoreContributions: number[];
  susScore: number;
  adjectiveRating: string;
  grade: string;
  percentileRange: string;
}

interface CohortSummary {
  count: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  cohortGrade: string;
  cohortAdjective: string;
}

function getRatingMeta(score: number): { grade: string; adjective: string; percentile: string } {
  if (score >= 84.1) {
    return { grade: 'A+', adjective: 'Best Imaginable', percentile: '96th - 100th' };
  } else if (score >= 80.3) {
    return { grade: 'A', adjective: 'Excellent', percentile: '90th - 95th' };
  } else if (score >= 74.0) {
    return { grade: 'B', adjective: 'Good', percentile: '70th - 89th' };
  } else if (score >= 68.0) {
    return { grade: 'C', adjective: 'OK (Above Average)', percentile: '50th - 69th' };
  } else if (score >= 51.0) {
    return { grade: 'D', adjective: 'Poor (Marginal)', percentile: '15th - 49th' };
  } else {
    return { grade: 'F', adjective: 'Worst Imaginable', percentile: '< 15th' };
  }
}

export function calculateSus(responses: number[]): { contributions: number[]; score: number } {
  if (responses.length !== 10) {
    throw new Error(`Expected exactly 10 responses, received ${responses.length}`);
  }

  const contributions: number[] = [];
  let sum = 0;

  for (let i = 0; i < 10; i++) {
    const val = responses[i];
    if (val < 1 || val > 5 || !Number.isInteger(val)) {
      throw new Error(`Invalid response at Q${i + 1}: ${val}. Must be an integer between 1 and 5.`);
    }

    // Odd items: index 0, 2, 4, 6, 8 (Questions 1, 3, 5, 7, 9)
    // Even items: index 1, 3, 5, 7, 9 (Questions 2, 4, 6, 8, 10)
    const contribution = (i % 2 === 0) ? (val - 1) : (5 - val);
    contributions.push(contribution);
    sum += contribution;
  }

  const score = sum * 2.5;
  return { contributions, score };
}

export function parseAndScoreCsv(csvContent: string): { participants: ParticipantResponse[]; summary: CohortSummary } {
  const lines = csvContent
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0 && !l.startsWith('#'));

  if (lines.length < 2) {
    throw new Error('CSV file is empty or missing data rows.');
  }

  const header = lines[0].toLowerCase().split(',').map(s => s.trim());
  const expectedPrefix = 'participant_code';
  if (!header[0].includes('participant')) {
    throw new Error(`First column header must be participant_code. Found: "${header[0]}"`);
  }

  const participants: ParticipantResponse[] = [];

  for (let rowIdx = 1; rowIdx < lines.length; rowIdx++) {
    const row = lines[rowIdx].split(',').map(s => s.trim());
    if (row.length < 11) {
      console.warn(`[Warning] Skipping row ${rowIdx + 1}: expected 11 columns, got ${row.length}`);
      continue;
    }

    const code = row[0];
    const rawResponses = row.slice(1, 11).map(Number);

    try {
      const { contributions, score } = calculateSus(rawResponses);
      const meta = getRatingMeta(score);

      participants.push({
        participantCode: code,
        responses: rawResponses,
        scoreContributions: contributions,
        susScore: score,
        adjectiveRating: meta.adjective,
        grade: meta.grade,
        percentileRange: meta.percentile,
      });
    } catch (err: any) {
      console.error(`Error processing row ${rowIdx + 1} (${code}): ${err.message}`);
    }
  }

  if (participants.length === 0) {
    throw new Error('No valid participant responses were parsed.');
  }

  // Calculate cohort summary
  const scores = participants.map(p => p.susScore);
  const count = scores.length;
  const mean = scores.reduce((acc, s) => acc + s, 0) / count;
  
  // Median
  const sorted = [...scores].sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  // Standard Deviation
  const variance = scores.reduce((acc, s) => acc + Math.pow(s - mean, 2), 0) / count;
  const stdDev = Math.sqrt(variance);

  const min = Math.min(...scores);
  const max = Math.max(...scores);

  const cohortMeta = getRatingMeta(mean);

  const summary: CohortSummary = {
    count,
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    min,
    max,
    cohortGrade: cohortMeta.grade,
    cohortAdjective: cohortMeta.adjective,
  };

  return { participants, summary };
}

function printReport(participants: ParticipantResponse[], summary: CohortSummary, sourcePath: string) {
  console.log('\n========================================================================================');
  console.log('                 SAFESTEPS SYSTEM USABILITY SCALE (SUS) EVALUATION REPORT                ');
  console.log('========================================================================================');
  console.log(`Source File : ${sourcePath}`);
  console.log(`Date Analyzed: ${new Date().toISOString()}`);
  console.log(`Evaluated   : ${summary.count} Participants (Strict Zero-PHI Synthetic Evaluation)\n`);

  console.log('----------------------------------------------------------------------------------------');
  console.log('| Code | Q1 Q2 Q3 Q4 Q5 Q6 Q7 Q8 Q9 Q10 | SUS Score | Grade | Adjective Rating         |');
  console.log('----------------------------------------------------------------------------------------');

  for (const p of participants) {
    const qStr = p.responses.map(r => r.toString()).join('  ');
    const scoreStr = p.susScore.toFixed(1).padStart(5, ' ');
    const gradeStr = p.grade.padEnd(3, ' ');
    const adjStr = p.adjectiveRating.padEnd(24, ' ');
    console.log(`| ${p.participantCode.padEnd(4, ' ')} | ${qStr} |   ${scoreStr}   |  ${gradeStr}  | ${adjStr} |`);
  }
  console.log('----------------------------------------------------------------------------------------\n');

  console.log('========================================================================================');
  console.log('                                 COHORT SUMMARY STATISTICS                              ');
  console.log('========================================================================================');
  console.log(`  Total Participants (N) : ${summary.count}`);
  console.log(`  Mean SUS Score         : ${summary.mean.toFixed(2)} / 100.00`);
  console.log(`  Median Score           : ${summary.median.toFixed(2)}`);
  console.log(`  Standard Deviation     : ${summary.stdDev.toFixed(2)}`);
  console.log(`  Score Range            : ${summary.min.toFixed(1)} - ${summary.max.toFixed(1)}`);
  console.log(`  Overall Grade          : ${summary.cohortGrade}`);
  console.log(`  Adjective Rating       : ${summary.cohortAdjective}`);
  console.log('----------------------------------------------------------------------------------------');

  // Benchmark Analysis
  console.log('\nBENCHMARK & CLINICAL THRESHOLD ASSESSMENT:');
  const industryAvg = 68.0;
  const clinicalThreshold = 78.0;

  if (summary.mean >= clinicalThreshold) {
    console.log(`  [PASS] Cohort Mean (${summary.mean}) exceeds the clinical usability threshold (${clinicalThreshold}).`);
    console.log('         The application exhibits strong user trust, high navigation clarity, and low cognitive burden.');
  } else if (summary.mean >= industryAvg) {
    console.log(`  [MARGINAL] Cohort Mean (${summary.mean}) is above industry average (68.0) but below clinical target (78.0).`);
    console.log('             Targeted usability refinements recommended for medication workflows and elderly participants.');
  } else {
    console.log(`  [ACTION REQUIRED] Cohort Mean (${summary.mean}) is below industry average (68.0). Critical usability issues detected.`);
  }
  console.log('========================================================================================\n');
}

// Main execution
function main() {
  const args = process.argv.slice(2);
  let targetFile = args[0];

  if (!targetFile) {
    const defaultSample = path.join(__dirname, 'data', 'sus-responses-sample.csv');
    if (fs.existsSync(defaultSample)) {
      targetFile = defaultSample;
    } else {
      console.error('Error: Please specify the path to a SUS responses CSV file.');
      console.error('Usage: npx tsx scripts/sus-score.ts [path/to/sus-responses.csv]');
      process.exit(1);
    }
  }

  const resolvedPath = path.resolve(process.cwd(), targetFile);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: File not found: ${resolvedPath}`);
    process.exit(1);
  }

  const content = fs.readFileSync(resolvedPath, 'utf-8');
  try {
    const { participants, summary } = parseAndScoreCsv(content);
    printReport(participants, summary, resolvedPath);
  } catch (err: any) {
    console.error(`Processing Error: ${err.message}`);
    process.exit(1);
  }
}

if (require.main === module || process.argv[1]?.endsWith('sus-score.ts')) {
  main();
}
