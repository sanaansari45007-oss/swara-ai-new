import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, BookOpen, Trash2, Play, Calendar, Globe, Search, Sparkles } from 'lucide-react';
import { SavedStory, LANGUAGES } from '../types';

interface SavedStoriesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  stories: SavedStory[];
  onSelectStory: (story: SavedStory) => void;
  onDeleteStory: (storyId: string) => void;
  loading?: boolean;
}

export const SavedStoriesDrawer: React.FC<SavedStoriesDrawerProps> = ({
  isOpen,
  onClose,
  stories,
  onSelectStory,
  onDeleteStory,
  loading = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  if (!isOpen) return null;

  const filteredStories = stories.filter(
    (s) =>
      s.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.filename.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.language.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="w-full max-w-lg h-full bg-neutral-900 border-l border-white/10 p-6 flex flex-col shadow-2xl overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-5 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-orange-500/20 text-orange-400 border border-orange-500/30">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white tracking-tight">Saved Audio Stories</h3>
                <p className="text-xs text-white/50">{stories.length} stories saved in your account</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Bar */}
          <div className="my-4 relative">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-white/40" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search saved stories or PDF titles..."
              className="w-full bg-white/5 border border-white/10 rounded-xl py-2 pl-10 pr-4 text-xs text-white placeholder-white/30 focus:outline-none focus:border-orange-500 transition-colors"
            />
          </div>

          {/* Stories List */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
            {loading ? (
              <div className="flex items-center justify-center h-48 text-white/40 gap-2">
                <div className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">Loading saved stories...</span>
              </div>
            ) : filteredStories.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-center px-4">
                <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/30 mb-3">
                  <Sparkles className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-white/70">No saved stories found</p>
                <p className="text-xs text-white/40 mt-1 max-w-xs">
                  {searchTerm
                    ? 'No results match your search.'
                    : 'Convert a PDF lesson to create your first saved story in Swara!'}
                </p>
              </div>
            ) : (
              filteredStories.map((storyItem) => {
                const langObj = LANGUAGES.find((l) => l.id === storyItem.language);
                return (
                  <motion.div
                    key={storyItem.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-orange-500/30 transition-all group relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-500/10 text-orange-300 text-[10px] font-semibold border border-orange-500/20 mb-1.5">
                          <Globe className="w-3 h-3" />
                          {langObj?.flag || '🌐'} {storyItem.language}
                        </span>
                        <h4 className="text-sm font-bold text-white line-clamp-1 group-hover:text-orange-300 transition-colors">
                          {storyItem.title}
                        </h4>
                        <p className="text-xs text-white/50 flex items-center gap-2 mt-1">
                          <span className="truncate max-w-[180px]">📄 {storyItem.filename}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-white/30" />
                            {new Date(storyItem.createdAt).toLocaleDateString()}
                          </span>
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-white/60 line-clamp-2 font-serif italic my-3 bg-black/20 p-2.5 rounded-xl border border-white/5">
                      "{storyItem.story}"
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-white/5">
                      <button
                        onClick={() => {
                          onSelectStory(storyItem);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5 fill-black" /> Play & Read
                      </button>

                      <button
                        onClick={() => onDeleteStory(storyItem.id)}
                        className="p-1.5 rounded-lg text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        title="Delete story"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
