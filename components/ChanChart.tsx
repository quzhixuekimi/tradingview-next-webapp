"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
} from "lightweight-charts";
import type {
  Coordinate,
  IChartApi,
  ISeriesApi,
  MouseEventParams,
  Time,
} from "lightweight-charts";
import type {
  BSPItem,
  ChanAnalyzeData,
  ChanIndicatorsData,
  HoverSnapshot,
  MaLinePoint,
} from "@/types/chan";
import {
  buildBiSegments,
  buildCandleData,
  buildHoverMap,
  buildMacdHistogramData,
  buildMacdLineData,
  buildVolumeData,
  buildZsSegments,
  formatPrice,
  toUnixTimestamp,
} from "@/lib/chartMapper";

type Props = {
  data: ChanAnalyzeData | null;
  indicators?: ChanIndicatorsData | null;
  onHoverChange?: (snapshot: HoverSnapshot | null) => void;
};

const TV_BG = "#131722";
const TV_BORDER = "#363c4e";
const TV_GRID = "#2a2e39";
const TV_MUTED = "#787b86";

const MA_CONFIGS: {
  key: keyof ChanIndicatorsData;
  color: string;
  label: string;
  lineWidth: number;
}[] = [
  { key: "ma55", color: "#ef3131", label: "MA55", lineWidth: 1 },
  { key: "ma60", color: "#ffffff", label: "MA60", lineWidth: 1 },
  { key: "ma65", color: "#66bb6b", label: "MA65", lineWidth: 1 },
  { key: "ma120", color: "#b42cc2", label: "MA120", lineWidth: 4 },
  { key: "ma250", color: "#bb1101", label: "MA250", lineWidth: 6 },
];

function buildMaLineData(points?: MaLinePoint[]) {
  if (!points || points.length === 0) return [];
  return points
    .map((item) => {
      const time = toUnixTimestamp(item.time);
      if (!time || item.value == null) return null;
      return { time: time as Time, value: item.value };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.time) - Number(b.time));
}

// Canvas 填充梯子通道（只绘制当前 ladder，不清整个 canvas）
function drawLadderBand(
  ctx: CanvasRenderingContext2D,
  chart: IChartApi,
  candleSeries: ISeriesApi<"Candlestick">,
  upperPoints: { time: Time; value: number }[],
  lowerPoints: { time: Time; value: number }[],
  fillColor: string,
  strokeColor: string,
) {
  if (upperPoints.length === 0 || lowerPoints.length === 0) return;

  const toXY = (pt: { time: Time; value: number }) => {
    const x = chart.timeScale().timeToCoordinate(pt.time);
    const y = candleSeries.priceToCoordinate(pt.value);
    if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y))
      return null;
    return { x, y };
  };

  const upperCoords = upperPoints
    .map(toXY)
    .filter((p): p is { x: Coordinate; y: Coordinate } => p !== null);
  const lowerCoords = lowerPoints
    .map(toXY)
    .filter((p): p is { x: Coordinate; y: Coordinate } => p !== null);

  if (upperCoords.length < 2 || lowerCoords.length < 2) return;

  // 填充多边形：upper 正向 + lower 反向 = 闭合区域
  ctx.beginPath();
  ctx.moveTo(upperCoords[0].x, upperCoords[0].y);
  for (let i = 1; i < upperCoords.length; i++) {
    ctx.lineTo(upperCoords[i].x, upperCoords[i].y);
  }
  for (let i = lowerCoords.length - 1; i >= 0; i--) {
    ctx.lineTo(lowerCoords[i].x, lowerCoords[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  // 上沿线
  ctx.beginPath();
  ctx.moveTo(upperCoords[0].x, upperCoords[0].y);
  for (let i = 1; i < upperCoords.length; i++) {
    ctx.lineTo(upperCoords[i].x, upperCoords[i].y);
  }
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 下沿线
  ctx.beginPath();
  ctx.moveTo(lowerCoords[0].x, lowerCoords[0].y);
  for (let i = 1; i < lowerCoords.length; i++) {
    ctx.lineTo(lowerCoords[i].x, lowerCoords[i].y);
  }
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export default function ChanChart({ data, indicators, onHoverChange }: Props) {
  const mainChartRef = useRef<HTMLDivElement | null>(null);
  const macdChartRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const zsOverlayRef = useRef<HTMLDivElement | null>(null);
  const bspOverlayRef = useRef<HTMLDivElement | null>(null);
  const td9OverlayRef = useRef<HTMLDivElement | null>(null);
  const ladderCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const mainInstanceRef = useRef<IChartApi | null>(null);
  const macdInstanceRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const maSeriesRef = useRef<ISeriesApi<"Line">[]>([]);

  // ── Effect 1：图表初始化 ──────────────────────────────────────────
  useEffect(() => {
    if (!mainChartRef.current || !macdChartRef.current || !data) return;

    if (mainInstanceRef.current) {
      mainInstanceRef.current.remove();
      mainInstanceRef.current = null;
      candleSeriesRef.current = null;
      maSeriesRef.current = [];
    }
    if (macdInstanceRef.current) {
      macdInstanceRef.current.remove();
      macdInstanceRef.current = null;
    }
    if (td9OverlayRef.current) td9OverlayRef.current.innerHTML = "";

    const hoverMap = buildHoverMap(data);
    const candleData = buildCandleData(data);
    const volumeData = buildVolumeData(data);
    const macdBarData = buildMacdHistogramData(data);
    const difData = buildMacdLineData(data, "dif");
    const deaData = buildMacdLineData(data, "dea");
    const biSegments = buildBiSegments(data);
    const zsSegments = buildZsSegments(data);

    const mainChart = createChart(mainChartRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: TV_BG },
        textColor: TV_MUTED,
      },
      grid: {
        vertLines: { color: TV_GRID },
        horzLines: { color: TV_GRID },
      },
      rightPriceScale: {
        borderColor: TV_BORDER,
        scaleMargins: { top: 0.16, bottom: 0.22 },
      },
      timeScale: {
        borderColor: TV_BORDER,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 10,
        minBarSpacing: 6,
        tickMarkFormatter: (timePoint: number) => {
          const d = new Date(timePoint * 1000);
          const hh = d.getUTCHours();
          const mm = d.getUTCMinutes();
          const yyyy = d.getUTCFullYear();
          const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
          const dd = String(d.getUTCDate()).padStart(2, "0");
          if (hh === 0 && mm === 0) return `${yyyy}-${mo}-${dd}`;
          return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        },
      },
      crosshair: {
        vertLine: {
          color: "#758696",
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2a2e39",
        },
        horzLine: {
          color: "#758696",
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2a2e39",
        },
      },
      width: mainChartRef.current.clientWidth,
      height: mainChartRef.current.clientHeight,
    });

    const macdChart = createChart(macdChartRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: TV_BG },
        textColor: TV_MUTED,
      },
      grid: {
        vertLines: { color: TV_GRID },
        horzLines: { color: TV_GRID },
      },
      rightPriceScale: {
        borderColor: TV_BORDER,
        scaleMargins: { top: 0.16, bottom: 0.18 },
      },
      timeScale: {
        borderColor: TV_BORDER,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 10,
        minBarSpacing: 6,
        tickMarkFormatter: (timePoint: number) => {
          const d = new Date(timePoint * 1000);
          const hh = d.getUTCHours();
          const mm = d.getUTCMinutes();
          const yyyy = d.getUTCFullYear();
          const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
          const dd = String(d.getUTCDate()).padStart(2, "0");
          if (hh === 0 && mm === 0) return `${yyyy}-${mo}-${dd}`;
          return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        },
      },
      crosshair: {
        vertLine: {
          color: "#758696",
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2a2e39",
        },
        horzLine: {
          color: "#758696",
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2a2e39",
        },
      },
      width: macdChartRef.current.clientWidth,
      height: macdChartRef.current.clientHeight,
    });

    mainInstanceRef.current = mainChart;
    macdInstanceRef.current = macdChart;

    const candleSeries = mainChart.addSeries(CandlestickSeries, {
      upColor: "#26a69a",
      downColor: "#ef5350",
      borderVisible: true,
      wickUpColor: "#26a69a",
      wickDownColor: "#ef5350",
      borderUpColor: "#26a69a",
      borderDownColor: "#ef5350",
      priceLineVisible: true,
      lastValueVisible: true,
    });
    candleSeries.setData(candleData);
    candleSeriesRef.current = candleSeries;

    candleSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.16, bottom: 0.22 },
      autoScale: true,
    });

    const volumeSeries = mainChart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    mainChart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      borderVisible: false,
    });
    volumeSeries.setData(volumeData);

    const extraSeries: ISeriesApi<"Line">[] = [];

    biSegments.forEach((seg) => {
      const line = mainChart.addSeries(LineSeries, {
        color: "#b2b5be",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      line.setData(
        seg.points.map((p) => ({ time: p.time as Time, value: p.value })),
      );
      extraSeries.push(line);
    });

    zsSegments.forEach((zs) => {
      const top = mainChart.addSeries(LineSeries, {
        color: "rgba(41,98,255,0.55)",
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      top.setData([
        { time: zs.begin as Time, value: zs.high },
        { time: zs.end as Time, value: zs.high },
      ]);
      extraSeries.push(top);

      const bottom = mainChart.addSeries(LineSeries, {
        color: "rgba(41,98,255,0.55)",
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      bottom.setData([
        { time: zs.begin as Time, value: zs.low },
        { time: zs.end as Time, value: zs.low },
      ]);
      extraSeries.push(bottom);
    });

    const macdHist = macdChart.addSeries(HistogramSeries, {
      priceLineVisible: false,
      lastValueVisible: false,
    });
    macdHist.setData(macdBarData);

    const difLine = macdChart.addSeries(LineSeries, {
      color: "#ffeb3b",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    difLine.setData(
      difData.map((x) => ({ time: x.time as Time, value: x.value })),
    );

    const deaLine = macdChart.addSeries(LineSeries, {
      color: "#2196f3",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    deaLine.setData(
      deaData.map((x) => ({ time: x.time as Time, value: x.value })),
    );

    const zeroLine = macdChart.addSeries(LineSeries, {
      color: "rgba(255,255,255,0.2)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    zeroLine.setData(
      macdBarData.map((x) => ({ time: x.time as Time, value: 0 })),
    );

    const total = candleData.length;
    const visibleBars = Math.max(20, Math.floor(total * 0.5));
    const from = Math.max(0, total - visibleBars);
    const to = Math.max(0, total - 1);
    mainChart.timeScale().setVisibleLogicalRange({ from, to });
    macdChart.timeScale().setVisibleLogicalRange({ from, to });

    let syncing = false;

    // ── 梯子 Canvas 重绘 ──────────────────────────────────────────
    const renderLadderCanvas = () => {
      const canvas = ladderCanvasRef.current;
      if (!canvas) return;
      const w = mainChartRef.current?.clientWidth ?? 0;
      const h = mainChartRef.current?.clientHeight ?? 0;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      if (!indicators) return;

      // 黄色先画（在蓝色下层）
      const yellowUpper = buildMaLineData(
        indicators.yellow_upper as MaLinePoint[] | undefined,
      );
      const yellowLower = buildMaLineData(
        indicators.yellow_lower as MaLinePoint[] | undefined,
      );
      if (yellowUpper.length >= 2 && yellowLower.length >= 2) {
        drawLadderBand(
          ctx,
          mainChart,
          candleSeries,
          yellowUpper,
          yellowLower,
          "rgba(255, 214, 0, 0.18)",
          "rgba(255, 214, 0, 0.9)",
        );
      }

      // 蓝色后画（在黄色上层）
      const blueUpper = buildMaLineData(
        indicators.blue_upper as MaLinePoint[] | undefined,
      );
      const blueLower = buildMaLineData(
        indicators.blue_lower as MaLinePoint[] | undefined,
      );
      if (blueUpper.length >= 2 && blueLower.length >= 2) {
        drawLadderBand(
          ctx,
          mainChart,
          candleSeries,
          blueUpper,
          blueLower,
          "rgba(41, 98, 255, 0.35)",
          "rgba(41, 120, 255, 1.0)",
        );
      }
    };

    // ── TD9 overlay ───────────────────────────────────────────────
    const renderTd9Overlay = () => {
      if (!td9OverlayRef.current) return;
      td9OverlayRef.current.innerHTML = "";
      if (!indicators?.td9_labels?.length) return;
      const mainWidth = mainChartRef.current?.clientWidth ?? 0;
      const mainHeight = mainChartRef.current?.clientHeight ?? 0;

      indicators.td9_labels.forEach((item) => {
        if (!item.time || item.price == null) return;
        const ts = toUnixTimestamp(item.time);
        if (!ts) return;
        const x = mainChart.timeScale().timeToCoordinate(ts as Time);
        const y = candleSeries.priceToCoordinate(item.price);
        if (
          x == null ||
          y == null ||
          Number.isNaN(x) ||
          Number.isNaN(y) ||
          x < 0 ||
          x > mainWidth ||
          y < 0 ||
          y > mainHeight
        )
          return;

        const el = document.createElement("div");
        el.textContent = item.text;
        el.style.position = "absolute";
        el.style.left = `${x}px`;
        el.style.top = item.position === "above" ? `${y - 16}px` : `${y + 4}px`;
        el.style.transform = "translateX(-50%)";
        el.style.fontSize = "11px";
        el.style.fontWeight = "700";
        el.style.color = `#${item.color}`;
        el.style.pointerEvents = "none";
        el.style.textShadow = "0 1px 3px rgba(0,0,0,0.9)";
        el.style.lineHeight = "1";
        td9OverlayRef.current?.appendChild(el);
      });
    };

    const syncMain = (range: { from: number; to: number } | null) => {
      if (!range || syncing) return;
      syncing = true;
      macdChart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
      renderZsOverlay();
      renderBspOverlay();
      renderTd9Overlay();
      renderLadderCanvas();
    };

    const syncMacd = (range: { from: number; to: number } | null) => {
      if (!range || syncing) return;
      syncing = true;
      mainChart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
      renderZsOverlay();
      renderBspOverlay();
      renderTd9Overlay();
      renderLadderCanvas();
    };

    mainChart.timeScale().subscribeVisibleLogicalRangeChange(syncMain);
    macdChart.timeScale().subscribeVisibleLogicalRangeChange(syncMacd);

    const clearHover = () => {
      onHoverChange?.(null);
      if (tooltipRef.current) {
        tooltipRef.current.style.display = "none";
        tooltipRef.current.innerHTML = "";
      }
    };

    let hoverTimer: ReturnType<typeof setTimeout> | null = null;

    const renderTooltip = (param: MouseEventParams<Time>) => {
      if (!tooltipRef.current) return;
      if (
        !param.point ||
        !param.time ||
        param.point.x < 0 ||
        param.point.y < 0
      ) {
        if (hoverTimer) {
          clearTimeout(hoverTimer);
          hoverTimer = null;
        }
        clearHover();
        return;
      }

      const key = Number(param.time);
      const snapshot = hoverMap.get(key) || null;
      if (!snapshot || !snapshot.candle) {
        clearHover();
        return;
      }

      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        onHoverChange?.(snapshot);
        if (tooltipRef.current) {
          tooltipRef.current.style.display = "block";
          tooltipRef.current.innerHTML = buildTooltipHtml(snapshot);
        }
      }, 2000);
    };

    const renderZsOverlay = () => {
      if (!zsOverlayRef.current) return;
      zsOverlayRef.current.innerHTML = "";
      const mainWidth = mainChartRef.current?.clientWidth ?? 0;
      const mainHeight = mainChartRef.current?.clientHeight ?? 0;

      zsSegments.forEach((zs) => {
        const x1 = mainChart.timeScale().timeToCoordinate(zs.begin as Time);
        const x2 = mainChart.timeScale().timeToCoordinate(zs.end as Time);
        const y1 = candleSeries.priceToCoordinate(zs.high);
        const y2 = candleSeries.priceToCoordinate(zs.low);
        if (
          x1 == null ||
          x2 == null ||
          y1 == null ||
          y2 == null ||
          Number.isNaN(x1) ||
          Number.isNaN(x2) ||
          Number.isNaN(y1) ||
          Number.isNaN(y2)
        )
          return;

        const left = Math.max(0, Math.min(x1, x2));
        const right = Math.min(mainWidth, Math.max(x1, x2));
        const top = Math.max(0, Math.min(y1, y2));
        const bottom = Math.min(mainHeight, Math.max(y1, y2));
        if (right <= 0 || left >= mainWidth || bottom <= 0 || top >= mainHeight)
          return;

        const el = document.createElement("div");
        el.style.position = "absolute";
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.width = `${Math.max(1, right - left)}px`;
        el.style.height = `${Math.max(1, bottom - top)}px`;
        el.style.background = "rgba(41,98,255,0.12)";
        el.style.border = "1px solid rgba(41,98,255,0.52)";
        el.style.boxSizing = "border-box";
        el.style.pointerEvents = "none";
        el.style.zIndex = "6";
        zsOverlayRef.current?.appendChild(el);
      });
    };

    const createBspMarkerEl = (item: BSPItem, x: number, y: number) => {
      const isBuy = item.is_buy;
      const color = isBuy ? "#26a69a" : "#ef5350";
      const typesText = item.types?.join("/") || (isBuy ? "B" : "S");

      const wrapper = document.createElement("div");
      wrapper.style.position = "absolute";
      wrapper.style.left = `${x}px`;
      wrapper.style.top = `${y}px`;
      wrapper.style.transform = "translate(-50%, -50%)";
      wrapper.style.pointerEvents = "none";
      wrapper.style.zIndex = "8";
      wrapper.style.display = "flex";
      wrapper.style.flexDirection = "column";
      wrapper.style.alignItems = "center";
      wrapper.style.gap = "4px";

      const triangle = document.createElement("div");
      triangle.style.width = "0";
      triangle.style.height = "0";
      triangle.style.borderLeft = "6px solid transparent";
      triangle.style.borderRight = "6px solid transparent";
      if (isBuy) {
        triangle.style.borderTop = "10px solid #26a69a";
      } else {
        triangle.style.borderBottom = "10px solid #ef5350";
      }

      const label = document.createElement("div");
      label.textContent = typesText;
      label.style.fontSize = "10px";
      label.style.lineHeight = "1";
      label.style.fontWeight = "600";
      label.style.color = color;
      label.style.whiteSpace = "nowrap";
      label.style.textShadow = "0 1px 2px rgba(0,0,0,0.35)";

      if (isBuy) {
        wrapper.appendChild(label);
        wrapper.appendChild(triangle);
      } else {
        wrapper.appendChild(triangle);
        wrapper.appendChild(label);
      }
      return wrapper;
    };

    const renderBspOverlay = () => {
      if (!bspOverlayRef.current) return;
      bspOverlayRef.current.innerHTML = "";
      const mainWidth = mainChartRef.current?.clientWidth ?? 0;
      const mainHeight = mainChartRef.current?.clientHeight ?? 0;

      data.bsp_list.forEach((item) => {
        if (!item.time || item.price == null) return;
        const ts = toUnixTimestamp(item.time);
        if (!ts) return;
        const x = mainChart.timeScale().timeToCoordinate(ts as Time);
        const yBase = candleSeries.priceToCoordinate(item.price);
        if (
          x == null ||
          yBase == null ||
          Number.isNaN(x) ||
          Number.isNaN(yBase) ||
          x < 0 ||
          x > mainWidth ||
          yBase < 0 ||
          yBase > mainHeight
        )
          return;
        const y = item.is_buy ? yBase + 18 : yBase - 18;
        const el = createBspMarkerEl(item, x, y);
        bspOverlayRef.current?.appendChild(el);
      });
    };

    mainChart.subscribeCrosshairMove(renderTooltip);
    macdChart.subscribeCrosshairMove(renderTooltip);

    clearHover();
    renderZsOverlay();
    renderBspOverlay();
    renderTd9Overlay();
    renderLadderCanvas();

    const resize = () => {
      if (!mainInstanceRef.current || !macdInstanceRef.current) return;
      if (mainChartRef.current) {
        mainInstanceRef.current.applyOptions({
          width: mainChartRef.current.clientWidth,
          height: mainChartRef.current.clientHeight,
        });
      }
      if (macdChartRef.current) {
        macdInstanceRef.current.applyOptions({
          width: macdChartRef.current.clientWidth,
          height: macdChartRef.current.clientHeight,
        });
      }
      requestAnimationFrame(() => {
        renderZsOverlay();
        renderBspOverlay();
        renderTd9Overlay();
        renderLadderCanvas();
      });
    };

    window.addEventListener("resize", resize);

    return () => {
      window.removeEventListener("resize", resize);
      mainChart.unsubscribeCrosshairMove(renderTooltip);
      macdChart.unsubscribeCrosshairMove(renderTooltip);
      mainInstanceRef.current = null;
      macdInstanceRef.current = null;
      candleSeriesRef.current = null;
      maSeriesRef.current = [];
      extraSeries.length = 0;
      mainChart.remove();
      macdChart.remove();
    };
  }, [data, onHoverChange, indicators]);

  // ── Effect 2：MA 线更新，梯子改由 Canvas 绘制不在此处理 ──────────
  useEffect(() => {
    const mainChart = mainInstanceRef.current;
    if (!mainChart) return;

    const currentRange = mainChart.timeScale().getVisibleLogicalRange();

    maSeriesRef.current.forEach((s) => {
      try {
        mainChart.removeSeries(s);
      } catch {
        /* ignore */
      }
    });
    maSeriesRef.current = [];

    if (!indicators) {
      if (td9OverlayRef.current) td9OverlayRef.current.innerHTML = "";
      if (ladderCanvasRef.current) {
        const ctx = ladderCanvasRef.current.getContext("2d");
        if (ctx)
          ctx.clearRect(
            0,
            0,
            ladderCanvasRef.current.width,
            ladderCanvasRef.current.height,
          );
      }
      if (currentRange)
        mainChart.timeScale().setVisibleLogicalRange(currentRange);
      return;
    }

    MA_CONFIGS.forEach(({ key, color, label, lineWidth }) => {
      const points = indicators[key] as MaLinePoint[] | undefined;
      const lineData = buildMaLineData(points);
      if (lineData.length === 0) return;

      const maSeries = mainChart.addSeries(LineSeries, {
        color,
        lineWidth: lineWidth as 1 | 2 | 3 | 4,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
        title: label,
      });
      maSeries.setData(lineData);
      maSeriesRef.current.push(maSeries);
    });

    if (currentRange)
      mainChart.timeScale().setVisibleLogicalRange(currentRange);

    return () => {
      maSeriesRef.current.forEach((s) => {
        try {
          mainChart.removeSeries(s);
        } catch {
          /* ignore */
        }
      });
      maSeriesRef.current = [];
      if (td9OverlayRef.current) td9OverlayRef.current.innerHTML = "";
    };
  }, [indicators]);

  if (!data) {
    return (
      <div className="tv-chart-shell">
        <div className="tv-chart-empty">loading ... </div>
      </div>
    );
  }

  return (
    <div className="tv-chart-shell">
      <div
        ref={tooltipRef}
        className="tv-floating-tooltip"
        style={{ display: "none" }}
      />
      <div className="tv-price-pane">
        {/* 梯子 canvas — zIndex:2，在 K 线下方，不遮挡蜡烛 */}
        <canvas
          ref={ladderCanvasRef}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 2,
          }}
        />
        <div
          ref={zsOverlayRef}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 5,
          }}
        />
        <div
          ref={bspOverlayRef}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 8,
          }}
        />
        <div
          ref={td9OverlayRef}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 7,
          }}
        />
        <div ref={mainChartRef} className="tv-chart-canvas" />
      </div>
      <div className="tv-macd-pane">
        <div ref={macdChartRef} className="tv-chart-canvas" />
      </div>
    </div>
  );
}

function buildTooltipHtml(snapshot: HoverSnapshot | null) {
  if (!snapshot) return "";
  const candle = snapshot.candle;
  const macd = snapshot.macd;
  const bspText =
    snapshot.bsps.length > 0
      ? snapshot.bsps
          .map(
            (item) =>
              `${item.is_buy ? "买点" : "卖点"} ${item.types.join("/")}${
                item.price != null ? ` @ ${formatPrice(item.price)}` : ""
              }`,
          )
          .join("<br/>")
      : "—";

  return `
    <div class="tv-tooltip-block">
      <div class="tv-tooltip-time">${snapshot.timeLabel || "--"}</div>
      <div class="tv-tooltip-grid">
        <span class="tv-dot tv-dot-macd"></span>
        <span class="tv-k">MACD</span>
        <span class="tv-v">${macd ? formatPrice(macd.macd, 4) : "—"}</span>
        <span class="tv-dot tv-dot-dif"></span>
        <span class="tv-k">DIF</span>
        <span class="tv-v">${macd ? formatPrice(macd.dif, 4) : "—"}</span>
        <span class="tv-dot tv-dot-dea"></span>
        <span class="tv-k">DEA</span>
        <span class="tv-v">${macd ? formatPrice(macd.dea, 4) : "—"}</span>
      </div>
      <div class="tv-tooltip-time">${snapshot.timeLabel || "--"}</div>
      <div class="tv-tooltip-grid">
        <span class="tv-dot ${
          candle && candle.close >= candle.open ? "tv-dot-up" : "tv-dot-down"
        }"></span>
        <span class="tv-k">K线</span>
        <span class="tv-v">${candle ? (candle.close >= candle.open ? "上涨" : "下跌") : "—"}</span>
        <span class="tv-mini-dot"></span>
        <span class="tv-k">open</span>
        <span class="tv-v">${candle ? formatPrice(candle.open) : "—"}</span>
        <span class="tv-mini-dot"></span>
        <span class="tv-k">close</span>
        <span class="tv-v">${candle ? formatPrice(candle.close) : "—"}</span>
        <span class="tv-mini-dot"></span>
        <span class="tv-k">lowest</span>
        <span class="tv-v">${candle ? formatPrice(candle.low) : "—"}</span>
        <span class="tv-mini-dot"></span>
        <span class="tv-k">highest</span>
        <span class="tv-v">${candle ? formatPrice(candle.high) : "—"}</span>
        <span class="tv-dot tv-dot-bi"></span>
        <span class="tv-k">笔</span>
        <span class="tv-v">${snapshot.biLabel || "—"}</span>
        <span class="tv-dot tv-dot-bsp"></span>
        <span class="tv-k">买卖点</span>
        <span class="tv-v">${bspText}</span>
      </div>
    </div>
  `;
}
