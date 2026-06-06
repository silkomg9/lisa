# development_guide.md

## 문서 목적

이 문서는 Vercel + Firebase + shadcn/ui 기반으로 MVP를 구현하기 위한 개발 가이드를 정의한다.  
기획 문서의 요구사항을 실제 개발 단위로 해석할 수 있도록, 권장 아키텍처와 데이터 구조, 구현 우선순위를 설명한다.

## 권장 기술 스택

### 프론트엔드

- Next.js
- TypeScript
- shadcn/ui
- Tailwind CSS

### 배포

- Vercel

### 백엔드 및 데이터

- Firebase Firestore
- Firebase Storage
- Firebase Auth (관리자 전용)
- 필요 시 Firebase Functions 또는 Next.js 서버 라우트

## 시스템 아키텍처 개요

이 서비스는 다음 흐름으로 동작한다.

1. 사용자가 템플릿을 선택한다
2. 여러 원본 파일을 업로드한다
3. 서버가 파일을 받아 임시 저장한다
4. 문서 파싱 / OCR / 텍스트 추출을 수행한다
5. AI가 파일 유형을 자동 분류한다
6. 선택한 템플릿 구조에 맞춰 필드를 추출한다
7. 구조화 데이터를 저장한다
8. 원본 파일을 삭제한다
9. 엑셀 / PDF / 복붙 텍스트 결과물을 생성한다
10. 결과물과 조회 링크를 저장한다
11. 7일 후 결과물 자동 삭제 작업을 수행한다

## 사용자 인증 전략

### 일반 사용자

일반 사용자는 로그인 없이 사용한다.  
결과물 조회는 고유 링크 기반으로 처리한다.

### 관리자

관리자는 반드시 로그인해야 한다.  
Firebase Auth 기반 이메일/비밀번호 또는 SSO 방식 중 하나를 선택할 수 있다.  
MVP에서는 단순 이메일 로그인으로 시작하는 것이 적절하다.

## 주요 데이터 모델 제안

### templates

기관/사업별 조사 템플릿을 저장한다.

주요 필드 예시는 다음과 같다.

- id
- name
- description
- organizationName
- sourceType
- status
- sheets
- createdAt
- updatedAt

### template.sheets 구조 예시

각 템플릿은 여러 시트를 가진다.

- sheetId
- sheetName
- sheetType
- columns
- fieldDefinitions
- order

sheetType은 다음 형태를 가질 수 있다.

- single-record
- table
- mixed

### jobs

하나의 조사 작업 단위를 저장한다.

주요 필드 예시는 다음과 같다.

- id
- templateId
- status
- accessToken
- accessUrl
- createdAt
- expiresAt
- sourceFileCount
- fileClassificationResult
- extractionSummary
- reviewMode
- createdByType
- createdByAdminId (선택)
- resultStatus

### jobFiles

업로드된 원본 파일의 메타데이터를 임시 저장한다.

- id
- jobId
- originalFileName
- mimeType
- detectedDocType
- uploadStatus
- parseStatus
- ocrStatus
- deletedAt

원본 파일 자체는 처리 완료 후 삭제한다.

### jobResults

구조화된 추출 결과를 저장한다.

- id
- jobId
- sheets
- generatedFormats
- lastEditedBy
- lastEditedAt
- adminModified
- userModified

### resultArtifacts

다운로드용 산출물을 저장한다.

- id
- jobId
- type
- fileUrl
- createdAt
- expiresAt

type 예시:

- xlsx
- pdf
- hwp-copy-text

### admins

관리자 계정을 저장한다.

- id
- email
- name
- role
- createdAt
- lastLoginAt

## 저장소 설계 원칙

### 원본 파일 저장

원본 파일은 변환 처리 중에만 임시 저장한다.  
처리 완료 후 자동 삭제해야 한다.

### 결과물 저장

결과물은 7일간 저장한다.  
만료 시 자동 삭제 대상이 된다.

### 메타데이터 저장

삭제된 파일이라도 운영상 필요한 최소 메타데이터는 남길 수 있다.  
단, 개인정보 원문 복원에 사용될 수 있는 데이터는 최소화해야 한다.

## 작업 상태 머신 제안

job.status는 아래 상태를 기준으로 관리하는 것이 좋다.

- draft
- uploading
- uploaded
- classifying
- extracting
- reviewable
- generating
- completed
- failed
- expired
- deleted

이 상태는 사용자 화면과 관리자 화면에서 공통으로 활용할 수 있다.

## 템플릿 처리 방식

### 등록 방식 1. 엑셀 업로드 기반

관리자가 기존 엑셀 양식을 업로드하면 시스템이 시트명, 컬럼명, 구조를 읽어 템플릿 메타데이터로 변환한다.

### 등록 방식 2. 관리자 UI 직접 입력

관리자가 시트명, 컬럼명, 필드 타입을 직접 정의한다.

### 권장 정책

MVP에서는 두 방식을 모두 지원하되, 내부적으로는 최종적으로 동일한 JSON 템플릿 구조로 정규화하는 것이 좋다.

## AI 처리 원칙

### 문서 유형 분류

업로드된 각 파일이 어떤 성격의 문서인지 AI가 분류한다.

### 필드 추출

선택한 템플릿 항목 기준으로 값을 추출한다.

### 불확실성 처리

AI가 확신하지 못하는 값은 추정하지 않고 null 또는 빈 문자열로 저장한다.  
UI에서는 "입력 필요" 상태로 보여준다.

## OCR 및 문서 파싱 고려사항

MVP는 PDF, DOCX, HWP, 스캔 PDF를 지원해야 한다.  
따라서 다음 레이어가 필요하다.

- DOCX 텍스트 추출
- PDF 텍스트 추출
- 스캔 PDF OCR
- HWP 변환 또는 텍스트 추출

구현 시에는 파일 형식별 파이프라인 분리를 권장한다.  
모든 파일을 단일 파서로 처리하려 하지 않는 것이 안정적이다.

## 결과물 생성 가이드

### 엑셀 생성

MVP 최우선 산출물이다.  
템플릿 시트 구조를 기준으로 workbook을 생성한다.

### PDF 생성

사람이 읽기 쉬운 문서형 레이아웃이 필요하다.  
초기에는 템플릿 기반 HTML 렌더 후 PDF 변환 방식이 적합하다.

### 한글 문서용 복붙 텍스트

문단 구조와 제목 체계를 유지한 plain text 또는 rich text 성격의 출력이 필요하다.  
초기에는 템플릿 단위 문자열 렌더링으로 시작할 수 있다.

## 관리자 기능 구현 범위

MVP 관리자 기능은 다음 정도로 제한하는 것이 적절하다.

- 로그인
- 템플릿 목록 조회
- 템플릿 생성/수정
- 작업 목록 조회
- 작업 상세 조회
- 작업 결과 수정
- 만료 예정/실패 작업 확인

## 일반 사용자 화면 구현 범위

일반 사용자 화면은 다음을 우선 구현한다.

- 랜딩 / 안내
- 템플릿 선택
- 파일 업로드
- 분석 진행 상태
- 결과 검토/편집
- 다운로드
- 고유 링크 재조회

## 자동 삭제 배치 작업

만료 정책을 지키기 위해 스케줄 작업이 필요하다.

삭제 대상은 다음과 같다.

- 7일이 지난 결과물
- 처리 완료된 원본 파일 중 삭제 대기 항목

만료 처리 시 상태도 함께 갱신해야 한다.

- completed -> expired
- expired -> deleted

## 보안 및 개인정보 유의사항

- 원본 파일은 장기 저장하지 않는다
- 고유 조회 링크는 충분히 추측 불가능해야 한다
- 관리자 기능은 인증 및 권한 검증이 필요하다
- 로그에는 원문 내용보다 상태/실패 정보 중심으로 남긴다
- 결과물 직접 URL 노출 시 만료 정책을 일관되게 적용해야 한다

## 개발 우선순위 제안

### 1차 구현

- 템플릿 선택
- 다중 파일 업로드
- 기본 문서 파싱
- AI 추출
- 다중 시트 엑셀 생성
- 조회 링크 발급
- 7일 만료 정책

### 2차 구현

- 웹 편집 강화
- PDF / 복붙 텍스트 생성 품질 개선
- 관리자 템플릿 업로드 UX 개선
- 관리자 결과 수정 UX 개선

### 3차 구현

- 오류 복구 UX
- 이력 관리
- 기관별 운영 기능 세분화
- 성능 최적화

## 미확정 구현 이슈

다음 항목은 후속 결정이 필요하다.

- 작업 1건이 마을 1개를 의미하는지 여부
- 관리자 수정 이력 표시 범위
- 기관 단위 사용자 계정 관리 상세
- 스캔 품질이 낮은 PDF의 실패 기준
- HWP 처리 파이프라인 구체 방식
