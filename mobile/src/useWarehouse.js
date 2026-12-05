import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { createDemoApi } from './demo.mjs';
import { createHttpApi } from './http.mjs';
import seed from '../../backend/seeds/demo.json';

const url = process.env.EXPO_PUBLIC_WMS_API_URL?.trim();
export const isDemo = !url;
export const api = isDemo ? createDemoApi(seed) : createHttpApi(url);

export function useWarehouse(tab) {
  const [values, setValues] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [requestNumber, setRequestNumber] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const requested = useRef(false);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);

  const refresh = useCallback((showSpinner = false) => {
    requested.current = showSpinner;
    setRefreshing(showSpinner);
    setRequestNumber(previous => previous + 1);
  }, []);

  const reloadCells = useCallback(async () => {
    try {
      const items = await api.cells();
      setValues(previous => ({ ...previous, cells: { items, error: '', updated: new Date() } }));
    } catch (error) {
      setValues(previous => ({ ...previous, cells: { ...previous.cells, error: error.message } }));
    }
  }, []);

  useEffect(() => {
    if (!foreground) return;
    const controller = new AbortController();
    let timer;
    async function update() {
      try {
        const items = await api[tab](controller.signal);
        if (!controller.signal.aborted) {
          setValues(previous => ({ ...previous, [tab]: { items, error: '', updated: new Date() } }));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setValues(previous => ({ ...previous, [tab]: { ...previous[tab], error: error.message } }));
        }
      } finally {
        if (!controller.signal.aborted) {
          if (requested.current) {
            requested.current = false;
            setRefreshing(false);
          }
          timer = setTimeout(update, 1500);
        }
      }
    }
    update();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [tab, requestNumber, foreground]);

  return { values, refreshing, refresh, reloadCells };
}
