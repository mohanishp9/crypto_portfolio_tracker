import { memo, useMemo } from "react";

interface SparklineProps {
    data?: number[];
    width?: number;
    height?: number;
    positive?: boolean;
}

const Sparkline = memo(({ data, width = 80, height = 24, positive }: SparklineProps) => {
    const { points, isUp } = useMemo(() => {
        if (!data || data.length < 2) {
            return { points: "", isUp: true };
        }

        // Downsample to at most 28 points for fast SVG rendering
        const step = Math.max(1, Math.floor(data.length / 28));
        const sampled: number[] = [];
        for (let i = 0; i < data.length; i += step) {
            sampled.push(data[i]);
        }
        if (sampled[sampled.length - 1] !== data[data.length - 1]) {
            sampled.push(data[data.length - 1]);
        }

        let min = Infinity;
        let max = -Infinity;
        for (const val of sampled) {
            if (val < min) min = val;
            if (val > max) max = val;
        }
        const range = max - min || 1;
        const pad = 2;

        const coords = sampled
            .map((val, idx) => {
                const x = (idx / (sampled.length - 1)) * width;
                const y = pad + (1 - (val - min) / range) * (height - pad * 2);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ");

        const trendUp = positive ?? sampled[sampled.length - 1] >= sampled[0];
        return { points: coords, isUp: trendUp };
    }, [data, width, height, positive]);

    if (!points) {
        return <div style={{ width, height }} className="opacity-30 border-b border-dashed border-border-secondary" />;
    }

    return (
        <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            fill="none"
            className="overflow-visible shrink-0"
            aria-hidden="true"
        >
            <polyline
                points={points}
                stroke={isUp ? "var(--color-positive)" : "var(--color-negative)"}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
});

Sparkline.displayName = "Sparkline";

export default Sparkline;
