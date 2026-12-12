# Plan 023 — D3 execution

Domain pure tại `src/domain/workout.ts`; local adapter tại `src/desktop/workoutStore.ts`; focused UI tại `src/features/workout/WorkoutSessionView.tsx`. Session snapshot deep-copy resolved day. Set identity là `(exerciseId,setNumber)` và được UPSERT. Timer là UI state, kết quả set được persist trước khi countdown bắt đầu.

Actual result dùng đúng measure type trong snapshot: bài reps yêu cầu integer reps dương và không nhận duration; bài duration yêu cầu integer giây dương và không nhận reps. RPE là 1–10; RIR và pain score là 0–10. Correction gọi cùng UPSERT identity, giữ `completedAt` cũ và không restart timer. Adapter giữ key v1 để đọc session cũ; field mới đều optional để tương thích dữ liệu hiện có.
