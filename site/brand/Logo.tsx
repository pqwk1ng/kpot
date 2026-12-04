// 站点的字标和标记：LogoMark 是 AI 生成的 K 字纹章图（site/brand/mark.png，黑 K 嵌在锅沿圆环里，
// 蒸汽从环口升起、尖上一粒红色火苗；自带奶油底，作方形贴片用，深浅两色下都成立）。
// Wordmark 是「纹章贴片 + 站名排字」的组合；窄竖栏只放得下贴片时用 LogoMark。
// RingMark 是圆环小标记，转起来就是加载动画。
import { SITE } from "../site.ts";
import markUrl from "./mark.png";

/** The emblem on its own cream tile; it keeps its artwork background so it reads on both themes. */
export function LogoMark({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <img src={markUrl} alt="" aria-hidden="true" className={`rounded-control ${className}`} style={style} draggable={false} />;
}

export function Wordmark({ size = 24, className = "", title = SITE.name }: { size?: number; className?: string; title?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 leading-none ${className}`} aria-label={title} role="img">
      <LogoMark className="w-auto shrink-0" style={{ height: Math.round(size * 1.35) }} />
      <span aria-hidden="true" className="font-sans font-black tracking-[-0.01em] text-ink" style={{ fontSize: size }}>
        {title}
      </span>
    </span>
  );
}

/** A ring with a dot; spinning, it is the loader. */
export function RingMark({ className = "", spinning = false }: { className?: string; spinning?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <g style={spinning ? { transformOrigin: "12px 12px", animation: "spin-slow 1.1s linear infinite" } : undefined}>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="42 15" />
      </g>
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  );
}
