'use client';
import { useState, useRef, useCallback, memo } from 'react';
import { format, subDays } from 'date-fns';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useGenerateReport }    from '@/hooks/useReports';
import type {
  FullReport, AIRecommendation, Anomaly,
  InventoryItemSummary, SupplierMetrics,
} from '@/lib/reportTypes';

// â”€â”€ Formatters â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const cur = (v: number, symbol = '\u20B9') =>
  `${symbol}${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fmt2 = (v: number) => v.toFixed(2);

// â”€â”€ Styling maps â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const SEV_ROW: Record<string, string> = {
  critical: 'border-l-4 border-l-rose-500 bg-rose-50/60',
  high:     'border-l-4 border-l-orange-500 bg-orange-50/60',
  medium:   'border-l-4 border-l-amber-400 bg-amber-50/60',
  low:      'border-l-4 border-l-blue-400 bg-blue-50/40',
};
const SEV_BADGE: Record<string, string> = {
  critical: 'bg-rose-100 text-rose-700 ring-1 ring-rose-200/80',
  high:     'bg-orange-100 text-orange-700 ring-1 ring-orange-200/80',
  medium:   'bg-amber-100 text-amber-700 ring-1 ring-amber-200/80',
  low:      'bg-blue-100 text-blue-700 ring-1 ring-blue-200/80',
};
const PRI_BADGE: Record<string, string> = {
  high:   'bg-rose-100 text-rose-700 ring-1 ring-rose-200/80',
  medium: 'bg-amber-100 text-amber-700 ring-1 ring-amber-200/80',
  low:    'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200/80',
};
const CAT_BADGE: Record<string, string> = {
  revenue:    'bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200/80',
  inventory:  'bg-orange-100 text-orange-700 ring-1 ring-orange-200/80',
  staffing:   'bg-violet-100 text-violet-700 ring-1 ring-violet-200/80',
  operations: 'bg-teal-100 text-teal-700 ring-1 ring-teal-200/80',
  risk:       'bg-rose-100 text-rose-700 ring-1 ring-rose-200/80',
  supplier:   'bg-sky-100 text-sky-700 ring-1 ring-sky-200/80',
};

// â”€â”€ Primitives â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function TrendBadge({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return <span className="text-slate-400 text-xs">-</span>;
  const isGood = invert ? value <= 0 : value >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
      isGood ? 'text-emerald-600' : 'text-rose-500'
    }`}>
      {isGood ? (
        <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor">
          <path d="M6 2l4 5H2l4-5z"/>
        </svg>
      ) : (
        <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor">
          <path d="M6 10L2 5h8l-4 5z"/>
        </svg>
      )}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function Badge({ label, cls }: { label: string; cls: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${cls}`}>
      {label}
    </span>
  );
}

function AreaSparkline({ values, color = '#6366f1', height = 40 }: {
  values: number[]; color?: string; height?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 0.01);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const w = 200; const h = height; const pad = 2;
  const pts = values.map((v, i) => [
    pad + (i / (values.length - 1)) * (w - pad * 2),
    h - pad - ((v - min) / range) * (h - pad * 2),
  ] as [number, number]);
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0]} ${h} L${pts[0][0]} ${h} Z`;
  const gid  = `g${color.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28"/>
          <stop offset="100%" stopColor={color} stopOpacity="0.02"/>
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`}/>
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
  );
}

function GradientBar({ value, max, from: f = '#6366f1', to: t = '#a5b4fc' }: {
  value: number; max: number; from?: string; to?: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
      <div className="h-full rounded-full transition-all duration-500"
        style={{ width: `${pct}%`, background: `linear-gradient(90deg,${f},${t})` }} />
    </div>
  );
}

function HealthArc({ score, size = 88 }: { score: number; size?: number }) {
  const r = size * 0.38;
  const cx = size / 2;
  const cy = size * 0.56;
  const circumference = Math.PI * r;
  const filled = (Math.min(score, 100) / 100) * circumference;
  const color = score >= 75 ? '#10b981' : score >= 50 ? '#f59e0b' : '#ef4444';
  return (
    <svg width={size} height={size * 0.65} viewBox={`0 0 ${size} ${size * 0.65}`}>
      <path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round"/>
      <path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference}`}
        style={{ transition: 'stroke-dasharray 1s ease' }}/>
      <text x={cx} y={cy - 3} textAnchor="middle"
        style={{ fontSize: size * 0.22, fontWeight: 700, fill: color, fontFamily: 'inherit' }}>
        {score}
      </text>
      <text x={cx} y={cy + 11} textAnchor="middle"
        style={{ fontSize: size * 0.13, fill: '#94a3b8', fontFamily: 'inherit' }}>
        /100
      </text>
    </svg>
  );
}

// â”€â”€ Premium StatCard â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function StatCard({
  label, value, trend, sub, valueColor = 'text-slate-800', sparkValues, sparkColor = '#94a3b8',
}: {
  label: string; value: string; trend?: React.ReactNode; sub?: React.ReactNode;
  valueColor?: string; sparkValues?: number[]; sparkColor?: string;
}) {
  return (
    <div className="relative rounded-xl bg-white border border-slate-200/70 p-4 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden">
      {sparkValues && sparkValues.length > 1 && (
        <div className="absolute inset-x-0 bottom-0 h-10 pointer-events-none opacity-70">
          <AreaSparkline values={sparkValues} color={sparkColor} height={40}/>
        </div>
      )}
      <div className="relative z-10">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">{label}</p>
        <div className="flex items-baseline justify-between mt-2 gap-2">
          <p className={`text-xl font-bold tabular-nums tracking-tight ${valueColor}`}>{value}</p>
          {trend && <div className="shrink-0">{trend}</div>}
        </div>
        {sub && <div className="mt-1">{sub}</div>}
      </div>
    </div>
  );
}

// â”€â”€ Premium Section wrapper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function Section({
  title, iconEl, id, open, onToggle, children, badge,
}: {
  title: string; iconEl: React.ReactNode; id: string;
  open: boolean; onToggle: (id: string) => void;
  children: React.ReactNode; badge?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200/70 bg-white shadow-sm overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50/80 transition-colors"
        onClick={() => onToggle(id)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0 w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
            {iconEl}
          </div>
          <span className="font-semibold text-slate-800 text-sm truncate">{title}</span>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        <svg className={`shrink-0 w-4 h-4 text-slate-400 transition-transform duration-200 ml-2 ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd"/>
        </svg>
      </button>
      {open && <div className="border-t border-slate-100 px-5 py-5 space-y-5">{children}</div>}
    </div>
  );
}

// â”€â”€ Skeleton loader â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function Skeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="rounded-xl border border-slate-200/70 bg-white p-5 space-y-4">
        <div className="grid grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-xl bg-slate-100 h-20"/>
          ))}
        </div>
        <div className="h-10 bg-slate-100 rounded-lg w-3/4"/>
        <div className="grid grid-cols-3 gap-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="rounded-lg bg-slate-100 h-14"/>
          ))}
        </div>
      </div>
      {[...Array(3)].map((_, i) => (
        <div key={i} className="rounded-xl border border-slate-200/70 bg-white h-14"/>
      ))}
    </div>
  );
}

// â”€â”€ Section icon SVGs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const Icons = {
  exec:      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  revenue:   <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>,
  orders:    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>,
  inventory: <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>,
  supplier:  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>,
  kitchen:   <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 2a9 9 0 110 18A9 9 0 0112 2z"/><path d="M12 6v6l4 2"/></svg>,
  staff:     <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>,
  financial: <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>,
  closing:   <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>,
  risk:      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  forecast:  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  ai:        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 2a4 4 0 014 4 4 4 0 01-4 4 4 4 0 01-4-4 4 4 0 014-4M6 20v-2a4 4 0 014-4h4a4 4 0 014 4v2"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>,
};

// â”€â”€ Section components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const ExecSummarySection = memo(function ExecSummarySection({
  s,
}: { s: FullReport['sections']['executiveSummary'] }) {
  const score = s.operationalHealthScore;
  return (
    <div className="space-y-4">
      {/* KPI grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Revenue" value={cur(s.totalRevenue)}
          trend={<TrendBadge value={s.periodVsPrior.revenuePct}/>}
          valueColor="text-emerald-600"
          sparkValues={[0, s.totalRevenue * 0.6, s.totalRevenue * 0.8, s.totalRevenue * 0.7, s.totalRevenue]}
          sparkColor="#10b981"/>
        <StatCard label="Est. Profit" value={cur(s.estimatedProfit)}
          sub={<span className="text-xs text-slate-400 tabular-nums">{fmt2(s.profitMarginPct)}% margin</span>}
          valueColor={s.estimatedProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}/>
        <StatCard label="Total Orders" value={s.totalOrders.toLocaleString()}
          trend={<TrendBadge value={s.periodVsPrior.ordersPct}/>}/>
        <div className="rounded-xl bg-white border border-slate-200/70 p-4 shadow-sm flex flex-col items-center justify-center">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Health Score</p>
          <HealthArc score={score}/>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Avg Order Value" value={cur(s.avgOrderValue)}/>
        <StatCard label="Inventory Cost"  value={cur(s.inventoryCost)}/>
        <StatCard label="Salary Cost"     value={cur(s.salaryCost)}/>
        <StatCard label="Total Wastage"
          value={`${fmt2(s.totalWastageQty)} units`}
          trend={<TrendBadge value={s.periodVsPrior.wastagePct} invert/>}
          valueColor={s.totalWastageQty > 0 ? 'text-orange-500' : 'text-slate-800'}/>
      </div>

      {/* Highlights row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Top Revenue Item',     value: s.topRevenueItem,       color: 'text-slate-800' },
          { label: 'Top Category',         value: s.topSellingCategory,   color: 'text-slate-800' },
          { label: 'Highest Wastage Item', value: s.highestWastageItem,   color: 'text-orange-600' },
        ].map(c => (
          <div key={c.label} className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{c.label}</p>
            <p className={`mt-1 font-semibold text-sm ${c.color}`}>{c.value || 'Not available'}</p>
          </div>
        ))}
      </div>
    </div>
  );
});

const RevenueSection = memo(function RevenueSection({
  s,
}: { s: FullReport['sections']['revenueAnalytics'] }) {
  const maxCat = Math.max(...s.revenueByCategory.map(c => c.revenue), 1);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Revenue"   value={cur(s.totalRevenue)}     valueColor="text-emerald-600"
          sparkValues={s.sparkline} sparkColor="#10b981"/>
        <StatCard label="Paid Orders"     value={s.totalPaidOrders.toLocaleString()}/>
        <StatCard label="Avg Order Value" value={cur(s.avgOrderValue)}/>
        <StatCard label="Refunds"         value={cur(s.refundTotal)}
          sub={<span className="text-xs text-slate-400">{s.refundCount} refunds</span>}
          valueColor={s.refundTotal > 0 ? 'text-rose-500' : 'text-slate-800'}/>
      </div>

      {s.sparkline.length > 1 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 pt-3 pb-2">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Daily Revenue Trend</p>
          <div className="h-16">
            <AreaSparkline values={s.sparkline} color="#10b981" height={64}/>
          </div>
        </div>
      )}

      {s.revenueByCategory.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Revenue by Category</p>
          <div className="space-y-2.5">
            {s.revenueByCategory.map(c => (
              <div key={c.category}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700">{c.category}</span>
                  <span className="text-slate-500 tabular-nums">{cur(c.revenue)} <span className="text-slate-400">({fmt2(c.sharePct)}%)</span></span>
                </div>
                <GradientBar value={c.revenue} max={maxCat} from="#6366f1" to="#a5b4fc"/>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.topItems.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Top Items by Revenue</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200/60">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/60">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-500 uppercase tracking-wider">Item</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-slate-500 uppercase tracking-wider">Revenue</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                </tr>
              </thead>
              <tbody>
                {s.topItems.slice(0, 10).map((i, idx) => (
                  <tr key={i.name} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/80 transition-colors ${idx % 2 === 0 ? '' : 'bg-slate-50/30'}`}>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{i.name}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">{cur(i.revenue)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">{i.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {s.revenueByHour.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Revenue by Hour</p>
          <div className="flex gap-px items-end h-14">
            {Array.from({ length: 24 }, (_, h) => {
              const row = s.revenueByHour.find(r => r.hour === h);
              const val = row?.revenue ?? 0;
              const max = Math.max(...s.revenueByHour.map(r => r.revenue), 1);
              const pct = Math.round((val / max) * 100);
              const isActive = pct > 0;
              return (
                <div key={h} className="flex-1 flex flex-col items-center justify-end gap-0.5 group relative h-full">
                  <div className="w-full rounded-t-sm transition-all duration-300"
                    style={{
                      height: `${pct}%`,
                      background: isActive
                        ? `linear-gradient(180deg, #6366f1 0%, #818cf8 100%)`
                        : '#e2e8f0',
                      minHeight: isActive ? '2px' : '0',
                    }}/>
                  {isActive && (
                    <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-900 text-white text-xs rounded-lg px-2 py-1 whitespace-nowrap z-20 shadow-lg">
                      {h}:00 - {cur(val)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-xs text-slate-400 mt-1 px-0.5">
            <span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span>
          </div>
        </div>
      )}
    </div>
  );
});

const OrderSection = memo(function OrderSection({
  s,
}: { s: FullReport['sections']['orderAnalytics'] }) {
  const maxDoW = Math.max(...s.ordersByDow.map(d => d.count), 1);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Orders"   value={s.totalOrders.toLocaleString()}/>
        <StatCard label="Cancellation Rate" value={`${fmt2(s.cancellationRatePct)}%`}
          valueColor={s.cancellationRatePct > 20 ? 'text-rose-600' : s.cancellationRatePct > 10 ? 'text-amber-600' : 'text-slate-800'}/>
        <StatCard label="Peak Hour"      value={`${s.peakHour}:00`}/>
        <StatCard label="Peak Day"       value={s.peakDay}/>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          { title: 'Orders by Status',   data: s.byStatus },
          { title: 'Payment Status',     data: s.byPaymentStatus },
        ].map(panel => (
          <div key={panel.title} className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">{panel.title}</p>
            <div className="space-y-1.5">
              {Object.entries(panel.data).map(([status, cnt]) => (
                <div key={status} className="flex justify-between items-center text-xs">
                  <span className="capitalize text-slate-600">{status.replace(/_/g, ' ')}</span>
                  <span className="font-bold text-slate-800 tabular-nums">{(cnt as number).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {s.ordersByDow.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Orders by Day of Week</p>
          <div className="space-y-2">
            {s.ordersByDow.map(d => (
              <div key={d.dow} className="flex items-center gap-3 text-xs">
                <span className="w-8 text-slate-500 font-medium">{d.label}</span>
                <div className="flex-1">
                  <GradientBar value={d.count} max={maxDoW} from="#8b5cf6" to="#c4b5fd"/>
                </div>
                <span className="w-8 text-right font-bold text-slate-700 tabular-nums">{d.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.tableUtilization.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Table Utilization</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200/60">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/60">
                <tr>
                  {['Table', 'Orders', 'Revenue', 'Share'].map(h => (
                    <th key={h} className={`px-3 py-2.5 font-semibold text-slate-500 uppercase tracking-wider ${h === 'Table' ? 'text-left' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.tableUtilization.slice(0, 15).map((t, idx) => {
                  const maxRev = Math.max(...s.tableUtilization.map(x => x.revenue), 1);
                  return (
                    <tr key={t.tableNumber} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/80 ${idx % 2 ? 'bg-slate-50/30' : ''}`}>
                      <td className="px-3 py-2.5 font-semibold text-slate-700">T{t.tableNumber}</td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">{t.orderCount}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">{cur(t.revenue)}</td>
                      <td className="px-3 py-2.5 text-right w-24">
                        <GradientBar value={t.revenue} max={maxRev} from="#10b981" to="#6ee7b7"/>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
});

const InventorySection = memo(function InventorySection({
  s,
}: { s: FullReport['sections']['inventoryAnalytics'] }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Purchase Cost" value={cur(s.totalPurchaseCost)}/>
        <StatCard label="Total Wastage" value={`${fmt2(s.totalWastageQty)} units`}
          valueColor={s.totalWastageQty > 0 ? 'text-orange-500' : 'text-slate-800'}/>
        <StatCard label="Avg Yield"     value={`${fmt2(s.avgYieldPct)}%`}
          valueColor={s.avgYieldPct < 70 ? 'text-rose-600' : 'text-emerald-600'}/>
        <StatCard label="Wastage Rate"  value={`${fmt2(s.overallWastageRatePct)}%`}
          valueColor={s.overallWastageRatePct > 20 ? 'text-rose-600' : 'text-slate-800'}/>
      </div>

      {s.lowStockItems.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-3">
          <div className="flex items-center gap-2 mb-3">
            <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <p className="text-xs font-bold text-rose-700 uppercase tracking-wider">Low Stock - {s.lowStockItems.length} Items</p>
          </div>
          <div className="space-y-1.5">
            {s.lowStockItems.map(i => (
              <div key={i.itemId} className="flex justify-between items-center text-xs">
                <span className="font-medium text-rose-800">{i.name} <span className="text-rose-600 font-normal">({i.unit})</span></span>
                <div className="flex items-center gap-2">
                  <span className="text-rose-600 tabular-nums">{fmt2(i.currentStock)} left</span>
                  <span className="bg-rose-200 text-rose-800 rounded-full px-2 py-0.5 font-bold">{i.daysUntilEmpty}d</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.wastageByReason.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Wastage by Reason</p>
          <div className="flex flex-wrap gap-2">
            {s.wastageByReason.map(r => (
              <div key={r.label} className="rounded-lg bg-orange-50 border border-orange-200/80 px-3 py-1.5 text-xs">
                <span className="font-semibold text-orange-700">{r.label}</span>
                <span className="text-orange-500 ml-1.5 tabular-nums">{fmt2(r.value)} units</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.items.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Inventory Items</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200/60">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/60">
                <tr>
                  {['Item', 'Purchased', 'Cost', 'Wastage', 'Yield%', 'Stock'].map((h, i) => (
                    <th key={h} className={`px-3 py-2.5 font-semibold text-slate-500 uppercase tracking-wider ${i === 0 ? 'text-left' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.items.slice(0, 20).map((i: InventoryItemSummary, idx) => (
                  <tr key={i.itemId} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/80 ${idx % 2 ? 'bg-slate-50/30' : ''}`}>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{i.itemName}</td>
                    <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">{fmt2(i.totalPurchased)} {i.unit}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-700 tabular-nums">{cur(i.totalPurchaseCost)}</td>
                    <td className="px-3 py-2.5 text-right text-orange-500 tabular-nums">{fmt2(i.totalWastage)}</td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${i.avgYieldPct < 70 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {fmt2(i.avgYieldPct)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">{fmt2(i.currentStock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
});

const SupplierSection = memo(function SupplierSection({
  s,
}: { s: FullReport['sections']['supplierAnalytics'] }) {
  if (s.suppliers.length === 0)
    return <p className="text-sm text-slate-400 py-4 text-center">No supplier data for this period.</p>;
  const maxCost = Math.max(...s.suppliers.map(x => x.totalCost), 1);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Top by Volume',       value: s.topByVolume,            color: 'text-slate-800' },
          { label: 'Most Efficient',      value: s.mostEfficientByYield,   color: 'text-emerald-600' },
          { label: 'Highest Wastage',     value: s.highestWastageSupplier, color: 'text-rose-600' },
        ].map(c => (
          <div key={c.label} className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{c.label}</p>
            <p className={`mt-1 font-bold text-sm ${c.color}`}>{c.value || 'Not available'}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2.5">
        {s.suppliers.map((sup: SupplierMetrics) => (
          <div key={sup.supplierName} className="rounded-xl bg-white border border-slate-200/60 px-4 py-3 hover:shadow-sm transition-shadow">
            <div className="flex justify-between items-start gap-3 mb-2">
              <p className="font-semibold text-slate-800 text-sm">{sup.supplierName}</p>
              <div className="flex gap-2 text-xs shrink-0">
                <span className={`font-bold tabular-nums ${sup.yieldPct < 70 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {fmt2(sup.yieldPct)}% yield
                </span>
                <span className="text-slate-400">|</span>
                <span className="text-slate-600 tabular-nums">{sup.batchCount} batches</span>
              </div>
            </div>
            <GradientBar value={sup.totalCost} max={maxCost} from="#6366f1" to="#a5b4fc"/>
            <div className="flex justify-between text-xs text-slate-400 mt-1">
              <span>Cost: <span className="text-slate-600 font-semibold tabular-nums">{cur(sup.totalCost)}</span></span>
              <span className={sup.wastagePct > 20 ? 'text-rose-600 font-semibold' : 'text-slate-400'}>
                {fmt2(sup.wastagePct)}% wastage
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

const KitchenSection = memo(function KitchenSection({
  s,
}: { s: FullReport['sections']['kitchenAnalytics'] }) {
  const maxRuns = Math.max(...s.byStaff.map(k => k.runCount), 1);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Runs"      value={s.totalRuns.toLocaleString()}/>
        <StatCard label="Avg Yield"       value={`${fmt2(s.avgYieldOverall)}%`}
          valueColor={s.avgYieldOverall < 70 ? 'text-rose-600' : 'text-emerald-600'}/>
        <StatCard label="Spoilage Events" value={s.spoilageEventCount.toLocaleString()}
          valueColor={s.spoilageEventCount > 0 ? 'text-orange-500' : 'text-slate-800'}/>
        <StatCard label="Processing Loss" value={s.processingLossCount.toLocaleString()}
          valueColor={s.processingLossCount > 0 ? 'text-amber-600' : 'text-slate-800'}/>
      </div>

      {s.byStaff.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Staff Performance</p>
          <div className="space-y-2.5">
            {s.byStaff.map((k, rank) => (
              <div key={k.staffId} className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-2.5 hover:shadow-sm transition-shadow">
                <span className="w-5 text-xs font-bold text-slate-400 shrink-0">#{rank + 1}</span>
                <span className="font-mono text-xs text-slate-500 shrink-0">ID {k.staffId.slice(0, 8)}</span>
                <div className="flex-1 min-w-0">
                  <GradientBar value={k.runCount} max={maxRuns} from="#8b5cf6" to="#c4b5fd"/>
                </div>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">{k.runCount} runs</span>
                <span className={`text-xs font-bold tabular-nums shrink-0 ${k.avgYield < 70 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {fmt2(k.avgYield)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

const StaffSection = memo(function StaffSection({
  s,
}: { s: FullReport['sections']['staffAnalytics'] }) {
  const maxRevStaff = Math.max(...s.waiterPerformance.map(w => w.revenue), 1);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard label="Active Staff"    value={s.totalActiveStaff.toLocaleString()}/>
        <StatCard label="Salary Paid"     value={cur(s.salaryCost)} valueColor="text-slate-800"/>
        <StatCard label="Pending Salary"  value={cur(s.pendingSalaryTotal)}
          valueColor={s.overdueCount > 0 ? 'text-rose-600' : 'text-slate-800'}
          sub={s.overdueCount > 0
            ? <span className="text-xs font-semibold text-rose-600">{s.overdueCount} overdue</span>
            : undefined}/>
        <StatCard label="Bonuses Paid"    value={cur(s.bonusesTotal)} valueColor="text-emerald-600"/>
        <StatCard label="Deductions"      value={cur(s.deductionsTotal)} valueColor="text-rose-500"/>
        <StatCard label="Overdue Records" value={s.overdueCount.toLocaleString()}
          valueColor={s.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-600'}/>
      </div>

      {s.salaryByRole.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Salary by Role</p>
          <div className="space-y-2">
            {s.salaryByRole.map(r => {
              const maxSalary = Math.max(...s.salaryByRole.map(x => x.total), 1);
              return (
                <div key={r.role}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="capitalize font-medium text-slate-700">{r.role} <span className="text-slate-400">({r.count})</span></span>
                    <span className="font-bold text-slate-800 tabular-nums">{cur(r.total)}</span>
                  </div>
                  <GradientBar value={r.total} max={maxSalary} from="#f59e0b" to="#fcd34d"/>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {s.waiterPerformance.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Waiter Leaderboard</p>
          <div className="space-y-2">
            {s.waiterPerformance.slice(0, 10).map((w, rank) => (
              <div key={w.staffId} className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 hover:shadow-sm transition-all ${
                rank === 0 ? 'bg-amber-50 border-amber-200/80' :
                rank === 1 ? 'bg-slate-50 border-slate-200/60' :
                rank === 2 ? 'bg-orange-50/50 border-orange-200/60' :
                'bg-white border-slate-200/60'
              }`}>
                <span className={`w-5 text-xs font-black shrink-0 ${
                  rank === 0 ? 'text-amber-500' : rank === 1 ? 'text-slate-400' : rank === 2 ? 'text-orange-400' : 'text-slate-300'
                }`}>#{rank + 1}</span>
                <span className="text-xs text-slate-600 shrink-0">{w.staffName}</span>
                <div className="flex-1 min-w-0">
                  <GradientBar value={w.revenue} max={maxRevStaff} from="#10b981" to="#6ee7b7"/>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold text-emerald-600 tabular-nums">{cur(w.revenue)}</p>
                  <p className="text-xs text-slate-400 tabular-nums">{w.ordersCreated} orders</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

const FinancialSection = memo(function FinancialSection({
  s,
}: { s: FullReport['sections']['financialHealthAnalytics'] }) {
  const maxFlow = Math.max(...s.dailyCashFlow.map(d => Math.max(d.inflow, d.outflow)), 1);
  const netPositive = s.netCashPosition >= 0;
  return (
    <div className="space-y-5">
      {/* Financial health banner */}
      <div className={`rounded-xl border px-5 py-4 flex flex-wrap gap-4 items-center ${
        netPositive ? 'bg-emerald-50/60 border-emerald-200' : 'bg-rose-50/60 border-rose-200'
      }`}>
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Net Cash Position</p>
          <p className={`text-3xl font-black tabular-nums tracking-tight mt-0.5 ${netPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
            {cur(s.netCashPosition)}
          </p>
        </div>
        <div className="h-10 w-px bg-slate-200 hidden sm:block"/>
        <div className="flex gap-5">
          <div>
            <p className="text-xs text-slate-500">Total Inflow</p>
            <p className="font-bold text-emerald-600 tabular-nums">{cur(s.totalInflow)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Outflow</p>
            <p className="font-bold text-rose-600 tabular-nums">{cur(s.totalOutflow)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Expense Ratio</p>
            <p className={`font-bold tabular-nums ${s.operatingExpenseRatio > 80 ? 'text-rose-600' : 'text-slate-700'}`}>
              {fmt2(s.operatingExpenseRatio)}%
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Inventory Expense" value={cur(s.inventoryExpense)}/>
        <StatCard label="Salary Expense"    value={cur(s.salaryExpense)}/>
      </div>

      {s.byLedgerType.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Ledger Breakdown</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200/60">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/60">
                <tr>
                  {['Type', 'Direction', 'Count', 'Total'].map((h, i) => (
                    <th key={h} className={`px-3 py-2.5 font-semibold text-slate-500 uppercase tracking-wider ${i === 0 ? 'text-left' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.byLedgerType.map((r, idx) => (
                  <tr key={`${r.type}-${r.direction}`} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/80 ${idx % 2 ? 'bg-slate-50/30' : ''}`}>
                    <td className="px-3 py-2.5 text-slate-600 capitalize">{r.type.replace(/_/g, ' ').toLowerCase()}</td>
                    <td className={`px-3 py-2.5 text-right font-bold ${r.direction === 'IN' ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {r.direction === 'IN' ? 'IN' : 'OUT'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">{r.count}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-800 tabular-nums">{cur(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {s.dailyCashFlow.length > 1 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Daily Cash Flow</p>
          <div className="flex gap-0.5 items-end h-20">
            {s.dailyCashFlow.map(d => (
              <div key={d.date} className="flex-1 flex flex-col gap-0 items-center group relative h-full justify-end">
                <div className="w-full flex gap-px items-end">
                  <div className="flex-1 rounded-t-sm transition-all"
                    style={{ height: `${Math.round((d.inflow / maxFlow) * 76)}px`, background: 'linear-gradient(180deg,#10b981,#6ee7b7)' }}/>
                  <div className="flex-1 rounded-t-sm transition-all"
                    style={{ height: `${Math.round((d.outflow / maxFlow) * 76)}px`, background: 'linear-gradient(180deg,#f43f5e,#fda4af)' }}/>
                </div>
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-900 text-white text-xs rounded-lg px-2.5 py-1.5 whitespace-nowrap z-20 shadow-lg">
                  <p className="font-semibold">{d.date}</p>
                  <p className="text-emerald-400">In: {cur(d.inflow)}</p>
                  <p className="text-rose-400">Out: {cur(d.outflow)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-4 text-xs text-slate-400 mt-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'linear-gradient(#10b981,#6ee7b7)' }}/>Inflow
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: 'linear-gradient(#f43f5e,#fda4af)' }}/>Outflow
            </span>
          </div>
        </div>
      )}
    </div>
  );
});

const ClosingSection = memo(function ClosingSection({
  s,
}: { s: FullReport['sections']['closingAnalytics'] }) {
  const varBad = s.avgCashVariancePct > 5;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard label="Sessions"           value={s.totalSessions.toLocaleString()}/>
        <StatCard label="Avg Cash Variance"  value={`${fmt2(s.avgCashVariancePct)}%`}
          valueColor={varBad ? 'text-rose-600' : 'text-emerald-600'}/>
        <StatCard label="Max Cash Variance"  value={`${fmt2(s.maxCashVariancePct)}%`}/>
        <StatCard label=">5% Var Sessions"  value={s.sessionsAbove5PctVar.toLocaleString()}
          valueColor={s.sessionsAbove5PctVar > 0 ? 'text-amber-600' : 'text-emerald-600'}/>
        <StatCard label="Inventory Loss"     value={`${fmt2(s.totalInventoryLoss)} units`}/>
        <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Most Problematic Item</p>
          <p className="mt-1.5 font-bold text-orange-500 text-sm">{s.mostProblematicItem || 'Not available'}</p>
        </div>
      </div>

      {s.inventoryVarianceSummary.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Inventory Variance by Item</p>
          <div className="overflow-x-auto rounded-xl border border-slate-200/60">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/60">
                <tr>
                  {['Item', 'Avg Var%', 'Total Var', 'Occurrences'].map((h, i) => (
                    <th key={h} className={`px-3 py-2.5 font-semibold text-slate-500 uppercase tracking-wider ${i === 0 ? 'text-left' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.inventoryVarianceSummary.slice(0, 15).map((r, idx) => (
                  <tr key={r.itemId} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/80 ${idx % 2 ? 'bg-slate-50/30' : ''}`}>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{r.itemName}</td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${r.avgVariancePct > 10 ? 'text-rose-600' : 'text-slate-700'}`}>
                      {fmt2(r.avgVariancePct)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">{fmt2(r.totalVariance)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">{r.occurrences}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
});

const RiskSection = memo(function RiskSection({
  s,
}: { s: FullReport['sections']['riskAnalytics'] }) {
  const scoreHigh = s.riskScore >= 60;
  const scoreMed  = s.riskScore >= 30;
  return (
    <div className="space-y-4">
      {/* Risk score banner */}
      <div className={`rounded-xl border px-5 py-4 flex flex-wrap items-center gap-5 ${
        scoreHigh ? 'bg-rose-50/60 border-rose-200' :
        scoreMed  ? 'bg-amber-50/60 border-amber-200' :
                    'bg-emerald-50/60 border-emerald-200'
      }`}>
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Risk Score</p>
          <p className={`text-4xl font-black tabular-nums tracking-tight mt-0.5 ${
            scoreHigh ? 'text-rose-600' : scoreMed ? 'text-amber-500' : 'text-emerald-600'
          }`}>{s.riskScore}<span className="text-lg text-slate-400">/100</span></p>
        </div>
        <div className="flex gap-4">
          {[
            { label: 'Critical', count: s.criticalCount ?? 0, color: 'text-rose-600'   },
            { label: 'High',     count: s.highCount,          color: 'text-orange-600' },
            { label: 'Medium',   count: s.medCount,           color: 'text-amber-500'  },
            { label: 'Low',      count: s.lowCount,           color: 'text-blue-500'   },
          ].map(sv => (
            <div key={sv.label} className="text-center">
              <p className={`text-xl font-black tabular-nums ${sv.count > 0 ? sv.color : 'text-slate-300'}`}>{sv.count}</p>
              <p className="text-xs text-slate-400">{sv.label}</p>
            </div>
          ))}
        </div>
      </div>

      {s.anomalies.length > 0 ? (
        <div className="space-y-2">
          {s.anomalies.map((a: Anomaly) => {
            const sev = (a.severity === 'high' || a.severity === 'medium' || a.severity === 'low')
              ? a.severity : 'low';
            return (
              <div key={a.id} className={`rounded-xl border px-4 py-3 ${SEV_ROW[sev] ?? SEV_ROW.low}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm text-slate-700 font-medium flex-1">{a.description}</p>
                  <Badge label={a.severity} cls={SEV_BADGE[sev] ?? SEV_BADGE.low}/>
                </div>
                {a.date && <p className="mt-1.5 text-xs text-slate-400">{a.date}</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-5 py-4 flex items-center gap-3">
          <svg className="w-5 h-5 text-emerald-500 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
          <p className="text-sm text-emerald-700 font-medium">No anomalies detected in this period.</p>
        </div>
      )}
    </div>
  );
});

const ForecastSection = memo(function ForecastSection({
  s,
}: { s: FullReport['sections']['forecastAnalytics'] }) {
  const trendUp   = s.trendDirection === 'up';
  const trendDown = s.trendDirection === 'down';
  const trendColor = trendUp ? 'text-emerald-600' : trendDown ? 'text-rose-600' : 'text-slate-600';
  const trendLabel = trendUp ? 'Increase' : trendDown ? 'Decrease' : 'No change';
  const maxProj    = Math.max(...s.projectedDays.map(d => d.value), 1);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Next Week Est."  value={cur(s.nextWeekEstimate)}/>
        <StatCard label="Next Month Est." value={cur(s.nextMonthEstimate)}/>
        <StatCard label="Trend"
          value={`${trendLabel} ${fmt2(Math.abs(s.trendPct))}%`}
          valueColor={trendColor}/>
        <StatCard label="Confidence"
          value={s.confidenceLevel.charAt(0).toUpperCase() + s.confidenceLevel.slice(1)}/>
      </div>

      {s.projectedDays.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/60 px-4 py-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">7-Day Revenue Forecast</p>
          <div className="flex gap-1.5 items-end h-20">
            {s.projectedDays.map(d => (
              <div key={d.label} className="flex-1 flex flex-col items-center gap-1 group relative">
                <div className="w-full rounded-t-sm border border-dashed border-indigo-300 transition-all"
                  style={{ height: `${Math.round((d.value / maxProj) * 72)}px`, background: 'linear-gradient(180deg,rgba(99,102,241,0.25),rgba(99,102,241,0.05))' }}/>
                <span className="text-slate-400 text-center" style={{ fontSize: '9px' }}>{d.label.slice(5)}</span>
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-900 text-white text-xs rounded-lg px-2.5 py-1.5 whitespace-nowrap z-20 shadow-lg">
                  {d.label}: {cur(d.value)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.inventoryDepletions.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Inventory Depletion Forecast</p>
          <div className="space-y-1.5">
            {s.inventoryDepletions.map(d => (
              <div key={d.itemId} className="flex justify-between items-center rounded-lg bg-slate-50 border border-slate-200/60 px-3 py-2 text-xs">
                <span className="font-medium text-slate-700">{d.name} <span className="text-slate-400">({d.unit})</span></span>
                <span className={`font-bold tabular-nums ${
                  d.daysUntilEmpty < 7 ? 'text-rose-600' :
                  d.daysUntilEmpty < 14 ? 'text-amber-600' : 'text-slate-500'
                }`}>{d.daysUntilEmpty}d remaining</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

const AISection = memo(function AISection({
  s,
}: { s: FullReport['sections']['aiAnalytics'] }) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  if (!s.enabled) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <svg className="w-8 h-8 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
          <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
        </svg>
        <p className="text-sm font-semibold text-slate-700">Data-based recommendations</p>
        <p className="text-xs text-slate-500 mt-1">{s.executiveSentence}</p>
        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          <span className="font-semibold">Opportunity: </span>{s.topOpportunity}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          <span className="font-semibold">Priority: </span>{s.topRisk}
        </p>
        <div className="mt-5 space-y-3 text-left">
          {s.recommendations.map((recommendation: AIRecommendation, index) => (
            <div key={index} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">{recommendation.title}</p>
                <div className="flex gap-1.5">
                  <Badge label={recommendation.priority} cls={PRI_BADGE[recommendation.priority]}/>
                  <Badge label={recommendation.category} cls={CAT_BADGE[recommendation.category]}/>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{recommendation.insight}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                <span className="font-semibold">Action: </span>{recommendation.action}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Executive AI banner */}
      <div className="rounded-xl overflow-hidden" style={{ background: 'linear-gradient(135deg,#1e1b4b 0%,#312e81 50%,#4c1d95 100%)' }}>
        <div className="px-5 py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center">
                <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                </svg>
              </div>
              <span className="text-xs font-semibold text-indigo-200 uppercase tracking-wider">AI Executive Assessment</span>
            </div>
            <span className="text-xs text-indigo-400 tabular-nums">{s.model} | {s.rawResponseMs} ms</span>
          </div>
          <p className="text-white font-medium leading-relaxed">{s.executiveSentence}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-white/10">
          <div className="px-5 py-3 border-r border-white/10">
            <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider mb-1.5">Top Opportunity</p>
            <p className="text-sm text-white/90 leading-relaxed">{s.topOpportunity}</p>
          </div>
          <div className="px-5 py-3">
            <p className="text-xs font-semibold text-rose-300 uppercase tracking-wider mb-1.5">Top Risk</p>
            <p className="text-sm text-white/90 leading-relaxed">{s.topRisk}</p>
          </div>
        </div>
      </div>

      {/* Recommendation cards */}
      {s.recommendations.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
            {s.recommendations.length} Recommendations
          </p>
          <div className="space-y-2.5">
            {s.recommendations.map((r: AIRecommendation, idx) => (
              <div key={idx} className={`rounded-xl border border-slate-200/70 bg-white overflow-hidden hover:shadow-md transition-all duration-200 ${
                r.priority === 'high' ? 'border-l-4 border-l-rose-500' :
                r.priority === 'medium' ? 'border-l-4 border-l-amber-400' :
                'border-l-4 border-l-emerald-400'
              }`}>
                <button
                  className="w-full px-4 py-3.5 text-left hover:bg-slate-50/60 transition-colors"
                  onClick={() => setExpandedIdx(expandedIdx === idx ? null : idx)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-slate-800 text-sm">{r.title}</p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge label={r.priority} cls={PRI_BADGE[r.priority] ?? PRI_BADGE.low}/>
                      <Badge label={r.category} cls={CAT_BADGE[r.category] ?? 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80'}/>
                      <svg className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${expandedIdx === idx ? 'rotate-180' : ''}`}
                        viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd"/>
                      </svg>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed line-clamp-2">{r.insight}</p>
                </button>
                {expandedIdx === idx && (
                  <div className="border-t border-slate-100 px-4 py-3 space-y-3 bg-slate-50/50">
                    <p className="text-xs text-slate-600 leading-relaxed">{r.insight}</p>
                    <div className="rounded-lg bg-indigo-50 border border-indigo-100 px-3 py-2.5">
                      <p className="text-xs font-semibold text-indigo-700 uppercase tracking-wider mb-1">Recommended Action</p>
                      <p className="text-xs text-indigo-800 leading-relaxed">{r.action}</p>
                    </div>
                    {r.estimatedImpact && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-400 font-medium">Est. Impact:</span>
                        <span className="font-semibold text-emerald-600">{r.estimatedImpact}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

// â”€â”€ Section config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const SECTIONS = [
  { id: 'exec',      title: 'Executive Summary',         iconEl: Icons.exec      },
  { id: 'revenue',   title: 'Revenue & Sales',           iconEl: Icons.revenue   },
  { id: 'orders',    title: 'Order Analytics',           iconEl: Icons.orders    },
  { id: 'inventory', title: 'Inventory & Wastage',       iconEl: Icons.inventory },
  { id: 'supplier',  title: 'Supplier Performance',      iconEl: Icons.supplier  },
  { id: 'kitchen',   title: 'Kitchen Efficiency',        iconEl: Icons.kitchen   },
  { id: 'staff',     title: 'Staff Performance',         iconEl: Icons.staff     },
  { id: 'financial', title: 'Financial Health',          iconEl: Icons.financial },
  { id: 'closing',   title: 'Closing & Cash Variance',   iconEl: Icons.closing   },
  { id: 'risk',      title: 'Risk & Anomaly Detection',  iconEl: Icons.risk      },
  { id: 'forecast',  title: 'Forecasting',               iconEl: Icons.forecast  },
  { id: 'ai',        title: 'Insights & Recommendations', iconEl: Icons.ai       },
] as const;

// â”€â”€ Quick preset chips â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const PRESETS = [
  { label: 'Today',   days: 0  },
  { label: '7d',      days: 7  },
  { label: '30d',     days: 30 },
  { label: '90d',     days: 90 },
];

// â”€â”€ Main page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function ReportsPage() {
  const { restaurantId } = useRestaurantContext();
  const today    = format(new Date(), 'yyyy-MM-dd');
  const monthAgo = format(subDays(new Date(), 29), 'yyyy-MM-dd');

  const [from,       setFrom]       = useState(monthAgo);
  const [to,         setTo]         = useState(today);
  const [aiEnabled,  setAiEnabled]  = useState(false);
  const [report,     setReport]     = useState<FullReport | null>(null);
  const [openSections, setOpenSections] = useState<Set<string>>(
    () => new Set(['exec', 'ai']),
  );

  const printRef = useRef<HTMLDivElement>(null);
  const { mutate, isPending, error } = useGenerateReport(restaurantId);

  const toggleSection = useCallback((id: string) => {
    setOpenSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const expandAll   = () => setOpenSections(new Set(SECTIONS.map(s => s.id)));
  const collapseAll = () => setOpenSections(new Set());

  function handleGenerate() {
    mutate({ from, to, aiEnabled }, {
      onSuccess: data => {
        setReport(data);
        setOpenSections(new Set(['exec', 'ai']));
      },
    });
  }

  function handleExportJSON() {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `report-${report.meta.from}-${report.meta.to}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() { window.print(); }

  function applyPreset(days: number) {
    const t = format(new Date(), 'yyyy-MM-dd');
    const f = days === 0 ? t : format(subDays(new Date(), days - 1), 'yyyy-MM-dd');
    setFrom(f); setTo(t);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">

        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Business Intelligence
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              12-section analytics · AI optional · Based on recorded business data
            </p>
          </div>
          {report && (
            <div className="flex gap-2 shrink-0">
              <button onClick={handleExportJSON}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:shadow-sm transition-all">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                </svg>
                Export JSON
              </button>
              <button onClick={handlePrint}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:shadow-sm transition-all">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                </svg>
                Print / PDF
              </button>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="rounded-xl border border-slate-200/70 bg-white shadow-sm px-5 py-4 space-y-3">
          {/* Preset chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Quick range:</span>
            {PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => applyPreset(p.days)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 transition-all"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="h-px bg-slate-100"/>
          {/* Filters */}
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">From</label>
              <input type="date" value={from} onChange={e => setFrom(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"/>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">To</label>
              <input type="date" value={to} onChange={e => setTo(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"/>
            </div>
            {/* AI toggle */}
            <button
              type="button"
              onClick={() => setAiEnabled(v => !v)}
              className={`flex items-center gap-2.5 rounded-lg border px-4 py-2 text-sm font-semibold transition-all ${
                aiEnabled
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700 shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300'
              }`}
            >
              <span className={`w-8 h-4.5 rounded-full transition-all relative flex items-center ${aiEnabled ? 'bg-indigo-600' : 'bg-slate-300'}`}
                style={{ width: 32, height: 18 }}>
                <span className={`absolute w-3.5 h-3.5 rounded-full bg-white shadow transition-all duration-200 ${aiEnabled ? 'translate-x-4' : 'translate-x-0.5'}`}
                  style={{ width: 14, height: 14, top: 2, left: aiEnabled ? 16 : 2 }}/>
              </span>
              AI Analysis
              {aiEnabled && <span className="text-xs bg-indigo-600 text-white rounded-full px-1.5 py-0.5 leading-none">ON</span>}
            </button>
            <button
              onClick={handleGenerate}
              disabled={isPending}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md transition-all"
            >
              {isPending ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Generating...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                  </svg>
                  Generate Report
                </>
              )}
            </button>
          </div>
          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
              {(error as Error).message}
            </div>
          )}
        </div>

        {/* Loading */}
        {isPending && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200/70 bg-white shadow-sm px-5 py-8 text-center">
              <div className="relative mx-auto mb-4 w-12 h-12">
                <svg className="w-12 h-12 animate-spin text-indigo-100" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
                </svg>
                <svg className="w-12 h-12 animate-spin text-indigo-600 absolute inset-0" viewBox="0 0 24 24" fill="none"
                  style={{ animationDuration: '0.8s' }}>
                  <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                </svg>
              </div>
              <p className="text-sm font-semibold text-slate-700">Running analytics engine...</p>
              <p className="text-xs text-slate-400 mt-1">40+ database queries {aiEnabled && '+ AI analysis'} | 15 to 45 seconds</p>
            </div>
            <Skeleton/>
          </div>
        )}

        {/* Empty state */}
        {!report && !isPending && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white py-20 text-center">
            <svg className="w-10 h-10 text-slate-300 mx-auto mb-4" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              <path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
            </svg>
            <p className="text-slate-500 font-semibold text-sm">No report generated yet</p>
            <p className="text-slate-400 text-xs mt-1">Select a date range above and click <strong className="text-slate-600">Generate Report</strong></p>
          </div>
        )}

        {/* Report */}
        {report && !isPending && (
          <div ref={printRef} className="space-y-3">
            {/* Meta bar */}
            <div className="rounded-xl overflow-hidden shadow-sm">
              <div className="bg-slate-900 px-5 py-3 flex flex-wrap gap-3 items-center text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"/>
                  <span className="font-bold text-white">{report.meta.restaurantName}</span>
                </div>
                <span className="text-slate-600">|</span>
                <span className="text-slate-300 tabular-nums">Period: {report.meta.from} to {report.meta.to}</span>
                <span className="bg-slate-800 text-slate-400 rounded px-1.5 py-0.5">{report.meta.periodDays}d period</span>
                <span className="text-slate-600 font-mono text-xs">#{report.meta.reportId.slice(0, 8)}</span>
                <div className="flex gap-2 ml-auto items-center">
                  {report.meta.fromCache && (
                    <span className="bg-amber-900/60 text-amber-300 border border-amber-700/50 rounded-full px-2 py-0.5 font-semibold">Cached</span>
                  )}
                  {report.sections.aiAnalytics.enabled && (
                    <span className="bg-indigo-900/60 text-indigo-300 border border-indigo-700/50 rounded-full px-2 py-0.5 font-semibold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"/>AI
                    </span>
                  )}
                  <div className="h-3 w-px bg-slate-700"/>
                  <button onClick={expandAll}   className="text-slate-400 hover:text-white text-xs transition-colors">Expand all</button>
                  <span className="text-slate-700">|</span>
                  <button onClick={collapseAll} className="text-slate-400 hover:text-white text-xs transition-colors">Collapse all</button>
                </div>
              </div>
            </div>

            {/* 12 sections */}
            <Section {...SECTIONS[0]}  open={openSections.has('exec')}      onToggle={toggleSection}
              badge={
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  report.sections.executiveSummary.operationalHealthScore >= 75 ? 'bg-emerald-100 text-emerald-700' :
                  report.sections.executiveSummary.operationalHealthScore >= 50 ? 'bg-amber-100 text-amber-700' :
                  'bg-rose-100 text-rose-700'
                }`}>Score {report.sections.executiveSummary.operationalHealthScore}</span>
              }>
              <ExecSummarySection s={report.sections.executiveSummary}/>
            </Section>

            <Section {...SECTIONS[1]}  open={openSections.has('revenue')}   onToggle={toggleSection}>
              <RevenueSection s={report.sections.revenueAnalytics}/>
            </Section>

            <Section {...SECTIONS[2]}  open={openSections.has('orders')}    onToggle={toggleSection}>
              <OrderSection s={report.sections.orderAnalytics}/>
            </Section>

            <Section {...SECTIONS[3]}  open={openSections.has('inventory')} onToggle={toggleSection}
              badge={report.sections.inventoryAnalytics.lowStockItems.length > 0
                ? <span className="bg-rose-100 text-rose-700 rounded-full px-2 py-0.5 text-xs font-bold">{report.sections.inventoryAnalytics.lowStockItems.length} low stock</span>
                : undefined}>
              <InventorySection s={report.sections.inventoryAnalytics}/>
            </Section>

            <Section {...SECTIONS[4]}  open={openSections.has('supplier')}  onToggle={toggleSection}>
              <SupplierSection s={report.sections.supplierAnalytics}/>
            </Section>

            <Section {...SECTIONS[5]}  open={openSections.has('kitchen')}   onToggle={toggleSection}>
              <KitchenSection s={report.sections.kitchenAnalytics}/>
            </Section>

            <Section {...SECTIONS[6]}  open={openSections.has('staff')}     onToggle={toggleSection}>
              <StaffSection s={report.sections.staffAnalytics}/>
            </Section>

            <Section {...SECTIONS[7]}  open={openSections.has('financial')} onToggle={toggleSection}
              badge={
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  report.sections.financialHealthAnalytics.netCashPosition >= 0
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-rose-100 text-rose-700'
                }`}>
                  {report.sections.financialHealthAnalytics.netCashPosition >= 0 ? 'Net inflow' : 'Net outflow'} {cur(Math.abs(report.sections.financialHealthAnalytics.netCashPosition))}
                </span>
              }>
              <FinancialSection s={report.sections.financialHealthAnalytics}/>
            </Section>

            <Section {...SECTIONS[8]}  open={openSections.has('closing')}   onToggle={toggleSection}>
              <ClosingSection s={report.sections.closingAnalytics}/>
            </Section>

            <Section {...SECTIONS[9]}  open={openSections.has('risk')}      onToggle={toggleSection}
              badge={report.sections.riskAnalytics.anomalies.length > 0
                ? <span className="bg-rose-100 text-rose-700 rounded-full px-2 py-0.5 text-xs font-bold">{report.sections.riskAnalytics.anomalies.length} anomalies</span>
                : <span className="bg-emerald-100 text-emerald-700 rounded-full px-2 py-0.5 text-xs font-bold">Clear</span>}>
              <RiskSection s={report.sections.riskAnalytics}/>
            </Section>

            <Section {...SECTIONS[10]} open={openSections.has('forecast')}  onToggle={toggleSection}>
              <ForecastSection s={report.sections.forecastAnalytics}/>
            </Section>

            <Section {...SECTIONS[11]} open={openSections.has('ai')}        onToggle={toggleSection}
              badge={report.sections.aiAnalytics.enabled
                ? <span className="bg-indigo-100 text-indigo-700 rounded-full px-2 py-0.5 text-xs font-bold flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-indigo-500"/>AI</span>
                : undefined}>
              <AISection s={report.sections.aiAnalytics}/>
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}
