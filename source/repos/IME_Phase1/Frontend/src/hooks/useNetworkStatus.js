import { useCallback, useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

// Returns { isOffline, checking, retry }.
// Treated as offline ONLY when NetInfo says so (null/unknown is not offline),
// so the screen never flashes while the first check is still running.
const isOfflineState = (state) =>
  state?.isConnected === false || state?.isInternetReachable === false;

export const useNetworkStatus = () => {
  const [isOffline, setIsOffline] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    NetInfo.fetch()
      .then((state) => setIsOffline(isOfflineState(state)))
      .catch(() => { });

    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(isOfflineState(state));
    });
    return unsubscribe;
  }, []);

  const retry = useCallback(async () => {
    setChecking(true);
    try {
      const state = await NetInfo.refresh();
      setIsOffline(isOfflineState(state));
    } catch {
      /* keep current state */
    } finally {
      setChecking(false);
    }
  }, []);

  return { isOffline, checking, retry };
};