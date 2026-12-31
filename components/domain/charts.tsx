'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/states';

export interface TrendPoint {
  label: string;
  score: number;
  passRate: number;
  date: string;
}

export interface CategoryDatum {
  name: string;
  score: number;
  total: number;
  passed: number;
}

const ChartLoading = () => <Skeleton className="h-[260px] w-full" />;

const LineTrendImpl = dynamic(() => import('./chart-impl').then((mod) => mod.LineTrendImpl), {
  ssr: false,
  loading: ChartLoading,
});

const CategoryBarsImpl = dynamic(() => import('./chart-impl').then((mod) => mod.CategoryBarsImpl), {
  ssr: false,
  loading: ChartLoading,
});

const DefectSeverityImpl = dynamic(() => import('./chart-impl').then((mod) => mod.DefectSeverityImpl), {
  ssr: false,
  loading: ChartLoading,
});

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const summary =
    data.length === 0
      ? '暂无趋势数据'
      : `质量趋势文本摘要：共 ${data.length} 个快照，${data
          .map((point) => `${point.label} 质量分 ${point.score.toFixed(1)}，通过率 ${point.passRate.toFixed(1)}%`)
          .join('；')}。`;
  return (
    <div>
      <p className="sr-only">{summary}</p>
      <LineTrendImpl data={data} />
    </div>
  );
}

export function CategoryScoreChart({ data }: { data: CategoryDatum[] }) {
  const summary =
    data.length === 0
      ? '暂无分类得分'
      : `分类得分文本摘要：${data.map((item) => `${item.name} ${item.score.toFixed(1)} 分（${item.passed}/${item.total} 通过）`).join('；')}。`;
  return (
    <div>
      <p className="sr-only">{summary}</p>
      <CategoryBarsImpl data={data} />
    </div>
  );
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: '#EF4444',
  HIGH: '#F59E0B',
  MEDIUM: '#3B82F6',
  LOW: '#94A3B8',
};

const SEVERITY_NAMES: Record<string, string> = {
  CRITICAL: '致命',
  HIGH: '严重',
  MEDIUM: '一般',
  LOW: '轻微',
};

export function DefectSeverityChart({ data }: { data: Array<{ severity: string; count: number }> }) {
  const summary =
    data.length === 0
      ? '暂无未关闭缺陷'
      : `未关闭缺陷分布文本摘要：${data.map((item) => `${SEVERITY_NAMES[item.severity] || item.severity} ${item.count} 个`).join('；')}。`;
  return (
    <div>
      <p className="sr-only">{summary}</p>
      <DefectSeverityImpl data={data} colors={SEVERITY_COLORS} names={SEVERITY_NAMES} />
    </div>
  );
}
