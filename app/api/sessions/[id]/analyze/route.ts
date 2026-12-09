import { NextResponse } from "next/server";
import { AnalysisError, analyzeSession, hasAnalysisModel } from "@/lib/analysis";
import { getStoredAnalysis, saveAnalysis } from "@/lib/analysis-store";
import { hasDatabase } from "@/lib/db";
import { getSessionTurns } from "@/lib/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!id?.trim()) {
    return NextResponse.json({ error: "Missing session id" }, { status: 400 });
  }

  if (!hasAnalysisModel()) {
    return NextResponse.json(
      {
        error:
          "AI analysis is not configured. Add OPENCODE_API_KEY to .env.local and restart the server.",
      },
      { status: 503 },
    );
  }

  if (!hasDatabase()) {
    return NextResponse.json(
      { error: "AI analysis needs DATABASE_URL to read the session transcript." },
      { status: 503 },
    );
  }

  const refresh = new URL(request.url).searchParams.get("refresh") === "1";

  try {
    if (!refresh) {
      const stored = await getStoredAnalysis(id);
      if (stored) {
        return NextResponse.json({ analysis: stored, cached: true });
      }
    }

    const turns = await getSessionTurns(id);
    if (turns.length === 0) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const analysis = await analyzeSession(id, turns);
    await saveAnalysis(analysis);
    return NextResponse.json({ analysis, cached: false });
  } catch (err) {
    if (err instanceof AnalysisError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[analysis] failed to analyze session", err);
    return NextResponse.json(
      { error: "AI analysis failed. Check the server logs and retry." },
      { status: 500 },
    );
  }
}
