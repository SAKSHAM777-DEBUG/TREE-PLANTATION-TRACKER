import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Languages,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { SurvivalStatus, TaskLifecycleStatus } from '../types/tracker';
import { getEffectiveTaskStatus, getTodayISO } from '../utils/dateUtils';
import {
  estimateTreeEcoBenefits,
  getDaysSinceLastVisit,
} from '../utils/ecoBenefits';
import { computeVolunteerLeaderboard } from '../utils/leaderboardEngine';
import { computeNaacAuditSummary } from '../utils/naacAudit';

type AssistantLanguage = 'en' | 'hi';

interface AssistantHighlight {
  label: string;
  value: string;
}

interface AssistantAction {
  buttonLabel: string;
  view: 'trees' | 'schedule' | 'reports' | 'leaderboard' | 'tree-details';
  treeId?: string;
  statusFilter?: string;
  zoneId?: string;
  speciesFilter?: string;
  activityFilter?: string;
  onlyNeedsCheckup?: boolean;
  searchQuery?: string;
  taskStatusFilter?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  highlights?: AssistantHighlight[];
  suggestedActions?: AssistantAction[];
  error?: boolean;
}

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const LANG_STORAGE_KEY = 'gla_canopy_ai_lang_v1';

const COPY: Record<
  AssistantLanguage,
  {
    launcherLabel: string;
    title: string;
    subtitleLive: string;
    subtitleMissingKey: string;
    welcomeTitle: string;
    welcomeBody: string;
    promptsHeading: string;
    starterPrompts: string[];
    placeholder: string;
    analyzing: string;
    transcribing: string;
    listeningSpeech: string;
    listeningAudio: string;
    stopVoice: string;
    cancelVoice: string;
    micAriaStart: string;
    micAriaStop: string;
    micDenied: string;
    micNoDevice: string;
    micUnsupported: string;
    networkError: string;
    genericError: string;
    clearTitle: string;
    closeTitle: string;
    sendTitle: string;
  }
> = {
  en: {
    launcherLabel: 'Ask Canopy AI',
    title: 'Canopy AI Assistant',
    subtitleLive: 'Live Gemini AI · Voice & Instant Filters',
    subtitleMissingKey: 'Gemini API Key Required on Server',
    welcomeTitle: 'Find campus tree reports & insights by text or voice',
    welcomeBody:
      'Ask in English or Hindi about survival rates, struggling saplings, overdue care tasks, growth trends, or NAAC Criterion 7.1 metrics across GLA University.',
    promptsHeading: 'Quick Report Prompts',
    starterPrompts: [
      'Which trees need urgent attention or are Critical right now?',
      'Summarize survival rates and CO2 impact across all GLA campus zones.',
      'Which active trees have not had a care visit in 14+ days?',
      'Who is leading the Eco-Club volunteer leaderboard and badges?',
      'Give me a NAAC Criterion 7.1 summary of native species and care compliance.',
    ],
    placeholder: 'Ask or tap mic about zones, tags, tasks...',
    analyzing: 'Analyzing GLA campus tree records...',
    transcribing: 'Transcribing your voice with Gemini...',
    listeningSpeech: 'Listening (EN)... Speak your tree question',
    listeningAudio: 'Recording audio clip (max 15s)... Tap Stop when done',
    stopVoice: 'Stop & Send',
    cancelVoice: 'Cancel',
    micAriaStart: 'Speak question in English',
    micAriaStop: 'Stop voice recording',
    micDenied:
      'Microphone permission was denied. Please allow mic access in your browser or type your question below.',
    micNoDevice:
      'No microphone was detected on this device. Please type your question below.',
    micUnsupported:
      'Voice recording is not supported in this browser. Please type your question below.',
    networkError:
      'Network error contacting the Canopy AI server. Check that the server is running.',
    genericError: 'Canopy AI could not complete this request.',
    clearTitle: 'Clear conversation',
    closeTitle: 'Close Canopy AI assistant',
    sendTitle: 'Send report query',
  },
  hi: {
    launcherLabel: 'Ask Canopy AI',
    title: 'कैनोपी AI सहायक',
    subtitleLive: 'लाइव Gemini AI · वॉइस और फ़िल्टर',
    subtitleMissingKey: 'सर्वर पर Gemini API कुंजी आवश्यक है',
    welcomeTitle: 'बोलकर या लिखकर कैंपस वृक्ष रिपोर्ट तुरंत खोजें',
    welcomeBody:
      'GLA विश्वविद्यालय के पेड़ों की जीवित दर, बीमार पौधों, बकाया देखभाल कार्यों, ग्रोथ रिकॉर्ड और NAAC 7.1 ऑडिट के बारे में हिंदी या अंग्रेज़ी में पूछें।',
    promptsHeading: 'त्वरित रिपोर्ट प्रश्न',
    starterPrompts: [
      'अभी कौन से पेड़ Critical हैं या तुरंत देखभाल की ज़रूरत है?',
      'GLA कैंपस के सभी ज़ोन की जीवित दर और CO2 योगदान का सारांश दें।',
      'किन सक्रिय पेड़ों की देखभाल विज़िट पिछले 14 दिनों से नहीं हुई है?',
      'Eco-Club वॉलिंटियर लीडरबोर्ड और बैज में सबसे आगे कौन है?',
      'स्वदेशी प्रजातियों और देखभाल अनुपालन की NAAC 7.1 रिपोर्ट बताएं।',
    ],
    placeholder: 'बोलें या लिखें: पेड़ टैग, ज़ोन या कार्य...',
    analyzing: 'GLA कैंपस वृक्ष डेटा की जांच हो रही है...',
    transcribing: 'Gemini आपकी आवाज़ को लिख रहा है...',
    listeningSpeech: 'सुन रहा हूँ (हिंदी)... अपना प्रश्न बोलें',
    listeningAudio: 'ऑडियो रिकॉर्ड हो रहा है (अधिकतम 15 सेकंड)... बोलने के बाद रोकें',
    stopVoice: 'रोकें और भेजें',
    cancelVoice: 'रद्द करें',
    micAriaStart: 'हिंदी में बोलकर प्रश्न पूछें',
    micAriaStop: 'वॉइस रिकॉर्डिंग रोकें',
    micDenied:
      'माइक्रोफ़ोन की अनुमति अस्वीकार की गई है। कृपया ब्राउज़र में माइक अनुमति दें या नीचे टाइप करें।',
    micNoDevice:
      'इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला। कृपया नीचे अपना प्रश्न टाइप करें।',
    micUnsupported:
      'इस ब्राउज़र में वॉइस रिकॉर्डिंग समर्थित नहीं है। कृपया नीचे अपना प्रश्न लिखें।',
    networkError:
      'Canopy AI सर्वर से संपर्क करने में नेटवर्क त्रुटि हुई। कृपया पुनः प्रयास करें।',
    genericError: 'Canopy AI इस अनुरोध को पूरा नहीं कर सका।',
    clearTitle: 'बातचीत साफ़ करें',
    closeTitle: 'Canopy AI बंद करें',
    sendTitle: 'प्रश्न भेजें',
  },
};

const VALID_SURVIVAL_STATUSES = new Set<string>([
  'Healthy',
  'Needs Attention',
  'Critical',
  'Deceased / Removed',
]);

const VALID_TASK_STATUSES = new Set<string>([
  'all',
  'open',
  'scheduled',
  'overdue',
  'completed',
  'cancelled',
]);

function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to encode audio recording.'));
        return;
      }
      const commaIndex = reader.result.indexOf(',');
      resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function FloatingReportAssistant() {
  const {
    campusName,
    trees,
    zones,
    careVisits,
    growthLogs,
    photos,
    scheduledTasks,
    users,
    navigate,
  } = useTracker();

  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<AssistantLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [voiceMode, setVoiceMode] = useState<'idle' | 'speech' | 'recording' | 'transcribing'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const voiceCancelledRef = useRef(false);
  const languageRef = useRef<AssistantLanguage>(language);
  const submitQuestionRef = useRef<
    (rawQuestion: string, overrideLang?: AssistantLanguage) => Promise<void>
  >(async () => {});

  useEffect(() => {
    languageRef.current = language;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  const t = COPY[language];

  const stopAllVoiceCapture = useCallback((cancelOnly = false) => {
    voiceCancelledRef.current = cancelOnly;

    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        if (cancelOnly) {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current.stop();
        }
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore recorder stop errors
      }
      if (cancelOnly) {
        mediaRecorderRef.current = null;
      }
    }

    if (cancelOnly && mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (cancelOnly) {
      setVoiceMode('idle');
      setRecordingSeconds(0);
    }
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.aiConfigured === 'boolean') {
          setAiConfigured(data.aiConfigured);
        }
      })
      .catch(() => setAiConfigured(false));
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      stopAllVoiceCapture(true);
    }
  }, [open, stopAllVoiceCapture]);

  useEffect(() => {
    return () => {
      stopAllVoiceCapture(true);
    };
  }, [stopAllVoiceCapture]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, loading, voiceMode]);

  const campusContext = useMemo(() => {
    const todayISO = getTodayISO();
    const audit = computeNaacAuditSummary({
      campusName,
      trees,
      zones,
      careVisits,
      growthLogs,
      scheduledTasks,
    });

    const compactTrees = trees.map((tree) => {
      const zone = zones.find((z) => z.id === tree.zone_id);
      const tGrowth = growthLogs
        .filter((g) => g.tree_id === tree.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const tVisits = careVisits.filter((v) => v.tree_id === tree.id);
      const daysSinceVisit = getDaysSinceLastVisit(
        tree,
        tVisits.map((v) => v.date)
      );
      const eco = estimateTreeEcoBenefits(tree, growthLogs);
      return {
        id: tree.id,
        tag: tree.tag,
        species: tree.species,
        zoneId: tree.zone_id,
        zoneName: zone?.name || 'Campus',
        location: tree.location,
        plantedOn: tree.planted_on,
        status: tree.status,
        latestHeightCm: tGrowth[0]?.height_cm ?? null,
        growthReadings: tGrowth.length,
        careVisitCount: tVisits.length,
        daysSinceLastVisit: daysSinceVisit,
        estAnnualCo2Kg: eco.annualCo2Kg,
      };
    });

    const compactTasks = scheduledTasks.map((task) => {
      const tree = trees.find((tr) => tr.id === task.tree_id);
      const assignee = users.find((u) => u.id === task.assigned_user_id);
      return {
        id: task.id,
        treeTag: tree?.tag || task.tree_id,
        zoneId: tree?.zone_id || '',
        taskType: task.task_type,
        dueDate: task.due_date,
        effectiveState: getEffectiveTaskStatus(task, todayISO),
        assigneeName: assignee?.name || 'Unassigned',
      };
    });

    const allTimeLeaderboard = computeVolunteerLeaderboard({
      users,
      trees,
      careVisits,
      growthLogs,
      photos,
      scheduledTasks,
      scope: 'all-time',
    });

    return {
      todayISO,
      auditSummary: audit,
      zones: zones.map((z) => ({ id: z.id, name: z.name, code: z.code })),
      trees: compactTrees,
      tasks: compactTasks,
      leaderboardSummary: {
        scope: 'all-time',
        totalPoints: allTimeLeaderboard.totalPoints,
        totalBadgesUnlocked: allTimeLeaderboard.totalBadgesUnlocked,
        topContributors: allTimeLeaderboard.entries.slice(0, 8).map((e) => ({
          rank: e.rank,
          name: e.user.name,
          role: e.user.role,
          points: e.points,
          tier: e.tier.label,
          treesPlanted: e.treesPlanted,
          careVisits: e.careVisits,
          growthLogs: e.growthLogs,
          unlockedBadges: e.badges.filter((b) => b.unlocked).map((b) => b.title),
        })),
      },
    };
  }, [campusName, trees, zones, careVisits, growthLogs, photos, scheduledTasks, users]);

  const handleApplyAction = (action: AssistantAction) => {
    const nonce = Date.now();
    if (action.view === 'tree-details' && action.treeId) {
      navigate({ name: 'tree-details', treeId: action.treeId });
      setOpen(false);
      return;
    }
    if (action.view === 'reports') {
      navigate({ name: 'reports' });
      setOpen(false);
      return;
    }
    if (action.view === 'leaderboard') {
      navigate({ name: 'leaderboard' });
      setOpen(false);
      return;
    }
    if (action.view === 'schedule') {
      const statusFilter =
        action.taskStatusFilter &&
        VALID_TASK_STATUSES.has(action.taskStatusFilter)
          ? (action.taskStatusFilter as 'all' | 'open' | TaskLifecycleStatus)
          : 'all';
      navigate({
        name: 'schedule',
        preset: {
          nonce,
          statusFilter,
          zoneFilter: action.zoneId || 'all',
        },
      });
      setOpen(false);
      return;
    }

    const statusFilter =
      action.statusFilter && VALID_SURVIVAL_STATUSES.has(action.statusFilter)
        ? (action.statusFilter as SurvivalStatus)
        : 'all';
    const activityFilter =
      action.activityFilter === 'all' || action.activityFilter === 'inactive'
        ? action.activityFilter
        : statusFilter === 'Deceased / Removed'
        ? 'all'
        : 'active';

    navigate({
      name: 'trees',
      preset: {
        nonce,
        statusFilter,
        zoneFilter: action.zoneId || 'all',
        speciesFilter: action.speciesFilter || 'all',
        activityFilter,
        onlyNeedsCheckup: Boolean(action.onlyNeedsCheckup),
        searchQuery: action.searchQuery || '',
      },
    });
    setOpen(false);
  };

  const submitQuestion = useCallback(
    async (rawQuestion: string, overrideLang?: AssistantLanguage) => {
      const q = rawQuestion.trim();
      if (!q || loading) return;

      const activeLang = overrideLang ?? languageRef.current;
      const activeCopy = COPY[activeLang];

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: q,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setVoiceError(null);
      setLoading(true);

      try {
        const history = messages
          .filter((m) => !m.error)
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text }));

        const res = await fetch('/api/ai/report-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q,
            history,
            campusContext,
            language: activeLang,
          }),
        });

        const data = (await res.json()) as {
          answer?: string;
          highlights?: AssistantHighlight[];
          suggestedActions?: AssistantAction[];
          error?: string;
        };

        if (!res.ok) {
          setMessages((prev) => [
            ...prev,
            {
              id: `e-${Date.now()}`,
              role: 'assistant',
              text: data.error || activeCopy.genericError,
              error: true,
            },
          ]);
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              text: data.answer || '',
              highlights: data.highlights || [],
              suggestedActions: data.suggestedActions || [],
            },
          ]);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: activeCopy.networkError,
            error: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [campusContext, loading, messages]
  );

  submitQuestionRef.current = submitQuestion;

  const startMediaRecorderFallback = useCallback(async () => {
    const activeLang = languageRef.current;
    const activeCopy = COPY[activeLang];

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(activeCopy.micUnsupported);
      setVoiceMode('idle');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      voiceCancelledRef.current = false;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const supportedMime = preferredTypes.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      setVoiceMode('recording');
      setRecordingSeconds(0);
      setVoiceError(null);

      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((sec) => sec + 1);
      }, 1000);

      autoStopTimerRef.current = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 15000);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (recordingTimerRef.current !== null) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        if (autoStopTimerRef.current !== null) {
          window.clearTimeout(autoStopTimerRef.current);
          autoStopTimerRef.current = null;
        }

        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (voiceCancelledRef.current) {
          setVoiceMode('idle');
          setRecordingSeconds(0);
          return;
        }

        const blobMime = recorder.mimeType || supportedMime || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: blobMime });
        audioChunksRef.current = [];

        if (audioBlob.size < 400) {
          setVoiceMode('idle');
          setRecordingSeconds(0);
          return;
        }

        setVoiceMode('transcribing');
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: blobMime.split(';')[0].trim(),
              language: languageRef.current,
            }),
          });
          const data = (await res.json()) as {
            transcript?: string;
            error?: string;
          };

          if (!res.ok || !data.transcript?.trim()) {
            setVoiceError(data.error || COPY[languageRef.current].genericError);
          } else {
            const transcript = data.transcript.trim();
            setInput(transcript);
            setVoiceMode('idle');
            setRecordingSeconds(0);
            void submitQuestionRef.current(transcript, languageRef.current);
            return;
          }
        } catch {
          setVoiceError(COPY[languageRef.current].networkError);
        }

        setVoiceMode('idle');
        setRecordingSeconds(0);
      };

      recorder.start();
    } catch (err: unknown) {
      const domErr = err as { name?: string };
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        setVoiceError(activeCopy.micDenied);
      } else if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
        setVoiceError(activeCopy.micNoDevice);
      } else {
        setVoiceError(activeCopy.micUnsupported);
      }
      setVoiceMode('idle');
    }
  }, []);

  const handleToggleMic = () => {
    setVoiceError(null);

    if (voiceMode === 'speech') {
      stopAllVoiceCapture(false);
      setVoiceMode('idle');
      return;
    }

    if (voiceMode === 'recording') {
      stopAllVoiceCapture(false);
      return;
    }

    if (voiceMode === 'transcribing' || loading) {
      return;
    }

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      void startMediaRecorderFallback();
      return;
    }

    try {
      voiceCancelledRef.current = false;
      const recognition = new SpeechCtor();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let latestFinalTranscript = '';
      let fallbackTriggered = false;

      recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += `${text} `;
          } else {
            interimText += text;
          }
        }
        latestFinalTranscript = finalText.trim();
        const combined = `${latestFinalTranscript} ${interimText}`.trim();
        if (combined) {
          setInput(combined);
        }
      };

      recognition.onerror = (event) => {
        const errCode = event.error;
        if (errCode === 'not-allowed' || errCode === 'permission-denied') {
          setVoiceError(COPY[languageRef.current].micDenied);
          setVoiceMode('idle');
          recognitionRef.current = null;
          return;
        }
        if (errCode === 'audio-capture' || errCode === 'network' || errCode === 'service-not-allowed' || errCode === 'language-not-supported') {
          fallbackTriggered = true;
          recognitionRef.current = null;
          void startMediaRecorderFallback();
          return;
        }
        if (errCode !== 'aborted' && errCode !== 'no-speech') {
          setVoiceError(COPY[languageRef.current].genericError);
        }
        setVoiceMode('idle');
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (fallbackTriggered) return;
        setVoiceMode('idle');
        const cleaned = latestFinalTranscript.trim();
        if (cleaned && !voiceCancelledRef.current) {
          void submitQuestionRef.current(cleaned, languageRef.current);
        }
      };

      recognitionRef.current = recognition;
      setVoiceMode('speech');
      recognition.start();
    } catch {
      void startMediaRecorderFallback();
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion(input);
  };

  const handleLanguageSwitch = (nextLang: AssistantLanguage) => {
    if (nextLang === language) return;
    if (voiceMode !== 'idle') {
      stopAllVoiceCapture(true);
    }
    setVoiceError(null);
    setLanguage(nextLang);
  };

  return (
    <div className="print:hidden">
      {/* Floating Launcher Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Canopy AI Report Assistant"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-4.5 py-3 text-sm font-semibold text-white shadow-lg border border-white/15 hover:bg-[var(--accent-primary-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] whitespace-nowrap"
        >
          <Sparkles className="h-4 w-4 text-emerald-200 shrink-0" aria-hidden="true" />
          <span>{t.launcherLabel}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-emerald-50">
            <Mic className="h-3 w-3" aria-hidden="true" />
            <span>{language === 'hi' ? 'हिंदी' : 'EN'}</span>
          </span>
        </button>
      )}

      {/* Slide-Over Report Assistant Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-assistant-title"
            className="relative z-10 w-full max-w-md bg-[var(--bg-surface)] h-full shadow-2xl border-l border-[var(--border-subtle)] flex flex-col"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-[var(--bg-sidebar)] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                  <Bot className="h-4.5 w-4.5 text-emerald-300" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="report-assistant-title"
                    className="text-sm font-bold text-white truncate"
                  >
                    {t.title}
                  </h2>
                  <p className="text-xs text-[var(--sidebar-muted)] truncate">
                    {aiConfigured === false ? t.subtitleMissingKey : t.subtitleLive}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* EN / Hindi Switcher */}
                <div
                  role="group"
                  aria-label="Canopy AI language"
                  className="inline-flex items-center rounded-lg bg-white/12 p-0.5 border border-white/15"
                >
                  <Languages className="h-3.5 w-3.5 text-emerald-200 ml-1.5 mr-1 shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('en')}
                    aria-pressed={language === 'en'}
                    className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      language === 'en'
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('hi')}
                    aria-pressed={language === 'hi'}
                    className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      language === 'hi'
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    हिंदी
                  </button>
                </div>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMessages([])}
                    title={t.clearTitle}
                    aria-label={t.clearTitle}
                    className="p-1.5 rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t.closeTitle}
                  className="p-1.5 rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Conversation Feed */}
            <div
              ref={feedRef}
              className="flex-1 overflow-y-auto p-4 space-y-4 bg-[var(--bg-surface-subtle)]"
            >
              {messages.length === 0 ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      {t.welcomeTitle}
                    </p>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {t.welcomeBody}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-[var(--text-muted)]">
                      {t.promptsHeading}
                    </span>
                    {t.starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void submitQuestion(prompt)}
                        className="w-full text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[85%] rounded-xl bg-[var(--accent-primary)] text-white px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed">
                        {msg.text}
                      </div>
                    ) : msg.error ? (
                      <div className="w-full rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/60 p-3.5 flex items-start gap-2 text-xs sm:text-sm text-red-800 dark:text-red-200">
                        <AlertCircle
                          className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400"
                          aria-hidden="true"
                        />
                        <span>{msg.text}</span>
                      </div>
                    ) : (
                      <div className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                        <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                          {msg.text}
                        </p>

                        {msg.highlights && msg.highlights.length > 0 && (
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                            {msg.highlights.map((h, i) => (
                              <div
                                key={`${msg.id}-h-${i}`}
                                className="rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] px-2.5 py-2"
                              >
                                <div className="text-xs text-[var(--text-muted)]">
                                  {h.label}
                                </div>
                                <div className="text-sm font-mono font-bold tabular-nums text-[var(--text-primary)]">
                                  {h.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.suggestedActions.map((act, i) => (
                              <button
                                key={`${msg.id}-a-${i}`}
                                type="button"
                                onClick={() => handleApplyAction(act)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-soft-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 transition-opacity"
                              >
                                <span>{act.buttonLabel}</span>
                                <ArrowUpRight
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--text-muted)]">
                  <Loader2
                    className="h-4 w-4 animate-spin text-[var(--accent-text)]"
                    aria-hidden="true"
                  />
                  <span>{t.analyzing}</span>
                </div>
              )}
            </div>

            {/* Voice Status & Error Banner */}
            {(voiceMode !== 'idle' || voiceError) && (
              <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
                {voiceError && (
                  <div className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-300">
                    <div className="flex items-start gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{voiceError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVoiceError(null)}
                      aria-label="Dismiss voice notice"
                      className="text-red-600 dark:text-red-300 hover:opacity-80 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {voiceMode === 'transcribing' && (
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-text)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                    <span>{t.transcribing}</span>
                  </div>
                )}

                {(voiceMode === 'speech' || voiceMode === 'recording') && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {voiceMode === 'recording'
                          ? `${t.listeningAudio} (${recordingSeconds}s)`
                          : t.listeningSpeech}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => stopAllVoiceCapture(false)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] whitespace-nowrap"
                      >
                        <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span>{t.stopVoice}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stopAllVoiceCapture(true)}
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                      >
                        {t.cancelVoice}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Input Footer */}
            <form
              onSubmit={handleFormSubmit}
              className="p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2"
            >
              <label htmlFor="report-assistant-input" className="sr-only">
                {t.placeholder}
              </label>
              <button
                type="button"
                onClick={handleToggleMic}
                disabled={loading || voiceMode === 'transcribing'}
                aria-label={
                  voiceMode === 'speech' || voiceMode === 'recording'
                    ? t.micAriaStop
                    : t.micAriaStart
                }
                title={
                  voiceMode === 'speech' || voiceMode === 'recording'
                    ? t.micAriaStop
                    : t.micAriaStart
                }
                className={`inline-flex items-center justify-center h-10 w-10 rounded-xl border transition-colors shrink-0 ${
                  voiceMode === 'speech' || voiceMode === 'recording'
                    ? 'bg-red-600 border-red-600 text-white animate-pulse'
                    : 'bg-[var(--bg-surface-subtle)] border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)] disabled:opacity-45'
                }`}
              >
                {voiceMode === 'speech' || voiceMode === 'recording' ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
              <input
                ref={inputRef}
                id="report-assistant-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.placeholder}
                className="flex-1 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || voiceMode === 'transcribing' || !input.trim()}
                aria-label={t.sendTitle}
                className="inline-flex items-center justify-center h-10 w-10 rounded-xl bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 transition-colors shrink-0"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
