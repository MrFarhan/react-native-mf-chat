import React, { JSX, useCallback, useMemo, useState } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { nanoid } from 'nanoid/non-secure';
import MfChat from '../components/MfChat';
import type { MfMessage, MfUser } from '../types/chat';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Demo screen:
 * - Optimistic send (temp id + status)
 * - Simple echo reply
 * - Fake pagination on scroll-to-top
 */
export default function ChatScreen(): JSX.Element {
  const me: MfUser = useMemo(() => ({ id: 'me', name: 'You' }), []);
  const bot: MfUser = useMemo(() => ({ id: 'bot', name: 'MF Bot' }), []);

  const [messages, setMessages] = useState<MfMessage[]>([
    {
      id: 'm1',
      text: 'Welcome to MF Chat 👋',
      createdAt: Date.now() - 60_000,
      user: bot,
      status: 'sent',
    },
  ]);
  const [page, setPage] = useState(1);

  /** Upsert by id (no duplicates). */
  const upsert = useCallback((m: MfMessage) => {
    setMessages(prev => {
      const map = new Map(prev.map(x => [x.id, x]));
      map.set(m.id, m);
      return Array.from(map.values());
    });
  }, []);

  const onSend = useCallback(
    (text: string) => {
      const tempId = `tmp-${nanoid(8)}`;
      const optimistic: MfMessage = {
        id: tempId,
        text,
        createdAt: Date.now(),
        user: me,
        status: 'sent',
      };
      //   upsert(optimistic);

      // Simulate server ACK
      setTimeout(() => {
        upsert({ ...optimistic, id: `m-${nanoid(6)}`, status: 'sent' });

        // Echo reply
        setTimeout(() => {
          upsert({
            id: `m-${nanoid(6)}`,
            text: `Echo: ${text}`,
            createdAt: Date.now(),
            user: bot,
            status: 'sent',
          });
        }, 400);
      }, 300);
    },
    [bot, me, upsert],
  );

  /** Fake pagination: prepend 10 older messages. */
  const onLoadEarlier = useCallback(() => {
    // only 3 pages fake data
    if (page >= 3) return;
    const base = Date.now() - (page + 1) * 60 * 60 * 1000;
    const older: MfMessage[] = Array.from({ length: 10 }).map((_, i) => ({
      id: `old-${page}-${i}`,
      text: `Older message #${i + 1} (page ${page + 1})`,
      createdAt: base - i * 60_000,
      user: i % 3 === 0 ? me : bot,
      status: 'sent',
    }));
    setMessages(prev => [...prev, ...older]); // they’ll be sorted in MfChat
    setPage(p => p + 1);
  }, [me, bot, page]);

  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.container}>
      <MfChat
        me={me}
        messages={messages}
        onSend={onSend}
        onLoadEarlier={onLoadEarlier}
        keyboardOffset={insets.top}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b0e14' },
});
