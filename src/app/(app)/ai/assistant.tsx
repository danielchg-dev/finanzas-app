import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { HEADER_EDGES } from '@/components/ui/screen';
import { askAssistant, describeRemaining, type ChatMessage } from '@/lib/ai';
import { confirmAction } from '@/lib/confirm';
import { useSession } from '@/providers/session-provider';
import { colors, fontSize, maxContentWidth, radius, spacing } from '@/theme';

/** Mensajes que se guardan en el dispositivo (los más recientes). */
const MAX_SAVED = 40;
const MAX_LENGTH = 800;

const SUGGESTIONS = [
  '¿En qué gasté más este mes?',
  '¿Cómo voy con mis presupuestos?',
  '¿Qué pagos tengo en los próximos días?',
  '¿Cuánto podría ahorrar al mes?',
  'Dame 3 consejos para gastar menos',
];

export default function AssistantScreen() {
  const { session } = useSession();
  const storageKey = session ? `ai-chat-${session.user.id}` : null;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const rootRef = useRef<HostInstance>(null);

  // Recuperar la conversación guardada en este dispositivo
  useEffect(() => {
    if (!storageKey) return;
    AsyncStorage.getItem(storageKey).then((saved) => {
      if (!saved) return;
      try {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed)) setMessages(parsed);
      } catch {
        // Si lo guardado está dañado, se empieza de cero
      }
    });
  }, [storageKey]);

  function save(next: ChatMessage[]) {
    if (storageKey) AsyncStorage.setItem(storageKey, JSON.stringify(next.slice(-MAX_SAVED)));
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;
    const next: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setError(null);
    setSending(true);
    const result = await askAssistant(next);
    setSending(false);
    if (!result.ok) {
      // Se quita la pregunta para que la pueda volver a enviar
      setMessages(messages);
      setInput(content);
      setError(result.message);
      return;
    }
    const withReply: ChatMessage[] = [...next, { role: 'assistant', content: result.reply }];
    setMessages(withReply);
    setRemaining(result.remaining);
    save(withReply);
  }

  async function clearChat() {
    const ok = await confirmAction({
      title: '¿Empezar una conversación nueva?',
      message: 'Se borra esta conversación del dispositivo.',
      confirmText: 'Borrar',
      destructive: true,
    });
    if (!ok) return;
    setMessages([]);
    setError(null);
    if (storageKey) AsyncStorage.removeItem(storageKey);
  }

  const remainingText = describeRemaining(remaining);

  return (
    <SafeAreaView style={styles.safeArea} edges={HEADER_EDGES}>
      <View
        ref={rootRef}
        style={styles.flex}
        onLayout={() => rootRef.current?.measureInWindow((_x, y) => setOffset(y))}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          keyboardVerticalOffset={offset}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
            <View style={styles.content}>
              {messages.length === 0 ? (
                <View style={styles.intro}>
                  <View style={styles.introIcon}>
                    <Ionicons name="sparkles" size={28} color={colors.primary} />
                  </View>
                  <Text style={styles.introTitle}>Pregúntale a tu asistente</Text>
                  <Text style={styles.introText}>
                    Conoce tus cuentas, gastos, presupuestos, metas y deudas. Pregúntale lo que quieras sobre tu plata.
                  </Text>
                  <View style={styles.suggestions}>
                    {SUGGESTIONS.map((suggestion) => (
                      <Pressable
                        key={suggestion}
                        accessibilityRole="button"
                        onPress={() => send(suggestion)}
                        disabled={sending}
                        style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
                        <Text style={styles.suggestionText}>{suggestion}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((message, index) => (
                  <View
                    key={index}
                    style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}>
                    <Text
                      selectable
                      style={[styles.bubbleText, message.role === 'user' && styles.userBubbleText]}>
                      {message.content}
                    </Text>
                  </View>
                ))
              )}

              {sending && (
                <View style={[styles.bubble, styles.assistantBubble, styles.thinking]}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.thinkingText}>Revisando tus finanzas…</Text>
                </View>
              )}

              {!!error && <Notice message={error} />}

              {messages.length > 0 && !sending && (
                <Button title="Empezar conversación nueva" variant="ghost" onPress={clearChat} />
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.footerContent}>
              <View style={styles.inputRow}>
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder="Escribe tu pregunta…"
                  placeholderTextColor={colors.textSubtle}
                  style={styles.input}
                  multiline
                  maxLength={MAX_LENGTH}
                  accessibilityLabel="Pregunta para el asistente"
                  onSubmitEditing={() => send(input)}
                  submitBehavior="submit"
                  returnKeyType="send"
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Enviar"
                  onPress={() => send(input)}
                  disabled={!input.trim() || sending}
                  style={({ pressed }) => [
                    styles.send,
                    (!input.trim() || sending) && styles.sendDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <Ionicons name="arrow-up" size={22} color={colors.onPrimary} />
                </Pressable>
              </View>
              <Text style={styles.disclaimer}>
                {remainingText ? `${remainingText} ` : ''}La IA puede equivocarse; revisa los datos importantes.
              </Text>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    padding: spacing.lg,
    alignItems: 'center',
  },
  content: {
    width: '100%',
    maxWidth: maxContentWidth,
    gap: spacing.md,
  },
  intro: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.lg,
  },
  introIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTitle: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontWeight: '600',
  },
  introText: {
    color: colors.textMuted,
    fontSize: fontSize.body,
    textAlign: 'center',
  },
  suggestions: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  suggestion: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  suggestionText: {
    color: colors.text,
    fontSize: fontSize.body,
  },
  pressed: {
    opacity: 0.7,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: radius.lg,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderBottomRightRadius: radius.sm,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.sm,
  },
  bubbleText: {
    color: colors.text,
    fontSize: fontSize.body,
    lineHeight: 22,
  },
  userBubbleText: {
    color: colors.onPrimary,
  },
  thinking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  thinkingText: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    alignItems: 'center',
  },
  footerContent: {
    width: '100%',
    maxWidth: maxContentWidth,
    gap: spacing.xs,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingTop: 13,
    paddingBottom: 13,
    color: colors.text,
    fontSize: fontSize.body,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    opacity: 0.4,
  },
  disclaimer: {
    color: colors.textSubtle,
    fontSize: 12,
    textAlign: 'center',
  },
});
