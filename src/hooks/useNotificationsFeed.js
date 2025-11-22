import { useMemo } from 'react';
import { useQuery } from 'react-query';
import { notificationsAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

const extractNotificationList = (payload) => {
  if (!payload) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload;
  }

  const candidates = [
    payload.notifications,
    payload.data?.notifications,
    payload.data,
    payload.results,
    payload.items,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  return [];
};

const useNotificationsFeed = (options = {}) => {
  const { scope = 'auto', enabled = true } = options;
  const { user } = useAuth();
  const roleKey = user?.roleKey ?? null;
  const userId = user?.userId ?? null;

  const resolvedScope = useMemo(() => {
    if (scope !== 'auto') {
      return scope;
    }
    return roleKey === 'ADMIN' ? 'all' : 'user';
  }, [scope, roleKey]);

  const recipientType = options.recipientType || 'user';

  const queryKey = useMemo(
    () => ['notifications', resolvedScope, roleKey, userId],
    [resolvedScope, roleKey, userId]
  );

  const queryResult = useQuery(
    queryKey,
    async () => {
      if (resolvedScope === 'all') {
        const response = await notificationsAPI.getAll();
        return extractNotificationList(response);
      }

      if (!userId) {
        return [];
      }

      const response = await notificationsAPI.getForRecipient(
        userId,
        recipientType
      );
      return extractNotificationList(response);
    },
    {
      enabled: Boolean(enabled && (resolvedScope === 'all' || userId)),
      keepPreviousData: true,
      staleTime: options.staleTime ?? 60 * 1000,
      onError: options.onError,
    }
  );

  return {
    ...queryResult,
    notifications: queryResult.data ?? [],
    notificationCount: Array.isArray(queryResult.data)
      ? queryResult.data.length
      : 0,
  };
};

export default useNotificationsFeed;
