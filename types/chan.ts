export type RawKLineItem = {
  idx: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number | null;
};

export type BiItem = {
  idx: number;
  dir?: string | null;
  is_sure: boolean;
  seg_idx?: number | null;
  begin_klu_idx?: number | null;
  end_klu_idx?: number | null;
  begin_time?: string | null;
  end_time?: string | null;
  begin_price?: number | null;
  end_price?: number | null;
};

export type ZSItem = {
  idx: number;
  begin_bi_idx?: number | null;
  end_bi_idx?: number | null;
  bi_in_idx?: number | null;
  bi_out_idx?: number | null;
  begin_time?: string | null;
  end_time?: string | null;
  low?: number | null;
  high?: number | null;
  peak_low?: number | null;
  peak_high?: number | null;
  bi_idx_list: number[];
};

export type BSPItem = {
  idx: number;
  bi_idx?: number | null;
  klu_idx?: number | null;
  time?: string | null;
  price?: number | null;
  is_buy: boolean;
  types: string[];
  is_sure?: boolean | null;
};

export type MacdItem = {
  time: string;
  dif: number;
  dea: number;
  macd: number;
};

export type ChanAnalyzeSummary = {
  raw_kline_count: number;
  bi_count: number;
  zs_count: number;
  bsp_count: number;
};

export type ChanAnalyzeData = {
  symbol: string;
  market: string;
  level: string;
  cache_file: string;
  summary: ChanAnalyzeSummary;
  raw_kline_list: RawKLineItem[];
  bi_list: BiItem[];
  zs_list: ZSItem[];
  bsp_list: BSPItem[];
  macd_list: MacdItem[];
};

export type ChanAnalyzeResponse = {
  code: number;
  message: string;
  data: ChanAnalyzeData;
};

export type ChanAnalyzeRequest = {
  symbol: string;
  market?: string;
  k_type?: string;
  begin_time?: string;
  end_time?: string;
  data_src?: string;
  autype?: string;
};

export type HoverSnapshot = {
  candle: RawKLineItem | null;
  prevCandle?: RawKLineItem | null;
  macd?: MacdItem | null;
  bsps: BSPItem[];
  biLabel?: string;
  timeLabel: string;
};

export type MaLinePoint = {
  time: string;
  value: number;
};

export type IndicatorLinePoint = MaLinePoint;

export type ChanIndicatorsData = {
  ma55?: MaLinePoint[];
  ma60?: MaLinePoint[];
  ma65?: MaLinePoint[];
  ma120?: MaLinePoint[];
  ma250?: MaLinePoint[];
  blue_upper?: IndicatorLinePoint[];
  blue_lower?: IndicatorLinePoint[];
  yellow_upper?: IndicatorLinePoint[];
  yellow_lower?: IndicatorLinePoint[];
  td9_labels?: Td9Label[]; // ← 加这一行
};

export type ChanIndicatorsResponse = {
  code: number;
  message: string;
  data: ChanIndicatorsData;
};

export type Td9Label = {
  time: string;
  price: number;
  text: string;
  position: "above" | "below";
  color: string; // 不带#，如 "FF00FF"
};
