# Plan 024 — D4 nutrition

`src/domain/nutrition.ts` chứa phép tính pure; `src/desktop/nutritionStore.ts` là web adapter; `src/features/nutrition/NutritionWorkspace.tsx` là UI. Giá trị suggested là range theo phần trăm TDEE có cap, không phải target đã áp dụng. AI slice sau chỉ chọn/giải thích trong range rồi yêu cầu xác nhận.
