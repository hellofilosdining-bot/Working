'use client';
import { useMutation } from '@tanstack/react-query';
import { post, rPath }  from '@/lib/api';
import type { FullReport } from '@/lib/reportTypes';

export interface GenerateReportInput {
  from:      string;
  to:        string;
  aiEnabled: boolean;
}

export function useGenerateReport(restaurantId: string) {
  return useMutation<FullReport, Error, GenerateReportInput>({
    mutationFn: (body) => post<FullReport>(rPath(restaurantId, '/reports/generate'), body),
  });
}
