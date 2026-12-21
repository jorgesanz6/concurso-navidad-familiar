import { BankSummary, GameState } from '../types';

const CHANNEL_NAME = 'navidad-blanco';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

export function subscribeState(
  onState: (state: GameState) => void,
  onBankSummary?: (summary: BankSummary) => void
): () => void {
  let es: EventSource | null = null;
  let closed = false;
  let retryTimer: number | null = null;

  const connect = () => {
    if (closed) return;
    es = new EventSource('/api/events');
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'state' && data.state) {
          onState(data.state);
        } else if (data.type === 'bankSummary' && data.summary && onBankSummary) {
          onBankSummary(data.summary);
        }
      } catch {
        // ignore malformed heartbeat
      }
    };
    es.onerror = () => {
      es?.close();
      es = null;
      if (!closed) {
        retryTimer = window.setTimeout(connect, 1500);
      }
    };
  };

  connect();

  const onChannelMsg = (ev: MessageEvent) => {
    if (ev.data?.type === 'state' && ev.data.state) {
      onState(ev.data.state);
    }
  };
  channel?.addEventListener('message', onChannelMsg);

  return () => {
    closed = true;
    if (retryTimer !== null) clearTimeout(retryTimer);
    es?.close();
    channel?.removeEventListener('message', onChannelMsg);
  };
}

export async function pushState(state: GameState): Promise<void> {
  channel?.postMessage({ type: 'state', state });
  try {
    await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
  } catch {
    // offline fallback handled by BroadcastChannel
  }
}
