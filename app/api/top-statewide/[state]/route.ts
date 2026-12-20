import { NextResponse } from "next/server";
import { STATIC_JSON_CACHE } from "@/lib/staticJsonCache";
import { topStatewideCounties, topStatewideStates } from "@/lib/topStatewide";

// Static JSON: the county results of one state's two races on /analysis/top-performance.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return topStatewideStates().map((s) => ({ state: s.abbr }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ state: string }> }) {
  const { state } = await params;
  const counties = topStatewideCounties(state);
  if (!counties) return NextResponse.json({ error: "unknown state" }, { status: 404 });
  return NextResponse.json(counties, { headers: { "Cache-Control": STATIC_JSON_CACHE } });
}
