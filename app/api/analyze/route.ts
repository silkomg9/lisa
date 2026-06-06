import { NextResponse } from "next/server";

type ResultRow = {
  sheet: string;
  field: string;
  value: string;
  status: "extracted" | "required" | "edited";
};

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const templateName = String(formData.get("templateName") ?? "조사 템플릿");
    const sheets = parseSheets(formData.get("sheets"));
    const files = formData.getAll("files").filter((file): file is File => file instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ error: "분석할 파일이 없습니다." }, { status: 400 });
    }

    const apiKey = process.env.GENSPARK_API_KEY;
    const apiUrl = process.env.GENSPARK_API_URL || "https://cogen.singulariti.io/v1/chat/completions";

    if (apiKey) {
      const aiResult = await analyzeWithGenspark({ apiKey, apiUrl, templateName, sheets, files });
      return NextResponse.json(aiResult);
    }

    return NextResponse.json(createFallbackResult({ templateName, sheets, files }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "문서 분석 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

async function analyzeWithGenspark({
  apiKey,
  apiUrl,
  templateName,
  sheets,
  files
}: {
  apiKey: string;
  apiUrl: string;
  templateName: string;
  sheets: string[];
  files: File[];
}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const fileDescriptions = files.map((file) => `${file.name} (${file.type || "unknown"}, ${file.size} bytes)`);
    const prompt = [
      "업로드된 마을 조사 문서를 분석해 템플릿 기반 결과표 JSON을 만들어주세요.",
      `템플릿: ${templateName}`,
      `시트: ${sheets.join(", ")}`,
      `파일: ${fileDescriptions.join(", ")}`,
      "응답은 JSON만 반환하세요. 형식: {\"summary\":\"...\",\"rows\":[{\"sheet\":\"...\",\"field\":\"...\",\"value\":\"...\",\"status\":\"extracted|required\"}]}"
    ].join("\n");

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.GENSPARK_MODEL ?? "default",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        stream: false
      }),
      signal: controller.signal
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`Genspark API 오류 (${response.status}): ${responseText.slice(0, 300)}`);
    }

    const parsed = parseAiResponse(responseText);
    if (parsed.rows.length === 0) {
      throw new Error("Genspark 응답에서 결과 행을 찾지 못했습니다.");
    }

    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}

function parseAiResponse(responseText: string): { summary: string; rows: ResultRow[] } {
  const raw = JSON.parse(responseText) as {
    summary?: string;
    rows?: ResultRow[];
    choices?: { message?: { content?: string } }[];
  };

  if (Array.isArray(raw.rows)) {
    return normalizeResult(raw.summary ?? "Genspark 분석이 완료되었습니다.", raw.rows);
  }

  const content = raw.choices?.[0]?.message?.content;
  if (!content) {
    return { summary: "Genspark 분석이 완료되었습니다.", rows: [] };
  }

  const jsonText = content.match(/\{[\s\S]*\}/)?.[0] ?? content;
  const parsedContent = JSON.parse(jsonText) as { summary?: string; rows?: ResultRow[] };
  return normalizeResult(parsedContent.summary ?? "Genspark 분석이 완료되었습니다.", parsedContent.rows ?? []);
}

function normalizeResult(summary: string, rows: ResultRow[]) {
  return {
    summary,
    rows: rows.map((row) => ({
      sheet: row.sheet || "기본정보",
      field: row.field || "항목",
      value: row.value || "",
      status: row.value ? row.status === "edited" ? "edited" : "extracted" : "required"
    }))
  };
}

function createFallbackResult({ templateName, sheets, files }: { templateName: string; sheets: string[]; files: File[] }) {
  const firstSheet = sheets[0] ?? "기본정보";
  const secondSheet = sheets[1] ?? "문서현황";
  const thirdSheet = sheets[2] ?? "추출결과";

  return {
    summary: `Genspark API URL이 설정되지 않아 데모 분석으로 완료했습니다. ${files.length}개 파일을 ${templateName} 기준으로 검토 화면에 넘겼습니다.`,
    rows: [
      { sheet: firstSheet, field: "선택 템플릿", value: templateName, status: "extracted" },
      { sheet: firstSheet, field: "업로드 파일 수", value: String(files.length), status: "extracted" },
      { sheet: secondSheet, field: "첫 번째 파일명", value: files[0]?.name ?? "", status: files[0]?.name ? "extracted" : "required" },
      { sheet: thirdSheet, field: "최근 인구 변화", value: "", status: "required" },
      { sheet: thirdSheet, field: "주요 마을 자원", value: "", status: "required" }
    ] satisfies ResultRow[]
  };
}

function parseSheets(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
