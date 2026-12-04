import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  LocateFixed,
  MapPin,
  MessageSquareText,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { db } from '../firebase/config';
import {
  appendAssistantMessage,
  clearAssistantMessages,
  subscribeAssistantMessages,
} from '../firebase/db';
import { useAuth } from '../hooks/useAuth';
import { useStore } from '../hooks/useStore';
import { formatPrice } from '../lib/format';
import {
  AssistantMapSource,
  AssistantMessage,
  AssistantMode,
  AssistantWebSource,
} from '../types';

const GUEST_CHAT_STORAGE_KEY = 'bazar_assistant_chat_v1';

const MODE_OPTIONS: Array<{
  id: AssistantMode;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'general',
    label: 'مساعد المتجر',
    hint: 'ترشيحات المنتجات والهدايا اليدوية',
    icon: Sparkles,
  },
  {
    id: 'fast',
    label: 'رد سريع',
    hint: 'إجابات مختصرة وسريعة',
    icon: Zap,
  },
  {
    id: 'search',
    label: 'بحث جوجل',
    hint: 'معلومات حية من الويب بمصادر موثقة',
    icon: Globe,
  },
  {
    id: 'maps',
    label: 'خرائط وأماكن',
    hint: 'معارض وأماكن قريبة عبر خرائط جوجل',
    icon: MapPin,
  },
];

const QUICK_PROMPTS: Array<{ label: string; text: string; mode: AssistantMode }> = [
  {
    label: 'اقتراح هدية يدوية',
    text: 'رشّح لي هدية يدوية مميزة من AKHIR KALAM في حدود 600 جنيه.',
    mode: 'general',
  },
  {
    label: 'العناية بالخزف والجلد',
    text: 'ما أفضل طرق العناية بالمنتجات الجلدية الطبيعية والخزف اليدوي؟',
    mode: 'search',
  },
  {
    label: 'أماكن حرفية قريبة',
    text: 'ما أبرز أسواق ومعارض الحرف اليدوية والمشغولات التراثية القريبة في القاهرة؟',
    mode: 'maps',
  },
];

function loadGuestMessages(): AssistantMessage[] {
  try {
    const raw = window.localStorage.getItem(GUEST_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AssistantMessage =>
          typeof m === 'object' &&
          m !== null &&
          (m.role === 'user' || m.role === 'model') &&
          typeof m.text === 'string'
      )
      .slice(-40);
  } catch {
    return [];
  }
}

function saveGuestMessages(messages: AssistantMessage[]): void {
  try {
    window.localStorage.setItem(GUEST_CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
  } catch {
    // ignore storage quota failures
  }
}

function isSafeExternalUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderFormattedParagraphs(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const segments = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-1.5' : ''}>
        {segments.map((seg, segIdx) => {
          if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return (
              <strong key={segIdx} className="font-bold">
                {seg.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={segIdx}>{seg}</React.Fragment>;
        })}
      </p>
    );
  });
}

export const AssistantDrawer: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { products, categories, settings } = useStore();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AssistantMode>('general');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>(() => loadGuestMessages());
  const [firestoreAvailable, setFirestoreAvailable] = useState<boolean>(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const listEndRef = useRef<HTMLDivElement>(null);

  const isRealSignedInUser = Boolean(firebaseUser && !firebaseUser.isAnonymous && db);

  // Subscribe to Firestore chat history for signed-in users, fallback gracefully to localStorage if rules deny
  useEffect(() => {
    if (!isRealSignedInUser || !firebaseUser?.uid) {
      setMessages(loadGuestMessages());
      return;
    }

    setFirestoreAvailable(true);
    const unsub = subscribeAssistantMessages(
      firebaseUser.uid,
      (cloudMessages) => {
        setMessages(cloudMessages);
      },
      () => {
        setFirestoreAvailable(false);
        setMessages(loadGuestMessages());
      },
      50
    );

    return () => unsub();
  }, [isRealSignedInUser, firebaseUser?.uid]);

  useEffect(() => {
    if (!isRealSignedInUser || !firestoreAvailable) {
      saveGuestMessages(messages);
    }
  }, [messages, isRealSignedInUser, firestoreAvailable]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  const storeContextSummary = useMemo(() => {
    const catById: Record<string, string> = {};
    categories.forEach((c) => {
      catById[c.id] = c.name;
    });

    const activeProducts = products.filter((p) => p.active).slice(0, 18);
    const productLines = activeProducts.map((p) => {
      const prices = p.variants.map((v) => v.price).filter((n) => n > 0);
      const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const catName = catById[p.categoryId] ?? 'مشغولات يدوية';
      const ratingPart =
        typeof p.ratingAverage === 'number' && (p.ratingCount ?? 0) > 0
          ? ` | تقييم ${p.ratingAverage}/5 (${p.ratingCount})`
          : '';
      return `- ${p.name} (${catName}): يبدأ من ${formatPrice(minPrice)}${ratingPart}`;
    });

    const zonesText = settings.shippingZones
      .filter((z) => z.active)
      .map((z) => `${z.name} (${formatPrice(z.fee)})`)
      .join('، ');

    return [
      productLines.length > 0 ? `المنتجات المتوفرة:\n${productLines.join('\n')}` : '',
      zonesText ? `مناطق الشحن المفعلة: ${zonesText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }, [products, categories, settings.shippingZones]);

  const requestUserLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('المتصفح لا يدعم تحديد الموقع الجغرافي.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setErrorMsg('تعذر تحديد موقعك. يمكنك سؤال المساعد بذكر اسم المدينة أو الحي.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const persistMessage = async (msg: AssistantMessage) => {
    if (isRealSignedInUser && firestoreAvailable && firebaseUser?.uid) {
      try {
        await appendAssistantMessage(firebaseUser.uid, {
          role: msg.role,
          text: msg.text,
          mode: msg.mode,
          webSources: msg.webSources,
          mapSources: msg.mapSources,
        });
        return;
      } catch {
        setFirestoreAvailable(false);
      }
    }
    setMessages((prev) => [...prev, msg]);
  };

  const handleSend = async (overrideText?: string, overrideMode?: AssistantMode) => {
    const activeMode = overrideMode ?? mode;
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    if (overrideMode) {
      setMode(overrideMode);
    }

    setErrorMsg(null);
    if (!overrideText) {
      setInput('');
    }

    const userMsg: AssistantMessage = {
      id: `local-u-${Date.now()}`,
      role: 'user',
      text,
      mode: activeMode,
      createdAtMs: Date.now(),
    };

    const historyPayload = messages.slice(-12).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setSending(true);
    await persistMessage(userMsg);

    try {
      const resp = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          mode: activeMode,
          history: historyPayload,
          latLng: activeMode === 'maps' && userCoords ? userCoords : undefined,
          storeContext: storeContextSummary,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        text?: string;
        error?: string;
        webSources?: AssistantWebSource[];
        mapSources?: AssistantMapSource[];
      };

      if (!resp.ok) {
        setErrorMsg(data.error || 'تعذر الاتصال بالمساعد حاليًا. حاول مرة أخرى.');
        return;
      }

      const modelMsg: AssistantMessage = {
        id: `local-m-${Date.now()}`,
        role: 'model',
        text: data.text || 'تم استلام رد فارغ.',
        mode: activeMode,
        webSources: Array.isArray(data.webSources) ? data.webSources : undefined,
        mapSources: Array.isArray(data.mapSources) ? data.mapSources : undefined,
        createdAtMs: Date.now(),
      };

      await persistMessage(modelMsg);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مجددًا.');
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    setErrorMsg(null);
    if (isRealSignedInUser && firestoreAvailable && firebaseUser?.uid) {
      try {
        await clearAssistantMessages(firebaseUser.uid);
        return;
      } catch {
        setFirestoreAvailable(false);
      }
    }
    setMessages([]);
    saveGuestMessages([]);
  };

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

  return (
    <>
      {/* Floating Compact Launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="فتح مساعد AKHIR KALAM"
          className="fixed bottom-20 left-4 md:bottom-6 md:left-6 z-40 h-11 px-3.5 rounded-md bg-dark text-on-dark border border-on-dark/15 shadow-md flex items-center gap-2 hover:bg-primary transition-colors duration-150 cursor-pointer"
        >
          <MessageSquareText className="w-4 h-4 shrink-0" />
          <span className="text-label-sm">مساعد المتجر</span>
        </button>
      )}

      {/* Slide-over Assistant Drawer */}
      {open && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="مساعد AKHIR KALAM الذكي"
          className="fixed inset-0 z-50 flex justify-end bg-dark/40"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:w-[440px] h-full bg-page border-r border-border flex flex-col shadow-xl"
          >
            {/* Header */}
            <div className="bg-surface border-b border-border px-4 py-3 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-title-md text-text truncate">مساعد AKHIR KALAM</h2>
                  <p className="text-[11px] text-text-muted truncate">{activeModeMeta.hint}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearChat()}
                    aria-label="مسح المحادثة"
                    title="مسح المحادثة"
                    className="w-9 h-9 rounded-md text-text-muted hover:text-status-cancelled-text hover:bg-page flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="إغلاق المساعد"
                  className="w-9 h-9 rounded-md text-text-muted hover:text-text hover:bg-page flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Mode Selector */}
            <div className="bg-surface border-b border-border px-3 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-[12px] font-bold whitespace-nowrap border transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-page text-text-muted border-border hover:text-text'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Optional Location Bar for Maps Grounding */}
            {mode === 'maps' && (
              <div className="bg-surface/70 border-b border-border px-4 py-2 flex items-center justify-between gap-2 text-[12px] shrink-0">
                <span className="text-text-muted">
                  {userCoords
                    ? `تم ربط موقعك (${userCoords.latitude.toFixed(2)}, ${userCoords.longitude.toFixed(2)})`
                    : 'فعّل موقعك للحصول على نتائج أدق حولك'}
                </span>
                <button
                  type="button"
                  onClick={requestUserLocation}
                  disabled={locating}
                  className="inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer disabled:opacity-50"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{locating ? 'جاري التحديد...' : userCoords ? 'تحديث الموقع' : 'استخدام موقعي'}</span>
                </button>
              </div>
            )}

            {/* Scrollable Multi-Turn Conversation */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
              {messages.length === 0 ? (
                <div className="flex flex-col gap-4 my-auto py-4">
                  <div className="bg-surface border border-border rounded-md p-4 text-body-sm text-text-muted">
                    <p className="font-bold text-text mb-1">أهلًا بك في AKHIR KALAM</p>
                    <p>
                      اسألني عن المنتجات اليدوية المتاحة، طرق العناية بالخزف والجلود، أو ابحث عبر خرائط جوجل عن معارض وورش قريبة.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <span className="text-label-sm text-text-muted">أسئلة سريعة:</span>
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => void handleSend(q.text, q.mode)}
                        className="text-right p-3 rounded-md bg-surface border border-border hover:border-primary text-body-sm text-text transition-colors duration-150 cursor-pointer"
                      >
                        <div className="font-bold text-primary mb-0.5">{q.label}</div>
                        <div className="text-text-muted">{q.text}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col gap-1.5 max-w-[90%] ${
                        isUser ? 'self-start' : 'self-end'
                      }`}
                    >
                      <div
                        className={`px-3.5 py-2.5 rounded-md text-body-sm leading-relaxed ${
                          isUser
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface border border-border text-text'
                        }`}
                      >
                        {renderFormattedParagraphs(msg.text)}
                      </div>

                      {/* Search Grounding Sources */}
                      {!isUser && msg.webSources && msg.webSources.length > 0 && (
                        <div className="bg-surface border border-border rounded-md p-2.5 flex flex-col gap-1.5">
                          <span className="text-[11px] font-bold text-text-muted">
                            مصادر بحث جوجل:
                          </span>
                          <div className="flex flex-col gap-1">
                            {msg.webSources.map((src) =>
                              isSafeExternalUrl(src.uri) ? (
                                <a
                                  key={src.uri}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-[12px] text-primary hover:underline break-all"
                                >
                                  <Globe className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{src.title}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ) : null
                            )}
                          </div>
                        </div>
                      )}

                      {/* Maps Grounding Sources (Place Links + Review Snippets) */}
                      {!isUser && msg.mapSources && msg.mapSources.length > 0 && (
                        <div className="bg-surface border border-border rounded-md p-2.5 flex flex-col gap-2">
                          <span className="text-[11px] font-bold text-text-muted">
                            أماكن من خرائط جوجل:
                          </span>
                          <div className="flex flex-col gap-2">
                            {msg.mapSources.map((place) =>
                              isSafeExternalUrl(place.uri) ? (
                                <div
                                  key={place.uri}
                                  className="p-2 rounded-sm bg-page border border-border/70 flex flex-col gap-1"
                                >
                                  <a
                                    href={place.uri}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 text-[12px] font-bold text-primary hover:underline"
                                  >
                                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                                    <span>{place.title}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                  {place.reviewSnippets.length > 0 && (
                                    <div className="flex flex-col gap-1 pr-4">
                                      {place.reviewSnippets.map((snippet, idx) => (
                                        <div key={idx} className="text-[11px] text-text-muted">
                                          {isSafeExternalUrl(snippet.uri) ? (
                                            <a
                                              href={snippet.uri}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="hover:underline"
                                            >
                                              «{snippet.text}»
                                            </a>
                                          ) : (
                                            <span>«{snippet.text}»</span>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : null
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="self-end bg-surface border border-border rounded-md px-3.5 py-2.5 text-body-sm text-text-muted">
                  جاري كتابة الرد...
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm"
                >
                  {errorMsg}
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="bg-surface border-t border-border p-3 flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1500}
                placeholder="اكتب سؤالك هنا..."
                aria-label="اكتب رسالتك للمساعد"
                className="flex-1 h-11 px-3 rounded-md bg-page text-text text-body-md border border-border focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="إرسال الرسالة"
                className="w-11 h-11 rounded-md bg-primary text-on-primary flex items-center justify-center hover:bg-primary-hover transition-colors duration-150 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
