# Plan 027 — D8 personal statistics

Pure aggregation remains in `web/src/domain/statistics.ts`; browser persistence is read through existing workout/nutrition adapters; focused presentation remains in `web/src/features/statistics/StatisticsWorkspace.tsx`.

The PR slice derives records only from completed repetition sets. Estimated 1RM uses deterministic Epley `weight × (1 + reps / 30)`, rounded to one decimal. Weight PR and e1RM PR are selected independently per stable exercise ID; equal values select the newer `completedAt`. Duration sets, active sessions, non-positive weights and invalid reps are excluded. Existing session, volume, streak, weight and calorie summary fields remain compatible.
