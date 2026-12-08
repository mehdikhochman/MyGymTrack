'use client';

import dynamic from 'next/dynamic';
import { useApp } from '@/components/app/AppProvider';

// Charts are loaded on demand so Recharts stays out of the initial bundle.
// Each chart ships with a screen-reader table of the same data.

/** `raw` (optional) is drawn as hollow dots behind the line, e.g. daily values under a rolling average. */
export type ChartPoint = { label: string; short: string; value: number; raw?: number; note?: string };

const Skeleton = ({ height }: { height: number }) => <div className="animate-pulse rounded-xl bg-surface-2" style={{ height }} />;

const LazyLine = dynamic(() => import('./TrendChart').then((m) => m.TrendLine), { ssr: false, loading: () => <Skeleton height={200} /> });
const LazyBars = dynamic(() => import('./TrendChart').then((m) => m.TrendBars), { ssr: false, loading: () => <Skeleton height={160} /> });

type Props = { data: ChartPoint[]; format: (v: number) => string; height?: number; reference?: number; title: string };

function DataTable({ data, format, title }: Pick<Props, 'data' | 'format' | 'title'>) {
  const { t } = useApp();
  return (
    // Tables ignore the 1px width of .sr-only, so the wrapper hides it.
    <div className="sr-only">
      <table>
        <caption>{title} — {t('progress.table')}</caption>
        <tbody>{data.map((d, i) => <tr key={i}><th scope="row">{d.label}</th><td>{format(d.value)}</td>{d.raw !== undefined && <td>{format(d.raw)}</td>}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function LineChart(props: Props) {
  return (
    <figure aria-label={props.title} className="relative">
      <div aria-hidden="true" inert><LazyLine {...props} /></div>
      <DataTable {...props} />
    </figure>
  );
}

export function BarChart(props: Props) {
  return (
    <figure aria-label={props.title} className="relative">
      <div aria-hidden="true" inert><LazyBars {...props} /></div>
      <DataTable {...props} />
    </figure>
  );
}
