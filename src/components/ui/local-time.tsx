"use client";

import { useEffect, useState } from "react";

const FORMATS: Record<"date" | "datetime", Intl.DateTimeFormatOptions> = {
  date: { month: "short", day: "numeric", year: "numeric" },
  datetime: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
};

/** Formats in the viewer's timezone; blank until mounted so server and client markup match. */
export function LocalTime({ value, format = "datetime" }: { value: string; format?: "date" | "datetime" }) {
  const [text, setText] = useState("");
  useEffect(() => setText(new Date(value).toLocaleString(undefined, FORMATS[format])), [value, format]);
  return <time dateTime={value}>{text}</time>;
}
