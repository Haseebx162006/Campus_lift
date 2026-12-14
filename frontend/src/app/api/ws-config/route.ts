import { NextResponse, connection } from "next/server";

function toWsBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("https://")) {
    return `wss://${trimmed.slice("https://".length)}`;
  }
  if (trimmed.startsWith("http://")) {
    return `ws://${trimmed.slice("http://".length)}`;
  }
  if (trimmed.startsWith("wss://") || trimmed.startsWith("ws://")) {
    return trimmed;
  }
  return `wss://${trimmed}`;
}

export async function GET() {
  await connection();
  const raw =
    process.env.NEXT_PUBLIC_WS_URL ||
    process.env.WS_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.BACKEND_URL ||
    "http://127.0.0.1:8000";

  return NextResponse.json(
    {
      wsBaseUrl: toWsBaseUrl(raw),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
