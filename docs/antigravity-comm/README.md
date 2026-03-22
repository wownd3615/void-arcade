# AntiGravity 소통 폴더

이 폴더는 Claude Code ↔ AntiGravity(나노바나나) 간 문서 기반 소통 공간입니다.

## 소통 방식
1. Claude Code가 `request_XXX.md` 파일로 이미지 생성 요청서 작성
2. AntiGravity는 요청서를 읽고 이미지 생성
3. 생성 결과/피드백은 `response_XXX.md` 로 기록
4. 수정 요청 시 `revision_XXX.md` 작성

## 필수 참조 문서
- **반드시 먼저 읽기**: `/docs/convention/image-generation-rules.md`
- 이 규칙문서의 스타일/컬러/규격을 따르지 않은 이미지는 리젝됩니다.

## 파일 네이밍
```
request_[번호]_[설명].md    → 생성 요청
response_[번호]_[설명].md   → 생성 결과
revision_[번호]_[설명].md   → 수정 요청
```

## 현재 상태
- 게임 기획 확정 후 이미지 요청 시작 예정
