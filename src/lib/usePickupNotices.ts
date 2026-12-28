import { useCallback, useEffect, useRef, useState } from 'react';
import { useProfile } from '../auth/ProfileContext';
import { subscribeCajitaChanged } from './cajitaSync';
import { neon } from './neon';
import { subscribeOrderChanged } from './orderSync';
import { useRefreshOnVisible, useRefreshWhileVisible } from './useRefreshOnVisible';

type OpenOrder = { id: string; status: string; pickup_id: string };
type OpenCajita = { id: string; size: string; status: string; pickup_id: string };

type Notices = { owner: string; orders: OpenOrder[]; cajita: OpenCajita | null };

const NONE: Notices = { owner: '', orders: [], cajita: null };

/** Open reservations and the cajita of the signed-in consumer. */
export function usePickupNotices() {
  const { profile, userId, loading } = useProfile();
  const owner = !loading && userId && profile?.type === 'consumidor' ? userId : '';
  const [notices, setNotices] = useState<Notices>(NONE);
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const requestId = useRef(0);

  const load = useCallback(async () => {
    if (!owner) return;
    const request = ++requestId.current;
    const [orderResult, cajitaResult] = await Promise.all([
      neon
        .from('orders')
        .select('id, status, pickup_id')
        .eq('buyer_user_id', owner)
        .in('status', ['reservado', 'empacado'])
        .order('created_at', { ascending: false }),
      neon
        .from('cajita_reservations')
        .select('id, size, status, pickup_id')
        .eq('user_id', owner)
        .in('status', ['reservada', 'pausada'])
        .order('created_at', { ascending: false })
        .limit(1),
    ]);
    // Drop answers that are older than the latest request or belong to a closed session.
    if (request !== requestId.current || ownerRef.current !== owner) return;
    setNotices(current => {
      const previous = current.owner === owner ? current : NONE;
      // A failed refresh keeps the notices already on screen.
      return {
        owner,
        orders: orderResult.error ? previous.orders : ((orderResult.data ?? []) as OpenOrder[]),
        cajita: cajitaResult.error ? previous.cajita : (((cajitaResult.data ?? []) as OpenCajita[])[0] ?? null),
      };
    });
  }, [owner]);

  useEffect(() => {
    void load();
    return () => { requestId.current += 1; };
  }, [load]);
  useRefreshOnVisible(() => { void load(); }, Boolean(owner));
  useRefreshWhileVisible(() => { void load(); }, Boolean(owner));
  useEffect(() => subscribeCajitaChanged(() => { void load(); }), [load]);
  useEffect(() => subscribeOrderChanged(() => { void load(); }), [load]);

  const shown = owner && notices.owner === owner ? notices : NONE;
  return {
    openOrders: shown.orders,
    cajita: shown.cajita,
    ready: !loading && (!owner || notices.owner === owner),
  };
}
