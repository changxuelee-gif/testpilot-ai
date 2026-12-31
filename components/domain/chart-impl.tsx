'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CategoryDatum, TrendPoint } from './charts';

const TOOLTIP_STYLE = {
  background: '#111A2E',
  border: '1px solid #22314D',
  borderRadius: 8,
  fontSize: 12,
  color: '#EAF1FF',
};

const AXIS_TICK = { fill: '#94A3B8', fontSize: 11 };

export function LineTrendImpl({ data }: { data: TrendPoint[] }) {
  return (
    <div className="h-[260px] w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="scoreLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#22314D" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: '#22314D' }} minTickGap={12} />
          <YAxis domain={[0, 100]} tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number | string, name: string) => [name === 'score' ? `${Number(value).toFixed(1)} 分` : `${Number(value).toFixed(1)}%`, name === 'score' ? '质量分' : '通过率']} />
          <Legend wrapperStyle={{ fontSize: 12, color: '#94A3B8' }} formatter={(value) => (value === 'score' ? '质量分' : '通过率 %')} />
          <Line type="monotone" dataKey="score" name="score" stroke="url(#scoreLine)" strokeWidth={2.4} dot={{ r: 3, fill: '#0B1220', stroke: '#22D3EE', strokeWidth: 1.5 }} activeDot={{ r: 5 }} />
          <Line type="monotone" dataKey="passRate" name="passRate" stroke="#8B5CF6" strokeWidth={1.6} strokeDasharray="5 4" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryBarsImpl({ data }: { data: CategoryDatum[] }) {
  return (
    <div className="h-[260px] w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#22314D" strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" tick={{ ...AXIS_TICK, fontSize: 12 }} tickLine={false} axisLine={false} width={86} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number | string) => [`${Number(value).toFixed(1)} 分`, '分类得分']} />
          <Bar dataKey="score" radius={[0, 5, 5, 0]} barSize={16}>
            {data.map((item) => (
              <Cell key={item.name} fill={item.score >= 85 ? '#22C55E' : item.score >= 70 ? '#3B82F6' : '#F59E0B'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DefectSeverityImpl({
  data,
  colors,
  names,
}: {
  data: Array<{ severity: string; count: number }>;
  colors: Record<string, string>;
  names: Record<string, string>;
}) {
  const chartData = data.map((item) => ({ ...item, name: names[item.severity] || item.severity }));
  return (
    <div className="h-[220px] w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={chartData} dataKey="count" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={3} stroke="none">
            {chartData.map((item) => (
              <Cell key={item.severity} fill={colors[item.severity] || '#3B82F6'} />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number | string) => [`${Number(value)} 个`, '未关闭缺陷']} />
          <Legend wrapperStyle={{ fontSize: 12, color: '#94A3B8' }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
