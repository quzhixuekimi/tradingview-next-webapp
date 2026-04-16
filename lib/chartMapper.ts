import type { UTCTimestamp } from "lightweight-charts";
import type {
  ChanAnalyzeData,
  HoverSnapshot,
  RawKLineItem,
  Td9Label,
} from "@/types/chan";

export function normalizeTime(input?: string | null) {
  if (!input) return "";

  const raw = String(input).trim();
  if (!raw) return "";

  return raw.replace(/\//g, "-");
}

export function toUnixTimestamp(input?: string | null): UTCTimestamp | null {
  const normalized = normalizeTime(input);
  if (!normalized) return null;

  // 强制当 UTC 解析，不让浏览器加本地时区偏移
  const withSeconds = normalized
    .replace(" ", "T")
    .replace(/T(\d{2}:\d{2})$/, "T$1:00");

  // 末尾加 Z，强制 UTC，防止浏览器按本地时区解析
  const withZ = withSeconds.endsWith("Z") ? withSeconds : withSeconds + "Z";
  const date = new Date(withZ);

  if (!Number.isNaN(date.getTime())) {
    return Math.floor(date.getTime() / 1000) as UTCTimestamp;
  }

  // 纯日期 YYYY-MM-DD
  const pureDateMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (pureDateMatch) {
    const [, y, m, d] = pureDateMatch;
    return Math.floor(
      Date.UTC(Number(y), Number(m) - 1, Number(d)) / 1000,
    ) as UTCTimestamp;
  }

  return null;
}

export function formatPrice(value?: number | null, digits = 2) {
  if (value == null || Number.isNaN(value)) return "--";
  return Number(value).toFixed(digits);
}

export function buildCandleData(data: ChanAnalyzeData) {
  return data.raw_kline_list
    .map((item) => {
      const time = toUnixTimestamp(item.time);
      return time
        ? {
            time,
            open: item.open,
            high: item.high,
            low: item.low,
            close: item.close,
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.time) - Number(b.time));
}

export function buildVolumeData(data: ChanAnalyzeData) {
  return data.raw_kline_list
    .map((item) => {
      const time = toUnixTimestamp(item.time);
      return time
        ? {
            time,
            value: item.volume ?? 0,
            color:
              item.close >= item.open
                ? "rgba(38,166,154,0.45)"
                : "rgba(239,83,80,0.45)",
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.time) - Number(b.time));
}

export function buildMacdHistogramData(data: ChanAnalyzeData) {
  return data.macd_list
    .map((item, i, arr) => {
      const time = toUnixTimestamp(item.time);
      if (!time) return null;

      const prev = i > 0 ? arr[i - 1].macd : 0;
      let color = "";

      if (item.macd >= 0) {
        color = item.macd >= prev ? "#26a69a" : "rgba(38,166,154,0.5)";
      } else {
        color = item.macd <= prev ? "#ef5350" : "rgba(239,83,80,0.5)";
      }

      return {
        time,
        value: item.macd,
        color,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.time) - Number(b.time));
}

export function buildMacdLineData(data: ChanAnalyzeData, key: "dif" | "dea") {
  return data.macd_list
    .map((item) => {
      const time = toUnixTimestamp(item.time);
      return time
        ? {
            time,
            value: item[key],
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.time) - Number(b.time));
}

export function buildBiSegments(data: ChanAnalyzeData) {
  return data.bi_list
    .filter(
      (bi) =>
        bi.begin_time &&
        bi.end_time &&
        bi.begin_price != null &&
        bi.end_price != null,
    )
    .map((bi) => {
      const begin = toUnixTimestamp(bi.begin_time);
      const end = toUnixTimestamp(bi.end_time);

      if (!begin || !end) return null;

      return {
        dir: bi.dir ?? "",
        points: [
          { time: begin, value: bi.begin_price as number },
          { time: end, value: bi.end_price as number },
        ],
      };
    })
    .filter((seg): seg is NonNullable<typeof seg> => seg !== null)
    .sort((a, b) => Number(a.points[0].time) - Number(b.points[0].time));
}

export function buildZsSegments(data: ChanAnalyzeData) {
  return data.zs_list
    .filter(
      (zs) => zs.begin_time && zs.end_time && zs.low != null && zs.high != null,
    )
    .map((zs) => {
      const begin = toUnixTimestamp(zs.begin_time);
      const end = toUnixTimestamp(zs.end_time);

      if (!begin || !end) return null;

      return {
        begin,
        end,
        low: zs.low as number,
        high: zs.high as number,
      };
    })
    .filter((zs): zs is NonNullable<typeof zs> => zs !== null)
    .sort((a, b) => Number(a.begin) - Number(b.begin));
}

export function buildHoverMap(data: ChanAnalyzeData) {
  const map = new Map<number, HoverSnapshot>();

  data.raw_kline_list.forEach((item, index) => {
    const key = toUnixTimestamp(item.time);
    if (!key) return;

    map.set(Number(key), {
      candle: item,
      prevCandle: index > 0 ? data.raw_kline_list[index - 1] : null,
      macd: null,
      bsps: [],
      biLabel: undefined,
      timeLabel: item.time,
    });
  });

  data.macd_list.forEach((item) => {
    const key = toUnixTimestamp(item.time);
    if (!key) return;

    const prev = map.get(Number(key)) ?? {
      candle: null,
      prevCandle: null,
      macd: null,
      bsps: [],
      biLabel: undefined,
      timeLabel: item.time,
    };
    prev.macd = item;
    prev.timeLabel = prev.timeLabel || item.time;
    map.set(Number(key), prev);
  });

  data.bsp_list.forEach((item) => {
    const key = toUnixTimestamp(item.time);
    if (!key) return;

    const prev = map.get(Number(key)) ?? {
      candle: null,
      prevCandle: null,
      macd: null,
      bsps: [],
      biLabel: undefined,
      timeLabel: item.time || "",
    };
    prev.bsps.push(item);
    map.set(Number(key), prev);
  });

  data.bi_list.forEach((item) => {
    if (item.begin_time) {
      const key = toUnixTimestamp(item.begin_time);
      if (key) {
        const prev = map.get(Number(key)) ?? {
          candle: null,
          prevCandle: null,
          macd: null,
          bsps: [],
          biLabel: undefined,
          timeLabel: item.begin_time,
        };
        prev.biLabel = `笔起点 #${item.idx}`;
        map.set(Number(key), prev);
      }
    }

    if (item.end_time) {
      const key = toUnixTimestamp(item.end_time);
      if (key) {
        const prev = map.get(Number(key)) ?? {
          candle: null,
          prevCandle: null,
          macd: null,
          bsps: [],
          biLabel: undefined,
          timeLabel: item.end_time,
        };
        prev.biLabel = prev.biLabel
          ? `${prev.biLabel} / 笔终点 #${item.idx}`
          : `笔终点 #${item.idx}`;
        map.set(Number(key), prev);
      }
    }
  });

  return map;
}

export function getLastSnapshot(
  data: ChanAnalyzeData | null,
): HoverSnapshot | null {
  if (!data || data.raw_kline_list.length === 0) return null;

  const hoverMap = buildHoverMap(data);
  const last = data.raw_kline_list[data.raw_kline_list.length - 1];
  const key = toUnixTimestamp(last.time);

  return key ? hoverMap.get(Number(key)) || null : null;
}

export function getChangeColor(
  current: RawKLineItem | null,
  prev?: RawKLineItem | null,
) {
  if (!current || !prev) return "#d1d4dc";
  return current.close >= prev.close ? "#26a69a" : "#ef5350";
}

export function getChangeText(
  current: RawKLineItem | null,
  prev?: RawKLineItem | null,
) {
  if (!current || !prev) return "";
  const diff = current.close - prev.close;
  const percent = prev.close ? (diff / prev.close) * 100 : 0;
  const sign = diff >= 0 ? "+" : "";
  return `${sign}${diff.toFixed(2)} (${sign}${percent.toFixed(2)}%)`;
}

export function buildBspText(snapshot: HoverSnapshot | null) {
  if (!snapshot || snapshot.bsps.length === 0) return "—";
  return snapshot.bsps
    .map(
      (item) =>
        `${item.is_buy ? "买点" : "卖点"} ${item.types.join("/")}${
          item.price != null ? ` @ ${formatPrice(item.price)}` : ""
        }`,
    )
    .join(" | ");
}

export function buildTd9Markers(labels?: Td9Label[]) {
  return (labels || [])
    .map((item) => {
      const time = toUnixTimestamp(item.time);
      if (!time) return null;

      const color = `#${item.color}`;
      const isAbove = item.position === "above";

      return {
        time,
        position: isAbove ? ("aboveBar" as const) : ("belowBar" as const),
        color,
        shape: isAbove ? ("arrowDown" as const) : ("arrowUp" as const),
        text: item.text,
        size: 1 as const,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.time) - Number(b.time));
}
