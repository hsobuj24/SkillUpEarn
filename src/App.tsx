/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Facebook, 
  ThumbsUp, 
  Heart, 
  Smile, 
  MessageSquare, 
  Clock, 
  TrendingUp, 
  ShieldCheck, 
  PlusCircle,
  AlertCircle,
  Loader2,
  ExternalLink,
  Award
} from 'lucide-react';
import FingerprintJS from '@fingerprintjs/fingerprintjs';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface User {
  id: number;
  points: number;
  reputation: number;
  rank: number;
}

interface Link {
  id: number;
  fb_url: string;
  title: string;
  image: string;
  total_clicks: number;
  max_clicks: number;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeLink, setActiveLink] = useState<Link | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEngaging, setIsEngaging] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [currentClickId, setCurrentClickId] = useState<number | null>(null);
  const [comments, setComments] = useState<string[]>([]);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [newLink, setNewLink] = useState({ url: '', title: '', image: '' });
  const [fingerprint, setFingerprint] = useState<string | null>(null);

  const fetchUser = useCallback(async (fp: string) => {
    try {
      const res = await fetch('/api/user', {
        headers: { 'x-fingerprint': fp }
      });
      const data = await res.json();
      setUser(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchActiveLink = useCallback(async (fp: string) => {
    try {
      const res = await fetch('/api/links/active', {
        headers: { 'x-fingerprint': fp }
      });
      const data = await res.json();
      setActiveLink(data);
      if (data) {
        const commentRes = await fetch(`/api/ai/comments?topic=${encodeURIComponent(data.title || 'Facebook Post')}`);
        const commentData = await commentRes.json();
        setComments(commentData);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const fpPromise = FingerprintJS.load();
      const fp = await fpPromise;
      const result = await fp.get();
      setFingerprint(result.visitorId);
      await fetchUser(result.visitorId);
      await fetchActiveLink(result.visitorId);
      setLoading(false);
    };
    init();
  }, [fetchUser, fetchActiveLink]);

  const startEngagement = async () => {
    if (!activeLink || !fingerprint) return;
    
    try {
      const res = await fetch('/api/clicks/start', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-fingerprint': fingerprint
        },
        body: JSON.stringify({ linkId: activeLink.id })
      });
      const data = await res.json();
      setCurrentClickId(data.clickId);
      setIsEngaging(true);
      setTimeLeft(35);
      
      // Deep linking attempt
      const fbUrl = activeLink.fb_url.replace('https://', 'fb://facewebmodal/f?href=https://');
      window.open(fbUrl, '_blank');
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isEngaging && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isEngaging, timeLeft]);

  const verifyEngagement = async () => {
    if (!currentClickId || !fingerprint) return;
    
    try {
      const res = await fetch('/api/clicks/verify', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-fingerprint': fingerprint
        },
        body: JSON.stringify({ clickId: currentClickId })
      });
      const data = await res.json();
      if (data.success) {
        setIsEngaging(false);
        setCurrentClickId(null);
        await fetchUser(fingerprint);
        await fetchActiveLink(fingerprint);
        alert('Verified! +10 Points added.');
      } else {
        alert(data.error);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const submitLink = async () => {
    if (!fingerprint) return;
    try {
      await fetch('/api/links/submit', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-fingerprint': fingerprint
        },
        body: JSON.stringify(newLink)
      });
      setShowSubmitModal(false);
      setNewLink({ url: '', title: '', image: '' });
      alert('Link submitted for approval!');
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Facebook className="w-6 h-6 text-white" />
            </div>
            <h1 className="font-bold text-xl tracking-tight hidden sm:block">SmartExchange</h1>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Your Balance</span>
              <div className="flex items-center gap-1 text-blue-600 font-bold">
                <Award className="w-4 h-4" />
                <span>{user?.points || 0} pts</span>
              </div>
            </div>
            <button 
              onClick={() => setShowSubmitModal(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-medium transition-all flex items-center gap-2 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Add Link</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Stats & Info */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-500" />
              System Status
            </h2>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Active Batch</span>
                <span className="font-mono font-medium text-blue-600">200 Users</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Cooldown Period</span>
                <span className="font-mono font-medium">20-25 Mins</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Reputation</span>
                <span className="font-mono font-medium text-emerald-600">{user?.reputation.toFixed(1)}</span>
              </div>
            </div>
          </div>

          <div className="bg-blue-600 p-6 rounded-2xl text-white shadow-lg shadow-blue-200">
            <h3 className="font-bold text-lg mb-2">Rules of Engagement</h3>
            <ul className="text-blue-100 text-sm space-y-2">
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 mt-0.5 shrink-0" />
                Stay on the post for at least 35 seconds.
              </li>
              <li className="flex items-start gap-2">
                <MessageSquare className="w-4 h-4 mt-0.5 shrink-0" />
                Use the AI-suggested comments for better results.
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
                Do not use VPN or multiple accounts.
              </li>
            </ul>
          </div>
        </div>

        {/* Middle Column: Active Task */}
        <div className="lg:col-span-2 space-y-6">
          <AnimatePresence mode="wait">
            {activeLink ? (
              <motion.div 
                key={activeLink.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                  <div>
                    <h2 className="font-bold text-xl">Active Engagement</h2>
                    <p className="text-slate-500 text-sm">Complete this task to earn points</p>
                  </div>
                  <div className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                    Live Now
                  </div>
                </div>

                <div className="p-6">
                  {/* FB Preview Card */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden mb-6 bg-slate-50">
                    {activeLink.image && (
                      <img 
                        src={activeLink.image} 
                        alt="Preview" 
                        className="w-full h-48 object-cover"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="p-4">
                      <h3 className="font-bold text-lg leading-tight mb-1">{activeLink.title || 'Facebook Post'}</h3>
                      <p className="text-slate-400 text-xs truncate">{activeLink.fb_url}</p>
                    </div>
                  </div>

                  {!isEngaging ? (
                    <button 
                      onClick={startEngagement}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-bold text-lg transition-all shadow-md flex items-center justify-center gap-3"
                    >
                      <ThumbsUp className="w-6 h-6" />
                      Start Engagement
                    </button>
                  ) : (
                    <div className="space-y-6">
                      <div className="flex flex-col items-center justify-center p-8 bg-blue-50 rounded-2xl border border-blue-100">
                        <div className="relative w-24 h-24 mb-4">
                          <svg className="w-full h-full transform -rotate-90">
                            <circle
                              cx="48"
                              cy="48"
                              r="40"
                              stroke="currentColor"
                              strokeWidth="8"
                              fill="transparent"
                              className="text-blue-100"
                            />
                            <circle
                              cx="48"
                              cy="48"
                              r="40"
                              stroke="currentColor"
                              strokeWidth="8"
                              fill="transparent"
                              strokeDasharray={251.2}
                              strokeDashoffset={251.2 - (timeLeft / 35) * 251.2}
                              className="text-blue-600 transition-all duration-1000"
                            />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center font-bold text-2xl text-blue-600">
                            {timeLeft}s
                          </div>
                        </div>
                        <p className="text-blue-800 font-medium">Stay active on the Facebook post...</p>
                        <button 
                          onClick={() => window.open(activeLink.fb_url, '_blank')}
                          className="mt-4 text-blue-600 text-sm font-semibold flex items-center gap-1 hover:underline"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Re-open Link
                        </button>
                      </div>

                      <div className="space-y-3">
                        <h4 className="font-bold text-slate-700 flex items-center gap-2">
                          <Smile className="w-4 h-4 text-orange-500" />
                          Suggested Comments (AI Generated)
                        </h4>
                        <div className="grid grid-cols-1 gap-2">
                          {comments.map((comment, i) => (
                            <div 
                              key={i}
                              className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600 cursor-pointer hover:bg-white hover:border-blue-300 transition-all flex justify-between items-center group"
                              onClick={() => {
                                navigator.clipboard.writeText(comment);
                                alert('Comment copied!');
                              }}
                            >
                              <span>{comment}</span>
                              <span className="text-[10px] font-bold uppercase text-slate-400 group-hover:text-blue-500">Copy</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button 
                        disabled={timeLeft > 0}
                        onClick={verifyEngagement}
                        className={cn(
                          "w-full py-4 rounded-xl font-bold text-lg transition-all flex items-center justify-center gap-3",
                          timeLeft > 0 
                            ? "bg-slate-200 text-slate-400 cursor-not-allowed" 
                            : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md"
                        )}
                      >
                        <ShieldCheck className="w-6 h-6" />
                        Verify Completion
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-sm text-center">
                <div className="bg-slate-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Clock className="w-10 h-10 text-slate-400" />
                </div>
                <h2 className="font-bold text-2xl mb-2">Queue is Empty</h2>
                <p className="text-slate-500 max-w-sm mx-auto">
                  There are no active links at the moment. Please wait for the next rotation or add your own link.
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Submit Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h2 className="font-bold text-xl">Submit New Link</h2>
              <button onClick={() => setShowSubmitModal(false)} className="text-slate-400 hover:text-slate-600">
                <PlusCircle className="w-6 h-6 rotate-45" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Facebook URL</label>
                <input 
                  type="text" 
                  placeholder="https://facebook.com/..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={newLink.url}
                  onChange={e => setNewLink({...newLink, url: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Post Title</label>
                <input 
                  type="text" 
                  placeholder="e.g. My New Profile Picture"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={newLink.title}
                  onChange={e => setNewLink({...newLink, title: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Preview Image URL (Optional)</label>
                <input 
                  type="text" 
                  placeholder="https://..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={newLink.image}
                  onChange={e => setNewLink({...newLink, image: e.target.value})}
                />
              </div>
              
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 flex gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                <p className="text-xs text-amber-800">
                  Your link will be reviewed by admins. Ensure the post is public and follows our community guidelines.
                </p>
              </div>

              <button 
                onClick={submitLink}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-bold transition-all shadow-md"
              >
                Submit for Approval
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
