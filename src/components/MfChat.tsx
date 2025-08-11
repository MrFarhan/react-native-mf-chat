// src/components/MfChat.tsx
import React, { JSX, useCallback, useMemo, useRef, useState } from 'react';
import {
  I18nManager,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
} from 'react-native';
import dayjs from 'dayjs';
import { FlashList, ListRenderItemInfo } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MfMessage, MfUser } from '../types/chat';

/** Controlled chat props. */

const isIOS = Platform.OS === 'ios';

export interface MfChatProps {
  me: MfUser;
  messages: MfMessage[];
  onSend: (text: string) => void;
  onLoadEarlier?: () => void;
  formatTime?: (ts: number) => string;
  autoScrollOnSend?: boolean; // default true
  topLoadThreshold?: number; // default 24
  bottomProximity?: number; // default 80
  /** e.g., React Navigation header height for iOS KAV. Default 0. */
  keyboardOffset?: number;
}

export default function MfChat({
  me,
  messages,
  onSend,
  onLoadEarlier,
  formatTime = ts => dayjs(ts).format('HH:mm'),
  autoScrollOnSend = true,
  topLoadThreshold = 24,
  bottomProximity = 80,
  keyboardOffset = 0,
}: MfChatProps): JSX.Element {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const [composerH, setComposerH] = useState<number>(48); // measured; used to space list bottom

  // Oldest → newest for natural bottom growth (no inverted quirks).
  const data = useMemo(
    () => [...messages].sort((a, b) => a.createdAt - b.createdAt),
    [messages],
  );

  const listRef = useRef<FlashListRef<MfMessage>>(null);
  const atBottomRef = useRef(true);
  const loadGuardRef = useRef(0);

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

      // Near top → load earlier (throttled)
      if (
        onLoadEarlier &&
        contentOffset.y <= topLoadThreshold &&
        Date.now() - loadGuardRef.current > 600
      ) {
        loadGuardRef.current = Date.now();
        onLoadEarlier();
      }

      // Track near-bottom for auto-scroll decisions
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

  // iOS: move ONLY the composer with the keyboard; list stays put.
  const kavBehavior = Platform.OS === 'ios' ? 'position' : undefined;

  return (
    <View style={styles.container}>
      <FlashList
        ref={listRef}
        data={data}
        renderItem={renderItem}
        keyExtractor={m => m.id}
        // Keep static container padding (no dynamic paddingBottom here)
        contentContainerStyle={styles.listContent}
        // iOS: disable automatic insets that cause unexpected spacing
        contentInsetAdjustmentBehavior="never"
        // Use a dynamic footer spacer equal to the measured composer height
        ListFooterComponent={<View style={{ height: composerH }} />}
        extraData={composerH}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      {/* Only the composer is lifted by the keyboard on iOS */}
      <KeyboardAvoidingView
        behavior={kavBehavior}
        keyboardVerticalOffset={Platform.OS === 'ios' ? keyboardOffset : 0}
      >
        <View
          style={[
            styles.composer,
            // safe-area for home indicator when keyboard is hidden
            { paddingBottom: !isIOS ? 10 + insets.bottom : insets.bottom - 10 },
          ]}
          onLayout={e => setComposerH(Math.ceil(e.nativeEvent.layout.height))}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Message"
            placeholderTextColor="#90a4ae"
            multiline
            scrollEnabled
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
      </KeyboardAvoidingView>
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
    paddingHorizontal: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#1f2937',
    backgroundColor: '#0f1420',
  },
  input: {
    flex: 1,
    minHeight: isIOS ? 36 : 40,
    maxHeight: 120,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 16,
    lineHeight: isIOS ? 20 : 22,
    color: '#e6edf3',
    backgroundColor: '#0c1220',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  sendBtn: {
    height: isIOS ? 36 : 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#7c3aed',
    borderRadius: 12,
  },
  sendText: { color: 'white', fontWeight: '600' },
});
