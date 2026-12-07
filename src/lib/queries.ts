import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  batchSaveTransactions,
  createTransaction,
  deleteTransaction,
  fetchActivityLogs,
  fetchApiLogs,
  fetchAppSettings,
  fetchTransactions,
  saveTagConfig,
  saveWidgetConfig,
  updateTransaction,
} from '../lib/api-client';
import type { ActivityLog, ApiRequestLog, TagConfig, Transaction, WidgetConfig } from '../types';

export const queryKeys = {
  transactions: ['transactions'] as const,
  settings: ['settings'] as const,
  activityLogs: ['logs', 'activity'] as const,
  apiLogs: ['logs', 'api'] as const,
};

/** 交易列表（含访问权限层级） */
export function useTransactionsQuery() {
  return useQuery({
    queryKey: queryKeys.transactions,
    queryFn: fetchTransactions,
  });
}

/** 全局应用设置（含标签显示转换与汇总层级配置） */
export function useAppSettingsQuery() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: fetchAppSettings,
  });
}

export function useTagConfigMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tagConfig: TagConfig) => saveTagConfig(tagConfig),
    onSuccess: (nextSettings) => {
      qc.setQueryData(queryKeys.settings, nextSettings);
      void qc.invalidateQueries({ queryKey: queryKeys.transactions });
      void qc.invalidateQueries({ queryKey: queryKeys.activityLogs });
    },
  });
}

export function useWidgetConfigMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (widgetConfig: WidgetConfig) => saveWidgetConfig(widgetConfig),
    onSuccess: (nextSettings) => {
      qc.setQueryData(queryKeys.settings, nextSettings);
      void qc.invalidateQueries({ queryKey: queryKeys.transactions });
      void qc.invalidateQueries({ queryKey: queryKeys.activityLogs });
    },
  });
}

export function useActivityLogsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.activityLogs,
    queryFn: fetchActivityLogs,
    enabled,
  });
}

export function useApiLogsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.apiLogs,
    queryFn: fetchApiLogs,
    enabled,
  });
}

/** 写操作统一入口：成功后失效交易与日志缓存 */
export function useTransactionMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.transactions });
    void qc.invalidateQueries({ queryKey: queryKeys.activityLogs });
    void qc.invalidateQueries({ queryKey: queryKeys.apiLogs });
  };

  const batch = useMutation({
    mutationFn: (payload: { items: Transaction[]; deletedIds: string[] }) =>
      batchSaveTransactions(payload.items, payload.deletedIds),
    onSuccess: invalidate,
  });

  const single = useMutation({
    mutationFn: (item: Transaction) =>
      item.id && !item.id.startsWith('new_') ? updateTransaction(item) : createTransaction(item),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: invalidate,
  });

  return { batch, single, remove };
}

export type { ActivityLog, ApiRequestLog };
