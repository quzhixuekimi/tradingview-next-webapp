import type { ChanAnalyzeResponse, ChanIndicatorsResponse } from "@/types/chan";

const API_BASE = (process.env.NEXT_PUBLIC_CHAN_API_BASE || "/api").replace(
  /\/$/,
  "",
);

type FetchChanAnalyzePayload = {
  symbol: string;
  k_type?: string;
};

type ErrorLike = {
  detail?: unknown;
  message?: string;
};

function mapKTypeToLevel(kType?: string) {
  switch (kType) {
    case "K_240M":
      return "4H";
    case "K_120M":
      return "2H";
    case "K_60M":
      return "1H";
    case "K_DAY":
    default:
      return "1D";
  }
}

export async function fetchChanAnalyze(
  payload: FetchChanAnalyzePayload,
): Promise<ChanAnalyzeResponse> {
  const body = {
    code: payload.symbol.trim().toUpperCase(),
    level: mapKTypeToLevel(payload.k_type),
    recent_months: 3,
  };

  const res = await fetch(`${API_BASE}/chan/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const text = await res.text();
  let json: ChanAnalyzeResponse | ErrorLike;

  try {
    json = JSON.parse(text) as ChanAnalyzeResponse | ErrorLike;
  } catch {
    throw new Error(`HTTP ${res.status}: ${text || "请求失败"}`);
  }

  if (!res.ok) {
    const err = json as ErrorLike;
    throw new Error(
      `HTTP ${res.status}: ${JSON.stringify(
        err.detail ?? err.message ?? json,
      )}`,
    );
  }

  const typed = json as ChanAnalyzeResponse;

  if (typed.code !== 0) {
    throw new Error(typed.message || "接口返回异常");
  }

  return typed;
}

export async function fetchChanIndicators(
  payload: FetchChanAnalyzePayload,
): Promise<ChanIndicatorsResponse> {
  const body = {
    code: payload.symbol.trim().toUpperCase(),
    level: mapKTypeToLevel(payload.k_type),
    recent_months: 3,
  };

  const res = await fetch(`${API_BASE}/chan/indicators`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const text = await res.text();
  let json: ChanIndicatorsResponse | ErrorLike;

  try {
    json = JSON.parse(text) as ChanIndicatorsResponse | ErrorLike;
  } catch {
    throw new Error(`HTTP ${res.status}: ${text || "请求失败"}`);
  }

  if (!res.ok) {
    const err = json as ErrorLike;
    throw new Error(
      `HTTP ${res.status}: ${JSON.stringify(
        err.detail ?? err.message ?? json,
      )}`,
    );
  }

  const typed = json as ChanIndicatorsResponse;

  if (typed.code !== 0) {
    throw new Error(typed.message || "接口返回异常");
  }

  return typed;
}
