export const reservationStatusLabels: Record<"RESERVED" | "CANCELED" | "COMPLETED", string> = {
  RESERVED: "予約中",
  CANCELED: "キャンセル済",
  COMPLETED: "利用完了",
};

export const reservationStatusClasses: Record<"RESERVED" | "CANCELED" | "COMPLETED", string> = {
  RESERVED: "bg-blue-50 text-blue-700",
  CANCELED: "bg-slate-100 text-slate-500",
  COMPLETED: "bg-emerald-50 text-emerald-700",
};
