import { SalarySettings, formatPayrollPeriodLabelAr } from './types';
import { MonthlyPayrollSummary, formatCleanNum, formatMoney } from './calculations';
import { triggerMobileSafeDownload } from './mobileUtils';
import hodoryLogo from '../assets/images/hodory_app_logo_1795935345056.jpg';

const LOGO_URL = hodoryLogo;

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

interface PayslipLine {
  label: string;
  amountText: string;
  color: string;
}

/**
 * Renders a crisp high-resolution Arabic RTL payslip card for «حضوري» to a PNG Blob.
 */
export async function renderPayslipPngBlob(
  settings: SalarySettings,
  summary: MonthlyPayrollSummary
): Promise<Blob | null> {
  const c = settings.currency;
  const periodTitle = formatPayrollPeriodLabelAr(summary.monthKey, settings.cycleStartDay ?? 1);

  const earnings: PayslipLine[] = [
    {
      label: 'المرتب الأساسي الشهري',
      amountText: formatMoney(summary.basePay, c),
      color: '#0F172A',
    },
  ];

  if (summary.monthlyIncentive > 0) {
    earnings.push({
      label: 'الحافز الشهري الثابت',
      amountText: `+${formatMoney(summary.monthlyIncentive, c)}`,
      color: '#047857',
    });
  }

  if (summary.allowancesTotal > 0) {
    earnings.push({
      label: 'البدلات الثابتة',
      amountText: `+${formatMoney(summary.allowancesTotal, c)}`,
      color: '#047857',
    });
  }
  if (summary.shiftAllowancesTotal > 0) {
    earnings.push({
      label: 'بدل الوردية الليلية',
      amountText: `+${formatMoney(summary.shiftAllowancesTotal, c)}`,
      color: '#047857',
    });
  }
  if (summary.overtimePay > 0 || summary.permissionDeductedFromOvertime > 0) {
    earnings.push({
      label:
        summary.permissionDeductedFromOvertime > 0
          ? `صافي الإضافي (${formatCleanNum(summary.netBillableOvertimeHours)} س بعد خصم ${formatCleanNum(
              summary.permissionDeductedFromOvertime
            )} س أذونات)`
          : `ساعات الإضافي (${formatCleanNum(summary.totalOvertimeHours)} ساعة)`,
      amountText: `+${formatMoney(summary.overtimePay, c)}`,
      color: '#047857',
    });
  }
  if (summary.tatbeeqPay > 0) {
    earnings.push({
      label: `تطبيق في الوردية (${summary.tatbeeqCount} تطبيق)`,
      amountText: `+${formatMoney(summary.tatbeeqPay, c)}`,
      color: '#047857',
    });
  }
  if (summary.saharPay > 0) {
    const parts: string[] = [];
    if (summary.sahar7Count > 0) parts.push(`${summary.sahar7Count} سهر لـ 7`);
    if (summary.sahar10Count > 0) parts.push(`${summary.sahar10Count} سهر لـ 10`);
    earnings.push({
      label: `السهر (${parts.join(' + ')})`,
      amountText: `+${formatMoney(summary.saharPay, c)}`,
      color: '#4338CA',
    });
  }
  if (summary.extraDaysPay > 0) {
    const extraFormula =
      settings.extraDayCalcMode === 'multiplier'
        ? `${settings.extraDayMultiplier}x`
        : `الأساسي ÷ ${formatCleanNum(settings.extraDayBaseDivisor ?? 15)}`;
    earnings.push({
      label: `أيام السبت / الجمعة والعطلات (${summary.extraDays} يوم · ${extraFormula})`,
      amountText: `+${formatMoney(summary.extraDaysPay, c)}`,
      color: '#047857',
    });
  }
  if (summary.quarterlyBonusPay > 0) {
    earnings.push({
      label: `منحة كل ${summary.quarterlyBonusIntervalMonths} شهور (${
        summary.quarterlyBonusMonthsRatio === 0.5
          ? 'نصف شهر'
          : `${formatCleanNum(summary.quarterlyBonusMonthsRatio)} شهر`
      } على الأساسي)`,
      amountText: `+${formatMoney(summary.quarterlyBonusPay, c)}`,
      color: '#047857',
    });
  }
  if (summary.totalBonuses > 0) {
    earnings.push({
      label: 'المكافآت والحوافز',
      amountText: `+${formatMoney(summary.totalBonuses, c)}`,
      color: '#047857',
    });
  }

  const deductions: PayslipLine[] = [];
  if (summary.socialInsuranceDeduction > 0) {
    deductions.push({
      label: 'التأمينات الاجتماعية',
      amountText: `-${formatMoney(summary.socialInsuranceDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.incomeTaxDeduction > 0) {
    deductions.push({
      label: summary.incomeTaxBracketLabel
        ? `ضريبة كسب العمل (${summary.incomeTaxBracketLabel})`
        : 'ضريبة كسب العمل',
      amountText: `-${formatMoney(summary.incomeTaxDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.advancesTotal > 0) {
    deductions.push({
      label: 'السُلف المسحوبة',
      amountText: `-${formatMoney(summary.advancesTotal, c)}`,
      color: '#B45309',
    });
  }
  if (summary.absenceDeduction > 0) {
    deductions.push({
      label: `خصم الغياب (${summary.absentDays} يوم)`,
      amountText: `-${formatMoney(summary.absenceDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.halfDayDeduction > 0) {
    deductions.push({
      label: `خصم نص يوم (${summary.halfDays} يوم)`,
      amountText: `-${formatMoney(summary.halfDayDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.latePolicyDeduction > 0) {
    deductions.push({
      label: `خصم لائحة التأخير (${summary.latePenaltyDaysCount} يوم / ${summary.totalLateMinutes} د)`,
      amountText: `-${formatMoney(summary.latePolicyDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.excessPermissionSalaryDeduction > 0) {
    deductions.push({
      label: 'خصم أذونات زائدة عن المجاني والإضافي',
      amountText: `-${formatMoney(summary.excessPermissionSalaryDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.otherFixedDeduction > 0) {
    deductions.push({
      label: 'استقطاعات ثابتة أخرى',
      amountText: `-${formatMoney(summary.otherFixedDeduction, c)}`,
      color: '#BE123C',
    });
  }
  if (summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal > 0) {
    deductions.push({
      label: 'خصومات وجزاءات إضافية',
      amountText: `-${formatMoney(summary.dailyDeductionsTotal + summary.ledgerDeductionsTotal, c)}`,
      color: '#BE123C',
    });
  }

  const W = 1080;
  const rowH = 56;
  const headerH = 220;
  const netCardH = 180;
  const statsH = 128;
  const earningsH = 74 + earnings.length * rowH;
  const deductionsH = deductions.length > 0 ? 74 + deductions.length * rowH : 88;
  const footerH = 120;
  const H = headerH + netCardH + statsH + earningsH + deductionsH + footerH + 100;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // Header Banner (deep emerald gradient)
  const grad = ctx.createLinearGradient(0, 0, W, headerH);
  grad.addColorStop(0, '#064E3B');
  grad.addColorStop(1, '#047857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, headerH);

  // Draw Hodory Logo on top-right (RTL)
  const logoImg = await loadImageSafe(LOGO_URL);
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, W - 156, 46, 96, 96, 22);
    ctx.clip();
    ctx.drawImage(logoImg, W - 156, 46, 96, 96);
    ctx.restore();
  }

  // Header text (RTL right aligned)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px Cairo, sans-serif';
  ctx.fillText('حضوري — كشف المرتب الشهري', W - 180, 94);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 28px Cairo, sans-serif';
  ctx.fillText(periodTitle, W - 180, 140);

  if (settings.employeeName.trim()) {
    const empLine = `${settings.employeeName.trim()}${
      settings.jobTitle.trim() ? ` · ${settings.jobTitle.trim()}` : ''
    }`;
    ctx.fillStyle = '#A7F3D0';
    ctx.font = '600 24px Cairo, sans-serif';
    ctx.fillText(empLine, W - 60, 192);
  }

  // Net Salary Card
  let y = headerH + 34;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 56, y, W - 112, netCardH, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 26px Cairo, sans-serif';
  ctx.fillText('صافي المرتب المستحق', W / 2, y + 58);

  ctx.fillStyle = summary.netSalary >= 0 ? '#047857' : '#BE123C';
  ctx.font = 'bold 62px "JetBrains Mono", Cairo, sans-serif';
  ctx.fillText(formatMoney(summary.netSalary, c), W / 2, y + 138);

  // Quick 4-Metric Strip
  y += netCardH + 24;
  const stats = [
    { label: 'أيام الحضور', val: `${summary.presentDays} يوم` },
    { label: 'صافي الإضافي', val: `${formatCleanNum(summary.netBillableOvertimeHours)} س` },
    { label: 'الأذونات', val: `${formatCleanNum(summary.totalPermissionHours)} س` },
    { label: 'أيام الغياب', val: `${summary.absentDays} يوم` },
  ];
  const cardGap = 18;
  const cardW = (W - 112 - cardGap * 3) / 4;
  stats.forEach((st, idx) => {
    const cx = W - 56 - cardW - idx * (cardW + cardGap);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, cx, y, cardW, statsH - 20, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 21px Cairo, sans-serif';
    ctx.fillText(st.label, cx + cardW / 2, y + 40);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 30px "JetBrains Mono", Cairo, sans-serif';
    ctx.fillText(st.val, cx + cardW / 2, y + 84);
  });

  // Helper to draw a section card
  const drawSection = (
    title: string,
    accentColor: string,
    rows: PayslipLine[],
    emptyText?: string
  ) => {
    const boxH = rows.length > 0 ? 74 + rows.length * rowH : 90;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 56, y, W - 112, boxH, 22);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 26px Cairo, sans-serif';
    ctx.fillText(title, W - 88, y + 48);

    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(84, y + 66);
    ctx.lineTo(W - 84, y + 66);
    ctx.stroke();

    if (rows.length === 0 && emptyText) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 22px Cairo, sans-serif';
      ctx.fillText(emptyText, W / 2, y + 114);
    } else {
      rows.forEach((r, idx) => {
        const ry = y + 74 + idx * rowH;
        if (idx > 0) {
          ctx.strokeStyle = '#F1F5F9';
          ctx.beginPath();
          ctx.moveTo(84, ry);
          ctx.lineTo(W - 84, ry);
          ctx.stroke();
        }
        ctx.textAlign = 'right';
        ctx.fillStyle = '#334155';
        ctx.font = '600 23px Cairo, sans-serif';
        ctx.fillText(r.label, W - 88, ry + 38);

        ctx.textAlign = 'left';
        ctx.fillStyle = r.color;
        ctx.font = 'bold 24px "JetBrains Mono", Cairo, sans-serif';
        ctx.fillText(r.amountText, 88, ry + 38);
      });
    }

    y += boxH + 22;
  };

  y += statsH;
  drawSection(
    `أولاً: المستحقات والإضافات (الإجمالي: ${formatMoney(summary.grossEarnings, c)})`,
    '#047857',
    earnings
  );
  drawSection(
    `ثانياً: السُلف والتأمينات والخصومات (الإجمالي: -${formatMoney(summary.totalDeductions, c)})`,
    '#BE123C',
    deductions,
    'لا توجد استقطاعات أو سُلف في هذه الفترة'
  );

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 21px Cairo, sans-serif';
  const genDate = new Date().toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  ctx.fillText(`تم إنشاء الكشف بواسطة تطبيق حضوري · ${genDate}`, W / 2, y + 40);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function downloadOrSharePayslipPng(
  settings: SalarySettings,
  summary: MonthlyPayrollSummary
): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await renderPayslipPngBlob(settings, summary);
  if (!blob) return 'failed';

  const filename = `كشف-مرتب-حضوري-${summary.monthKey}.png`;

  // Try native Web Share API with PNG file on mobile if supported
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    if (
      typeof navigator !== 'undefined' &&
      'canShare' in navigator &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `كشف مرتب حضوري — ${summary.monthKey}`,
        files: [file],
      });
      return 'shared';
    }
  } catch {
    // Fall back to direct file download if user cancels share sheet or unsupported
  }

  triggerMobileSafeDownload(blob, filename);
  return 'downloaded';
}
