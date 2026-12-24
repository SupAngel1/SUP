/**
 * Language-neutral metrics and structured findings for the pond data workspace.
 * `analyzeWorkspace(workspace, { locale, asOfDate })` adds localized title/detail text to
 * findings so the HTTP UI and the Agent tool can share one analysis engine.
 */

export const WATER_THRESHOLDS = Object.freeze({
  ph: Object.freeze({ safeMin: 7.8, safeMax: 8.8, dangerMin: 7.5, dangerMax: 9.0 }),
  ammonia: Object.freeze({ warn: 0.2, danger: 0.5 }),
  nitrite: Object.freeze({ warn: 0.1, danger: 0.3 }),
  alkalinity: Object.freeze({ safeMin: 100, safeMax: 200, warnMin: 80, warnMax: 250 }),
  hardness: Object.freeze({ normalMax: 400, high: 600, low: 100 }),
});

const WATER_METRICS = [
  'ph',
  'ammonia',
  'nitrite',
  'alkalinity',
  'hardness',
  'calcium',
  'magnesium',
];

const SEVERITY_ORDER = Object.freeze({ P0: 0, P1: 1, P2: 2, P3: 3 });

function isNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function round(value, digits = 2) {
  if (!isNum(value)) return null;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function sum(values) {
  return values.reduce((total, value) => total + (isNum(value) ? value : 0), 0);
}

function mean(values) {
  const clean = values.filter(isNum);
  return clean.length ? sum(clean) / clean.length : null;
}

function median(values) {
  const clean = values.filter(isNum).sort((a, b) => a - b);
  if (!clean.length) return null;
  const middle = Math.floor(clean.length / 2);
  return clean.length % 2 === 1 ? clean[middle] : (clean[middle - 1] + clean[middle]) / 2;
}

function dayNumber(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
  const [year, month, day] = date.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDate(date, days) {
  const n = dayNumber(date);
  if (n === null) return null;
  return new Date((n + days) * 86400000).toISOString().slice(0, 10);
}

function dayDiff(later, earlier) {
  const a = dayNumber(later);
  const b = dayNumber(earlier);
  return a === null || b === null ? null : a - b;
}

function compareDate(a, b) {
  return String(a || '').localeCompare(String(b || ''));
}

function pearson(pairs) {
  if (pairs.length < 3) return null;
  const xs = pairs.map((pair) => pair[0]);
  const ys = pairs.map((pair) => pair[1]);
  const mx = mean(xs);
  const my = mean(ys);
  if (mx === null || my === null) return null;
  let numerator = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < pairs.length; i += 1) {
    const dxValue = xs[i] - mx;
    const dyValue = ys[i] - my;
    numerator += dxValue * dyValue;
    dx += dxValue * dxValue;
    dy += dyValue * dyValue;
  }
  if (dx === 0 || dy === 0) return null;
  return numerator / Math.sqrt(dx * dy);
}

function localeIsEnglish(locale) {
  return /^en(?:[-_]|$)/i.test(String(locale || ''));
}

function msg(locale, zh, en) {
  return localeIsEnglish(locale) ? en : zh;
}

function fmt(value, digits = 1) {
  if (!isNum(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

function fmtFixed(value, digits = 2) {
  if (!isNum(value)) return '—';
  return value.toFixed(digits);
}

function phStatus(value) {
  if (!isNum(value)) return null;
  const t = WATER_THRESHOLDS.ph;
  if (value > t.dangerMax || value < t.dangerMin) return 'danger';
  if (value > t.safeMax || value < t.safeMin) return 'warn';
  return 'ok';
}

function levelStatus(value, warn, danger, dangerHigh = true) {
  if (!isNum(value)) return null;
  if (dangerHigh) {
    if (value > danger) return 'danger';
    if (value >= warn) return 'warn';
    return 'ok';
  }
  if (value < danger) return 'danger';
  if (value <= warn) return 'warn';
  return 'ok';
}

function alkalinityStatus(value) {
  if (!isNum(value)) return null;
  const t = WATER_THRESHOLDS.alkalinity;
  if (value < t.warnMin || value > t.warnMax) return 'danger';
  if (value < t.safeMin || value > t.safeMax) return 'warn';
  return 'ok';
}

function hardnessStatus(value) {
  if (!isNum(value)) return null;
  const t = WATER_THRESHOLDS.hardness;
  if (value < t.low || value > t.high) return 'warn';
  return 'ok';
}

function worstLevel(statuses) {
  const present = statuses.filter(Boolean);
  if (!present.length) return 'none';
  if (present.includes('danger')) return 'danger';
  if (present.includes('warn')) return 'warn';
  return 'ok';
}

export function assessWaterRecord(record) {
  const fields = {
    ph: phStatus(record.ph),
    ammonia: levelStatus(record.ammonia, WATER_THRESHOLDS.ammonia.warn, WATER_THRESHOLDS.ammonia.danger),
    nitrite: levelStatus(record.nitrite, WATER_THRESHOLDS.nitrite.warn, WATER_THRESHOLDS.nitrite.danger),
    alkalinity: alkalinityStatus(record.alkalinity),
    hardness: hardnessStatus(record.hardness),
    calcium: null,
    magnesium: null,
  };
  const level = worstLevel([fields.ph, fields.ammonia, fields.nitrite, fields.alkalinity]);
  return { level, fields };
}

function metricStats(records, field) {
  const values = records.map((record) => record[field]).filter(isNum);
  if (!values.length) return null;
  return {
    count: values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    avg: round(mean(values), 2),
  };
}

function waterInsightForPond(pond, assessments) {
  const records = pond._waterRecords;
  if (!records.length) return null;
  const dangerRecords = records.filter((record) => assessments.get(record.id).level === 'danger');
  const watchRecords = records.filter((record) => assessments.get(record.id).level === 'warn');
  const nitrogenDanger = records.filter((record) => {
    const { fields } = assessments.get(record.id);
    return fields.ammonia === 'danger' || fields.nitrite === 'danger';
  });
  const bothDanger = records.filter((record) => {
    const { fields } = assessments.get(record.id);
    return fields.ammonia === 'danger' && fields.nitrite === 'danger';
  });
  const stats = pond.water.stats;
  const lastDanger = dangerRecords.length ? dangerRecords[dangerRecords.length - 1].date : null;
  const lastWatch = watchRecords.length ? watchRecords[watchRecords.length - 1].date : null;

  if (nitrogenDanger.length > 0) {
    const severity =
      bothDanger.length >= 2 || (stats.ammonia?.max ?? 0) > 1 || (stats.nitrite?.max ?? 0) > 0.5 ? 'P0' : 'P1';
    return {
      code: 'water_risk_nitrogen',
      severity,
      tone: severity === 'P0' ? 'danger' : 'warn',
      pondId: pond.id,
      pondName: pond.name,
      params: {
        pond: pond.name,
        dangerSamples: dangerRecords.length,
        nitrogenDangerSamples: nitrogenDanger.length,
        bothDangerSamples: bothDanger.length,
        maxAmmonia: stats.ammonia?.max ?? null,
        maxNitrite: stats.nitrite?.max ?? null,
        lastDangerDate: lastDanger,
      },
    };
  }
  if (dangerRecords.length > 0) {
    return {
      code: 'water_risk_other',
      severity: 'P2',
      tone: 'info',
      pondId: pond.id,
      pondName: pond.name,
      params: {
        pond: pond.name,
        dangerSamples: dangerRecords.length,
        lastDangerDate: lastDanger,
        phMin: stats.ph?.min ?? null,
        phMax: stats.ph?.max ?? null,
        alkMin: stats.alkalinity?.min ?? null,
        alkMax: stats.alkalinity?.max ?? null,
      },
    };
  }
  if (watchRecords.length > 0) {
    return {
      code: 'water_watch',
      severity: 'P2',
      tone: 'info',
      pondId: pond.id,
      pondName: pond.name,
      params: {
        pond: pond.name,
        watchSamples: watchRecords.length,
        maxAmmonia: stats.ammonia?.max ?? null,
        maxNitrite: stats.nitrite?.max ?? null,
        lastWatchDate: lastWatch,
      },
    };
  }
  return null;
}

function correlationInsightForPond(pond) {
  const correlations = pond.correlations;
  if (!correlations) return null;
  const candidates = [];
  const push = (key, indicator, lag) => {
    const item = correlations[key];
    if (item && isNum(item.r) && item.n >= 4) candidates.push({ indicator, lag, ...item });
  };
  push('ammoniaSameDay', 'ammonia', 0);
  push('nitriteSameDay', 'nitrite', 0);
  push('ammoniaLag3', 'ammonia', 3);
  push('nitriteLag3', 'nitrite', 3);
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.r - a.r);
  const best = candidates[0];
  if (best.r < 0.5) return null;
  const hasNitrogenRisk =
    pond.water.nitrogenDangerSamples > 0 || pond.water.ammoniaWarningSamples > 0;
  if (!hasNitrogenRisk) return null;
  return {
    code: 'feed_water_correlation',
    severity: 'P2',
    tone: 'info',
    pondId: pond.id,
    pondName: pond.name,
    params: {
      pond: pond.name,
      indicator: best.indicator,
      lag: best.lag,
      r: round(best.r, 2),
      samples: best.n,
    },
  };
}

function findZeroFeedDays(feed, pond) {
  const start = pond.stockingDate || (feed.find((record) => record.totalJin > 0)?.date ?? null);
  if (!start) return [];
  return feed
    .filter(
      (record) =>
        record.totalJin === 0 &&
        compareDate(record.date, start) >= 0 &&
        !record.operation &&
        !record.note,
    )
    .map((record) => record.date);
}

function buildInsights(analysis, workspace) {
  const insights = [];
  const locale = analysis._locale || 'zh-CN';
  const add = (insight) => {
    if (insight) insights.push(insight);
  };

  for (const pond of analysis.ponds) {
    add(waterInsightForPond(pond, analysis._assessments));
    if (pond.feed.positiveDays === 0) continue;

    if (pond.water.count === 0) {
      add({
        code: 'no_water',
        severity: 'P1',
        tone: 'warn',
        pondId: pond.id,
        pondName: pond.name,
        params: {
          pond: pond.name,
          positiveDays: pond.feed.positiveDays,
          totalJin: pond.feed.totalJin,
        },
      });
    } else if (pond.monitoringGapDays !== null && pond.monitoringGapDays >= 7) {
      add({
        code: 'monitoring_gap',
        severity: pond.monitoringGapDays >= 14 ? 'P1' : 'P2',
        tone: pond.monitoringGapDays >= 14 ? 'warn' : 'info',
        pondId: pond.id,
        pondName: pond.name,
        params: {
          pond: pond.name,
          gapDays: pond.monitoringGapDays,
          lastWaterDate: pond.water.end,
          feedDaysAfter: pond.feedAfterLastWaterDays,
          feedAfterJin: pond.feedAfterLastWaterJin,
        },
      });
    }

    const zeroDays = findZeroFeedDays(pond._feedRecords, pond);
    if (zeroDays.length > 0) {
      const ellipsis = zeroDays.length > 4 ? '…' : '';
      add({
        code: 'unexplained_zero_feed',
        severity: 'P3',
        tone: 'idle',
        pondId: pond.id,
        pondName: pond.name,
        params: {
          pond: pond.name,
          count: zeroDays.length,
          dates: zeroDays.slice(0, 4).join('、') + ellipsis,
        },
      });
    }

    add(correlationInsightForPond(pond));
  }

  const feedingPonds = analysis.ponds.filter(
    (pond) => pond.stocking > 0 && pond.feed.positiveDays >= 5 && pond.feed.feedPerWan !== null,
  );
  const medianFeedPerWan = median(feedingPonds.map((pond) => pond.feed.feedPerWan));
  if (medianFeedPerWan !== null && medianFeedPerWan > 0) {
    for (const pond of feedingPonds) {
      if (pond.feed.feedPerWan > medianFeedPerWan * 1.4) {
        add({
          code: 'feed_intensity',
          severity: 'P1',
          tone: 'warn',
          pondId: pond.id,
          pondName: pond.name,
          params: {
            pond: pond.name,
            totalJin: pond.feed.totalJin,
            stocking: round(pond.stocking, 2),
            feedPerWan: round(pond.feed.feedPerWan, 1),
            medianFeedPerWan: round(medianFeedPerWan, 1),
            times: round(pond.feed.feedPerWan / medianFeedPerWan, 2),
            feedPerMu: round(pond.feed.feedPerMu, 1),
          },
        });
      }
    }
  }

  for (const pond of analysis.ponds) {
    if (pond.feed.peakIntensity !== null && pond.feed.peakIntensity > 6) {
      add({
        code: 'peak_intensity',
        severity: 'P2',
        tone: 'info',
        pondId: pond.id,
        pondName: pond.name,
        params: {
          pond: pond.name,
          peakDate: pond.feed.peakDate,
          peakJin: pond.feed.peakJin,
          peakIntensity: round(pond.feed.peakIntensity, 2),
          stocking: round(pond.stocking, 2),
        },
      });
    }
  }

  for (const pond of analysis.ponds) {
    if (pond.fcr === null) continue;
    if (pond.fcr > 1.5) {
      add({
        code: 'fcr_high',
        severity: pond.fcr > 1.8 ? 'P1' : 'P2',
        tone: pond.fcr > 1.8 ? 'warn' : 'info',
        pondId: pond.id,
        pondName: pond.name,
        params: {
          pond: pond.name,
          fcr: round(pond.fcr, 2),
          outputJin: pond.outputJin,
          feedUsedJin: pond.feedUsedJin,
        },
      });
    }
  }

  const missingHarvest = analysis.ponds.filter(
    (pond) => pond.feed.positiveDays > 0 && (pond.outputJin === null || pond.feedUsedJin === null),
  );
  if (missingHarvest.length > 0) {
      add({
        code: 'harvest_incomplete',
        severity: 'P2',
        tone: 'info',
        targetPondId: missingHarvest[0]?.id || null,
        params: {
        totalPonds: analysis.ponds.length,
        missing: missingHarvest.length,
        missingNames: missingHarvest.map((pond) => pond.name).join(localeIsEnglish(locale) ? ', ' : '、'),
      },
    });
  }

  const hardnessValues = analysis.waterHardnessValues;
  if (hardnessValues.length >= 3) {
    const avg = mean(hardnessValues);
    if (avg !== null && avg > 500) {
      add({
        code: 'hardness_high',
        severity: 'P3',
        tone: 'idle',
        params: {
          count: hardnessValues.length,
          avg: round(avg, 1),
          min: round(Math.min(...hardnessValues), 1),
          max: round(Math.max(...hardnessValues), 1),
        },
      });
    }
  }

  const importStats = workspace?.source?.importStats;
  if (importStats && importStats.skippedWater > 0) {
    add({
      code: 'data_quality',
      severity: 'P3',
      tone: 'idle',
      params: {
        skippedWater: importStats.skippedWater,
        rawRecords: importStats.rawRecords,
        importedWater: importStats.importedWater,
      },
    });
  }

  const localized = insights.map((insight) => ({
    ...insight,
    ...renderInsightText(insight, locale),
  }));
  localized.sort((a, b) => {
    const bySeverity = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    return bySeverity;
  });
  return localized;
}

function renderInsightText(insight, locale) {
  const p = insight.params;
  switch (insight.code) {
    case 'water_risk_nitrogen': {
      const zh = {
        title: `${p.pond}：氮指标处于危险区间`,
        detail: `累计 ${p.dangerSamples} 次水样达到风险阈值（其中 ${p.bothDangerSamples} 次氨氮与亚盐同时危险）；氨氮最高 ${fmt(p.maxAmmonia, 2)}、亚盐最高 ${fmt(p.maxNitrite, 2)} mg/L，最近风险水样为 ${p.lastDangerDate || '—'}。`,
      };
      const en = {
        title: `${p.pond}: nitrogen indicators in the danger range`,
        detail: `${p.dangerSamples} water samples reached a risk threshold (${p.bothDangerSamples} with both ammonia and nitrite in danger). Peak ammonia ${fmt(p.maxAmmonia, 2)} and nitrite ${fmt(p.maxNitrite, 2)} mg/L; latest risk sample ${p.lastDangerDate || '—'}.`,
      };
      return msg(locale, zh, en);
    }
    case 'water_risk_other': {
      const alkZh =
        p.alkMin !== null && p.alkMax !== null
          ? `总碱 ${fmt(p.alkMin, 1)}–${fmt(p.alkMax, 1)} mg/L`
          : '总碱数据不足';
      const alkEn =
        p.alkMin !== null && p.alkMax !== null
          ? `alkalinity ${fmt(p.alkMin, 1)}–${fmt(p.alkMax, 1)} mg/L`
          : 'alkalinity data unavailable';
      const zh = {
        title: `${p.pond}：部分水质指标超出安全区间`,
        detail: `累计 ${p.dangerSamples} 次水样达到风险阈值，最近 ${p.lastDangerDate || '—'}；pH 范围 ${fmt(p.phMin, 1)}–${fmt(p.phMax, 1)}，${alkZh}。`,
      };
      const en = {
        title: `${p.pond}: some water indicators exceed the safe range`,
        detail: `${p.dangerSamples} samples reached a risk threshold, latest ${p.lastDangerDate || '—'}; pH range ${fmt(p.phMin, 1)}–${fmt(p.phMax, 1)}, ${alkEn}.`,
      };
      return msg(locale, zh, en);
    }
    case 'water_watch': {
      const zh = {
        title: `${p.pond}：水样出现预警`,
        detail: `累计 ${p.watchSamples} 次水样处于预警区间；氨氮最高 ${fmt(p.maxAmmonia, 2)}、亚盐最高 ${fmt(p.maxNitrite, 2)} mg/L，尚未达到危险阈值，建议结合水色和天气继续跟踪。`,
      };
      const en = {
        title: `${p.pond}: water samples in the watch range`,
        detail: `${p.watchSamples} samples are in the watch range; peak ammonia ${fmt(p.maxAmmonia, 2)}, nitrite ${fmt(p.maxNitrite, 2)} mg/L. None has crossed the danger threshold yet; keep tracking with water color and weather.`,
      };
      return msg(locale, zh, en);
    }
    case 'no_water': {
      const zh = {
        title: `${p.pond}：尚无有效水质记录`,
        detail: `该塘已投喂 ${p.positiveDays} 天、累计 ${fmt(p.totalJin, 1)} 斤，但没有可用水样，投喂决策缺少水质依据。`,
      };
      const en = {
        title: `${p.pond}: no valid water sample yet`,
        detail: `The pond has ${p.positiveDays} feeding days totalling ${fmt(p.totalJin, 1)} jin, but no usable water sample, so feeding decisions lack a water-quality basis.`,
      };
      return msg(locale, zh, en);
    }
    case 'monitoring_gap': {
      const zh = {
        title: `${p.pond}：水质监测断档 ${p.gapDays} 天`,
        detail: `最后一次水样为 ${p.lastWaterDate}，之后仍继续投喂 ${p.feedDaysAfter} 天、累计 ${fmt(p.feedAfterJin, 1)} 斤；建议在投喂高峰期保持每周至少 2–3 次检测。`,
      };
      const en = {
        title: `${p.pond}: water monitoring gap of ${p.gapDays} days`,
        detail: `The last water sample was on ${p.lastWaterDate}; feeding continued for ${p.feedDaysAfter} more days (${fmt(p.feedAfterJin, 1)} jin). Keep at least 2–3 tests per week during peak feeding.`,
      };
      return msg(locale, zh, en);
    }
    case 'feed_intensity': {
      const zh = {
        title: `${p.pond}：单位存塘投喂强度偏高`,
        detail: `累计投喂 ${fmt(p.totalJin, 1)} 斤、存塘 ${fmt(p.stocking, 1)} 万尾，折合 ${fmt(p.feedPerWan, 1)} 斤/万尾，是各塘中位数（${fmt(p.medianFeedPerWan, 1)} 斤/万尾）的 ${fmt(p.times, 2)} 倍；亩均 ${fmt(p.feedPerMu, 1)} 斤。`,
      };
      const en = {
        title: `${p.pond}: high feeding intensity per stocked shrimp`,
        detail: `${fmt(p.totalJin, 1)} jin fed against ${fmt(p.stocking, 1)} × 10,000 shrimp, or ${fmt(p.feedPerWan, 1)} jin per 10,000 shrimp — ${fmt(p.times, 2)}× the pond median of ${fmt(p.medianFeedPerWan, 1)}; ${fmt(p.feedPerMu, 1)} jin per mu.`,
      };
      return msg(locale, zh, en);
    }
    case 'peak_intensity': {
      const zh = {
        title: `${p.pond}：单日峰值投喂强度偏高`,
        detail: `${p.peakDate} 日投喂 ${fmt(p.peakJin, 1)} 斤，折合 ${fmt(p.peakIntensity, 2)} 斤/万尾·天（存塘 ${fmt(p.stocking, 1)} 万尾）；峰值前后建议同步核对水质与摄食情况。`,
      };
      const en = {
        title: `${p.pond}: high peak daily feeding intensity`,
        detail: `${fmt(p.peakJin, 1)} jin on ${p.peakDate}, or ${fmt(p.peakIntensity, 2)} jin per 10,000 shrimp per day (stocking ${fmt(p.stocking, 1)} × 10,000). Cross-check water quality and appetite around the peak.`,
      };
      return msg(locale, zh, en);
    }
    case 'feed_water_correlation': {
      const indicatorZh = p.indicator === 'ammonia' ? '氨氮' : '亚盐';
      const indicatorEn = p.indicator === 'ammonia' ? 'ammonia' : 'nitrite';
      const lagZh = p.lag === 0 ? '同日' : `${p.lag} 日前`;
      const lagEn = p.lag === 0 ? 'same-day' : `${p.lag}-day-lagged`;
      const zh = {
        title: `${p.pond}：投喂与${indicatorZh}呈同步变化`,
        detail: `${lagZh}投喂量与${indicatorZh}的相关系数 r=${fmt(p.r, 2)}（${p.samples} 组有效配对），属于统计相关，需要结合现场操作记录判断。`,
      };
      const en = {
        title: `${p.pond}: feeding and ${indicatorEn} move together`,
        detail: `Correlation between ${lagEn} feeding and ${indicatorEn} is r=${fmt(p.r, 2)} (${p.samples} paired observations). This is statistical association; confirm causes with farm records.`,
      };
      return msg(locale, zh, en);
    }
    case 'fcr_high': {
      const zh = {
        title: `${p.pond}：料比（FCR）偏高`,
        detail: `产量 ${fmt(p.outputJin, 1)} 斤、投料量 ${fmt(p.feedUsedJin, 1)} 斤，FCR=${fmt(p.fcr, 2)}；高于常见 1.2–1.5 的参考区间。`,
      };
      const en = {
        title: `${p.pond}: high feed conversion ratio`,
        detail: `Output ${fmt(p.outputJin, 1)} jin and feed used ${fmt(p.feedUsedJin, 1)} jin give FCR ${fmt(p.fcr, 2)}, above the usual 1.2–1.5 reference range.`,
      };
      return msg(locale, zh, en);
    }
    case 'harvest_incomplete': {
      const zh = {
        title: '收获台账不完整',
        detail: `${p.totalPonds} 口塘中有 ${p.missing} 口缺少产量或投料量，暂时无法计算 FCR：${p.missingNames}。补齐后会自动更新分析。`,
      };
      const en = {
        title: 'Harvest ledger is incomplete',
        detail: `${p.missing} of ${p.totalPonds} ponds lack output or feed-used values, so FCR cannot be calculated yet: ${p.missingNames}. Fill them in and the analysis updates automatically.`,
      };
      return msg(locale, zh, en);
    }
    case 'hardness_high': {
      const zh = {
        title: '总硬偏高，属水源背景参数',
        detail: `总硬均值 ${fmt(p.avg, 1)}，范围 ${fmt(p.min, 1)}–${fmt(p.max, 1)} mg/L（${p.count} 条记录），高于常规 150–400 的参考区间；建议作为长期背景参数管理，不必按异常情况反复调水。`,
      };
      const en = {
        title: 'High total hardness is a source-water baseline',
        detail: `Total hardness averages ${fmt(p.avg, 1)} mg/L (range ${fmt(p.min, 1)}–${fmt(p.max, 1)}, ${p.count} records), above the usual 150–400 reference. Treat it as a long-term background parameter rather than repeatedly correcting it.`,
      };
      return msg(locale, zh, en);
    }
    case 'unexplained_zero_feed': {
      const zh = {
        title: `${p.pond}：存在未备注原因的停料日`,
        detail: `投喂期内有 ${p.count} 个 0 投喂日未填写操作或备注（${p.dates}），事后无法区分主动控料、天气影响与漏记。`,
      };
      const en = {
        title: `${p.pond}: zero-feed days without a reason`,
        detail: `${p.count} zero-feed days during the feeding period have no operation or note (${p.dates}), so intentional cuts, weather and missing records cannot be told apart later.`,
      };
      return msg(locale, zh, en);
    }
    case 'data_quality': {
      const zh = {
        title: '导入时跳过了空白水样记录',
        detail: `共 ${p.skippedWater} 条水样记录没有日期或没有任何检测指标，已从分析中排除；原始记录 ${p.rawRecords} 条，有效水样 ${p.importedWater} 条。`,
      };
      const en = {
        title: 'Blank water-sample rows were skipped on import',
        detail: `${p.skippedWater} water-sample rows had no date or no indicator values and were excluded from analysis; ${p.rawRecords} raw records yielded ${p.importedWater} valid samples.`,
      };
      return msg(locale, zh, en);
    }
    default:
      return { title: insight.code, detail: '' };
  }
}

/**
 * Compute all overview and per-pond metrics for a workspace.
 * @param {object} workspace - persisted workspace, { data: { ponds, feed, water }, source }
 * @param {{ locale?: string }} [options]
 */
export function analyzeWorkspace(workspace, options = {}) {
  const locale = options.locale || 'zh-CN';
  const requestedAsOf = typeof options.asOfDate === 'string' ? options.asOfDate.trim() : '';
  const asOfDate = dayNumber(requestedAsOf) !== null ? requestedAsOf : localDateString();
  const data = workspace?.data || {};
  const ponds = Array.isArray(data.ponds) ? data.ponds : [];
  const feedAll = Array.isArray(data.feed) ? data.feed : [];
  const waterAll = Array.isArray(data.water) ? data.water : [];

  const assessments = new Map();
  const waterAssessments = {};
  for (const record of waterAll) {
    const assessment = assessWaterRecord(record);
    assessments.set(record.id, assessment);
    waterAssessments[record.id] = {
      level: assessment.level,
      fields: assessment.fields,
    };
  }

  const feedByPond = new Map();
  for (const record of feedAll) {
    if (!feedByPond.has(record.pondId)) feedByPond.set(record.pondId, []);
    feedByPond.get(record.pondId).push(record);
  }
  const waterByPond = new Map();
  for (const record of waterAll) {
    if (!waterByPond.has(record.pondId)) waterByPond.set(record.pondId, []);
    waterByPond.get(record.pondId).push(record);
  }

  const waterHardnessValues = [];
  const pondAnalyses = ponds.map((pond) => {
    const feedRecords = (feedByPond.get(pond.id) || [])
      .slice()
      .sort((a, b) => compareDate(a.date, b.date));
    const waterRecords = (waterByPond.get(pond.id) || [])
      .slice()
      .sort((a, b) => compareDate(a.date, b.date) || String(a.time || '').localeCompare(String(b.time || '')));

    const positiveFeed = feedRecords.filter((record) => record.totalJin > 0);
    const totalFeed = round(sum(feedRecords.map((record) => record.totalJin)), 2);
    const positiveDays = positiveFeed.length;
    const feedStart = positiveFeed[0]?.date ?? null;
    const feedEnd = positiveFeed[positiveFeed.length - 1]?.date ?? null;
    const cultureDayDelta = pond.stockingDate
      ? dayDiff(asOfDate, pond.stockingDate)
      : null;
    const cultureDays = cultureDayDelta !== null && cultureDayDelta >= 0
      ? cultureDayDelta + 1
      : null;
    const peakRecord = feedRecords.reduce(
      (best, record) => (!best || record.totalJin > best.totalJin ? record : best),
      null,
    );
    const peakJin = peakRecord?.totalJin ?? 0;
    const peakDate = peakRecord?.totalJin > 0 ? peakRecord.date : null;
    const white = isNum(pond.whiteShrimpWan) ? pond.whiteShrimpWan : 0;
    const macro = isNum(pond.macroShrimpWan) ? pond.macroShrimpWan : 0;
    const stocking = white + macro > 0
      ? white + macro
      : (isNum(pond.stockingDensity) ? pond.stockingDensity : 0);
    const area = isNum(pond.areaMu) && pond.areaMu > 0 ? pond.areaMu : null;
    const densityPerMu = area ? stocking / area : null;
    const feedPerWan = stocking > 0 ? totalFeed / stocking : null;
    const feedPerMu = area ? totalFeed / area : null;
    const peakIntensity = stocking > 0 && peakJin > 0 ? peakJin / stocking : null;
    const avgDaily = positiveDays > 0 ? totalFeed / positiveDays : 0;

    const wqLevels = waterRecords.map((record) => assessments.get(record.id));
    const dangerRecords = waterRecords.filter((record) => assessments.get(record.id).level === 'danger');
    const watchRecords = waterRecords.filter((record) => assessments.get(record.id).level === 'warn');
    const nitrogenDangerSamples = waterRecords.filter((record) => {
      const { fields } = assessments.get(record.id);
      return fields.ammonia === 'danger' || fields.nitrite === 'danger';
    }).length;
    const ammoniaWarningSamples = waterRecords.filter((record) => {
      const { fields } = assessments.get(record.id);
      return fields.ammonia === 'warn' || fields.ammonia === 'danger';
    }).length;
    const bothDangerSamples = waterRecords.filter((record) => {
      const { fields } = assessments.get(record.id);
      return fields.ammonia === 'danger' && fields.nitrite === 'danger';
    }).length;
    const latestWater = waterRecords.length ? waterRecords[waterRecords.length - 1] : null;
    const waterStart = waterRecords[0]?.date ?? null;
    const waterEnd = latestWater?.date ?? null;
    const stats = {};
    for (const metric of WATER_METRICS) stats[metric] = metricStats(waterRecords, metric);
    for (const record of waterRecords) {
      if (isNum(record.hardness)) waterHardnessValues.push(record.hardness);
    }

    const feedAfterLastWater = waterEnd
      ? feedRecords.filter((record) => record.totalJin > 0 && compareDate(record.date, waterEnd) > 0)
      : [];
    const feedAfterLastWaterJin = round(sum(feedAfterLastWater.map((record) => record.totalJin)), 2);
    const monitoringGapDays = feedEnd && waterEnd ? Math.max(0, dayDiff(feedEnd, waterEnd) ?? 0) : null;

    const fcr =
      isNum(pond.outputJin) && pond.outputJin > 0 && isNum(pond.feedUsedJin) && pond.feedUsedJin > 0
        ? pond.feedUsedJin / pond.outputJin
        : null;

    const feedByDate = new Map();
    for (const record of feedRecords) {
      feedByDate.set(record.date, (feedByDate.get(record.date) || 0) + (isNum(record.totalJin) ? record.totalJin : 0));
    }
    const waterDaily = new Map();
    for (const record of waterRecords) {
      const entry = waterDaily.get(record.date) || { ammonia: [], nitrite: [] };
      if (isNum(record.ammonia)) entry.ammonia.push(record.ammonia);
      if (isNum(record.nitrite)) entry.nitrite.push(record.nitrite);
      waterDaily.set(record.date, entry);
    }
    const pairsFor = (metric, lag) => {
      const pairs = [];
      for (const [date, entry] of waterDaily.entries()) {
        const values = entry[metric];
        if (!values.length) continue;
        const feedDate = lag === 0 ? date : shiftDate(date, -lag);
        if (!feedDate || !feedByDate.has(feedDate)) continue;
        pairs.push([mean(values), feedByDate.get(feedDate)]);
      }
      return pairs;
    };
    const corr = (pairs) => {
      const r = pearson(pairs);
      return r === null ? { r: null, n: pairs.length } : { r, n: pairs.length };
    };
    const correlations = {
      ammoniaSameDay: corr(pairsFor('ammonia', 0)),
      nitriteSameDay: corr(pairsFor('nitrite', 0)),
      ammoniaLag3: corr(pairsFor('ammonia', 3)),
      nitriteLag3: corr(pairsFor('nitrite', 3)),
    };

    const result = {
      id: pond.id,
      name: pond.name,
      areaMu: pond.areaMu ?? null,
      stockingDate: pond.stockingDate ?? null,
      cultureMode: pond.cultureMode ?? null,
      stockingDensity: pond.stockingDensity ?? null,
      harvestDate: pond.harvestDate ?? null,
      whiteDensity: pond.whiteDensity ?? null,
      macroDensity: pond.macroDensity ?? null,
      whiteOutputJin: pond.whiteOutputJin ?? null,
      whiteFeedUsedJin: pond.whiteFeedUsedJin ?? null,
      macroOutputJin: pond.macroOutputJin ?? null,
      macroFeedUsedJin: pond.macroFeedUsedJin ?? null,
      whiteShrimpWan: pond.whiteShrimpWan ?? null,
      macroShrimpWan: pond.macroShrimpWan ?? null,
      harvestWhiteDate: pond.harvestWhiteDate ?? null,
      harvestMacroDate: pond.harvestMacroDate ?? null,
      outputJin: pond.outputJin ?? null,
      feedUsedJin: pond.feedUsedJin ?? null,
      activeCycle: pond.activeCycle
        ? { id: pond.activeCycle.id, year: pond.activeCycle.year, season: pond.activeCycle.season }
        : null,
      archivedCycleCount: Array.isArray(pond.archivedCycles) ? pond.archivedCycles.length : 0,
      stocking: round(stocking, 2),
      densityPerMu: round(densityPerMu, 2),
      cultureDays,
      feed: {
        recordCount: feedRecords.length,
        positiveDays,
        totalJin: totalFeed,
        start: feedStart,
        end: feedEnd,
        peakJin: round(peakJin, 2),
        peakDate,
        avgDailyJin: round(avgDaily, 2),
        peakIntensity: round(peakIntensity, 2),
        feedPerWan: round(feedPerWan, 1),
        feedPerMu: round(feedPerMu, 1),
        firstRecordDate: feedRecords[0]?.date ?? null,
        lastRecordDate: feedRecords[feedRecords.length - 1]?.date ?? null,
      },
      water: {
        count: waterRecords.length,
        start: waterStart,
        end: waterEnd,
        latestDate: latestWater?.date ?? null,
        latestTime: latestWater?.time ?? null,
        latestLevel: latestWater ? assessments.get(latestWater.id).level : null,
        dangerSamples: dangerRecords.length,
        watchSamples: watchRecords.length,
        nitrogenDangerSamples,
        ammoniaWarningSamples,
        bothDangerSamples,
        lastDangerDate: dangerRecords.length ? dangerRecords[dangerRecords.length - 1].date : null,
        stats,
      },
      monitoringGapDays,
      feedAfterLastWaterDays: feedAfterLastWater.length,
      feedAfterLastWaterJin,
      fcr: round(fcr, 2),
      correlations,
      _feedRecords: feedRecords,
      _waterRecords: waterRecords,
    };
    return result;
  });

  // Internal record lists are needed to build findings; strip them from API output.
  const publicPonds = pondAnalyses.map(({ _feedRecords, _waterRecords, ...rest }) => rest);

  const totalAreaMu = round(sum(publicPonds.map((pond) => pond.areaMu)), 2) ?? 0;
  const totalStockingWan = round(sum(publicPonds.map((pond) => pond.stocking)), 2) ?? 0;
  const totalWhiteWan = round(
    sum(publicPonds.map((pond) => (isNum(pond.whiteShrimpWan) ? pond.whiteShrimpWan : 0))),
    2,
  );
  const totalMacroWan = round(
    sum(publicPonds.map((pond) => (isNum(pond.macroShrimpWan) ? pond.macroShrimpWan : 0))),
    2,
  );
  const totalOtherWan = round(Math.max(0, (totalStockingWan ?? 0) - (totalWhiteWan ?? 0) - (totalMacroWan ?? 0)), 2);
  const totalFeedJin = round(sum(publicPonds.map((pond) => pond.feed.totalJin)), 2) ?? 0;
  const totalFeedPositiveDays = sum(publicPonds.map((pond) => pond.feed.positiveDays));
  const waterSampleCount = waterAll.length;
  const dangerWaterCount = [...assessments.values()].filter((item) => item.level === 'danger').length;
  const watchWaterCount = [...assessments.values()].filter((item) => item.level === 'warn').length;
  const allDates = [
    ...feedAll.map((record) => record.date),
    ...waterAll.map((record) => record.date),
  ]
    .filter(Boolean)
    .sort();
  const dateStart = allDates[0] ?? null;
  const dateEnd = allDates[allDates.length - 1] ?? null;
  const feedDates = feedAll.map((record) => record.date).filter(Boolean).sort();
  const waterDates = waterAll.map((record) => record.date).filter(Boolean).sort();
  const spanDays = dateStart && dateEnd ? (dayDiff(dateEnd, dateStart) ?? 0) + 1 : 0;

  const analysis = {
    locale,
    summary: {
      pondCount: publicPonds.length,
      totalAreaMu,
      totalStockingWan,
      totalWhiteWan,
      totalMacroWan,
      totalOtherWan,
      totalFeedJin,
      totalFeedPositiveDays,
      totalFeedRecords: feedAll.length,
      avgDailyFeedJin: totalFeedPositiveDays > 0 ? round(totalFeedJin / totalFeedPositiveDays, 2) : 0,
      waterSampleCount,
      dangerWaterCount,
      watchWaterCount,
      dateStart,
      dateEnd,
      spanDays,
      feedDateStart: feedDates[0] ?? null,
      feedDateEnd: feedDates[feedDates.length - 1] ?? null,
      waterDateStart: waterDates[0] ?? null,
      waterDateEnd: waterDates[waterDates.length - 1] ?? null,
      stockingDensityPerMu: totalAreaMu > 0 ? round(totalStockingWan / totalAreaMu, 2) : null,
      fcrPondCount: publicPonds.filter((pond) => pond.fcr !== null).length,
      harvestMissingCount: publicPonds.filter(
        (pond) => pond.feed.positiveDays > 0 && (pond.outputJin === null || pond.feedUsedJin === null),
      ).length,
      source: workspace?.source || null,
    },
    ponds: publicPonds,
    waterAssessments,
    thresholds: WATER_THRESHOLDS,
    waterHardnessValues,
    _locale: locale,
    _assessments: assessments,
  };
  // Findings need the per-pond record lists, which are private to this module.
  analysis.insights = buildInsights(
    { ...analysis, ponds: pondAnalyses, _assessments: assessments, _locale: locale },
    workspace,
  );
  // Remove private fields before the object leaves the module.
  delete analysis._assessments;
  delete analysis._locale;
  delete analysis.waterHardnessValues;
  return analysis;
}
