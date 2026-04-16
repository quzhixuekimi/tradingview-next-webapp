"use client";

import { useEffect, useMemo, useState } from "react";
import ChanChart from "@/components/ChanChart";
import { fetchChanAnalyze, fetchChanIndicators } from "@/services/chanApi";
import type {
  ChanAnalyzeData,
  ChanAnalyzeRequest,
  ChanIndicatorsData,
  HoverSnapshot,
  RawKLineItem,
} from "@/types/chan";
import { formatPrice, getChangeColor, getChangeText } from "@/lib/chartMapper";

type LevelType = "1D" | "4H" | "2H" | "1H";

const LEVEL_TO_KTYPE: Record<LevelType, string> = {
  "1D": "K_DAY",
  "4H": "K_240M",
  "2H": "K_120M",
  "1H": "K_60M",
};

function IconSearch() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" stroke="#787b86" strokeWidth="2" />
      <path
        d="M20 20L16.65 16.65"
        stroke="#787b86"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconLineChart() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 18L10 12L14 15L20 8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 8H16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M20 8V12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 8.5A3.5 3.5 0 1 0 12 15.5A3.5 3.5 0 1 0 12 8.5Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M19.4 15A1.7 1.7 0 0 0 19.74 16.87L19.8 16.93A2 2 0 1 1 16.97 19.76L16.91 19.7A1.7 1.7 0 0 0 15.04 19.36A1.7 1.7 0 0 0 14 20.9V21A2 2 0 1 1 10 21V20.9A1.7 1.7 0 0 0 8.96 19.36A1.7 1.7 0 0 0 7.09 19.7L7.03 19.76A2 2 0 1 1 4.2 16.93L4.26 16.87A1.7 1.7 0 0 0 4.6 15A1.7 1.7 0 0 0 3.06 14H3A2 2 0 1 1 3 10H3.06A1.7 1.7 0 0 0 4.6 9A1.7 1.7 0 0 0 4.26 7.13L4.2 7.07A2 2 0 1 1 7.03 4.24L7.09 4.3A1.7 1.7 0 0 0 8.96 4.64A1.7 1.7 0 0 0 10 3.1V3A2 2 0 1 1 14 3V3.1A1.7 1.7 0 0 0 15.04 4.64A1.7 1.7 0 0 0 16.91 4.3L16.97 4.24A2 2 0 1 1 19.8 7.07L19.74 7.13A1.7 1.7 0 0 0 19.4 9A1.7 1.7 0 0 0 20.94 10H21A2 2 0 1 1 21 14H20.94A1.7 1.7 0 0 0 19.4 15Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconMaximize() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 3H3V8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 3H21V8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 21H3V16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 21H21V16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconCamera() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 7H7L8.5 5H15.5L17 7H20A2 2 0 0 1 22 9V18A2 2 0 0 1 20 20H4A2 2 0 0 1 2 18V9A2 2 0 0 1 4 7Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13" r="4" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export default function Page() {
  const [symbol, setSymbol] = useState("TSLA");
  const [level, setLevel] = useState<LevelType>("1D");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<ChanAnalyzeData | null>(null);
  const [indicators, setIndicators] = useState<ChanIndicatorsData | null>(null);
  const [showIndicators, setShowIndicators] = useState(false);
  const [hovered, setHovered] = useState<HoverSnapshot | null>(null);

  const requestPayload = useMemo<ChanAnalyzeRequest>(() => {
    return {
      symbol: symbol.trim().toUpperCase(),
      market: "US",
      k_type: LEVEL_TO_KTYPE[level],
      data_src: "custom:AkshareDataAPI.CAkshareUSDailyAPI",
      autype: "QFQ",
    };
  }, [symbol, level]);

  const fetchData = async (payload = requestPayload) => {
    setLoading(true);
    setError("");

    if (payload.k_type === "K_DAY") {
      setShowIndicators(false);
      setIndicators(null);
    }

    try {
      const res = await fetchChanAnalyze(payload);
      setData(res.data);
      setHovered(null);

      // 如果 indicators 已开启，重新拉一次
      if (showIndicators) {
        try {
          const indRes = await fetchChanIndicators(payload);
          setIndicators(indRes.data);
        } catch {
          setIndicators(null);
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "请求失败";
      setData(null);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleIndicators = async () => {
    if (level === "1D") return;

    if (showIndicators) {
      setShowIndicators(false);
      setIndicators(null);
      return;
    }

    setShowIndicators(true);
    try {
      const indRes = await fetchChanIndicators(requestPayload);
      setIndicators(indRes.data);
    } catch {
      setIndicators(null);
    }
  };

  useEffect(() => {
    void fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayCandle: RawKLineItem | null = hovered?.candle ?? null;
  const prevCandle: RawKLineItem | null | undefined = hovered?.prevCandle;

  const changeColor = getChangeColor(displayCandle, prevCandle);
  const changeText = getChangeText(displayCandle, prevCandle);
  const valueColor =
    displayCandle && displayCandle.close >= displayCandle.open
      ? "#26a69a"
      : "#ef5350";

  return (
    <main className="tv-app">
      <header className="tv-topbar">
        <div className="tv-topbar-left">
          <div className="tv-symbol-box">
            <IconSearch />
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") void fetchData();
              }}
              placeholder="Symbol"
              className="tv-symbol-input"
            />
          </div>

          <div className="tv-divider" />

          <div className="tv-level-group">
            {(["1D", "4H", "2H", "1H"] as LevelType[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setLevel(item);
                  if (item === "1D") {
                    setShowIndicators(false);
                    setIndicators(null);
                  }
                  // 自动加载对应级别数据
                  const newPayload: ChanAnalyzeRequest = {
                    symbol: symbol.trim().toUpperCase(),
                    market: "US",
                    k_type: LEVEL_TO_KTYPE[item],
                    data_src: "custom:AkshareDataAPI.CAkshareUSDailyAPI",
                    autype: "QFQ",
                  };
                  void fetchData(newPayload);
                }}
                className={`tv-level-btn ${level === item ? "active" : ""}`}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="tv-divider" />

          <button
            type="button"
            className={`tv-ghost-btn${showIndicators ? " active" : ""}`}
            onClick={() => void handleToggleIndicators()}
            title={level === "1D" ? "Indicators 在 1D 模式下不可用" : ""}
          >
            <IconLineChart />
            <span>Indicators</span>
          </button>
        </div>

        <div className="tv-topbar-right">
          <IconSettings />
          <IconMaximize />
          <IconCamera />
        </div>
      </header>

      <section className="tv-content">
        {error ? (
          <div className="tv-error">{error}</div>
        ) : (
          <div className="tv-stage">
            {displayCandle ? (
              <div className="tv-ohlc-strip">
                <div className="tv-ohlc-item">
                  <span className="tv-ohlc-key">O</span>
                  <span className="tv-ohlc-value" style={{ color: valueColor }}>
                    {formatPrice(displayCandle.open)}
                  </span>
                </div>
                <div className="tv-ohlc-item">
                  <span className="tv-ohlc-key">H</span>
                  <span className="tv-ohlc-value" style={{ color: valueColor }}>
                    {formatPrice(displayCandle.high)}
                  </span>
                </div>
                <div className="tv-ohlc-item">
                  <span className="tv-ohlc-key">L</span>
                  <span className="tv-ohlc-value" style={{ color: valueColor }}>
                    {formatPrice(displayCandle.low)}
                  </span>
                </div>
                <div className="tv-ohlc-item">
                  <span className="tv-ohlc-key">C</span>
                  <span className="tv-ohlc-value" style={{ color: valueColor }}>
                    {formatPrice(displayCandle.close)}
                  </span>
                </div>
                {changeText ? (
                  <div
                    className="tv-ohlc-change"
                    style={{ color: changeColor }}
                  >
                    {changeText}
                  </div>
                ) : null}
              </div>
            ) : null}

            <ChanChart
              data={data}
              indicators={showIndicators ? indicators : null}
              onHoverChange={setHovered}
            />
          </div>
        )}
      </section>
    </main>
  );
}
