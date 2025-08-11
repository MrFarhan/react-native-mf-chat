// src/components/MfChat.tsx
import React, { JSX, useCallback, useMemo, useRef, useState } from 'react';
import {
  I18nManager,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import dayjs from 'dayjs';
import { FlashList, ListRenderItemInfo } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import type { MfMessage, MfUser } from '../types/chat';

/** Public props for the chat UI (controlled). */
export interface MfChatProps {
  me: MfUser;
  messages: MfMessage[];
  onSend: (text: string) => void;
  onLoadEarlier?: () => void;
  formatTime?: (ts: number) => string;
  autoScrollOnSend?: boolean; // default true
  topLoadThreshold?: number; // px from top to trigger load (default 24)
  bottomProximity?: number; // px considered "near bottom" (default 80)
}

/**
 * High-performance chat with FlashList:
 * - Oldest → newest (no inverted quirks)
 * - Day headers
 * - Bottom anchoring when the user is already near bottom
 */
export default function MfChat({
  me,
  messages,
  onSend,
  onLoadEarlier,
  formatTime = ts => dayjs(ts).format('HH:mm'),
  autoScrollOnSend = true,
  topLoadThreshold = 24,
  bottomProximity = 80,
}: MfChatProps): JSX.Element {
  const [draft, setDraft] = useState('');

  // Render oldest → newest (bottom grows naturally).
  const data = useMemo(
    () => [...messages].sort((a, b) => a.createdAt - b.createdAt),
    [messages],
  );

  const listRef = useRef<FlashListRef<MfMessage>>(null);
  const atBottomRef = useRef<boolean>(true);
  const loadGuardRef = useRef<number>(0);

  const isSameDay = (a?: MfMessage, b?: MfMessage) =>
    !!a && !!b && dayjs(a.createdAt).isSame(b.createdAt, 'day');

  const scrollToBottom = useCallback(() => {
    const api = listRef.current;
    if (!api || data.length === 0) return;
    api.scrollToIndex({ index: data.length - 1, animated: true });
  }, [data.length]);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<MfMessage>) => {
      const prev = data[index - 1];
      const showDayHeader = !isSameDay(item, prev);
      const isMine = item.user.id === me.id;

      return (
        <View>
          {showDayHeader && (
            <View style={styles.dayHeader}>
              <Text style={styles.dayHeaderText}>
                {dayjs(item.createdAt).format('ddd, MMM D')}
              </Text>
            </View>
          )}

          <View style={[styles.row, isMine ? styles.right : styles.left]}>
            <View
              style={[
                styles.bubble,
                isMine ? styles.bubbleMe : styles.bubbleOther,
              ]}
            >
              {!!item.text && (
                <Text
                  style={[
                    styles.msgText,
                    isMine ? styles.msgTextMe : styles.msgTextOther,
                  ]}
                >
                  {item.text}
                </Text>
              )}
              <View style={styles.meta}>
                <Text style={styles.timeText}>
                  {formatTime(item.createdAt)}
                </Text>
                {isMine && (
                  <Text style={styles.statusText}>
                    {item.status === 'sending' ? '…' : '✓'}
                  </Text>
                )}
              </View>
            </View>
          </View>
        </View>
      );
    },
    [data, me.id, formatTime],
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;

      // Near top → load earlier (throttled).
      if (
        onLoadEarlier &&
        contentOffset.y <= topLoadThreshold &&
        Date.now() - loadGuardRef.current > 600
      ) {
        loadGuardRef.current = Date.now();
        onLoadEarlier();
      }

      // Track near-bottom for auto-scroll decisions.
      const distanceFromBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      atBottomRef.current = distanceFromBottom <= bottomProximity;
    },
    [onLoadEarlier, topLoadThreshold, bottomProximity],
  );

  const handleSend = useCallback(() => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
    if (autoScrollOnSend && atBottomRef.current) {
      requestAnimationFrame(scrollToBottom);
    }
  }, [draft, onSend, autoScrollOnSend, scrollToBottom]);

  return (
    <View style={styles.container}>
      <FlashList
        ref={listRef}
        data={data}
        renderItem={renderItem}
        keyExtractor={m => m.id}
        contentContainerStyle={styles.listContent}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        ListFooterComponent={<View style={{ height: 8 }} />}
        showsVerticalScrollIndicator={false}
      />

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Message"
          placeholderTextColor="#90a4ae"
          multiline
          style={styles.input}
          textAlignVertical="center"
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
        <TouchableOpacity
          onPress={handleSend}
          activeOpacity={0.85}
          style={styles.sendBtn}
        >
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* =============================== Styles =============================== */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b0e14' },
  listContent: { paddingVertical: 12, paddingHorizontal: 10 },

  row: { flexDirection: 'row', marginVertical: 6 },
  left: { justifyContent: 'flex-start' },
  right: { justifyContent: 'flex-end' },

  dayHeader: { alignItems: 'center', marginVertical: 8 },
  dayHeaderText: { color: '#8ea0b5', fontSize: 12 },

  bubble: {
    maxWidth: '78%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  bubbleMe: { backgroundColor: '#1e293b', borderTopRightRadius: 6 },
  bubbleOther: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#1f2937',
  },

  msgText: { fontSize: 16, lineHeight: 22 },
  msgTextMe: { color: '#e6edf3' },
  msgTextOther: { color: '#e6edf3' },

  meta: { flexDirection: 'row', gap: 8, marginTop: 4, alignItems: 'center' },
  timeText: { color: '#9aa7b5', fontSize: 11 },
  statusText: { color: '#a7f3d0', fontSize: 11 },

  composer: {
    flexDirection: I18nManager.isRTL ? 'row-reverse' : 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderColor: '#1f2937',
    backgroundColor: '#0f1420',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    padding: 10,
    color: '#e6edf3',
    backgroundColor: '#0c1220',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  sendBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#7c3aed',
    borderRadius: 12,
  },
  sendText: { color: 'white', fontWeight: '600' },
});
