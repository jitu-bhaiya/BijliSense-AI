import { jsPDF } from 'jspdf';
import type { UserReport } from '../types/index.ts';

export function downloadReportAsPdf(report: UserReport, userName: string): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 52;

  // Header band
  doc.setFillColor(11, 31, 58); // Navy #0B1F3A
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('BijliSense AI — Household Energy Report', 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(186, 230, 253);
  doc.text(`Prepared for: ${userName}   |   Generated: ${new Date(report.createdAt).toLocaleDateString('en-IN')}`, 40, 64);

  y = 120;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(report.title, 40, y);

  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  const summaryLines = doc.splitTextToSize(report.summary, pageWidth - 80);
  doc.text(summaryLines, 40, y);
  y += summaryLines.length * 14 + 16;

  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, pageWidth - 40, y);
  y += 22;

  const p = report.payload as Record<string, unknown>;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(13, 148, 136);
  doc.text('Key Snapshot Metrics', 40, y);
  y += 18;

  const metrics: Array<[string, string]> = [];
  if (p.billingMonth) metrics.push(['Billing Month', String(p.billingMonth)]);
  if (p.unitsKwh != null) metrics.push(['Monthly Consumption', `${p.unitsKwh} kWh`]);
  if (p.billAmountInr != null) metrics.push(['Electricity Bill Amount', `INR ${p.billAmountInr}`]);
  if (p.avgDailyKwh != null) metrics.push(['Average Daily Usage', `${p.avgDailyKwh} kWh/day`]);
  if (p.effectiveRateInr != null) metrics.push(['Effective Average Rate', `INR ${p.effectiveRateInr}/kWh`]);
  if (p.efficiencyLabel) metrics.push(['Usage Assessment', String(p.efficiencyLabel)]);
  if (p.estimatedMonthlySavingsInr != null) {
    metrics.push(['Estimated Monthly Savings Potential', `INR ${p.estimatedMonthlySavingsInr}/month`]);
  }
  if (p.solarRecommendedKw != null) {
    metrics.push(['Indicative Solar System Capacity', `${p.solarRecommendedKw} kW`]);
  }
  if (p.solarMonthlyGenKwh != null) {
    metrics.push(['Indicative Solar Generation', `~${p.solarMonthlyGenKwh} kWh/month`]);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  for (const [label, val] of metrics) {
    doc.setTextColor(100, 116, 139);
    doc.text(label, 40, y);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(val, 260, y);
    doc.setFont('helvetica', 'normal');
    y += 18;
  }

  if (p.plainSummary) {
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(13, 148, 136);
    doc.text('Plain-Language Summary', 40, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(String(p.plainSummary), pageWidth - 80);
    doc.text(lines, 40, y);
    y += lines.length * 14 + 14;
  }

  const suggestions = Array.isArray(p.savingSuggestions) ? (p.savingSuggestions as string[]) : [];
  if (suggestions.length > 0 && y < 710) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(13, 148, 136);
    doc.text('Actionable Saving Steps', 40, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    for (const step of suggestions.slice(0, 6)) {
      const wrapped = doc.splitTextToSize(`- ${step}`, pageWidth - 90);
      doc.text(wrapped, 48, y);
      y += wrapped.length * 14 + 4;
    }
  }

  // Disclaimer footer
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const disclaimer =
    'Disclaimer: Calculations and solar figures are indicative estimates based on user-entered bills and general benchmarks. Not an official utility tariff audit, formal solar quotation, or guaranteed savings promise.';
  const discLines = doc.splitTextToSize(disclaimer, pageWidth - 80);
  doc.text(discLines, 40, 775);

  const safeSlug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
  doc.save(`bijlisense-${safeSlug}.pdf`);
}
