import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  BookOpen, 
  Sparkles, 
  Mic, 
  Music, 
  Download, 
  Upload, 
  Play, 
  Pause, 
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  List,
  Globe,
  User as UserIcon,
  LogIn,
  LogOut,
  History,
  BookmarkPlus,
  Check,
  Volume2,
  VolumeX,
  FileText,
  Sliders,
  Send,
  MessageSquare,
  Bot,
  CornerDownLeft,
  Database
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';

import { extractTextFromPDF } from './lib/pdf';
import { generateStory, generateTTS, generateBackgroundMusic, generateExplanation, generateLineByLine, generateSummary, askSwaraReply } from './lib/gemini';
import { pcmToAudioBuffer, encodedToAudioBuffer, mixAudio, audioBufferToWav } from './lib/audio';
import { LineExplanation, LANGUAGES, User, SavedStory, VOICE_OPTIONS } from './types';
import { AuthModal } from './components/AuthModal';
import { SavedStoriesDrawer } from './components/SavedStoriesDrawer';
import { fetchCurrentUser, fetchSavedStories, saveStoryToBackend, deleteStoryFromBackend, removeStoredToken } from './lib/api';

type ProcessStep = 'idle' | 'extracting' | 'summary-and-explain' | 'breaking-down' | 'writing' | 'composing' | 'mixing' | 'ready' | 'error';

export default function App() {
  const [step, setStep] = useState<ProcessStep>('idle');
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string[]>([]);
  const [story, setStory] = useState<string>('');
  const [explanation, setExplanation] = useState<string>('');
  const [breakdown, setBreakdown] = useState<LineExplanation[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [activeTab, setActiveTab] = useState<'summary' | 'story' | 'explanation' | 'breakdown'>('summary');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('Hinglish');
  const [selectedVoice, setSelectedVoice] = useState<string>('Storyteller');
  const [enableMusic, setEnableMusic] = useState<boolean>(true);
  const [currentFilename, setCurrentFilename] = useState<string>('Lesson PDF');
  
  // Auth & Saved Stories state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [savedStories, setSavedStories] = useState<SavedStory[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  // Audio Playback & Text Synchronization State
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState<number>(-1);
  const [hasKey, setHasKey] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs <= 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetTime = parseFloat(e.target.value);
    setCurrentTime(targetTime);
    if (audioRef.current) {
      audioRef.current.currentTime = targetTime;
    }
  };

  const skipTime = (seconds: number) => {
    if (audioRef.current) {
      const maxDuration = audioRef.current.duration || duration || 0;
      const newTime = Math.min(Math.max(0, audioRef.current.currentTime + seconds), maxDuration);
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  // Reply & Interactive Q&A state
  const [replyInput, setReplyInput] = useState<string>('');
  const [replyHistory, setReplyHistory] = useState<Array<{ role: 'user' | 'swara'; text: string; timestamp: string }>>([]);
  const [isReplying, setIsReplying] = useState<boolean>(false);
  const replySectionRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  const scrollToReply = (query?: string) => {
    if (query) {
      setReplyInput(query);
    }
    if (replySectionRef.current) {
      replySectionRef.current.scrollIntoView({ behavior: 'smooth' });
    }
    setTimeout(() => {
      if (replyInputRef.current) {
        replyInputRef.current.focus();
      }
    }, 350);
  };

  const [isGeneratingAudio, setIsGeneratingAudio] = useState<boolean>(false);

  const generateAudioOnDemand = async (): Promise<string | null> => {
    if (!story) return null;
    setIsGeneratingAudio(true);
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const voiceBase64 = await generateTTS(story, selectedLanguage, selectedVoice);
      if (!voiceBase64) throw new Error('Could not generate audio narration.');
      const voiceBuffer = await pcmToAudioBuffer(audioCtx, voiceBase64);
      const wavBlob = audioBufferToWav(voiceBuffer);
      const url = URL.createObjectURL(wavBlob);
      setAudioUrl(url);
      setIsGeneratingAudio(false);
      return url;
    } catch (err) {
      console.error('Failed to generate audio on demand:', err);
      setIsGeneratingAudio(false);
      return null;
    }
  };

  const handleReplay = async () => {
    if (audioRef.current && audioUrl) {
      try {
        audioRef.current.currentTime = 0;
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
          await playPromise;
        }
        setIsPlaying(true);
      } catch (err) {
        console.error('Replay failed:', err);
      }
      return;
    }

    if (story && !isGeneratingAudio) {
      const url = await generateAudioOnDemand();
      setTimeout(async () => {
        if (audioRef.current) {
          try {
            audioRef.current.currentTime = 0;
            const playPromise = audioRef.current.play();
            if (playPromise !== undefined) {
              await playPromise;
            }
            setIsPlaying(true);
          } catch (err) {
            console.error('Replay after generation failed:', err);
          }
        }
      }, 100);
    }
  };

  const handleSendReply = async (queryOverride?: string) => {
    const query = (queryOverride || replyInput).trim();
    if (!query || isReplying) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg = { role: 'user' as const, text: query, timestamp: timeStr };
    setReplyHistory(prev => [...prev, userMsg]);
    if (!queryOverride) setReplyInput('');
    setIsReplying(true);

    try {
      const context = story || explanation || (summary ? summary.join('\n') : '');
      const replyText = await askSwaraReply(context, query, selectedLanguage);
      const swaraMsg = { role: 'swara' as const, text: replyText, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
      setReplyHistory(prev => [...prev, swaraMsg]);
    } catch (err: any) {
      const errMsg = { role: 'swara' as const, text: 'Sorry, I could not generate a reply right now.', timestamp: timeStr };
      setReplyHistory(prev => [...prev, errMsg]);
    } finally {
      setIsReplying(false);
    }
  };

  // Extract paragraphs for synced text highlighting
  const storyParagraphs = useMemo(() => {
    if (!story) return [];
    return story
      .split(/\n\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }, [story]);

  // Track audio progress & sync highlighted paragraph
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      if (audio.duration && !isNaN(audio.duration)) {
        setDuration(audio.duration);
        if (storyParagraphs.length > 0) {
          const progressRatio = audio.currentTime / audio.duration;
          const idx = Math.min(
            storyParagraphs.length - 1,
            Math.floor(progressRatio * storyParagraphs.length)
          );
          setActiveParagraphIndex(idx);
        }
      }
    };

    const handleLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setActiveParagraphIndex(-1);
      if (audio.duration) {
        setCurrentTime(audio.duration);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('durationchange', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('durationchange', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [storyParagraphs, audioUrl]);

  // Check auth user on mount
  useEffect(() => {
    const initUser = async () => {
      const user = await fetchCurrentUser();
      if (user) {
        setCurrentUser(user);
        loadUserStories(user.id);
      } else {
        loadUserStories('guest');
      }
    };
    initUser();
  }, []);

  const loadUserStories = async (userId: string) => {
    setStoriesLoading(true);
    const stories = await fetchSavedStories(userId);
    setSavedStories(stories);
    setStoriesLoading(false);
  };

  const handleLogout = () => {
    removeStoredToken();
    setCurrentUser(null);
    loadUserStories('guest');
  };

  const handleAuthSuccess = (user: User) => {
    setCurrentUser(user);
    loadUserStories(user.id);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.type !== 'application/pdf') {
      setError('Please upload a valid PDF file.');
      return;
    }

    reset();
    setCurrentFilename(file.name);
    try {
      // Step 1: Extract Text
      setStep('extracting');
      setProgress(10);
      const rawText = await extractTextFromPDF(file);
      
      // Step 2: Generate Executive Summary & Detailed Explanation in parallel
      setStep('summary-and-explain');
      setProgress(25);
      const [summaryBullets, explanationText] = await Promise.all([
        generateSummary(rawText, selectedLanguage),
        generateExplanation(file.name + "\n" + rawText, selectedLanguage)
      ]);
      setSummary(summaryBullets);
      setExplanation(explanationText);

      // Step 2.5: Line-by-Line Breakdown
      setStep('breaking-down');
      setProgress(40);
      const lineData = await generateLineByLine(rawText, selectedLanguage);
      setBreakdown(lineData);

      // Step 3: Generate Story
      setStep('writing');
      setProgress(55);
      const storyText = await generateStory(rawText, selectedLanguage);
      setStory(storyText);
      
      // Step 4: Composing Voice & Music (Respecting enableMusic toggle)
      setStep('composing');
      setProgress(75);
      const [voiceBase64, musicBase64] = await Promise.all([
        generateTTS(storyText, selectedLanguage, selectedVoice),
        enableMusic ? generateBackgroundMusic(storyText.slice(0, 500)) : Promise.resolve(null)
      ]);
      
      if (!voiceBase64) throw new Error('Failed to generate narration.');
      
      // Step 5: Mixing
      setStep('mixing');
      setProgress(88);
      
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const voiceBuffer = await pcmToAudioBuffer(audioCtx, voiceBase64);
      
      let finalBuffer: AudioBuffer;
      if (musicBase64) {
        const musicBuffer = await encodedToAudioBuffer(audioCtx, musicBase64);
        finalBuffer = await mixAudio(audioCtx, voiceBuffer, musicBuffer);
      } else {
        finalBuffer = voiceBuffer;
      }
      
      const wavBlob = audioBufferToWav(finalBuffer);
      const url = URL.createObjectURL(wavBlob);
      setAudioUrl(url);
      
      setStep('ready');
      setProgress(100);
      setActiveTab('summary');

      // Automatically save to user's backend stories
      const saved = await saveStoryToBackend({
        userId: currentUser?.id || 'guest',
        title: file.name.replace(/\.pdf$/i, ''),
        filename: file.name,
        language: selectedLanguage,
        voiceTone: selectedVoice,
        summary: summaryBullets,
        story: storyText,
        explanation: explanationText,
        breakdown: lineData,
      });

      if (saved) {
        setIsSaved(true);
        loadUserStories(currentUser?.id || 'guest');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An unexpected error occurred. Please try again.');
      setStep('error');
    }
  };

  const handleSelectStoryFromHistory = (selected: SavedStory) => {
    reset();
    setStory(selected.story);
    setExplanation(selected.explanation);
    setBreakdown(selected.breakdown || []);
    setSummary(selected.summary || []);
    if (selected.voiceTone) setSelectedVoice(selected.voiceTone);
    setSelectedLanguage(selected.language || 'Hinglish');
    setCurrentFilename(selected.filename || 'Saved PDF Story');
    setStep('ready');
    setIsSaved(true);
    setActiveTab(selected.summary && selected.summary.length > 0 ? 'summary' : 'story');
  };

  const handleDeleteStory = async (storyId: string) => {
    await deleteStoryFromBackend(storyId);
    loadUserStories(currentUser?.id || 'guest');
  };

  const reset = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setSummary([]);
    setStory('');
    setExplanation('');
    setBreakdown([]);
    setError(null);
    setStep('idle');
    setProgress(0);
    setIsPlaying(false);
    setIsSaved(false);
    setActiveParagraphIndex(-1);
    setCurrentTime(0);
    setDuration(0);
    setReplyHistory([]);
    setReplyInput('');
    setActiveTab('summary');
  };

  const togglePlay = async () => {
    if (audioRef.current && audioUrl) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        try {
          const playPromise = audioRef.current.play();
          if (playPromise !== undefined) {
            await playPromise;
          }
          setIsPlaying(true);
        } catch (err) {
          console.error('Play error:', err);
        }
      }
      return;
    }

    if (story && !isGeneratingAudio) {
      const url = await generateAudioOnDemand();
      setTimeout(async () => {
        if (audioRef.current) {
          try {
            const playPromise = audioRef.current.play();
            if (playPromise !== undefined) {
              await playPromise;
            }
            setIsPlaying(true);
          } catch (err) {
            console.error('Play after generation error:', err);
          }
        }
      }, 100);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-orange-500/30 overflow-x-hidden relative flex flex-col">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-orange-600/10 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-600/10 blur-[120px] rounded-full" />
      </div>

      {/* Navigation Bar Header */}
      <header className="relative z-20 w-full border-b border-white/10 bg-black/40 backdrop-blur-xl px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-400 text-black font-bold flex items-center justify-center shadow-lg shadow-orange-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-white tracking-tight">Swara</span>
                <span className="text-orange-400 font-serif italic">AI</span>
              </div>
            </div>

            <div 
              title="Connected to Supabase Project: khcakrseoepltybdyqyb"
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 text-[11px] font-mono font-medium ml-2 shadow-sm"
            >
              <Database className="w-3 h-3 text-emerald-400 animate-pulse" />
              <span>Supabase DB</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* History Button */}
            <button
              onClick={() => setIsHistoryOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/80 transition-all flex items-center gap-2 relative"
            >
              <History className="w-4 h-4 text-orange-400" />
              <span className="hidden sm:inline">Saved Stories</span>
              {savedStories.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-orange-500 text-black font-extrabold text-[10px]">
                  {savedStories.length}
                </span>
              )}
            </button>

            {/* User Account / Auth Button */}
            {currentUser ? (
              <div className="flex items-center gap-2 bg-white/5 border border-white/10 p-1.5 pr-3 rounded-2xl">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-7 h-7 rounded-xl object-cover border border-white/10 bg-neutral-800"
                />
                <span className="text-xs font-bold text-white max-w-[120px] truncate hidden sm:inline">
                  {currentUser.name}
                </span>
                <button
                  onClick={handleLogout}
                  title="Log out"
                  className="p-1 rounded-lg text-white/40 hover:text-red-400 hover:bg-white/10 transition-colors ml-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsAuthOpen(true)}
                className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-bold text-xs transition-all flex items-center gap-1.5 shadow-lg shadow-orange-500/10"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In / Sign Up
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-6 py-10 lg:py-16 flex-1 flex flex-col items-center w-full">
        {/* Header Hero */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-12"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-white/5 backdrop-blur-md mb-6">
            <Sparkles className="w-4 h-4 text-orange-400" />
            <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-white/60">Express Backend & Gemini AI Powered</span>
          </div>
          <h1 className="text-5xl sm:text-7xl lg:text-8xl font-bold tracking-tight mb-4 leading-[0.9]">
            Swara <br />
            <span className="text-orange-500 italic font-serif font-light">Storyteller</span>
          </h1>
          <p className="text-white/50 max-w-md mx-auto text-sm leading-relaxed">
            Convert your boring textbooks into immersive, dramatic stories narrated by Swara with cinematic background music.
          </p>
        </motion.div>

        {/* Action Zone */}
        <AnimatePresence mode="wait">
          {step === 'idle' ? (
            <motion.div
              key="uploader"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-xl"
            >
              {/* Language, Voice Profile & Music Controls */}
              <div className="mb-6 w-full space-y-4">
                {/* Language Selection */}
                <div className="w-full bg-white/5 border border-white/10 rounded-3xl p-5 backdrop-blur-xl">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-orange-400" />
                      <span className="text-xs font-bold uppercase tracking-widest text-white/80">Select Language</span>
                    </div>
                    <span className="text-xs text-orange-400 font-medium">
                      {LANGUAGES.find(l => l.id === selectedLanguage)?.flag} {LANGUAGES.find(l => l.id === selectedLanguage)?.name} ({LANGUAGES.find(l => l.id === selectedLanguage)?.nativeName})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                    {LANGUAGES.map((lang) => {
                      const isSelected = selectedLanguage === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => setSelectedLanguage(lang.id)}
                          className={`px-3 py-2 rounded-xl border text-xs font-medium transition-all duration-200 flex items-center justify-between gap-1.5 ${
                            isSelected
                              ? 'bg-orange-500/20 border-orange-500 text-white shadow-lg shadow-orange-500/10'
                              : 'bg-white/5 border-white/10 text-white/50 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <span>{lang.flag}</span>
                            <span className="truncate">{lang.name}</span>
                          </span>
                          <span className={`text-[10px] truncate opacity-70 ${isSelected ? 'text-orange-200' : 'text-white/40'}`}>
                            {lang.nativeName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Voice Profile Tone Dropdown & Music Toggle Switch */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Voice Profile Selector */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-xl flex flex-col justify-between">
                    <div className="flex items-center gap-2 mb-2">
                      <Sliders className="w-3.5 h-3.5 text-orange-400" />
                      <span className="text-[10px] font-bold uppercase tracking-widest text-white/80">Voice Profile Tone</span>
                    </div>
                    <select
                      value={selectedVoice}
                      onChange={(e) => setSelectedVoice(e.target.value)}
                      className="w-full bg-neutral-900 border border-white/15 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-orange-500 cursor-pointer"
                    >
                      {VOICE_OPTIONS.map((voice) => (
                        <option key={voice.id} value={voice.id} className="bg-neutral-900 text-white">
                          {voice.icon} {voice.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-white/40 mt-1.5 truncate">
                      {VOICE_OPTIONS.find(v => v.id === selectedVoice)?.description}
                    </p>
                  </div>

                  {/* Background Music Toggle Switch */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-xl flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Music className={`w-3.5 h-3.5 ${enableMusic ? 'text-orange-400' : 'text-white/30'}`} />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-white/80">Background Music</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEnableMusic(!enableMusic)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          enableMusic ? 'bg-orange-500' : 'bg-white/10'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                            enableMusic ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    <p className="text-[10px] text-white/40 mt-1.5">
                      {enableMusic ? '🎵 Atmospheric acoustic music layer enabled' : '🎙️ Clean voice narration only (no music)'}
                    </p>
                  </div>
                </div>
              </div>

              <label className="group relative block w-full aspect-[2/1] rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl transition-all duration-500 hover:bg-white/10 hover:border-white/20 cursor-pointer overflow-hidden">
                <input 
                  type="file" 
                  className="hidden" 
                  accept=".pdf" 
                  onChange={handleFileUpload}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-orange-500/10 flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                    <Upload className="w-8 h-8 text-orange-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-xl font-medium tracking-tight">Drop your PDF here</p>
                    <p className="text-white/40 text-xs mt-1 italic font-serif">
                      Narrating in {LANGUAGES.find(l => l.id === selectedLanguage)?.name} ({LANGUAGES.find(l => l.id === selectedLanguage)?.nativeName})
                    </p>
                  </div>
                </div>
                {/* Decorative lines */}
                <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent" />
              </label>

              {error && (
                <div className="mt-6 p-6 rounded-2xl border border-red-500/20 bg-red-500/5 backdrop-blur-xl">
                  <div className="flex items-start gap-4">
                    <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-bold text-red-400 mb-1">Error Encountered</p>
                      <p className="text-xs text-red-400/80 leading-relaxed mb-4">{error}</p>
                      <button 
                        onClick={() => setError(null)}
                        className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-2"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Dismiss & Retry
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          ) : step === 'ready' ? (
            <motion.div
              key="audio-player"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full space-y-12"
            >
              {/* Audio Controls Card */}
              <div className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[32px] p-8 lg:p-12 shadow-2xl relative overflow-hidden group">
                <div className="flex flex-col lg:flex-row items-center gap-12 relative z-10">
                  <div className="relative w-48 h-48 rounded-full overflow-hidden border-4 border-orange-500/20 group-hover:border-orange-500/40 transition-colors duration-700">
                    <img 
                      src="https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=600&q=80" 
                      className="w-full h-full object-cover transition-transform duration-[10s] group-hover:scale-110"
                      alt="Story Illustration"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 flex items-center justify-center gap-3 bg-black/50 backdrop-blur-[2px] transition-all group-hover:bg-black/65">
                      {isGeneratingAudio ? (
                        <div className="flex flex-col items-center gap-1.5 text-orange-400 font-bold text-xs">
                          <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
                          <span className="text-[11px] tracking-wide">Loading...</span>
                        </div>
                      ) : (
                        <>
                          <button 
                            onClick={handleReplay}
                            title="Replay Audio from start"
                            className="w-11 h-11 rounded-full bg-black/70 hover:bg-amber-500/30 text-amber-300 flex items-center justify-center transition-all hover:scale-110 active:scale-95 cursor-pointer border border-amber-500/50 shadow-lg"
                          >
                            <RotateCcw className="w-5 h-5 text-amber-300" />
                          </button>
                          <button 
                            onClick={togglePlay}
                            title={isPlaying ? "Pause" : "Play Story Audio"}
                            className="w-16 h-16 rounded-full bg-orange-500 hover:bg-orange-600 text-black flex items-center justify-center transition-all hover:scale-110 active:scale-95 shadow-xl shadow-orange-500/40 cursor-pointer border-2 border-orange-300"
                          >
                            {isPlaying ? <Pause className="w-8 h-8 fill-black" /> : <Play className="w-8 h-8 fill-black translate-x-0.5" />}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex-1 text-center lg:text-left">
                    <div className="flex items-center justify-center lg:justify-start gap-2 mb-4 flex-wrap">
                      <span className="inline-block px-3 py-1 rounded-full bg-orange-500 text-black font-bold text-[10px] uppercase tracking-wider">
                        {audioUrl ? 'Live Playback' : 'Saved Reading'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white/90 font-medium text-[10px] tracking-wider border border-white/10">
                        <Globe className="w-3 h-3 text-orange-400" />
                        {LANGUAGES.find(l => l.id === selectedLanguage)?.flag} {LANGUAGES.find(l => l.id === selectedLanguage)?.name} ({LANGUAGES.find(l => l.id === selectedLanguage)?.nativeName})
                      </span>
                      {isSaved && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold text-[10px] border border-emerald-500/30">
                          <Check className="w-3 h-3" /> Saved to Account
                        </span>
                      )}
                    </div>
                    <h2 className="text-3xl font-bold mb-2">{currentFilename}</h2>
                    <p className="text-white/60 mb-6 font-serif italic text-lg leading-relaxed">
                      "Namaste dosto, aaj hum sunenge ek anokhi dastaan..."
                    </p>
                    
                    {/* Audio Seek Bar */}
                    <div className="mt-4 mb-6 pt-5 border-t border-white/10 w-full">
                      <div className="flex items-center justify-between text-xs font-mono mb-2">
                        <span className="text-orange-400 font-bold">{formatTime(currentTime)}</span>
                        <span className="text-white/40 text-[11px] font-sans">
                          {duration > 0 ? 'Drag slider or use -10s/+10s to jump' : 'Audio timeline'}
                        </span>
                        <span className="text-white/60 font-medium">{formatTime(duration)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => skipTime(-10)}
                          disabled={!audioUrl && !story}
                          title="Rewind 10 seconds"
                          className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 hover:text-white text-xs font-bold font-mono transition-all disabled:opacity-30 cursor-pointer shrink-0 border border-white/10 active:scale-95"
                        >
                          -10s
                        </button>
                        
                        <div className="relative flex-1 flex items-center">
                          <input 
                            type="range"
                            min={0}
                            max={duration || 100}
                            step={0.1}
                            value={currentTime}
                            onChange={handleSeek}
                            disabled={!audioUrl && !story}
                            style={{
                              background: `linear-gradient(to right, #f97316 ${duration > 0 ? (currentTime / duration) * 100 : 0}%, rgba(255, 255, 255, 0.15) ${duration > 0 ? (currentTime / duration) * 100 : 0}%)`
                            }}
                            className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 transition-all"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => skipTime(10)}
                          disabled={!audioUrl && !story}
                          title="Skip forward 10 seconds"
                          className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 hover:text-white text-xs font-bold font-mono transition-all disabled:opacity-30 cursor-pointer shrink-0 border border-white/10 active:scale-95"
                        >
                          +10s
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-center lg:justify-start gap-4">
                      <button 
                        onClick={handleReplay}
                        disabled={isGeneratingAudio}
                        className="inline-flex items-center gap-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 px-6 py-3 rounded-full font-bold text-sm tracking-tight transition-all hover:scale-105 active:scale-95 shadow-lg shadow-amber-500/10 cursor-pointer disabled:opacity-50"
                      >
                        {isGeneratingAudio ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                        ) : (
                          <RotateCcw className="w-4 h-4 text-amber-400" />
                        )}
                        <span>Replay Audio</span>
                      </button>
                      
                      {audioUrl && (
                        <a 
                          href={audioUrl} 
                          download="my_story.wav"
                          className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-full font-bold text-sm tracking-tight transition-transform hover:scale-105 active:scale-95"
                        >
                          <Download className="w-4 h-4" />
                          Download Story
                        </a>
                      )}
                      <button 
                        onClick={() => scrollToReply()}
                        className="inline-flex items-center gap-2 bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/40 px-6 py-3 rounded-full font-bold text-sm tracking-tight transition-all hover:scale-105 active:scale-95 shadow-lg shadow-orange-500/10 cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4 text-orange-400" />
                        Reply / Ask Swara
                      </button>
                      <button 
                        onClick={reset}
                        className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-6 py-3 rounded-full font-bold text-sm tracking-tight transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Start Over
                      </button>
                    </div>
                  </div>
                </div>
                
                {/* Visualizer simulation */}
                {audioUrl && (
                  <div className="mt-12 flex items-end gap-1 h-12 justify-center lg:justify-start overflow-hidden opacity-30">
                    {Array.from({ length: 40 }).map((_, i) => (
                      <motion.div 
                        key={i}
                        animate={{ height: isPlaying ? [10, Math.random() * 48 + 10, 10] : 10 }}
                        transition={{ repeat: Infinity, duration: 0.5 + Math.random(), ease: "easeInOut" }}
                        className="w-1 bg-orange-500 rounded-t-full"
                      />
                    ))}
                  </div>
                )}
                
                <audio 
                  ref={audioRef} 
                  src={audioUrl || undefined} 
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  className="hidden" 
                />
              </div>

              {/* Story & Explanation Toggle */}
              <div className="w-full">
                <div className="flex items-center justify-center gap-4 sm:gap-8 mb-12 border-b border-white/5 overflow-x-auto pb-1 scrollbar-none">
                  <button 
                    onClick={() => setActiveTab('summary')}
                    className={`pb-4 text-xs font-bold uppercase tracking-[0.25em] transition-all relative shrink-0 ${activeTab === 'summary' ? 'text-amber-400' : 'text-white/30 hover:text-white/60'}`}
                  >
                    Executive Summary
                    {activeTab === 'summary' && <motion.div layoutId="tab" className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-amber-400" />}
                  </button>
                  <button 
                    onClick={() => setActiveTab('story')}
                    className={`pb-4 text-xs font-bold uppercase tracking-[0.25em] transition-all relative shrink-0 ${activeTab === 'story' ? 'text-orange-500' : 'text-white/30 hover:text-white/60'}`}
                  >
                    Narrative Story
                    {activeTab === 'story' && <motion.div layoutId="tab" className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-orange-500" />}
                  </button>
                  <button 
                    onClick={() => setActiveTab('explanation')}
                    className={`pb-4 text-xs font-bold uppercase tracking-[0.25em] transition-all relative shrink-0 ${activeTab === 'explanation' ? 'text-indigo-400' : 'text-white/30 hover:text-white/60'}`}
                  >
                    PDF Details
                    {activeTab === 'explanation' && <motion.div layoutId="tab" className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-indigo-400" />}
                  </button>
                  <button 
                    onClick={() => setActiveTab('breakdown')}
                    className={`pb-4 text-xs font-bold uppercase tracking-[0.25em] transition-all relative shrink-0 ${activeTab === 'breakdown' ? 'text-orange-400' : 'text-white/30 hover:text-white/60'}`}
                  >
                    Line by Line
                    {activeTab === 'breakdown' && <motion.div layoutId="tab" className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-orange-400" />}
                  </button>
                </div>

                <AnimatePresence mode="wait">
                  {activeTab === 'summary' ? (
                    <motion.div
                      key="summary"
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -15 }}
                      className="space-y-4"
                    >
                      <div className="p-6 rounded-3xl bg-amber-500/10 border border-amber-500/20 backdrop-blur-xl mb-6">
                        <div className="flex items-center gap-2 mb-1">
                          <Sparkles className="w-5 h-5 text-amber-400" />
                          <h3 className="text-lg font-bold text-white">3-Bullet Executive Summary</h3>
                        </div>
                        <p className="text-xs text-amber-200/70">
                          A concise 3-point breakdown generated by Gemini before diving into the full storytelling experience.
                        </p>
                      </div>

                      {summary && summary.length > 0 ? (
                        summary.map((bullet, idx) => (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, x: -15 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className="p-6 rounded-2xl bg-white/5 border border-white/10 hover:border-amber-400/40 transition-all flex items-start gap-4 group"
                          >
                            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-extrabold text-sm flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-110 transition-transform">
                              {idx + 1}
                            </div>
                            <p className="text-white/90 text-base leading-relaxed font-sans font-medium">
                              {bullet}
                            </p>
                          </motion.div>
                        ))
                      ) : (
                        <div className="text-center p-12 text-white/30 font-sans">No executive summary available for this story.</div>
                      )}
                    </motion.div>
                  ) : activeTab === 'story' ? (
                    <motion.div 
                      key="story"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="space-y-6"
                    >
                      {storyParagraphs.map((para, idx) => {
                        const isCurrentlyNarrating = isPlaying && idx === activeParagraphIndex;
                        return (
                          <motion.div
                            key={idx}
                            animate={{ scale: isCurrentlyNarrating ? 1.015 : 1 }}
                            transition={{ duration: 0.3 }}
                            className={`p-8 rounded-[24px] border font-serif leading-relaxed text-lg transition-all duration-300 relative ${
                              isCurrentlyNarrating
                                ? 'bg-gradient-to-r from-orange-500/20 via-amber-500/10 to-transparent border-orange-500/80 shadow-[0_0_35px_rgba(249,115,22,0.2)] text-white'
                                : 'bg-white/[0.02] border-white/5 text-white/70 hover:border-white/10'
                            }`}
                          >
                            {isCurrentlyNarrating && (
                              <div className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500 text-black font-sans font-extrabold text-[10px] uppercase tracking-wider animate-pulse shadow-md">
                                <Volume2 className="w-3.5 h-3.5" />
                                Narrating Line
                              </div>
                            )}
                            <Markdown>{para}</Markdown>
                            <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between">
                              <span className="text-[10px] text-white/30 font-sans uppercase tracking-widest font-bold">Line {idx + 1}</span>
                              <button
                                type="button"
                                onClick={() => scrollToReply(`Regarding paragraph ${idx + 1}: `)}
                                className="inline-flex items-center gap-1.5 text-xs text-orange-400 hover:text-orange-300 font-sans font-bold transition-all hover:translate-x-0.5 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                Reply to this line
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  ) : activeTab === 'explanation' ? (
                    <motion.div 
                      key="explanation"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="prose prose-invert prose-indigo max-w-none p-12 rounded-[32px] bg-white/[0.02] border border-white/5 font-sans leading-relaxed text-base text-white/70 shadow-inner"
                    >
                      <Markdown>{explanation}</Markdown>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="breakdown"
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      className="space-y-6"
                    >
                      {breakdown.length > 0 ? (
                        breakdown.map((item, idx) => (
                          <motion.div 
                            key={idx}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className="p-6 rounded-2xl bg-white/5 border border-white/10 hover:border-orange-500/30 transition-colors group"
                          >
                            <p className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-2">Original Text</p>
                            <p className="text-white font-serif italic text-lg mb-4 text-white/90">"{item.line}"</p>
                            <div className="h-[1px] w-full bg-white/5 mb-4" />
                            <p className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-2">
                              Explanation ({selectedLanguage})
                            </p>
                            <p className="text-orange-100/80 font-sans leading-relaxed">{item.explanation}</p>
                          </motion.div>
                        ))
                      ) : (
                        <div className="text-center p-12 text-white/20">No breakdown available.</div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Interactive Reply & Ask Swara Q&A Module */}
              <div ref={replySectionRef} className="mt-12 bg-white/5 border border-white/10 rounded-[32px] p-6 sm:p-8 backdrop-blur-2xl shadow-xl">
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10 flex-wrap gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        Reply & Ask Swara
                        <span className="text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
                          AI Tutor
                        </span>
                      </h3>
                      <p className="text-xs text-white/50">
                        Have a doubt or want more details? Type your reply or question below!
                      </p>
                    </div>
                  </div>

                  {/* Preset Reply Suggestions */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      { label: "💡 Simplify paragraph 1", query: "Can you explain the main idea of this lesson in very simple terms for a beginner?" },
                      { label: "❓ 3 Quiz Questions", query: "Give me 3 quick multiple-choice quiz questions based on this story with answers." },
                      { label: "📝 Key Terms", query: "What are the most important terms or definitions from this document?" },
                    ].map((chip, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendReply(chip.query)}
                        disabled={isReplying}
                        className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-orange-500/20 border border-white/10 hover:border-orange-500/40 text-xs text-white/70 hover:text-orange-300 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reply Conversation Thread */}
                {replyHistory.length > 0 && (
                  <div className="space-y-4 mb-6 max-h-96 overflow-y-auto pr-2 scrollbar-thin">
                    {replyHistory.map((msg, i) => (
                      <div
                        key={i}
                        className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        {msg.role === 'swara' && (
                          <div className="w-8 h-8 rounded-full bg-orange-500/20 border border-orange-500/40 flex items-center justify-center shrink-0 mt-1">
                            <Bot className="w-4 h-4 text-orange-400" />
                          </div>
                        )}
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] p-4 rounded-2xl text-sm leading-relaxed ${
                            msg.role === 'user'
                              ? 'bg-orange-500 text-black font-semibold rounded-tr-none'
                              : 'bg-white/10 text-white/90 border border-white/10 rounded-tl-none font-sans'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 mb-1 text-[10px] opacity-70">
                            <span className="font-bold">{msg.role === 'user' ? 'You' : 'Swara'}</span>
                            <span>{msg.timestamp}</span>
                          </div>
                          <div className="prose prose-invert max-w-none text-sm">
                            <Markdown>{msg.text}</Markdown>
                          </div>
                        </div>
                        {msg.role === 'user' && (
                          <div className="w-8 h-8 rounded-full bg-white/10 border border-white/20 flex items-center justify-center shrink-0 mt-1">
                            <UserIcon className="w-4 h-4 text-white/80" />
                          </div>
                        )}
                      </div>
                    ))}

                    {isReplying && (
                      <div className="flex items-center gap-3 text-orange-400 text-xs font-semibold p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 animate-pulse">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Swara is thinking and composing your reply...
                      </div>
                    )}
                  </div>
                )}

                {/* Reply Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendReply();
                  }}
                  className="flex items-center gap-3 bg-black/40 border border-white/15 rounded-2xl p-2 focus-within:border-orange-500/80 transition-colors"
                >
                  <input
                    ref={replyInputRef}
                    type="text"
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    placeholder={`Reply or ask Swara any question in ${selectedLanguage}...`}
                    disabled={isReplying}
                    className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!replyInput.trim() || isReplying}
                    className="px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-black font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shrink-0 shadow-lg shadow-orange-500/20 cursor-pointer"
                  >
                    {isReplying ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Reply</span>
                        <Send className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="processing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-md"
            >
              <div className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-8 lg:p-10 shadow-2xl relative">
                <div className="flex flex-col gap-8">
                  <div className="relative h-1 bg-white/10 rounded-full overflow-hidden">
                    <motion.div 
                      className="absolute left-0 top-0 bottom-0 bg-orange-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ ease: "easeOut", duration: 0.5 }}
                    />
                  </div>
                  
                  <div className="space-y-6">
                    <StepItem active={step === 'extracting'} done={['summary-and-explain', 'breaking-down', 'writing', 'composing', 'mixing', 'ready'].includes(step)} icon={<BookOpen className="w-full h-full" />} text="Extracting knowledge..." />
                    <StepItem active={step === 'summary-and-explain'} done={['breaking-down', 'writing', 'composing', 'mixing', 'ready'].includes(step)} icon={<FileText className="w-full h-full" />} text="Creating 3-bullet summary & details..." />
                    <StepItem active={step === 'breaking-down'} done={['writing', 'composing', 'mixing', 'ready'].includes(step)} icon={<List className="w-full h-full" />} text="Line-by-line breakdown..." />
                    <StepItem active={step === 'writing'} done={['composing', 'mixing', 'ready'].includes(step)} icon={<Sparkles className="w-full h-full" />} text="Swara is writing the story..." />
                    <StepItem active={step === 'composing'} done={['mixing', 'ready'].includes(step)} icon={<Mic className="w-full h-full" />} text={`Narrating in ${selectedVoice} voice...`} />
                    <StepItem active={step === 'mixing'} done={false} icon={<Music className="w-full h-full" />} text="Fine-tuning the magic..." />
                  </div>
                </div>
              </div>
              
              <div className="mt-8 text-center">
                <p className="text-white/40 text-xs flex items-center justify-center gap-2">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Generating masterpiece, please wait...
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Saved Stories Drawer */}
      <SavedStoriesDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        stories={savedStories}
        onSelectStory={handleSelectStoryFromHistory}
        onDeleteStory={handleDeleteStory}
        loading={storiesLoading}
      />

      {/* Footer */}
      <footer className="relative z-10 w-full py-8 text-center border-t border-white/5 mt-auto">
        <p className="text-white/20 text-[10px] tracking-widest uppercase">© 2026 Swara AI Storyteller • Built for KukuFM Lovers</p>
      </footer>
    </div>
  );
}

function StepItem({ active, done, icon, text }: { active: boolean, done: boolean, icon: React.ReactNode, text: string }) {
  return (
    <div className={`flex items-center gap-4 transition-all duration-500 ${active ? 'translate-x-2' : done ? 'opacity-50' : 'opacity-20'}`}>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center p-2.5 border transition-colors ${active ? 'bg-orange-500 border-orange-500 shadow-[0_0_20px_rgba(249,115,22,0.4)]' : done ? 'bg-white/20 border-white/20' : 'bg-transparent border-white/10'}`}>
        {done ? <CheckCircle2 className="w-5 h-5 text-white" /> : icon}
      </div>
      <div>
        <p className={`font-bold text-sm tracking-tight ${active ? 'text-white' : 'text-white/60'}`}>{text}</p>
        {active && <p className="text-[10px] text-orange-400/80 mt-0.5 animate-pulse">Processing...</p>}
      </div>
    </div>
  );
}
