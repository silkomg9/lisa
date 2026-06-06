"use client";

import {
  AlertCircle,
  ArrowRight,
  Check,
  ClipboardList,
  Download,
  FileArchive,
  FileText,
  Link as LinkIcon,
  Loader2,
  LockKeyhole,
  PencilLine,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  UploadCloud
} from "lucide-react";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { firebaseProjectId, getFirebaseAnalytics } from "../lib/firebase";

type Stage = "select" | "upload" | "analyze" | "review" | "done";
type AnalysisStatus = "idle" | "running" | "completed" | "failed";

type Template = {
  id: string;
  name: string;
  organization: string;
  description: string;
  sheets: string[];
};

type ResultRow = {
  sheet: string;
  field: string;
  value: string;
  status: "extracted" | "required" | "edited";
};

type AnalyzeResponse = {
  rows?: ResultRow[];
  summary?: string;
  error?: string;
};

const templates: Template[] = [
  {
    id: "village-resource",
    name: "마을 자원 조사 보고",
    organization: "지역공동체 사업",
    description: "마을 기본현황, 인구 변화, 공동시설, 자원 현황을 다중 시트로 정리합니다.",
    sheets: ["기본정보", "인구/면적", "사업현황", "자원현황", "공동자산"]
  },
  {
    id: "visit-report",
    name: "현장 방문 보고서",
    organization: "공익 프로젝트",
    description: "방문 일지와 인터뷰 내용을 바탕으로 현장 상황과 후속 과제를 정리합니다.",
    sheets: ["방문개요", "관찰기록", "인터뷰", "이슈", "제안"]
  },
  {
    id: "proposal-survey",
    name: "마을 제안 조사표",
    organization: "지원사업 신청",
    description: "질문지, 참고자료, 회의 기록에서 제안서용 핵심 항목을 추출합니다.",
    sheets: ["사업개요", "필요성", "대상", "예산", "성과지표"]
  }
];

const initialRows: ResultRow[] = [
  { sheet: "기본정보", field: "마을명", value: "솔빛마을", status: "extracted" },
  { sheet: "기본정보", field: "조사일", value: "2026-06-06", status: "extracted" },
  { sheet: "인구/면적", field: "최근 인구 변화", value: "", status: "required" },
  { sheet: "사업현황", field: "추진 중인 공동사업", value: "마을회관 리모델링, 돌봄 프로그램", status: "extracted" },
  { sheet: "자원현황", field: "주요 자원", value: "공동 텃밭, 작은 도서관, 주민 모임 공간", status: "edited" }
];

const stages: { id: Stage; label: string }[] = [
  { id: "select", label: "템플릿" },
  { id: "upload", label: "업로드" },
  { id: "analyze", label: "분석" },
  { id: "review", label: "검토" },
  { id: "done", label: "완료" }
];

export default function Home() {
  const [stage, setStage] = useState<Stage>("select");
  const [selectedTemplate, setSelectedTemplate] = useState<Template>(templates[0]);
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<ResultRow[]>(initialRows);
  const [analyticsReady, setAnalyticsReady] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>("idle");
  const [analysisSummary, setAnalysisSummary] = useState("");
  const [analysisError, setAnalysisError] = useState("");

  const currentStageIndex = stages.findIndex((item) => item.id === stage);
  const requiredCount = rows.filter((row) => row.status === "required").length;

  const fileSummary = useMemo(() => {
    if (files.length === 0) return "PDF, DOCX, HWP 파일을 여러 개 올릴 수 있습니다.";
    return `${files.length}개 파일 선택됨`;
  }, [files.length]);

  useEffect(() => {
    getFirebaseAnalytics()
      .then((analytics) => setAnalyticsReady(Boolean(analytics)))
      .catch(() => setAnalyticsReady(false));
  }, []);

  const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFiles = Array.from(event.target.files ?? []);
    setFiles((prev) => [...prev, ...nextFiles]);
    setAnalysisStatus("idle");
    setAnalysisError("");
  };

  const startAnalysis = async () => {
    if (files.length === 0 || analysisStatus === "running") return;

    setStage("analyze");
    setAnalysisStatus("running");
    setAnalysisError("");
    setAnalysisSummary("");

    const formData = new FormData();
    formData.append("templateId", selectedTemplate.id);
    formData.append("templateName", selectedTemplate.name);
    formData.append("sheets", JSON.stringify(selectedTemplate.sheets));
    files.forEach((file) => formData.append("files", file));

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData
      });
      const data = (await response.json()) as AnalyzeResponse;

      if (!response.ok) {
        throw new Error(data.error ?? "문서 분석 요청에 실패했습니다.");
      }

      setRows(data.rows?.length ? data.rows : initialRows);
      setAnalysisSummary(data.summary ?? "분석이 완료되었습니다.");
      setAnalysisStatus("completed");
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "문서 분석 중 알 수 없는 오류가 발생했습니다.");
      setAnalysisStatus("failed");
    }
  };

  const updateRow = (index: number, value: string) => {
    setRows((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index ? { ...row, value, status: value ? "edited" : "required" } : row
      )
    );
  };

  return (
    <main className="min-h-screen">
      <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-5 md:px-8">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-leaf-500 text-white shadow-soft">
            <ClipboardList size={20} />
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">마을조사 AI</p>
            <p className="text-xs text-muted">비로그인 문서 정리 MVP</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold text-ink shadow-sm">
            <LockKeyhole size={16} />
            관리자
          </button>
          <div className="hidden h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-xs font-bold text-leaf-700 shadow-sm md:inline-flex">
            <span className={`h-2 w-2 rounded-full ${analyticsReady ? "bg-leaf-500" : "bg-line"}`} />
            Firebase {firebaseProjectId}
          </div>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-10 pt-8 md:grid-cols-[1fr_420px] md:px-8 md:pt-14">
        <div className="flex flex-col justify-center">
          <div className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-leaf-700 shadow-sm">
            <ShieldCheck size={16} />
            원본 파일은 처리 후 삭제, 결과물은 7일 보관
          </div>
          <h1 className="max-w-4xl text-4xl font-bold leading-tight text-ink md:text-6xl">
            현장 조사 문서를 결과표로 바로 정리합니다
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted md:text-lg">
            방문 일지, 질문지, 참고자료를 올리면 선택한 템플릿 기준으로 문서 유형을 분류하고 다중 시트 결과
            초안을 만듭니다.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              onClick={() => setStage("select")}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-leaf-500 px-6 text-sm font-bold text-white shadow-soft transition hover:bg-leaf-700"
            >
              작업 시작
              <ArrowRight size={18} />
            </button>
            <button className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-white px-6 text-sm font-bold text-ink transition hover:border-leaf-300">
              <FileText size={18} />
              지원 형식 보기
            </button>
          </div>
        </div>

        <div className="rounded-[8px] border border-line bg-white p-5 shadow-soft">
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div>
              <p className="text-sm font-bold text-ink">작업 진행</p>
              <p className="mt-1 text-xs text-muted">템플릿 선택부터 다운로드까지</p>
            </div>
            <Sparkles className="text-leaf-500" size={22} />
          </div>
          <div className="mt-5 space-y-4">
            {stages.map((item, index) => {
              const active = index <= currentStageIndex;
              return (
                <div key={item.id} className="flex items-center gap-3">
                  <div
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                      active ? "bg-leaf-500 text-white" : "bg-canvas text-muted"
                    }`}
                  >
                    {active ? <Check size={15} /> : index + 1}
                  </div>
                  <div className="h-2 flex-1 rounded-full bg-canvas">
                    <div className={`h-2 rounded-full ${active ? "w-full bg-leaf-300" : "w-1 bg-line"}`} />
                  </div>
                  <span className="w-16 text-sm font-semibold text-ink">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-white/72">
        <div className="mx-auto grid w-full max-w-7xl gap-6 px-5 py-8 md:grid-cols-4 md:px-8">
          {[
            ["지원 형식", "PDF, DOCX, HWP, 스캔 PDF"],
            ["우선 결과물", "다중 시트 엑셀 구조"],
            ["검토 방식", "수정 후 확정 또는 즉시 생성"],
            ["접근 방식", "7일 공유 링크"]
          ].map(([title, value]) => (
            <div key={title}>
              <p className="text-sm font-semibold text-muted">{title}</p>
              <p className="mt-2 text-lg font-bold text-ink">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-7xl gap-6 px-5 py-10 md:grid-cols-[320px_1fr] md:px-8">
        <aside className="space-y-3">
          <WorkflowButton active={stage === "select"} label="1. 템플릿 선택" onClick={() => setStage("select")} />
          <WorkflowButton active={stage === "upload"} label="2. 파일 업로드" onClick={() => setStage("upload")} />
          <WorkflowButton active={stage === "analyze"} label="3. 자동 분석" onClick={() => setStage("analyze")} />
          <WorkflowButton active={stage === "review"} label="4. 결과 검토" onClick={() => setStage("review")} />
          <WorkflowButton active={stage === "done"} label="5. 다운로드" onClick={() => setStage("done")} />
        </aside>

        <div className="rounded-[8px] border border-line bg-white p-5 shadow-soft md:p-7">
          {stage === "select" && (
            <div>
              <SectionTitle icon={<Table2 size={20} />} title="조사 템플릿 선택" subtitle="업로드 전에 결과물 구조를 먼저 정합니다." />
              <div className="mt-6 grid gap-4 lg:grid-cols-3">
                {templates.map((template) => (
                  <button
                    key={template.id}
                    onClick={() => setSelectedTemplate(template)}
                    className={`min-h-56 rounded-[8px] border p-5 text-left transition ${
                      selectedTemplate.id === template.id
                        ? "border-leaf-500 bg-leaf-50"
                        : "border-line bg-white hover:border-leaf-300"
                    }`}
                  >
                    <p className="text-xs font-bold text-leaf-700">{template.organization}</p>
                    <h3 className="mt-3 text-xl font-bold text-ink">{template.name}</h3>
                    <p className="mt-3 text-sm leading-6 text-muted">{template.description}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {template.sheets.slice(0, 3).map((sheet) => (
                        <span key={sheet} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-muted">
                          {sheet}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
              <NextButton label="파일 업로드로 이동" onClick={() => setStage("upload")} />
            </div>
          )}

          {stage === "upload" && (
            <div>
              <SectionTitle icon={<UploadCloud size={20} />} title="원본 파일 업로드" subtitle="개인정보 포함 가능성과 처리 후 삭제 정책을 명확히 안내합니다." />
              <label className="mt-6 flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed border-leaf-300 bg-leaf-50 px-6 text-center transition hover:bg-white">
                <UploadCloud className="text-leaf-700" size={38} />
                <strong className="mt-4 text-lg text-ink">{fileSummary}</strong>
                <span className="mt-2 text-sm text-muted">파일 선택 또는 끌어놓기</span>
                <input className="sr-only" type="file" multiple accept=".pdf,.docx,.hwp,.txt,.md" onChange={handleFiles} />
              </label>
              <div className="mt-5 space-y-3">
                {files.map((file, index) => (
                  <div key={`${file.name}-${index}`} className="flex items-center justify-between rounded-[8px] border border-line bg-white px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <FileArchive className="shrink-0 text-leaf-700" size={18} />
                      <span className="truncate text-sm font-semibold text-ink">{file.name}</span>
                    </div>
                    <button
                      onClick={() => {
                        setFiles((prev) => prev.filter((_, fileIndex) => fileIndex !== index));
                        setAnalysisStatus("idle");
                      }}
                      className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-canvas"
                      aria-label="파일 제거"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <NextButton label="분석 시작" onClick={startAnalysis} disabled={files.length === 0 || analysisStatus === "running"} />
            </div>
          )}

          {stage === "analyze" && (
            <AnalyzePanel
              status={analysisStatus}
              summary={analysisSummary}
              error={analysisError}
              selectedTemplate={selectedTemplate.name}
              onRetry={startAnalysis}
              onReview={() => setStage("review")}
            />
          )}

          {stage === "review" && (
            <div>
              <SectionTitle icon={<PencilLine size={20} />} title="결과 검토 및 수정" subtitle={`${requiredCount}개 항목은 사용자가 직접 입력해야 합니다.`} />
              <div className="mt-6 overflow-x-auto rounded-[8px] border border-line">
                <div className="min-w-[720px]">
                  <div className="grid grid-cols-[130px_160px_1fr_110px] bg-canvas px-4 py-3 text-sm font-bold text-muted">
                    <span>시트</span>
                    <span>항목</span>
                    <span>값</span>
                    <span>상태</span>
                  </div>
                  {rows.map((row, index) => (
                    <div key={`${row.sheet}-${row.field}`} className="grid grid-cols-[130px_160px_1fr_110px] items-center border-t border-line px-4 py-3">
                      <span className="text-sm font-semibold text-ink">{row.sheet}</span>
                      <span className="text-sm text-muted">{row.field}</span>
                      <input
                        value={row.value}
                        onChange={(event) => updateRow(index, event.target.value)}
                        className="h-10 min-w-0 rounded-[8px] border border-line px-3 text-sm outline-none focus:border-leaf-500"
                        placeholder="입력 필요"
                      />
                      <StatusBadge status={row.status} />
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  onClick={() => setStage("done")}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-leaf-500 px-5 text-sm font-bold text-white hover:bg-leaf-700"
                >
                  <Check size={17} />
                  검토 확정
                </button>
                <button
                  onClick={() => setStage("done")}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-sm font-bold text-ink hover:border-leaf-300"
                >
                  <Download size={17} />
                  바로 생성
                </button>
              </div>
            </div>
          )}

          {stage === "done" && (
            <div>
              <SectionTitle icon={<Download size={20} />} title="결과물 다운로드" subtitle="엑셀을 최우선 결과물로 제공하고 PDF와 복붙 텍스트를 보조로 제공합니다." />
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {[
                  ["다중 시트 엑셀", "템플릿 시트 구조 기반", Table2],
                  ["PDF", "제출용 문서 레이아웃", FileText],
                  ["복붙 텍스트", "한글 문서 편집용", ClipboardList]
                ].map(([title, desc, Icon]) => (
                  <button key={String(title)} className="rounded-[8px] border border-line bg-white p-5 text-left transition hover:border-leaf-300">
                    <Icon className="text-leaf-700" size={24} />
                    <p className="mt-4 text-lg font-bold text-ink">{String(title)}</p>
                    <p className="mt-2 text-sm text-muted">{String(desc)}</p>
                  </button>
                ))}
              </div>
              <div className="mt-6 rounded-[8px] border border-line bg-canvas p-4">
                <div className="flex items-center gap-3">
                  <LinkIcon className="text-leaf-700" size={20} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">공유 링크</p>
                    <p className="truncate text-sm text-muted">https://example.local/result/7days-village-demo</p>
                  </div>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <button onClick={() => setStage("select")} className="inline-flex h-11 items-center gap-2 rounded-full bg-leaf-500 px-5 text-sm font-bold text-white hover:bg-leaf-700">
                  <Plus size={17} />
                  새 작업
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function AnalyzePanel({
  status,
  summary,
  error,
  selectedTemplate,
  onRetry,
  onReview
}: {
  status: AnalysisStatus;
  summary: string;
  error: string;
  selectedTemplate: string;
  onRetry: () => void;
  onReview: () => void;
}) {
  const steps = [
    ["문서 유형 분류", status === "running" ? "파일 형식과 목적을 판별하는 중입니다." : "파일 목록 확인 완료"],
    ["템플릿 항목 추출", status === "running" ? "필요 항목을 추출하는 중입니다." : "항목 후보 생성 완료"],
    ["초안 결과 생성", status === "running" ? "검토용 결과표를 만드는 중입니다." : "검토 화면 준비 완료"]
  ];

  return (
    <div>
      <SectionTitle
        icon={<Sparkles size={20} />}
        title="문서 분류 및 항목 추출"
        subtitle="분석 요청의 실행, 완료, 실패 상태를 명확히 표시합니다."
      />
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {steps.map(([label, description], index) => (
          <div key={label} className="rounded-[8px] border border-line bg-canvas p-5">
            {status === "running" ? (
              <Loader2 className="mb-4 animate-spin text-leaf-700" size={24} />
            ) : status === "failed" ? (
              <AlertCircle className="mb-4 text-[#d95c5c]" size={24} />
            ) : (
              <Check className="mb-4 text-leaf-700" size={24} />
            )}
            <p className="font-bold text-ink">{label}</p>
            <p className="mt-2 text-sm leading-6 text-muted">
              {index === 0 && status === "idle" ? "분석 시작 버튼을 눌러주세요." : description}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-[8px] border border-line bg-white p-4 text-sm text-muted">
        선택 템플릿: <strong className="text-ink">{selectedTemplate}</strong>
      </div>

      {status === "completed" && (
        <div className="mt-4 rounded-[8px] border border-leaf-300 bg-leaf-50 p-4 text-sm leading-6 text-leaf-700">
          {summary || "분석이 완료되었습니다. 검토 화면에서 빈 항목을 확인해 주세요."}
        </div>
      )}

      {status === "failed" && (
        <div className="mt-4 rounded-[8px] border border-[#f0c8c8] bg-[#fff5f5] p-4 text-sm leading-6 text-[#a53838]">
          {error}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        {status === "completed" ? (
          <button
            onClick={onReview}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-leaf-500 px-5 text-sm font-bold text-white hover:bg-leaf-700"
          >
            검토 화면 열기
            <ArrowRight size={17} />
          </button>
        ) : (
          <button
            onClick={onRetry}
            disabled={status === "running"}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-leaf-500 px-5 text-sm font-bold text-white transition hover:bg-leaf-700 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
          >
            {status === "running" ? <Loader2 className="animate-spin" size={17} /> : <RotateCcw size={17} />}
            {status === "running" ? "분석 중" : "다시 분석"}
          </button>
        )}
      </div>
    </div>
  );
}

function WorkflowButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex h-12 w-full items-center justify-between rounded-[8px] border px-4 text-left text-sm font-bold transition ${
        active ? "border-leaf-500 bg-white text-leaf-700 shadow-sm" : "border-line bg-white/70 text-muted hover:bg-white"
      }`}
    >
      {label}
      <ArrowRight size={16} />
    </button>
  );
}

function SectionTitle({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf-100 text-leaf-700">{icon}</div>
      <div>
        <h2 className="text-2xl font-bold text-ink">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-muted">{subtitle}</p>
      </div>
    </div>
  );
}

function NextButton({ label, onClick, disabled = false }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-leaf-500 px-5 text-sm font-bold text-white transition hover:bg-leaf-700 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
    >
      {label}
      <ArrowRight size={17} />
    </button>
  );
}

function StatusBadge({ status }: { status: ResultRow["status"] }) {
  const labels = {
    extracted: "자동 추출",
    required: "입력 필요",
    edited: "사용자 수정"
  };

  const classes = {
    extracted: "bg-leaf-100 text-leaf-700",
    required: "bg-warm text-[#7a5c12]",
    edited: "bg-[#eef3ff] text-[#385b9f]"
  };

  return (
    <span className={`inline-flex h-8 w-fit items-center rounded-full px-3 text-xs font-bold ${classes[status]}`}>
      {labels[status]}
    </span>
  );
}
