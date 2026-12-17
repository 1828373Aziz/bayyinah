import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";

export const PALETTE = ["#1F6F73", "#E39B2B", "#B4532A", "#6C8F6A", "#6B4E71", "#3E8F9C", "#C9B27C"];

export type ChartKind = "bar" | "line" | "pie" | "area" | "scatter" | "histogram";

export function ChartView({ type, data, xKey, yKeys, height = 300 }: { type: ChartKind; data: Record<string, unknown>[]; xKey: string; yKeys: string[]; height?: number }) {
  const axis = { stroke: "currentColor", fontSize: 11, tickLine: false, opacity: 0.65 };
  const tip = { contentStyle: { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12, color: "hsl(var(--popover-foreground))" } };
  return (
    <div style={{ height }} dir="ltr" className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {type === "pie" ? (
          <PieChart>
            <Pie data={data} dataKey={yKeys[0]} nameKey={xKey} innerRadius="45%" outerRadius="80%" paddingAngle={2} stroke="none">
              {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        ) : type === "line" ? (
          <LineChart data={data}><CartesianGrid strokeOpacity={0.12} vertical={false} /><XAxis dataKey={xKey} {...axis} /><YAxis {...axis} /><Tooltip {...tip} />
            {yKeys.map((k, i) => <Line key={k} dataKey={k} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={false} type="monotone" />)}</LineChart>
        ) : type === "area" ? (
          <AreaChart data={data}><CartesianGrid strokeOpacity={0.12} vertical={false} /><XAxis dataKey={xKey} {...axis} /><YAxis {...axis} /><Tooltip {...tip} />
            {yKeys.map((k, i) => <Area key={k} dataKey={k} stroke={PALETTE[i % PALETTE.length]} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.18} type="monotone" />)}</AreaChart>
        ) : type === "scatter" ? (
          <ScatterChart><CartesianGrid strokeOpacity={0.12} /><XAxis dataKey={xKey} type="number" name={xKey} {...axis} /><YAxis dataKey={yKeys[0]} type="number" name={yKeys[0]} {...axis} /><Tooltip {...tip} />
            <Scatter data={data} fill={PALETTE[0]} fillOpacity={0.7} /></ScatterChart>
        ) : (
          <BarChart data={data} barCategoryGap={type === "histogram" ? 1 : "18%"}><CartesianGrid strokeOpacity={0.12} vertical={false} /><XAxis dataKey={xKey} {...axis} /><YAxis {...axis} /><Tooltip {...tip} cursor={{ fillOpacity: 0.06 }} />
            {yKeys.map((k, i) => <Bar key={k} dataKey={k} fill={PALETTE[i % PALETTE.length]} radius={type === "histogram" ? 0 : [4, 4, 0, 0]} />)}</BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

/** Tolerant renderer for backend-provided chartSpec objects. */
export function SpecChart({ spec, height = 260 }: { spec: Record<string, unknown> | null | undefined; height?: number }) {
  if (!spec) return null;
  const data = (Array.isArray(spec.data) ? spec.data : Array.isArray(spec.rows) ? spec.rows : []) as Record<string, unknown>[];
  if (!data.length) return null;
  const keys = Object.keys(data[0]);
  const xKey = (spec.xKey || spec.x || spec.xColumn || keys[0]) as string;
  const yRaw = spec.yKeys || spec.yKey || spec.y || spec.yColumn;
  const yKeys = (Array.isArray(yRaw) ? yRaw : yRaw ? [yRaw] : keys.filter((k) => k !== xKey && typeof data[0][k] === "number")) as string[];
  if (!yKeys.length) return null;
  const t = String(spec.type || spec.chartType || "bar") as ChartKind;
  const type: ChartKind = ["bar", "line", "pie", "area", "scatter", "histogram"].includes(t) ? t : "bar";
  return <ChartView type={type} data={data} xKey={xKey} yKeys={yKeys} height={height} />;
}
